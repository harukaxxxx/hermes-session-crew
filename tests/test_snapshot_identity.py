"""Scope identity is stable across focused homes but changes on storage replacement."""
from test_status_reader import activated, completions, fixture_store, fleet, rows


def test_source_epoch_and_database_identity_are_stable_and_replace_fenced(fleet):
    activated(fleet)
    a = rows(fleet)['alpha']
    fleet.home[0] = fleet.b
    b = completions(fleet)
    assert (b['source_id'], b['server_epoch'], b['profiles'][1]['dataset_id']) == (a['source_id'], a['server_epoch'], a['dataset_id'])
    (fleet.a / 'state.db').rename(fleet.a / 'old.db')
    fixture_store(fleet.a, ('same', 'telegram'))
    assert completions(fleet)['profiles'][1]['status'] == 'unavailable'
    fleet.home[0] = fleet.a
    activated(fleet)
    replaced = completions(fleet)['profiles'][1]
    assert replaced['dataset_id'] != a['dataset_id'] and replaced['high_water'] == 0
