"""The dashboard sibling loader supplies endpoints without Office 3D."""
from test_status_reader import fleet, rows


def test_own_status_route_is_registered(fleet):
    assert set(rows(fleet)) == {'default', 'alpha', 'beta'}
    assert all(r['coverage']['gateway'] == 'ok' and r['evidence_version'] == 3 for r in rows(fleet).values())


def test_malformed_state_checkpoint_is_not_a_wait(fleet):
    (fleet.a / 'processes.json').write_text('[ invalid')
    assert not rows(fleet)['alpha']['background_parents']
