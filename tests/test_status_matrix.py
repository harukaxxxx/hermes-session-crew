"""Gateway availability and observed status are independent."""
from types import SimpleNamespace
import pytest
from test_status_reader import fleet, rows


@pytest.mark.parametrize('running,source,error,state', [
    (False, 'none', False, 'offline'), (True, 'multiplexer', False, 'online_unobserved'),
    (True, 'pid', False, 'online_unobserved'), (False, 'none', True, 'unknown'),
    (False, 'malformed', False, 'unknown'),
])
def test_liveness_matrix(fleet, monkeypatch, running, source, error, state):
    monkeypatch.setattr(fleet.api._status, 'resolve_gateway_liveness',
                        lambda **opts: SimpleNamespace(running=running, source=source, probe_error=error))
    for home in (fleet.root, fleet.a, fleet.b):
        (home / 'gateway.pid').touch()
    assert {row['state'] for row in rows(fleet).values()} == {state}
    assert all(r['idle_since'] is None for r in rows(fleet).values())
