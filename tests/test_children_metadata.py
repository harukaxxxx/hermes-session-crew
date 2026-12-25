"""Native historical rows and ambiguous edge trees cannot create child counts."""
from test_status_reader import activated, fleet, rows


def test_child_metadata_needs_explicit_edge_in_the_same_home(fleet):
    a = activated(fleet)
    a.turn('child', 'old-child')
    assert rows(fleet)['alpha']['children'] == []
    fleet.home[0] = fleet.b
    b = activated(fleet)
    b('subagent_start', parent_session_id='foreign-sid', parent_turn_id='t',
      child_session_id='child', child_subagent_id='x')
    response = rows(fleet)
    assert not response['alpha']['children'] and not response['beta']['children']
    assert response['beta']['coverage']['children'] == 'partial'


def test_two_edges_for_same_child_are_ambiguous(fleet):
    c = activated(fleet)
    for sid in ('same', 'sibling'):
        c('subagent_start', parent_session_id=sid, parent_turn_id='t', child_session_id='child', child_subagent_id='x')
    alpha = rows(fleet)['alpha']
    assert alpha['children'] == [] and alpha['coverage']['children'] == 'partial'
