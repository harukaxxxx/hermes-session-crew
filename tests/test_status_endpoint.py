"""Read endpoints remain bodyless and do not create journals for unobserved profiles."""
from test_status_reader import fleet, rows


def test_status_endpoint_runs_collector_without_office(fleet):
    assert [r['profile'] for r in rows(fleet).values()] == ['default', 'alpha', 'beta']
    assert all(not (home / 'plugin-data').exists() for home in (fleet.root, fleet.a, fleet.b))
    assert fleet.client.post('/status', json={'profile': 'alpha'}).status_code == 405
    assert fleet.client.post('/completion-snapshot', json={'profile': 'alpha'}).status_code == 405
