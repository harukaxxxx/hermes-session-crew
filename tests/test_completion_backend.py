"""Project only contiguous and properly classified completion evidence."""
import time

from hermes_fixture_store import FixtureStore
from persistence.conversation.sessions import NewSession, SessionLineageKind
from test_status_reader import activated, completions, fleet


def test_compression_lineage_checks_both_ends_and_redacts_unrelated_fork(fleet):
    writer = FixtureStore(fleet.a / 'state.db')
    try:
        sess = writer.persistence.sessions
        sess.set_title('root', 'Bot Chat')
        writer.end_session('root', 'compression')
        sess.create(NewSession('continuation', 'gui', parent_session_id='root'))
        sess.create(NewSession('actual-fork', 'gui', parent_session_id='root', lineage_kind=SessionLineageKind.BRANCH))
        sess.set_hidden('sibling', True)
    finally:
        writer.close()
    c = activated(fleet)
    for i, (start, end) in enumerate((('root', 'continuation'), ('root', 'actual-fork'), ('sibling', 'sibling'))):
        c.turn(start, f'fixture-{i}')
        c.end(end, f'fixture-{i}')
    a = completions(fleet)['profiles'][1]
    one, two, three = a['rows']
    assert (one['session_id'], one['group'], one['session_kind']) == ('continuation', 'root', 'bot_chat')
    assert two == {'seq': 2, 'excluded': True}
    assert (three['session_source'], three['session_kind']) == ('cron', 'hidden')


def test_unresolved_prefix_gaps_and_then_resumes(fleet, monkeypatch):
    now = [time.time_ns()]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])
    c = activated(fleet)
    for sid in ('same', 'missing', 'sibling'):
        c.turn(sid, sid)
        c.end(sid, sid)
    a = completions(fleet)['profiles'][1]
    assert (a['status'], a['pruned_through'], a['high_water']) == ('partial', 0, 1)
    now[0] += 121_000_000_000
    a = completions(fleet)['profiles'][1]
    assert (a['status'], a['pruned_through'], a['high_water']) == ('gap', 2, 3)
    assert [r['seq'] for r in a['rows']] == [3]
    store = FixtureStore(fleet.a / 'state.db')
    try:
        store.create_session('missing', 'gui')
    finally:
        store.close()
    c.turn('same', 'later')
    c.end('same', 'later')
    a = completions(fleet)['profiles'][1]
    assert (a['status'], a['pruned_through'], a['high_water']) == ('ok', 2, 4)
    assert [r['seq'] for r in a['rows']] == [3, 4]


def test_completion_snapshot_limit_exposes_only_contiguous_prefix(fleet):
    c = activated(fleet)
    for sid in ('same', 'sibling'):
        c.turn(sid, sid)
        c.end(sid, sid)
    a = fleet.api.collect_snapshot(fleet.root, limit=1)['profiles'][1]
    assert (a['status'], a['high_water'], [r['seq'] for r in a['rows']]) == ('partial', 1, [1])
