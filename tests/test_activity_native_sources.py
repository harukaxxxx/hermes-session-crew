"""Admission state alone does not mint v3 turn or completion evidence."""
from hermes_fixture_store import FixtureStore
from test_status_reader import activated, completions, fleet, rows


def test_native_admission_claim_and_settle_are_not_observer_notifications(fleet):
    activated(fleet)
    writer = FixtureStore(fleet.a / 'state.db')
    try:
        admission = writer.start_admission('same', 'fixture private payload')
        assert rows(fleet)['alpha']['turns'] == []
        assert writer.complete_admission(admission)
        alpha = completions(fleet)['profiles'][1]
        assert (alpha['status'], alpha['high_water'], alpha['rows']) == ('ok', 0, [])
    finally:
        writer.close()
