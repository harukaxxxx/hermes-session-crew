"""One /status row decides idle: turn leases settle journal facts whose stop never arrived."""
from contextlib import contextmanager
import time
from types import SimpleNamespace

import pytest
from hermes_fixture_store import FixtureStore, holder_namespace_token
from test_status_reader import activated, fleet, rows

MINUTE = 60_000
HOUR = 60 * MINUTE


@pytest.fixture
def host(fleet, monkeypatch):
    """A controllable clock plus the real lease writer for profile alpha."""
    now = [time.time_ns()]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])
    monkeypatch.setattr(time, 'time', lambda: now[0] / 1e9)
    alive = {123}
    monkeypatch.setattr('psutil.pid_exists', lambda pid: pid in alive)
    store = FixtureStore(fleet.a / 'state.db')
    holder = f'pid=123{holder_namespace_token()}:turn=fixture:platform=gui'

    def advance(ms):
        now[0] += ms * 1_000_000

    def lease(*sids):
        for sid in sids:
            store.release_session_turn_lease(sid, holder)
            assert store.try_acquire_session_turn_lease(sid, holder)

    def release(*sids):
        for sid in sids:
            store.release_session_turn_lease(sid, holder)

    yield SimpleNamespace(advance=advance, lease=lease, release=release, kill=alive.clear,
                          ms=lambda: now[0] // 1_000_000)
    store.close()


def alpha(fleet):
    return rows(fleet)['alpha']


def verdict(fleet):
    row = alpha(fleet)
    return row['authoritative'], row['state']


def spawn(c, parent='same', child='child', turn='parent'):
    c('subagent_start', parent_session_id=parent, parent_turn_id=turn, child_session_id=child,
      child_subagent_id=f'sa-{child}')


def background(fleet, monkeypatch, parents, coverage='partial'):
    monkeypatch.setattr(fleet.api._status.waiting, 'read_waiting',
                        lambda *args: (parents, ['delegation'] if parents else [], coverage))


def coordination_reads(fleet, monkeypatch, **reads):
    """Replace lease reads; ``None`` removes the method, like Hermes v1.0.4."""
    status = fleet.api._status
    original = status.reader

    class Coordination:
        def __init__(self, real):
            self.real = real

        def __getattr__(self, name):
            if name not in reads:
                return getattr(self.real, name)
            if reads[name] is None:
                raise AttributeError(name)
            return reads[name]

    @contextmanager
    def reader(home):
        with original(home) as (store, fingerprint):
            yield SimpleNamespace(sessions=store.sessions, lineage=store.lineage,
                                  coordination=Coordination(store.coordination)), fingerprint
    monkeypatch.setattr(status, 'reader', reader)


def test_trusted_quiet_profile_is_idle_since_its_last_end(fleet, host):
    c = activated(fleet)
    stored = alpha(fleet)['last_activity_ms']
    c.turn('same', 'work')
    assert verdict(fleet) == (True, 'working')
    host.advance(5000)
    c.end('same', 'work')
    ended = host.ms()
    host.advance(2 * HOUR)
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['last_activity_ms']) == (True, 'idle', ended)
    assert row['evidence_version'] == 3 and row['busy'] is None and row['idle_since'] is None
    host.advance(24 * HOUR)
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['last_activity_ms']) == (True, 'idle', stored)


def test_a_known_stopped_gateway_is_authoritative_but_offline(fleet, host, monkeypatch):
    activated(fleet)
    monkeypatch.setattr(fleet.api._status, '_gateway', lambda home: (False, 'ok'))
    assert verdict(fleet) == (True, 'offline')


@pytest.mark.parametrize('doubt', ['opt-out', 'gap', 'store', 'gateway', 'background'])
def test_missing_evidence_is_never_idle(fleet, host, monkeypatch, doubt):
    c = activated(fleet)
    c.turn('same', 'work')
    c.end('same', 'work')
    assert verdict(fleet) == (True, 'idle')
    if doubt == 'opt-out':
        activated(fleet, False)
    elif doubt == 'gap':
        c.end('same', 'work', completed=False, failed=True)
    elif doubt == 'store':
        def unreadable(*args, **kwargs):
            raise OSError('fixture')
        monkeypatch.setattr(fleet.api._status, 'open_persistence_reader', unreadable)
    elif doubt == 'gateway':
        monkeypatch.setattr(fleet.api._status, '_gateway', lambda home: (None, 'unavailable'))
    else:
        background(fleet, monkeypatch, [], 'unavailable')
    row = alpha(fleet)
    assert row['authoritative'] is False and row['state'] in ('online_unobserved', 'unknown')


def test_hour_long_turn_with_a_renewed_lease_keeps_working(fleet, host):
    c = activated(fleet)
    host.lease('same')
    c.turn('same', 'long')
    host.advance(HOUR)
    host.lease('same')
    row = alpha(fleet)
    assert (row['authoritative'], row['state']) == (True, 'working')
    assert [item['sid'] for item in row['turns']] == ['same'] and row['turns'][0]['ttl_ms'] >= MINUTE


def test_fresh_turn_keeps_its_longer_own_lifetime(fleet, host):
    c = activated(fleet)
    host.lease('same')
    c.turn('same', 'new')
    assert alpha(fleet)['turns'][0]['ttl_ms'] == 120_000
    host.advance(100_000)
    assert alpha(fleet)['turns'][0]['ttl_ms'] == MINUTE


@pytest.mark.parametrize('hook,token', [('on_session_prompt', 'prompt_id'), ('on_human_input_request', 'request_id')])
def test_unanswered_question_lives_as_long_as_its_lease(fleet, host, hook, token):
    c = activated(fleet)
    host.lease('same')
    c.turn('same', 'asks')
    host.advance(1000)
    c(hook, session_id='same', kind='clarify', **{token: 'question'})
    host.advance(3 * HOUR)
    host.lease('same')
    row = alpha(fleet)
    assert row['authoritative'] and [item['sid'] for item in row['hands']] == ['same']
    assert row['hands'][0]['ttl_ms'] >= MINUTE
    host.kill()  # The dead holder's row stays unexpired for up to 300 s.
    row = alpha(fleet)
    assert not row['authoritative'] and not row['hands'] and row['coverage']['prompts'] == 'partial'
    host.advance(301_000)
    row = alpha(fleet)
    assert not row['hands'] and (row['authoritative'], row['state']) == (True, 'idle')


def test_a_later_turns_lease_does_not_revive_an_old_question(fleet, host):
    c = activated(fleet)
    c.turn('same', 'asks')
    c('on_session_prompt', session_id='same', kind='clarify', prompt_id='lost-close')
    host.advance(1000)
    c.end('same', 'asks')
    host.advance(HOUR)
    host.lease('same')
    c.turn('same', 'later')
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['hands']) == (True, 'working', [])


def test_host_killed_mid_turn_becomes_idle_after_the_lease_lifetime(fleet, host):
    c = activated(fleet)
    host.lease('same')
    c.turn('same', 'killed')
    host.advance(1000)
    host.kill()
    host.advance(150_000)
    assert verdict(fleet) == (False, 'online_unobserved')
    host.advance(148_000)
    assert verdict(fleet) == (False, 'online_unobserved')
    host.advance(2000)
    assert verdict(fleet) == (True, 'idle')


def test_a_known_missing_lease_settles_nothing_before_300_seconds(fleet, host):
    c = activated(fleet)
    c.turn('same', 'never-leased')
    c('on_session_prompt', session_id='same', kind='clarify', prompt_id='open')
    spawn(c, 'sibling')
    host.advance(300_000)
    row = alpha(fleet)
    assert not row['authoritative']
    assert {row['coverage'][kind] for kind in ('turns', 'prompts', 'children')} == {'partial'}
    host.advance(1)
    assert verdict(fleet) == (True, 'idle')


@pytest.mark.parametrize('read', ['missing', 'raising', 'unlisted'])
def test_unknown_lease_read_never_settles_open_work(fleet, host, monkeypatch, read):
    c = activated(fleet)
    c.turn('same', 'killed')
    c('on_session_prompt', session_id='same', kind='clarify', prompt_id='open')
    spawn(c)
    host.advance(HOUR)
    assert verdict(fleet) == (True, 'idle')

    def raising(*, now):
        raise OSError('fixture')
    coordination_reads(fleet, monkeypatch, list_unexpired_turn_lease_holders={
        'missing': None, 'raising': raising, 'unlisted': lambda *, now: ('pid=123',)}[read])
    row = alpha(fleet)
    assert not row['authoritative'] and row['state'] == 'online_unobserved'
    assert {row['coverage'][kind] for kind in ('turns', 'prompts', 'children')} == {'partial'}


def test_absent_lease_table_proves_absence(fleet, host, monkeypatch):
    activated(fleet).turn('same', 'killed')
    coordination_reads(fleet, monkeypatch, list_unexpired_turn_lease_holders=lambda *, now: None)
    host.advance(HOUR)
    assert verdict(fleet) == (True, 'idle')


def test_open_work_of_a_session_missing_from_the_store_stays_partial(fleet, host):
    activated(fleet).turn('never-stored', 'killed')
    host.advance(HOUR)
    assert verdict(fleet) == (False, 'online_unobserved')


@pytest.mark.parametrize('restart', ['mid-turn', 'between-turns'])
def test_turn_left_open_by_a_restarted_host_is_over(fleet, host, restart):
    activated(fleet).turn('same', 'one')
    host.advance(1000)
    c = activated(fleet)  # Each registration has its own epoch.
    if restart == 'mid-turn':
        c.end('same', 'one')
    else:
        c.turn('same', 'two')
        host.advance(1000)
        c.end('same', 'two')
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['last_activity_ms']) == (True, 'idle', host.ms())


@pytest.mark.parametrize('parent_waits', [True, False])
@pytest.mark.parametrize('ending', ['finished', 'stop-lost', 'killed'])
def test_hour_long_subagent_is_listed_until_it_ends(fleet, host, parent_waits, ending):
    c = activated(fleet)
    host.lease('same', 'child')
    c.turn('same', 'parent')
    spawn(c)
    host.advance(1000)
    c.turn('child', 'work')
    if not parent_waits:
        c.end('same', 'parent')
        host.release('same')
    host.advance(HOUR)
    host.lease('child', *(['same'] if parent_waits else []))
    row = alpha(fleet)
    assert row['authoritative'] and row['coverage']['turns'] == row['coverage']['children'] == 'ok'
    assert row['state'] == ('working' if parent_waits else 'online_unobserved')
    child, = row['children']
    assert (child['parent_sid'], child['child_sid'], child['phase']) == ('same', 'child', 'working')
    assert child['ttl_ms'] >= MINUTE
    if ending == 'killed':
        host.kill()
        assert verdict(fleet) == (False, 'online_unobserved')
        host.advance(301_000)
    else:
        c.end('child', 'work')
        if ending == 'finished':
            c('subagent_stop', parent_session_id='same', parent_turn_id='parent', child_session_id='child')
        if parent_waits:
            c.end('same', 'parent')
        host.release('same', 'child')
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['children']) == (True, 'idle', [])


def test_nested_subagents_use_lease_backed_lifetimes(fleet, host):
    c = activated(fleet)
    spawn(c)
    c.turn('child', 'work')
    spawn(c, 'child', 'nested', 'work')
    c.turn('nested', 'deep')
    host.advance(HOUR)
    host.lease('child', 'nested')
    row = alpha(fleet)
    assert row['authoritative'] and row['state'] == 'online_unobserved'
    assert {(item['child_sid'], item['phase'], item['ttl_ms']) for item in row['children']} == {
        ('child', 'working', MINUTE), ('nested', 'working', MINUTE)}


def test_running_child_without_an_edge_is_not_idle(fleet, host):
    c = activated(fleet)
    host.lease('child')
    c.turn('child', 'orphan')
    row = alpha(fleet)
    assert row['coverage']['turns'] == 'ok' and row['coverage']['children'] == 'partial'
    assert (row['authoritative'], row['state']) == (False, 'online_unobserved')


@pytest.mark.parametrize('resumed', [False, True])
def test_queued_child_is_uncertain_until_its_parent_cannot_start_it(fleet, host, monkeypatch, resumed):
    c = activated(fleet)
    if resumed:  # A turn from an earlier run says nothing about the queued one.
        spawn(c, turn='earlier')
        c.turn('child', 'earlier')
        c.end('child', 'earlier')
        c('subagent_stop', parent_session_id='same', parent_turn_id='earlier', child_session_id='child')
        host.advance(1000)
    host.lease('same')
    c.turn('same', 'parent')
    spawn(c)
    assert alpha(fleet)['children'][0]['phase'] == 'starting'
    host.advance(400_000)
    host.lease('same')
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['coverage']['children']) == (False, 'working', 'partial')
    c.end('same', 'parent')
    host.release('same')
    background(fleet, monkeypatch, ['same'])
    assert verdict(fleet) == (False, 'waiting')
    background(fleet, monkeypatch, [], 'unavailable')
    assert alpha(fleet)['coverage']['children'] == 'partial'
    background(fleet, monkeypatch, [])
    assert verdict(fleet) == (True, 'idle')


def test_lease_may_linger_only_briefly_after_the_turn(fleet, host):
    c = activated(fleet)
    host.lease('same')
    c.turn('same', 'work')
    host.advance(1000)
    c.end('same', 'work')
    assert verdict(fleet) == (True, 'idle')
    host.advance(10_000)
    assert verdict(fleet) == (True, 'idle')
    host.advance(1)
    row = alpha(fleet)
    assert (row['authoritative'], row['state'], row['coverage']['turns']) == (False, 'online_unobserved', 'partial')
