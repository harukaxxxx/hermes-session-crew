"""Lease evidence never stands in for an owner hook."""
from hermes_fixture_store import FixtureStore, holder_namespace_token
from test_status_reader import activated, fleet, rows


def test_owner_lease_and_release_cannot_borrow_another_homes_turn(fleet, monkeypatch):
    monkeypatch.setattr('psutil.pid_exists', lambda pid: True)
    writer = FixtureStore(fleet.b / 'state.db')
    holder = f'pid=123{holder_namespace_token()}:turn=fixture:platform=gui'
    try:
        assert writer.try_acquire_session_turn_lease('same', holder)
        ctx = activated(fleet)
        ctx.turn('same', 'alpha-turn')
        assert {p: len(r['turns']) for p, r in rows(fleet).items()} == {'default': 0, 'alpha': 1, 'beta': 0}
        writer.release_session_turn_lease('same', holder)
        assert rows(fleet)['beta']['state'] == 'online_unobserved'
    finally:
        writer.close()
