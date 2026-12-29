"""The first turn of a new app conversation gets the automatic label, once, from the gateway hook."""
import os
import runpy
import sqlite3
import sys
import time

import pytest
from persistence.conversation.sessions import NewSession, SessionLineageKind
from test_session_marks import change, compress, listed, mark, schema_1, schema_2, store_path, stored, writer
from test_status_reader import CANARY, ROOT, activated, fleet


@pytest.fixture(autouse=True)
def pushed(fleet, monkeypatch):
    topics = []
    fleet.send = fleet.observer._push
    monkeypatch.setattr(fleet.observer, '_push', topics.append)
    return topics


def chat(home, sid, source='gui', **fields):
    """A row as ``session.create`` reserves it: with its gateway route."""
    fields.setdefault('session_key', f'agent:main:local:dm:{sid}')
    with writer(home) as store:
        store.persistence.sessions.create(NewSession(sid, source, **fields))


def turn(ctx, sid, **fields):
    first = dict(turn_id='turn', is_first_turn=True, platform='desktop', parent_session_id='')
    ctx('pre_llm_call', session_id=sid, **(first | fields))


def profile_turn(fleet, sid='new', observe=False, **fields):
    turn(activated(fleet, observe), sid, **fields)


@pytest.fixture
def ready(fleet):
    change(fleet, 'in_progress', {'auto': True})
    chat(fleet.a, 'new')
    return fleet


@pytest.mark.parametrize('observe', [False, True])
@pytest.mark.parametrize('home, profile', [('root', 'default'), ('a', 'alpha')])
def test_a_first_app_turn_is_labelled(fleet, pushed, observe, home, profile):
    change(fleet, 'done', {'auto': True})
    fleet.home[0] = getattr(fleet, home)
    chat(fleet.home[0], 'started')
    before = time.time_ns() // 1_000_000
    profile_turn(fleet, 'started', observe)
    row, = listed(fleet)
    assert before <= row.pop('updated_at_ms') <= time.time_ns() // 1_000_000
    assert row == {'profile': profile, 'session_id': 'started', 'ids': ['started'], 'source': 'gui', 'label': 'done',
                   'unread': False}
    assert pushed == ['marks']
    assert CANARY.encode() not in store_path(fleet).read_bytes()


def test_without_observation_only_the_label_is_written(ready):
    ctx = activated(ready, False)
    assert set(ctx.hooks) == {'pre_llm_call'}
    turn(ctx, 'new')
    assert len(stored(ready)) == 1
    assert not (ready.a / 'plugin-data').exists()


def test_with_observation_the_turn_is_journalled_as_before(ready):
    profile_turn(ready, observe=True)
    row = {row['profile']: row for row in ready.client.get('/status').json()}['alpha']
    assert [item['sid'] for item in row['turns']] == ['new'] and len(stored(ready)) == 1


@pytest.mark.parametrize('fields', [
    {'is_first_turn': False}, {'is_first_turn': 1}, {'is_first_turn': None},
    *({'platform': value} for value in ('cli', 'tui', 'cron', 'subagent', 'telegram', 'a2a', 'acp', 'gui', '', None)),
    {'parent_session_id': 'root'},
    *({'session_id': value} for value in (None, '', ' ', 7, 'new\n', 'x' * 257)),
])
def test_turns_that_are_not_a_new_app_conversation(ready, pushed, fields):
    sid = fields.pop('session_id', 'new')
    profile_turn(ready, sid, **fields)
    assert stored(ready) == [] and pushed == []


def test_a_delegated_child_is_not_labelled(ready, monkeypatch):
    monkeypatch.setattr(ready.observer, 'in_delegated_child', lambda: True)
    profile_turn(ready)
    assert stored(ready) == []


def test_a_hidden_session_is_not_labelled(ready):
    with writer(ready.a) as store:
        store.persistence.sessions.set_hidden('new', True)
    profile_turn(ready)
    assert stored(ready) == []


def test_a_bot_chat_is_not_labelled(ready):
    with writer(ready.a) as store:
        store.persistence.sessions.set_title('new', 'Bot Chat')
    profile_turn(ready)
    assert stored(ready) == []


@pytest.mark.parametrize('source', ['subagent', 'oneshot', 'bot_room', 'internal', 'delegate'])
def test_an_internal_source_is_not_labelled(ready, source):
    chat(ready.a, 'inner', source)
    profile_turn(ready, 'inner')
    assert stored(ready) == []


def test_a_background_task_is_not_labelled(ready):
    """``/bg`` runs as a desktop first turn without a parent; only its missing route tells."""
    chat(ready.a, 'bg_123456', 'desktop', session_key=None)
    profile_turn(ready, 'bg_123456')
    assert stored(ready) == []


@pytest.mark.parametrize('kind', [SessionLineageKind.BRANCH, SessionLineageKind.DELEGATE])
def test_a_fork_is_not_labelled_when_the_hook_names_no_parent(ready, kind):
    chat(ready.a, 'forked', parent_session_id='root', lineage_kind=kind)
    profile_turn(ready, 'forked')
    assert stored(ready) == []


def test_a_compression_segment_is_not_labelled(ready):
    compress(ready.a, 'new', 'segment')
    with writer(ready.a) as store:
        assert store.persistence.lineage.lineage('segment') == ('new', 'segment')
    chat(ready.a, 'segment')  # Fills the unset route.
    profile_turn(ready, 'segment')
    assert stored(ready) == []


def test_a_reset_starts_a_new_conversation(ready):
    mark(ready, 'new', label='done')
    chat(ready.a, 'after-reset', parent_session_id='new', lineage_kind=SessionLineageKind.RESET)
    profile_turn(ready, 'after-reset')
    assert stored(ready) == [('alpha', 'after-reset', 'in_progress', 0), ('alpha', 'new', 'done', 0)]


def test_undoing_the_first_message_does_not_bring_a_cleared_label_back(ready):
    profile_turn(ready)
    assert mark(ready, 'new', label=None) is None
    db = sqlite3.connect(ready.a / 'state.db')
    with db:
        db.execute("UPDATE sessions SET rewind_count=1 WHERE id='new'")
    db.close()
    profile_turn(ready)
    assert stored(ready) == []


def test_a_session_without_a_row_is_its_own_root(ready):
    profile_turn(ready, 'unstored')
    assert stored(ready) == [('alpha', 'unstored', 'in_progress', 0)]


def test_a_profile_store_that_cannot_be_read_gets_no_label(ready):
    ctx = activated(ready, False)
    (ready.a / 'state.db').write_bytes(b'not a database' * 400)
    turn(ctx, 'new')
    assert stored(ready) == []


def test_a_runtime_that_moved_to_another_profile_labels_nothing(ready):
    ctx = activated(ready, False)
    ready.home[0] = ready.b
    turn(ctx, 'new')
    assert stored(ready) == []


@pytest.mark.parametrize('existing', [{'label': 'done'}, {'unread': True}])
def test_an_existing_mark_is_left_alone(ready, pushed, existing):
    mark(ready, 'new', **existing)
    before = store_path(ready).read_bytes()
    profile_turn(ready)
    assert store_path(ready).read_bytes() == before and pushed == []


def test_a_mark_on_any_lineage_id_counts(ready):
    root = ready.root.resolve()
    mark(ready, 'new', label='done')
    label_new = ready.observer._marks.label_new
    assert label_new(root, 'alpha', ('older', 'new'), 1) is False
    assert label_new(root, 'beta', ('older', 'new'), 1) is True  # The same id in another profile is another session.
    assert stored(ready) == [('alpha', 'new', 'done', 0), ('beta', 'older', 'in_progress', 0)]


def test_the_user_may_change_or_clear_the_label_and_later_turns_leave_it(ready, pushed):
    ctx = activated(ready, False)
    turn(ctx, 'new')
    assert mark(ready, 'new', label='done')['label'] == 'done'
    turn(ctx, 'new', is_first_turn=False)
    assert [row['label'] for row in listed(ready)] == ['done']
    assert mark(ready, 'new', label=None) is None
    turn(ctx, 'new', is_first_turn=False)
    assert listed(ready) == [] and pushed == ['marks']


def test_the_setting_follows_every_change_without_a_reload(ready):
    ctx = activated(ready, False)
    change(ready, 'in_progress', {'auto': False})
    turn(ctx, 'new')
    assert stored(ready) == []
    change(ready, 'custom', {'name': 'Custom', 'color': 'blue', 'auto': True})
    turn(ctx, 'new')
    assert stored(ready) == [('alpha', 'new', 'custom', 0)]


def test_a_later_turn_opens_no_store(ready, monkeypatch):
    def refused(*_, **__):
        raise AssertionError('store opened')
    for module, name in ((ready.observer._marks, 'has_auto'), (ready.observer._status, 'reader')):
        monkeypatch.setattr(module, name, refused)
    monkeypatch.setattr(ready.observer, '_active_home', refused)
    ready.observer._label_new(ready.a, 'new', False, 'desktop', '')


def test_no_store_creates_nothing(fleet, pushed):
    chat(fleet.a, 'new')
    before = sorted(fleet.root.rglob('*'))
    profile_turn(fleet)
    assert sorted(fleet.root.rglob('*')) == before and pushed == []


@pytest.mark.parametrize('old', [schema_1, schema_2])
def test_an_older_store_is_neither_used_nor_upgraded(fleet, pushed, old):
    chat(fleet.a, 'new')
    before = old(fleet)
    profile_turn(fleet)
    assert store_path(fleet).read_bytes() == before and pushed == []


def test_no_automatic_label_writes_nothing(fleet, pushed):
    chat(fleet.a, 'new')
    change(fleet, 'done', {'color': 'blue'})
    before = store_path(fleet).read_bytes(), store_path(fleet).stat().st_mtime_ns
    profile_turn(fleet)
    assert (store_path(fleet).read_bytes(), store_path(fleet).stat().st_mtime_ns) == before and pushed == []


def test_the_setting_is_checked_again_when_the_label_is_stored(ready, monkeypatch, pushed):
    find = ready.observer._new_conversation

    def switched_off(home, sid):
        change(ready, 'in_progress', {'auto': False})
        return find(home, sid)
    monkeypatch.setattr(ready.observer, '_new_conversation', switched_off)
    profile_turn(ready)
    assert stored(ready) == [] and pushed == []


@pytest.mark.parametrize('lock', ['IMMEDIATE', 'EXCLUSIVE'])
def test_a_locked_store_is_silent_and_bounded(ready, pushed, lock):
    ctx = activated(ready, False)
    db = sqlite3.connect(store_path(ready), isolation_level=None)
    try:
        db.execute(f'BEGIN {lock}')
        started = time.monotonic()
        turn(ctx, 'new')
        assert time.monotonic() - started < 2
    finally:
        db.close()
    assert stored(ready) == [] and pushed == []


def test_a_corrupt_store_is_silent_and_left_alone(ready, pushed):
    store_path(ready).write_bytes(b'not a database' * 400)
    before = store_path(ready).read_bytes()
    profile_turn(ready)
    assert store_path(ready).read_bytes() == before and pushed == []


def test_a_full_store_gets_no_label(ready, monkeypatch, pushed):
    mark(ready, 'fork', label='done')
    monkeypatch.setattr(ready.observer._marks, 'MAX_MARKS', 1)
    before = store_path(ready).read_bytes()
    profile_turn(ready)
    assert store_path(ready).read_bytes() == before and pushed == []


def test_a_failing_push_does_not_reach_the_turn(ready, monkeypatch):
    def broken(_):
        raise OSError('no transport')
    monkeypatch.setattr(ready.observer, '_push', broken)
    profile_turn(ready)
    assert len(stored(ready)) == 1


def test_the_push_is_its_own_coalesced_event(fleet, monkeypatch):
    from hermes_cli import plugin_events
    events, timers = [], []

    class Timer:
        def __init__(self, delay, callback):
            timers.append(callback)

        def start(self):
            pass
    monkeypatch.setattr(fleet.observer._push_module.threading, 'Timer', Timer)
    monkeypatch.setattr(plugin_events, 'broadcast_plugin_event', lambda *args: events.append(args))
    marks, status = fleet.observer._push_module._Push('marks.changed'), fleet.observer._push_module._Push('status.changed')
    for push in (marks, marks, status):
        push.schedule()
    assert len(timers) == 2
    for callback in timers:
        callback()
    assert events == [('sessioncrew', 'marks.changed', {}), ('sessioncrew', 'status.changed', {})]


def test_marks_and_status_use_separate_process_slots(fleet, monkeypatch):
    for topic in ('marks', 'status'):
        slot = f'_sessioncrew_{topic}_push_{os.getpid()}'
        monkeypatch.setitem(sys.modules, slot, None)
        monkeypatch.delitem(sys.modules, slot)
    scheduled = []
    monkeypatch.setattr(fleet.observer._push_module._Push, 'schedule', lambda self: scheduled.append((self.event, id(self))))
    for topic in ('marks', 'status', 'marks'):
        fleet.send(topic)
    assert [event for event, _ in scheduled] == ['marks.changed', 'status.changed', 'marks.changed']
    assert scheduled[0] == scheduled[2]


def test_the_plugin_also_loads_without_a_package():
    module = runpy.run_path(str(ROOT / '__init__.py'))
    assert not module['__package__'] and module['_marks'].SCHEMA == 3 and callable(module['_status'].reader)
