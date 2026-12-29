"""Phase 2 API and hook projection against disposable Hermes-created stores."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import time
from types import SimpleNamespace

from fastapi import FastAPI
from fastapi.testclient import TestClient
import pytest
from ruamel.yaml import YAML
from hermes_fixture_store import FixtureStore

ROOT = Path(__file__).resolve().parents[1]
CANARY = 'PHASE2-PRIVATE-PAYLOAD-CANARY-993'


def load(path, *, package=False):
    name = 'fixture_sessioncrew_package' if package else 'fixture_sessioncrew_api'
    options = {'submodule_search_locations': [str(ROOT)]} if package else {}
    spec = importlib.util.spec_from_file_location(name, ROOT / path, **options)
    assert spec is not None and spec.loader is not None
    module = importlib.util.module_from_spec(spec)
    if package:
        sys.modules[name] = module
    spec.loader.exec_module(module)
    return module


def fixture_store(home, *sessions):
    home.mkdir(parents=True, exist_ok=True)
    store = FixtureStore(home / 'state.db')
    try:
        for sid, source in sessions:
            store.create_session(sid, source)
    finally:
        store.close()


class Context:
    def __init__(self, setting=None):
        self.setting = setting
        self.hooks = {}

    def get_config(self, key, default):
        assert key == 'observe_status' and default is False
        return self.setting

    def register_hook(self, hook, callback, *, hold_stream):
        assert not hold_stream
        self.hooks[hook] = callback

    def __call__(self, key, **fields):
        assert self.hooks[key](**fields, tool_args=CANARY, user_message=CANARY, goal=CANARY,
                               params={'text': CANARY}, output=CANARY) is None

    def turn(self, sid, turn):
        self('pre_llm_call', session_id=sid, turn_id=turn)

    def end(self, sid, turn, **flags):
        success = dict(completed=True, failed=False, interrupted=False, turn_exit_reason='completed')
        self('on_session_end', session_id=sid, turn_id=turn, **(success | flags))


@pytest.fixture
def fleet(tmp_path, monkeypatch):
    root = tmp_path / 'hermes'
    a, b = root / 'profiles' / 'alpha', root / 'profiles' / 'beta'
    fixture_store(root, ('default-sid', 'cli'))
    fixture_store(a, ('same', 'telegram'), ('sibling', 'cron'), ('child', 'subagent'), ('nested', 'subagent'),
                  ('one', 'oneshot'), ('root', 'gui'), ('fork', 'gui'))
    fixture_store(b, ('same', 'gui'))
    # A session DB need not count as profile identity on every supported config.
    for home in (a, b):
        (home / 'profile.yaml').write_text(f'display_name: {home.name}\n', encoding='utf-8')
    current = [a]
    observer = load('__init__.py', package=True)
    push = observer._push_status_change
    monkeypatch.setattr(observer, '_push_status_change', lambda: None)
    api = load('dashboard/plugin_api.py')
    for module in (observer, api):
        monkeypatch.setattr(module, 'get_hermes_home', lambda: current[0])
        monkeypatch.setattr(module, 'get_default_hermes_root', lambda: root)
    monkeypatch.setattr(observer, 'plugin_data_dir', lambda name: current[0] / 'plugin-data' / name)
    monkeypatch.setattr(api._status, 'resolve_gateway_liveness',
                        lambda **kw: SimpleNamespace(running=True, source='multiplexer', probe_error=False))
    app = FastAPI()
    app.include_router(api.router)
    return SimpleNamespace(root=root, a=a, b=b, home=current, observer=observer, api=api, client=TestClient(app), push=push)


def activated(fleet, value=True):
    c = Context(value)
    fleet.observer.register(c)
    return c


def rows(fleet):
    reply = fleet.client.get('/status')
    assert reply.status_code == 200
    return {r['profile']: r for r in reply.json()}


def completions(fleet):
    reply = fleet.client.get('/completion-snapshot')
    assert reply.status_code == 200
    return reply.json()


def test_activation_opt_in_rechecks_and_fences_profiles(fleet):
    for value in (None, False, 'true', 1, {}):
        assert set(activated(fleet, value).hooks) == {'pre_llm_call'}  # Labels only.
    path = fleet.a / 'plugin-data/sessioncrew/status-v1.sqlite3'
    assert not path.exists()
    a = activated(fleet)
    manifest = YAML(typ='safe').load((ROOT / 'plugin.yaml').read_text())
    assert set(a.hooks) == set(manifest['provides_hooks']) and len(a.hooks) == 8
    assert manifest['config_schema']['observe_status']['default'] is False
    assert path.is_file()
    a.setting = False
    a.turn('same', 'declined')
    a.setting = True
    fleet.home[0] = fleet.b
    a.turn('same', 'wrong-home')
    b = activated(fleet)
    b.turn('same', 'b')
    fleet.home[0] = fleet.root
    default = activated(fleet)
    default.turn('default-sid', 'd')
    fleet.home[0] = fleet.a
    assert not rows(fleet)['alpha']['turns']
    assert rows(fleet)['beta']['turns'][0]['sid'] == 'same'
    assert rows(fleet)['default']['turns'][0]['sid'] == 'default-sid'
    alias = fleet.root / 'profiles' / 'alias'
    alias.symlink_to(fleet.a, target_is_directory=True)
    fleet.home[0] = alias
    assert not activated(fleet).hooks
    assert fleet.client.get('/status').status_code == 403
    fleet.home[0] = fleet.root.parent
    assert fleet.client.get('/completion-snapshot').status_code == 403
    assert not activated(fleet).hooks


def test_authorized_activation_uses_hermes_plugin_storage(fleet, monkeypatch):
    from hermes_constants import reset_hermes_home_override, set_hermes_home_override
    from plugins.plugin_storage import plugin_data_dir
    monkeypatch.setattr(fleet.observer, 'plugin_data_dir', plugin_data_dir)
    monkeypatch.setenv('HERMES_HOME', str(fleet.root))
    token = set_hermes_home_override(fleet.a)
    try:
        c = activated(fleet)
        c.turn('same', 'authorized-storage')
        journal = fleet.a / 'plugin-data/sessioncrew/status-v1.sqlite3'
        assert journal.stat().st_mode & 0o777 == 0o600
        assert journal.parent.stat().st_mode & 0o777 == 0o700
        assert not (fleet.root / 'plugin-data').exists()
    finally:
        reset_hermes_home_override(token)


def test_get_contract_projection_and_payload_minimization(fleet, caplog):
    ctx = activated(fleet)
    ctx.turn('same', 'turn-id')
    ctx.turn('sibling', 'cron-turn')
    ctx('on_session_prompt', session_id='same', kind='sudo', prompt_id=CANARY)
    ctx('subagent_start', parent_session_id='same', parent_turn_id='turn-id', child_session_id='child',
        child_subagent_id=CANARY)
    sample = rows(fleet)
    row = sample['alpha']
    assert row['evidence_version'] == 3 and row['state'] == 'working' and row['online'] is True
    assert row['idle_since'] is None
    assert set(row['coverage']) == {'turns', 'prompts', 'children', 'background', 'gateway'}
    assert {r['sid'] for r in row['turns']} == {'same', 'sibling'}
    assert all(set(r) == {'sid', 'group', 'phase', 'ttl_ms'} and 0 < r['ttl_ms'] <= 120000 for r in row['turns'])
    assert len(row['hands']) == 1 and set(row['hands'][0]) == {'sid', 'ttl_ms'}
    assert row['children'][0] == {'parent_sid': 'same', 'child_sid': 'child',
        'subagent_hash': fleet.api._status.journal.subagent_hash(CANARY), 'phase': 'starting',
        'ttl_ms': row['children'][0]['ttl_ms']}
    assert sample['beta']['dataset_id'] is None and not sample['beta']['turns']
    ctx.end('same', 'turn-id')
    state = completions(fleet)
    assert set(state) == {'version', 'source_id', 'server_epoch', 'profiles', 'unread_ledger'} and state['version'] == 3
    assert state['unread_ledger']['version'] == 1 and state['unread_ledger']['status'] == 'ok'
    assert (state['source_id'], state['server_epoch']) == (row['source_id'], row['server_epoch'])
    alpha = next(p for p in state['profiles'] if p['profile'] == 'alpha')
    assert set(alpha) == {'profile', 'status', 'dataset_id', 'gap_epoch', 'pruned_through', 'high_water', 'rows'}
    assert (alpha['status'], alpha['dataset_id'], alpha['high_water']) == ('ok', row['dataset_id'], 1)
    event, = alpha['rows']
    assert event == {'seq': 1, 'session_id': 'same', 'group': 'same', 'session_source': 'telegram',
                     'session_kind': 'normal', 'outcome': 'completed', 'turn_hash': event['turn_hash']}
    assert len(event['turn_hash']) == 64
    spec = fleet.client.get('/openapi.json').json()['paths']
    for path in ('/status', '/completion-snapshot'):
        assert not {'requestBody', 'parameters'} & spec[path]['get'].keys()
    assert CANARY not in json.dumps((sample, state)) + caplog.text
    assert CANARY.encode() not in (fleet.a / 'plugin-data/sessioncrew/status-v1.sqlite3').read_bytes()


def test_prompt_exact_ids_generations_and_canonical_precedence(fleet, monkeypatch):
    start = time.time_ns()
    now = [start]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])
    ctx = activated(fleet)
    def advance(ms=1):
        now[0] += ms * 1_000_000
    def hand():
        return [x['sid'] for x in rows(fleet)['alpha']['hands']]
    def canonical(token, gen, closing=False):
        ctx('on_session_prompt_settled' if closing else 'on_session_prompt', session_id='same', kind='clarify',
            prompt_id=token, execution_generation=gen, reason='cancelled')
        advance()
    ctx('on_human_input_request', session_id='same', kind='clarify', request_id='human')
    advance()
    canonical('a', None)
    canonical('b', 1)
    canonical('a', 2)
    canonical('a', None, True)
    canonical('b', 1, True)
    assert hand() == ['same']
    canonical('a', 2, True)
    assert hand() == []  # Older human duplicate must not reappear.
    canonical('delayed-open', 3, True)
    canonical('delayed-open', 3)
    assert hand() == []
    ctx.turn('same', 'new-turn')
    advance()
    ctx('on_human_input_request', session_id='same', kind='clarify', request_id='new')
    assert hand() == ['same']
    ctx('on_human_input_resolved', session_id='same', kind='clarify', request_id='new')
    # A hint from the prior turn remains open in the journal but must not resurrect.
    assert hand() == []
    canonical('lost-close', 4)
    advance(300001)
    assert hand() == []
    assert rows(fleet)['alpha']['coverage']['prompts'] == 'ok'  # No lease: nobody can still be asking.


def test_children_and_failed_or_unmatched_turns_do_not_complete(fleet):
    ctx = activated(fleet)
    ctx.turn('same', 'parent')
    ctx('subagent_start', parent_session_id='same', parent_turn_id='parent', child_session_id='child', child_subagent_id='sa')
    ctx.turn('child', 'child-turn')
    ctx('subagent_start', parent_session_id='child', parent_turn_id='child-turn', child_session_id='nested', child_subagent_id='nested-sa')
    children = {r['child_sid']: r for r in rows(fleet)['alpha']['children']}
    assert children['child']['phase'] == 'working'
    assert children['nested']['parent_sid'] == 'child' and children['nested']['phase'] == 'starting'
    ctx('subagent_stop', parent_session_id='sibling', parent_turn_id='parent', child_session_id='child')
    assert len(rows(fleet)['alpha']['children']) == 2
    ctx('subagent_stop', parent_session_id='same', parent_turn_id='parent', child_session_id='child')
    assert not rows(fleet)['alpha']['children']
    ctx.end('child', 'child-turn')
    for label, flags in [('failed', {'failed': True}), ('stopped', {'interrupted': True}),
                         ('veto', {'turn_exit_reason': 'blocked_by_plugin_pre_llm_call'}),
                         ('malformed', {'completed': 1})]:
        ctx.turn('sibling', label)
        ctx.end('sibling', label, **flags)
    ctx.end('same', None)
    ctx.end('same', 'no-start')
    ctx.turn('same', 'no-start')
    ctx.end('same', 'no-start')
    ctx.turn('one', 'once')
    ctx.end('one', 'once')
    alpha = completions(fleet)['profiles'][1]
    assert [item for item in alpha['rows'] if not item.get('excluded')] == []
    assert alpha['rows'][-1] == {'seq': alpha['high_water'], 'excluded': True}


def test_empty_lease_coverage_requires_current_opt_in_and_a_gap_free_journal(fleet, monkeypatch):
    status = fleet.api._status
    monkeypatch.setattr(status, '_leases', lambda store: set())
    config = fleet.a / 'config.yaml'
    config.write_text('plugins: {entries: {sessioncrew: {settings: {observe_status: true}}}}\n')
    j = status.journal
    now = time.time_ns() // 1_000_000
    assert j.record(fleet.a, None, now)  # Pre-tuning journal has no producer marker.
    before = rows(fleet)['alpha']
    assert before['coverage']['turns'] == 'partial'
    ctx = activated(fleet)
    row = rows(fleet)['alpha']
    assert row['dataset_id'] == before['dataset_id']
    assert row['coverage']['turns'] == 'ok' and not row['turns']
    assert rows(fleet)['beta']['coverage']['turns'] == 'unavailable'

    # Unrelated config edits (model, other plugins) keep the journal trusted.
    config.write_text(config.read_text() + 'model: {default: other-model}\n')
    assert rows(fleet)['alpha']['coverage']['turns'] == 'ok'

    config.write_text(config.read_text().replace('true', 'false'))
    assert rows(fleet)['alpha']['coverage']['turns'] == 'partial'  # No hook or reload needed to distrust it.
    assert set(activated(fleet, False).hooks) == {'pre_llm_call'}
    assert not j.read_snapshot(fleet.a, now, live=True).meta['observing']
    config.write_text(config.read_text().replace('false', 'true'))
    ctx.turn('same', 'one')
    assert rows(fleet)['alpha']['coverage']['turns'] == 'ok'
    ctx.end('same', 'one')
    ctx.end('same', 'one', completed=False, failed=True)
    assert rows(fleet)['alpha']['coverage']['turns'] == 'partial'


def test_last_activity_is_the_latest_retained_journal_time_and_read_only(fleet, monkeypatch):
    now = [time.time_ns()]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])
    def ms():
        return now[0] // 1_000_000
    def advance(step):
        now[0] += step * 1_000_000
    sample = rows(fleet)
    assert sample['alpha']['last_activity_ms'] is None and sample['beta']['last_activity_ms'] is None  # Absent journal.
    ctx = activated(fleet)
    stored = rows(fleet)['alpha']['last_activity_ms']  # Empty journal: Hermes's own session activity.
    assert type(stored) is int and 0 < stored <= ms()
    ctx.turn('same', 'work')
    assert rows(fleet)['alpha']['last_activity_ms'] == ms()
    advance(5000)
    ctx.end('same', 'work')
    ended = ms()
    advance(7_200_000)
    row = rows(fleet)['alpha']
    assert row['state'] != 'working' and row['last_activity_ms'] == ended and type(row['last_activity_ms']) is int
    path = fleet.a / 'plugin-data/sessioncrew/status-v1.sqlite3'
    before = (path.read_bytes(), path.stat().st_mtime_ns, sorted(p.name for p in path.parent.iterdir()))
    for _ in range(3):
        assert rows(fleet)['alpha']['last_activity_ms'] == ended
    assert (path.read_bytes(), path.stat().st_mtime_ns, sorted(p.name for p in path.parent.iterdir())) == before
    advance(fleet.api._status.journal.DAY_MS)
    assert rows(fleet)['alpha']['last_activity_ms'] == stored  # Nothing retained in the last 24 h.


def test_a_journal_without_facts_never_invents_an_activity_time(fleet, monkeypatch):
    """A profile whose hooks were not loaded yet has a trusted, empty journal despite recent work."""
    fixture_store(fleet.root / 'profiles' / 'fresh')
    (fleet.root / 'profiles' / 'fresh' / 'profile.yaml').write_text('display_name: fresh\n', encoding='utf-8')
    for home in (fleet.a, fleet.root / 'profiles' / 'fresh'):
        fleet.home[0] = home
        activated(fleet)
    fleet.home[0] = fleet.a
    sample = rows(fleet)
    now = time.time_ns() // 1_000_000
    assert now - 60_000 < sample['alpha']['last_activity_ms'] <= now
    assert sample['fresh']['dataset_id'] and sample['fresh']['last_activity_ms'] is None  # No session ever ran.
    monkeypatch.setattr('persistence.conversation.sessions.RecentBrowseQuery', None)
    row = rows(fleet)['alpha']
    assert row['last_activity_ms'] is None and row['dataset_id'] == sample['alpha']['dataset_id']  # Unreadable.


def test_status_push_only_after_commit_and_coalesces_across_observers(fleet, monkeypatch):
    from hermes_cli import plugin_events

    timers, events = [], []
    slot = f'_sessioncrew_status_push_{os.getpid()}'
    monkeypatch.setitem(sys.modules, slot, None)
    monkeypatch.delitem(sys.modules, slot)
    monkeypatch.setattr(fleet.observer, '_push_status_change', fleet.push)

    class Timer:
        def __init__(self, delay, callback):
            assert delay == .25
            self.callback = callback
            self.daemon = False

        def start(self):
            assert self.daemon is True
            timers.append(self.callback)

    observed = []

    def broadcast(*args):
        events.append(args)
        snapshot = rows(fleet)
        observed.extend(profile for profile in ('alpha', 'beta') if snapshot[profile]['turns'])
        raise OSError('transport unavailable')

    monkeypatch.setattr(fleet.observer._push_module.threading, 'Timer', Timer)
    monkeypatch.setattr(plugin_events, 'broadcast_plugin_event', broadcast)
    a = activated(fleet)
    a.turn('same', 'first')
    fleet.home[0] = fleet.b
    b = activated(fleet)
    b.turn('same', 'second')
    assert events == [] and len(timers) == 1
    timers.pop()()
    assert events == [('sessioncrew', 'status.changed', {})]
    assert observed == ['alpha', 'beta']
    monkeypatch.setattr(fleet.observer, 'record', lambda *a, **kw: False)
    b.turn('same', 'write-failed')
    assert timers == []


def test_native_reader_lease_only_never_counts_then_renews_observation(fleet, monkeypatch):
    from hermes_fixture_store import holder_namespace_token
    store = FixtureStore(fleet.a / 'state.db')
    holder = f'pid=123{holder_namespace_token()}:turn=fixture:platform=gui'
    monkeypatch.setattr('psutil.pid_exists', lambda pid: pid == 123)
    assert store.try_acquire_session_turn_lease('same', holder)
    try:
        with fleet.api._status.reader(fleet.a) as (reader, _):
            assert reader.read_only
            assert reader.sessions.list_row('same').source == 'telegram'
            assert tuple(reader.lineage.lineage('same')) == ('same',)
            assert 'same' in reader.coordination.list_active_turn_lease_ids()
            assert not reader.coordination.list_inflight_delegations()
            assert reader.coordination.get_delegation(delegation_id='absent') is None
        ctx = activated(fleet)
        assert not rows(fleet)['alpha']['turns']
        assert rows(fleet)['alpha']['coverage']['turns'] == 'partial'
        ctx.turn('same', 'verified')
        monkeypatch.setattr(fleet.api._status, '_STARTED_MS', time.time_ns() // 1_000_000 + 5_000)
        assert rows(fleet)['alpha']['turns'] == [{'sid': 'same', 'group': 'same', 'phase': 'working', 'ttl_ms': 60000}]
        store.release_session_turn_lease('same', holder)
        assert not rows(fleet)['alpha']['turns']
        assert rows(fleet)['alpha']['state'] == 'online_unobserved'
    finally:
        store.close()
