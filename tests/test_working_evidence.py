"""An old stored session or terminal event is never a live-state clock."""
from test_status_reader import activated, fleet, rows


def test_recent_native_rows_are_not_running(fleet):
    assert not rows(fleet)['alpha']['turns']
    assert rows(fleet)['alpha']['state'] == 'online_unobserved'


def test_completion_ends_exact_turn_and_does_not_create_idle(fleet):
    c = activated(fleet)
    c.turn('same', 'one')
    c.turn('same', 'two')
    c.end('same', 'one')
    assert rows(fleet)['alpha']['state'] == 'working'
    c.end('same', 'two')
    assert rows(fleet)['alpha']['state'] == 'online_unobserved'
    assert rows(fleet)['alpha']['idle_since'] is None
