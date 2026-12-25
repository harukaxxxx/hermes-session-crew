"""Hermes stamps subagent_stop with the parent's turn at finish time, not at dispatch."""
import time

import pytest
from test_status_reader import activated, fleet, rows


@pytest.fixture
def advance(monkeypatch):
    now = [time.time_ns()]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])

    def step(ms=1):
        now[0] += ms * 1_000_000
    return step


def start(c, turn, parent='same'):
    c('subagent_start', parent_session_id=parent, parent_turn_id=turn, child_session_id='child', child_subagent_id='sa')


def stop(c, turn, parent='same'):
    c('subagent_stop', parent_session_id=parent, parent_turn_id=turn, child_session_id='child')


def parent_turn(c, turn, advance):
    c.turn('same', turn)
    advance()
    c.end('same', turn)
    advance()


def children(fleet):
    row = rows(fleet)['alpha']
    return row['coverage']['children'], len(row['children'])


def test_stop_in_the_dispatching_turn_finishes_the_child(fleet, advance):
    c = activated(fleet)
    start(c, 't1')
    parent_turn(c, 't1', advance)
    stop(c, 't1')
    advance(600_000)
    assert children(fleet) == ('ok', 0)


def test_stop_in_a_later_parent_turn_finishes_the_child(fleet, advance):
    c = activated(fleet)
    start(c, 't1')
    parent_turn(c, 't1', advance)
    parent_turn(c, 't2', advance)
    stop(c, 't2')
    assert children(fleet) == ('ok', 0)
    advance(600_000)
    assert children(fleet) == ('ok', 0)


def test_continued_child_runs_again_after_a_late_stop(fleet, advance):
    c = activated(fleet)
    start(c, 't1')
    parent_turn(c, 't2', advance)
    stop(c, 't2')
    advance()
    start(c, 't3')
    advance()
    assert children(fleet) == ('ok', 1)
    parent_turn(c, 't4', advance)
    stop(c, 't4')
    assert children(fleet) == ('ok', 0)


def test_child_without_a_stop_is_over_once_no_lease_can_back_it(fleet, advance):
    c = activated(fleet)
    start(c, 't1')
    parent_turn(c, 't1', advance)
    parent_turn(c, 't2', advance)
    assert children(fleet) == ('ok', 1)
    advance(600_000)
    assert children(fleet) == ('ok', 0)


def test_stop_from_another_parent_or_process_does_not_finish_the_child(fleet, advance):
    c = activated(fleet)
    start(c, 't1')
    advance()
    stop(c, 't2', parent='sibling')
    stop(activated(fleet), 't2')  # Each registration has its own epoch, like a restarted host.
    assert children(fleet) == ('ok', 1)
    advance(600_000)
    assert children(fleet) == ('ok', 0)  # Settled by the missing lease, not by the foreign stops.
