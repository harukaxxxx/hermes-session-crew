"""Fleet-wide idle cannot be inferred, and waiting is independent from working."""
import json
import time
from test_status_reader import activated, fleet, rows


def test_owner_waiting_and_foreground_precedence(fleet, monkeypatch):
    monkeypatch.setattr(fleet.api._status.waiting, '_same_live_process', lambda *_: True)
    (fleet.a / 'processes.json').write_text(json.dumps([{'session_id': 'process-id', 'parent_session_id': 'same', 'pid': 123,
        'pid_scope': 'host', 'notify_on_complete': True, 'started_at': time.time(), 'host_start_time': 100}]))
    result = rows(fleet)
    assert result['alpha']['state'] == 'waiting' and result['alpha']['background_parents'] == ['same']
    assert result['beta']['state'] == 'online_unobserved' and not result['beta']['background_parents']
    c = activated(fleet)
    c.turn('sibling', 'live')
    assert rows(fleet)['alpha']['state'] == 'working'
    assert rows(fleet)['alpha']['background_parents'] == ['same']


def test_gateway_state_cannot_supply_waiting_or_idle(fleet):
    (fleet.a / 'gateway_state.json').write_text('{"gateway_state":"waiting","active_agents":0}')
    a = rows(fleet)['alpha']
    assert a['state'] == 'online_unobserved' and not a['waiting'] and a['idle_since'] is None
