"""Background evidence needs a live matching process and pending delivery."""
import json
import time
from types import SimpleNamespace

import psutil
import pytest
from hermes_fixture_store import FixtureStore
from persistence.authority.coordination import OwnerStamp
from test_status_reader import fleet, rows


def _process_probe(monkeypatch, fleet, probe):
    def process(pid):
        assert pid == 123
        if probe == 'denied':
            raise psutil.AccessDenied(pid)
        if probe == 'dead':
            raise psutil.NoSuchProcess(pid)
        if probe == 'error':
            raise OSError('fixture denied')
        return SimpleNamespace(is_running=lambda: True,
                               status=lambda: psutil.STATUS_ZOMBIE if probe == 'zombie' else psutil.STATUS_RUNNING)
    monkeypatch.setattr(psutil, 'Process', process)
    stamp = {'mismatch': 9000, 'missing': None}.get(probe, 1234)
    monkeypatch.setattr(fleet.api._status.waiting, 'get_process_start_time', lambda pid: stamp)


@pytest.mark.parametrize('source', ['delegation', 'process'])
@pytest.mark.parametrize('probe', ['alive', 'dead', 'denied', 'zombie', 'error', 'missing', 'mismatch'])
def test_background_requires_live_matching_process_evidence(fleet, monkeypatch, source, probe):
    _process_probe(monkeypatch, fleet, probe)
    now = time.time()
    writer = FixtureStore(fleet.a / 'state.db')
    try:
        if source == 'delegation':
            coord = writer.persistence.coordination
            coord.record_delegation_dispatch(delegation_id='work', origin_session='origin', origin_ui_session_id='ui',
                parent_session_id='same', dispatched_at=now, owner=OwnerStamp(123, 1234), task={'private': 'payload'})
        else:
            (fleet.a / 'processes.json').write_text(json.dumps([{'session_id': 'process-id', 'parent_session_id': 'same', 'pid': 123,
                'pid_scope': 'host', 'notify_on_complete': True, 'started_at': now, 'host_start_time': 1234}]))
        a = rows(fleet)['alpha']
        live = probe == 'alive'
        assert a['coverage']['background'] == 'partial'
        assert a['background_parents'] == (['same'] if live else [])
        assert a['waiting_sources'] == ([source] if live else [])
        if source == 'delegation' and live:
            with fleet.api._status.reader(fleet.a) as (reader, _):
                active, = reader.coordination.list_inflight_delegations()
                stored = reader.coordination.get_delegation(delegation_id='work')
                assert active.parent_session_id == 'same' and stored.delivery_state == 'pending'
            coord.record_delegation_completion(delegation_id='work', state='completed', completed_at=now+1,
                event={}, result={}, delivery='delivered')
            assert not rows(fleet)['alpha']['background_parents']
    finally:
        writer.close()


@pytest.mark.parametrize('pid', [0, -1, True, False, '123', None])
def test_invalid_pid_never_probes(fleet, pid):
    assert not fleet.api._status.waiting._same_live_process(pid, 1234)


def test_checkpoint_never_credits_unnotified_or_subagent_parent(fleet, monkeypatch):
    _process_probe(monkeypatch, fleet, 'alive')
    common = {'session_id': 'process-id', 'pid': 123, 'notify_on_complete': True, 'pid_scope': 'host',
              'started_at': time.time(), 'host_start_time': 1234}
    checkpoint = fleet.a / 'processes.json'
    checkpoint.write_text(json.dumps([common | {'parent_session_id': 'child'},
        common | {'parent_session_id': 'same', 'notify_on_complete': False},
        common | {'parent_session_id': 'same', 'pid_scope': 'container'},
        common | {'parent_session_id': 'unknown'}]))
    assert not rows(fleet)['alpha']['background_parents']
