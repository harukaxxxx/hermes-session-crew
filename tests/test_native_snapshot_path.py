"""A v1.0.4 native persisted row plus a real observer event reaches the HTTP snapshot."""
from test_status_reader import activated, completions, fleet


def test_native_writer_to_root_http_snapshot(fleet):
    c = activated(fleet)
    c.turn('same', 'first')
    c.end('same', 'first')
    alpha = completions(fleet)['profiles'][1]
    fleet.home[0] = fleet.root
    assert completions(fleet)['profiles'][1] == alpha
    assert [(r['seq'], r['session_source']) for r in alpha['rows']] == [(1, 'telegram')]
