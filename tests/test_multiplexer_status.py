"""Use the public liveness resolver for mux context, never host-wide counts."""
from types import SimpleNamespace
import pytest
from test_status_reader import activated, fleet, rows


@pytest.mark.parametrize('probe_error, expected', [(False, 'offline'), (True, 'unknown')])
def test_no_gateway_does_not_erase_an_independent_hook(fleet, monkeypatch, probe_error, expected):
    monkeypatch.setattr(fleet.api._status, 'resolve_gateway_liveness',
                        lambda **kw: SimpleNamespace(running=False, source='none', probe_error=probe_error))
    assert rows(fleet)['alpha']['state'] == 'unknown'  # No local probe target.
    (fleet.a / 'gateway.pid').touch()
    assert rows(fleet)['alpha']['state'] == expected
    c = activated(fleet)
    c.turn('same', 'finite')
    alpha = rows(fleet)['alpha']
    assert alpha['state'] == 'working' and alpha['online'] is probe_error


def test_shared_gateway_without_standalone_pid_is_online_unobserved(fleet, monkeypatch):
    def liveness(*, profile_dir, pid_probe):
        assert profile_dir in (fleet.root, fleet.a, fleet.b)
        assert pid_probe(profile_dir / 'gateway.pid') is None
        return SimpleNamespace(running=True, source='multiplexer', probe_error=False)
    def pid(path, *, cleanup_stale):
        assert not cleanup_stale
        return None
    monkeypatch.setattr(fleet.api._status, 'resolve_gateway_liveness', liveness)
    monkeypatch.setattr(fleet.api._status, 'get_running_pid_cached', pid)
    for raw in ('{"active_agents": 0}', '{"active_agents": 8}', 'malformed'):
        (fleet.a / 'gateway_state.json').write_text(raw)
        a = rows(fleet)['alpha']
        assert a['state'] == 'online_unobserved' and a['idle_since'] is None and a['coverage']['gateway'] == 'ok'
