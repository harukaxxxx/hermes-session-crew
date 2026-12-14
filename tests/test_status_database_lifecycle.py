"""Read routes neither create native databases nor repair replaced journals."""
import pytest
from test_status_reader import activated, completions, fixture_store, fleet, rows


@pytest.mark.parametrize('name', ['custom?home', 'custom#home', 'custom%3Fhome', '空 間?#%home'])
def test_literal_path_is_supported_by_journal_and_native_reader(tmp_path, name):
    from test_status_reader import load
    home = tmp_path / name
    fixture_store(home, ('session', 'gui'))
    core = load('dashboard/plugin_api.py')._status
    with core.reader(home) as (reader, _):
        assert reader.sessions.list_row('session').session_id == 'session'
    assert not (home / 'plugin-data').exists()
    assert core.journal.read_snapshot(home, 1) is None
    assert not (home / 'plugin-data').exists()


@pytest.mark.parametrize('replacement', ['rename', 'remove', 'corrupt', 'symlink', 'hardlink'])
def test_native_store_removal_or_replacement_fails_closed(fleet, replacement):
    c = activated(fleet)
    c.turn('same', 'live')
    path = fleet.a / 'state.db'
    former = path.with_name('former.db')
    if replacement == 'remove':
        path.unlink()
    else:
        path.rename(former)
        if replacement == 'corrupt':
            path.write_bytes(b'corrupt')
        elif replacement == 'symlink':
            path.symlink_to(former)
        elif replacement == 'hardlink':
            import os
            os.link(former, path)
    assert rows(fleet)['alpha']['dataset_id'] is None
    assert not rows(fleet)['alpha']['turns']
    assert completions(fleet)['profiles'][1]['status'] == 'unavailable'
