"""Opt-in SessionCrew status observers. Dashboard mounting is independent."""
import importlib.util
import os
from pathlib import Path
import sys
import threading
import time
from types import ModuleType
import uuid

from hermes_constants import PROFILE_ID_RE, get_default_hermes_root, get_hermes_home, named_profile_is_live
from hermes_cli.plugin_session import in_delegated_child
from plugins.plugin_storage import plugin_data_dir

if __package__:
    from .dashboard import status_journal as _journal
else:
    _spec = importlib.util.spec_from_file_location('sessioncrew_status_journal',
        Path(__file__).with_name('dashboard') / 'status_journal.py')
    assert _spec is not None and _spec.loader is not None
    _journal = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(_journal)

Event, MAX_INT, good_id = _journal.Event, _journal.MAX_INT, _journal.good_id
journal_dir, native_fingerprint = _journal.journal_dir, _journal.native_fingerprint
record, subagent_hash = _journal.record, _journal.subagent_hash

_PROMPTS = frozenset({'approval', 'clarify', 'sudo', 'secret', 'vault.unlock_prompt', 'vault.code', 'vault.save_login'})


def _active_home():
    raw = Path(get_hermes_home())
    root = get_default_hermes_root().resolve(strict=True)
    home = raw.resolve(strict=True)
    if home == root:
        return home if raw.absolute() in (home, get_default_hermes_root().absolute()) else None
    profiles = root / 'profiles'
    if (raw.name == home.name and not raw.is_symlink() and not profiles.is_symlink()
            and home.parent == profiles and home.name != 'default' and PROFILE_ID_RE.fullmatch(home.name)
            and named_profile_is_live(home)):
        return home
    return None


def _storage(home):
    try:
        return journal_dir(home)
    except FileNotFoundError:
        native_fingerprint(home)  # No store yet: do not create any plugin directories.
        directory = journal_dir(home, create=True)
        if plugin_data_dir('sessioncrew').resolve(strict=True) != directory:
            raise OSError('status storage owner mismatch')
        return journal_dir(home)


class _StatusPush:
    def __init__(self):
        self.lock = threading.Lock()
        self.running = self.pending = False

    def schedule(self):
        with self.lock:
            self.pending = True
            if self.running:
                return
            self.running = True
        self._arm()

    def _arm(self):
        try:
            timer = threading.Timer(.25, self._send)
            timer.daemon = True
            timer.start()
        except Exception:
            with self.lock:
                self.running = False

    def _send(self):
        with self.lock:
            self.pending = False
        try:
            from hermes_cli.plugin_events import broadcast_plugin_event
            broadcast_plugin_event('sessioncrew', 'status.changed', {})
        except Exception:
            pass  # A lost hint is repaired by polling.
        finally:
            with self.lock:
                again = self.running = self.pending
            if again:
                self._arm()


# Hermes loads a separate module namespace per profile. Share only this
# plugin's process-local coalescer; a fork gets a different slot and lock.
def _push_status_change():
    key = f'_sessioncrew_status_push_{os.getpid()}'
    slot = sys.modules.get(key)
    if slot is None:
        candidate = ModuleType(key)
        candidate.__dict__['push'] = _StatusPush()
        slot = sys.modules.setdefault(key, candidate)
    slot.__dict__['push'].schedule()


def _observer_stamp(ctx, home):
    try:
        before = _journal.config_stamp(home)
        enabled = ctx.get_config('observe_status', False) is True
        return enabled, before if enabled and before == _journal.config_stamp(home) else False
    except OSError:
        # Unsafe or inaccessible metadata cannot support negative evidence.
        return ctx.get_config('observe_status', False) is True, False


def register(ctx):
    try:
        if (home := _active_home()) is None:
            return
        enabled, observing = _observer_stamp(ctx, home)
        if not enabled:
            record(home, None, time.time_ns() // 1_000_000, observing=False)
            return
        info = home.stat()
        identity = info.st_dev, info.st_ino
    except Exception:
        return
    stamp = os.getpid(), uuid.uuid4().hex

    def emit(kind, key, sid, opening, **fields):
        nonlocal stamp
        try:
            if _active_home() != home:
                return
            current = home.stat()
            if (current.st_dev, current.st_ino) != identity:
                return
            enabled, config = _observer_stamp(ctx, home)
            now = time.time_ns() // 1_000_000
            if not enabled:
                record(home, None, now, observing=False)
                return
            pid = os.getpid()
            if stamp[0] != pid:
                stamp = pid, uuid.uuid4().hex
            if kind == 'turn':
                fields['is_child'] = in_delegated_child()
            _storage(home)
            if record(home, Event(kind, stamp[1], key, sid, opening, **fields), now, observing=config):
                _push_status_change()
        except Exception:
            # Hooks never veto or leak exception text/payloads to the host.
            return

    def pre_llm_call(*, session_id=None, turn_id=None, parent_session_id=None, platform=None, **ignored):
        if good_id(session_id) and good_id(turn_id) and (parent_session_id in (None, '') or good_id(parent_session_id)):
            emit('turn', (turn_id,), session_id, True, parent=parent_session_id or None)

    def on_session_end(*, session_id=None, turn_id=None, completed=None, failed=None, interrupted=None,
                       turn_exit_reason=None, **ignored):
        if not good_id(session_id) or not good_id(turn_id):
            return
        if (completed is True and failed is False and interrupted is False and good_id(turn_exit_reason)
                and turn_exit_reason != 'blocked_by_plugin_pre_llm_call'):
            terminal = 'completed'
        elif interrupted is True:
            terminal = 'interrupted'
        elif failed is True:
            terminal = 'failed'
        elif turn_exit_reason == 'blocked_by_plugin_pre_llm_call':
            terminal = 'blocked'
        else:
            terminal = 'indeterminate'
        emit('turn', (turn_id,), session_id, False, terminal=terminal)

    def prompt(opening, sid, kind, token, generation):
        if (good_id(sid) and good_id(kind) and kind in _PROMPTS and good_id(token)
                and (generation is None or (type(generation) is int and 0 <= generation <= MAX_INT))):
            emit('prompt', (sid, kind, generation, token), sid, opening, generation=generation)

    def on_session_prompt(*, session_id=None, kind=None, prompt_id=None, execution_generation=None, **ignored):
        prompt(True, session_id, kind, prompt_id, execution_generation)

    def on_session_prompt_settled(*, session_id=None, kind=None, prompt_id=None, execution_generation=None,
                                  reason=None, **ignored):
        prompt(False, session_id, kind, prompt_id, execution_generation)

    def human(opening, sid, kind, token):
        if good_id(sid) and good_id(kind) and kind in _PROMPTS and good_id(token):
            emit('human', (sid, kind, token), sid, opening)

    def on_human_input_request(*, session_id=None, kind=None, request_id=None, **ignored):
        human(True, session_id, kind, request_id)

    def on_human_input_resolved(*, session_id=None, kind=None, request_id=None, outcome=None, **ignored):
        human(False, session_id, kind, request_id)

    def subagent_start(*, parent_session_id=None, parent_turn_id=None, child_session_id=None,
                       child_subagent_id=None, parent_subagent_id=None, **ignored):
        if (all(map(good_id, (parent_session_id, parent_turn_id, child_session_id, child_subagent_id)))
                and parent_session_id != child_session_id):
            emit('edge', (parent_session_id, parent_turn_id, child_session_id), parent_session_id, True,
                 parent=parent_session_id, child=child_session_id, subagent_hash=subagent_hash(child_subagent_id))

    def subagent_stop(*, parent_session_id=None, parent_turn_id=None, child_session_id=None,
                      child_status=None, **ignored):
        if all(map(good_id, (parent_session_id, parent_turn_id, child_session_id))) and parent_session_id != child_session_id:
            emit('edge', (parent_session_id, parent_turn_id, child_session_id), parent_session_id, False,
                 parent=parent_session_id, child=child_session_id)

    for callback in (pre_llm_call, on_session_end, on_session_prompt, on_session_prompt_settled,
                     on_human_input_request, on_human_input_resolved, subagent_start, subagent_stop):
        ctx.register_hook(callback.__name__, callback, hold_stream=False)
    try:
        _storage(home)
        record(home, None, time.time_ns() // 1_000_000, observing=observing)
    except Exception:
        pass
