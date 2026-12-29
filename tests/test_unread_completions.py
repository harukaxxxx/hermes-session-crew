"""The journal, shared completion ledger and acknowledgement router on isolated homes."""
from concurrent.futures import ThreadPoolExecutor
import sqlite3
import sys
import os
import time

from fastapi.testclient import TestClient
import pytest

from test_status_reader import activated, completions, fleet


def entry(data, profile='alpha'):
    return next(e for e in data['unread_ledger']['entries'] if e['profile'] == profile)


def finish(context, turn, sid='same'):
    context.turn(sid, turn)
    context.end(sid, turn)


def request(e, events=None):
    return dict(profile=e['profile'], dataset=e['dataset'], gap=e['gap'],
                events=[dict(seq=u['seq'], hash=u['hash']) for u in (e['unread'] if events is None else events)])


def db_path(fleet):
    return fleet.root / 'plugin-data/sessioncrew/unread-completions-v1.sqlite3'


def test_two_clients_and_concurrent_exact_ack(fleet, monkeypatch):
    from hermes_cli import plugin_events
    notices, timers = [], []

    class Timer:
        def __init__(self, delay, callback):
            assert delay == .25
            timers.append(callback)

        def start(self):
            pass

    slot = f'_sessioncrew_status_push_{os.getpid()}'
    monkeypatch.setitem(sys.modules, slot, None)
    monkeypatch.delitem(sys.modules, slot)
    monkeypatch.setattr(fleet.api._push_module.threading, 'Timer', Timer)
    monkeypatch.setattr(plugin_events, 'broadcast_plugin_event', lambda *args: notices.append(args))
    c = activated(fleet)
    finish(c, 'historical')
    a = fleet.client
    with TestClient(a.app) as b:
        initial = entry(completions(fleet))
        assert (initial['cursor'], initial['unread']) == (1, [])
        finish(c, 'unread-a')
        finish(c, 'unread-b', 'sibling')
        before = completions(fleet)
        seen = entry(before)
        assert [e['seq'] for e in seen['unread']] == [2, 3]
        mtime = db_path(fleet).stat().st_mtime_ns
        assert b.get('/completion-snapshot').json() == before
        assert db_path(fleet).stat().st_mtime_ns == mtime, 'an identical GET must not rewrite the database'
        assert notices == [], 'GET never broadcasts'
        assert db_path(fleet).stat().st_mode & 0o777 == 0o600
        assert not (db_path(fleet).parent / 'session-marks-v1.sqlite3').exists()
        finish(c, 'after-click')
        first, second = [request(seen, [e]) for e in seen['unread']]
        wrong_hash = {**first, 'events': [{'seq': 2, 'hash': 'not-the-turn'}]}
        assert a.post('/completion-read', json=wrong_hash).json()['removed'] == 0
        with ThreadPoolExecutor(max_workers=6) as pool:
            jobs = [pool.submit((a if i % 2 else b).post, '/completion-read', json=body)
                    for i, body in enumerate((first, second, first, second, first))]
            get = pool.submit(b.get, '/completion-snapshot')
            replies = [job.result() for job in jobs]
            assert get.result().status_code == 200
        assert all(reply.status_code == 200 for reply in replies)
        assert sorted(reply.json()['removed'] for reply in replies) == [0, 0, 0, 1, 1]
        assert len(timers) == 1, 'changed POSTs coalesce; no-op POSTs and GETs never schedule'
        timers.pop()()
        assert notices == [('sessioncrew', 'status.changed', {})]
        after = entry(b.get('/completion-snapshot').json())
        assert [e['seq'] for e in after['unread']] == [4]
        cleared = a.post('/completion-read', json=request(after)).json()
        assert cleared['removed'] == 1 and cleared['entry']['cleared_at_ms'] > 0
        assert entry(b.get('/completion-snapshot').json())['cleared_at_ms'] == cleared['entry']['cleared_at_ms']
        assert entry(completions(fleet))['unread'] == []


def test_survives_actual_journal_prune(fleet, monkeypatch):
    now = [time.time_ns()]
    monkeypatch.setattr(time, 'time_ns', lambda: now[0])
    c = activated(fleet)
    assert entry(completions(fleet))['cursor'] == 0
    finish(c, 'persisted')
    one = entry(completions(fleet))['unread'][0]
    now[0] += (fleet.api._status.journal.DAY_MS + 1000) * 1_000_000
    c.turn('same', 'prune-on-write')
    journal = fleet.a / 'plugin-data/sessioncrew/status-v1.sqlite3'
    with sqlite3.connect(journal) as db:
        assert db.execute('SELECT count(*) FROM ends').fetchone()[0] == 0
    after = completions(fleet)
    assert next(row for row in after['profiles'] if row['profile'] == 'alpha')['rows'] == []
    assert entry(after)['unread'] == [one]


def event(seq, **fields):
    return dict(seq=seq, turn_hash=f'h{seq}', session_id='one', group='root',
                session_source='gui', session_kind='normal', outcome='completed') | fields


def sample(*rows, low=0, phase='ok', dataset='a', gap=0):
    return dict(profile='alpha', status=phase, dataset_id=dataset, gap_epoch=gap,
                pruned_through=low, high_water=low + len(rows), rows=list(rows))


@pytest.fixture
def samples(fleet, monkeypatch):
    current = [sample()]
    monkeypatch.setattr(fleet.api._status, 'completion_row',
                        lambda name, *_: current[0] if name == 'alpha' else dict(profile=name, status='unavailable',
                            dataset_id=None, gap_epoch=0, pruned_through=0, high_water=0, rows=[]))
    monkeypatch.setattr(fleet.api, '_notify_completion_read', lambda: None)
    return current


def test_partial_gap_unavailable_and_hash_mismatch(fleet, samples):
    assert entry(completions(fleet))['unread'] == []
    samples[0] = sample(event(1), phase='partial')
    prior = entry(completions(fleet))
    assert prior['status'] == 'partial' and [e['seq'] for e in prior['unread']] == [1]
    samples[0] = sample(phase='partial')
    assert entry(completions(fleet)) == prior
    samples[0] = sample(phase='unavailable')
    assert entry(completions(fleet)) == prior
    samples[0] = sample(event(1, turn_hash='conflict'))
    mismatch = entry(completions(fleet))
    assert mismatch['rebuilt_at_ms'] and mismatch['unread'] == [] and mismatch['cursor'] == 1
    samples[0] = sample(event(3), low=2, phase='gap', gap=1)
    gap = entry(completions(fleet))
    assert (gap['gapFloor'], gap['gap'], gap['cursor'], gap['unread']) == (2, 1, 3, [])
    samples[0] = sample(event(3), event(4), low=2, phase='gap', gap=1)
    assert [e['seq'] for e in entry(completions(fleet))['unread']] == [4]
    samples[0] = sample(event(3), low=2, phase='gap', gap=1)
    assert entry(completions(fleet))['cursor'] == 4
    samples[0] = sample(event(2), low=1, gap=0)
    assert entry(completions(fleet))['gap'] == 1
    samples[0] = sample(low=2, gap=1)
    assert entry(completions(fleet))['cursor'] == 4, 'even an ok rewind may not regress a cursor'


def test_dataset_rebuild_rejects_old_post_even_before_get(fleet, samples):
    completions(fleet)
    samples[0] = sample(event(1))
    old = request(entry(completions(fleet)))
    samples[0] = sample(event(1), dataset='replacement')
    assert fleet.client.post('/completion-read', json=old).json()['status'] == 'stale'
    new = entry(completions(fleet))
    assert (new['dataset'], new['unread'], new['cursor']) == ('replacement', [], 1)
    samples[0] = sample(event(1), event(2), dataset='replacement')
    assert len(entry(completions(fleet))['unread']) == 1
    assert fleet.client.post('/completion-read', json=old).json()['removed'] == 0
    assert len(entry(completions(fleet))['unread']) == 1


def test_rebuilt_notice_ends_by_itself(fleet):
    unread = fleet.api._unread
    hour = unread.REBUILT_NOTICE_MS
    gap = sample(low=2, phase='gap', gap=1)
    first, _ = unread.merge(None, gap, 1)
    assert first['rebuilt_at_ms'] is None, 'a first baseline is not a loss'
    healthy, _ = unread.merge(None, sample(event(1)), 1)
    lost, _ = unread.merge(healthy, gap, 10)
    assert lost['rebuilt_at_ms'] == 10
    # The same lasting gap is read again on every poll.
    again, _ = unread.merge(lost, gap, 10 + hour)
    assert again == lost
    ended, _ = unread.merge(again, gap, 11 + hour)
    assert ended['rebuilt_at_ms'] is None
    assert unread.merge(ended, gap, 12 + hour)[0] == ended


def test_filter_and_removed_profile_cleanup(fleet, samples):
    completions(fleet)
    samples[0] = sample(dict(seq=1, excluded=True), event(2, session_kind='excluded'), event(3, session_kind='hidden'),
                        event(4, session_source='oneshot'), event(5, session_source='bot_room'), event(6, session_kind='bot_chat'))
    assert [e['seq'] for e in entry(completions(fleet))['unread']] == [6]
    fleet.home[0] = fleet.root
    fleet.a.rename(fleet.root / 'removed-alpha')
    assert not completions(fleet)['unread_ledger']['entries']
    with sqlite3.connect(db_path(fleet)) as db:
        assert db.execute('SELECT count(*) FROM profiles').fetchone()[0] == 0


def test_corruption_keeps_completion_events_and_no_fallback_write(fleet, samples):
    completions(fleet)
    samples[0] = sample(event(1))
    valid = request(entry(completions(fleet)))
    db_path(fleet).write_bytes(b'not a database')
    result = completions(fleet)
    assert result['version'] == 3 and result['profiles'][1]['rows'] == [event(1)]
    assert result['unread_ledger'] == {'version': 1, 'status': 'unavailable'}
    assert fleet.client.post('/completion-read', json=valid).status_code == 503
    assert db_path(fleet).read_bytes() == b'not a database'


@pytest.mark.parametrize(('field', 'limit'), [('MAX_EVENTS', 1), ('MAX_CHARS', 320)])
def test_capacity_keeps_prior_cursor_and_can_retry(fleet, samples, monkeypatch, field, limit):
    monkeypatch.setattr(fleet.api._unread, field, limit)
    completions(fleet)
    samples[0] = sample(event(1))
    first = entry(completions(fleet))
    assert len(first['unread']) == 1
    samples[0] = sample(event(1), event(2))
    blocked = completions(fleet)['unread_ledger']
    assert blocked['capacity'] and blocked['entries'] == [first | {'status': 'capacity'}]
    assert fleet.client.post('/completion-read', json=request(first)).json()['status'] == 'ok'
    assert [e['seq'] for e in entry(completions(fleet))['unread']] == [2]


def test_ack_validation_and_scope(fleet, samples):
    completions(fleet)
    samples[0] = sample(event(1))
    body = request(entry(completions(fleet)))
    for invalid in ({'gap': True}, {'profile': '../alpha'}, {'events': []}, {'events': body['events'] * 5001},
                    {'events': [{'seq': 1, 'hash': ' whitespace'}]}, {'events': [{'seq': 0, 'hash': 'h1'}]}):
        assert fleet.client.post('/completion-read', json=body | invalid).status_code == 422
    assert fleet.client.post('/completion-read', json=body | {'profile': 'missing'}).status_code == 404
    fleet.home[0] = fleet.root.parent
    assert fleet.client.post('/completion-read', json=body).status_code == 403
