"""Concurrent writers, bounded recovery and file safety for the plugin-owned journal."""
from contextlib import closing
from multiprocessing import get_context
import os
from pathlib import Path
import sqlite3
import time

import pytest
from test_status_reader import load


def _journal():
    return load('dashboard/plugin_api.py')._status.journal


def _writer(home, label, ready, go, payload):
    j = _journal()
    ready.put(label)
    if not go.wait(10):
        return
    now = time.time_ns() // 1_000_000
    outcomes = [j.record(home, j.Event('turn', label, ('id',), 'same', True), now),
                j.record(home, j.Event('turn', label, ('id',), 'same', False, 'completed'), now + 1)]
    payload.put((label, outcomes))


def _crash_writer(home, pipe):
    j = _journal()
    with j._database(home, write=True) as db:
        db.execute('UPDATE meta SET high_water=42')
        pipe.send('before commit')
        os._exit(13)


@pytest.fixture
def fixture(tmp_path):
    home = tmp_path.resolve()
    (home / 'state.db').touch()
    j = _journal()
    now = time.time_ns() // 1_000_000
    assert j.record(home, None, now)
    return home, j, now


def _done(j, home, now, turn, epoch='writer', sid='same'):
    assert j.record(home, j.Event('turn', epoch, (turn,), sid, True), now)
    assert j.record(home, j.Event('turn', epoch, (turn,), sid, False, 'completed'), now + 1)


def test_multiprocess_writers_and_readers_are_coherent(fixture):
    home, j, now = fixture
    ctx = get_context('spawn')
    ready, out, go = ctx.Queue(), ctx.Queue(), ctx.Event()
    workers = [ctx.Process(target=_writer, args=(home, f'writer-{i}', ready, go, out)) for i in range(3)]
    for p in workers:
        p.start()
    try:
        for _ in workers:
            ready.get(timeout=10)
        go.set()
        for _ in range(12):
            snap = j.read_snapshot(home, now + 10000)
            if snap:
                assert [r['seq'] for r in snap.ends] == list(range(1, snap.meta['high_water'] + 1))
            time.sleep(.005)
        outcomes = [out.get(timeout=10) for _ in workers]
        assert any(all(outcome) for _, outcome in outcomes)
        snap = j.read_snapshot(home, now + 10000)
        assert snap.meta['high_water'] == sum(all(pair) for _, pair in outcomes)
    finally:
        go.set()
        for p in workers:
            p.join(timeout=10)
        assert [p.exitcode for p in workers] == [0, 0, 0]


def test_writer_death_before_commit_does_not_append_and_recovers(fixture):
    home, j, now = fixture
    ctx = get_context('spawn')
    reader, writer = ctx.Pipe(duplex=False)
    process = ctx.Process(target=_crash_writer, args=(home, writer))
    process.start()
    assert reader.poll(10) and reader.recv() == 'before commit'
    process.join(10)
    assert process.exitcode == 13
    _done(j, home, now, 'after-crash')
    assert [row['seq'] for row in j.read_snapshot(home, now + 2).ends] == [1]


def test_busy_timeout_drop_then_gap_and_duplicate_terminal(fixture):
    home, j, now = fixture
    path = home / 'plugin-data/sessioncrew/status-v1.sqlite3'
    with closing(sqlite3.connect(path)) as lock:
        lock.execute('BEGIN EXCLUSIVE')
        before = time.monotonic()
        assert not j.record(home, j.Event('turn', 'writer', ('lost',), 'same', True), now)
        assert time.monotonic() - before < .5
        assert j.read_snapshot(home, now) is None
    _done(j, home, now + 2, 'present')
    same = j.Event('turn', 'writer', ('present',), 'same', False, 'completed')
    assert j.record(home, same, now + 4)
    snapshot = j.read_snapshot(home, now + 4)
    assert snapshot.meta['gap_epoch'] == 1 and snapshot.meta['high_water'] == 1
    assert j.record(home, same._replace(terminal='failed'), now + 5)
    snapshot = j.read_snapshot(home, now + 5)
    assert snapshot.meta['gap_epoch'] == 2 and snapshot.ends[0]['outcome'] == 'excluded'


def test_writer_restart_timeout_retention_and_native_identity(fixture, monkeypatch):
    home, j, now = fixture
    start = j.Event('turn', 'old', ('long',), 'same', True)
    assert j.record(home, start, now)
    assert j.record(home, start._replace(epoch='new', opening=False, terminal='completed'), now + j.TURN_MS + 1)
    assert j.read_snapshot(home, now + j.TURN_MS + 1).meta['high_water'] == 0
    assert j.record(home, start._replace(opening=False, terminal='completed'), now + j.TURN_MS + 2)
    terminal = now + j.TURN_MS + 2
    cutoff = terminal + j.DAY_MS
    assert len(j.read_snapshot(home, cutoff - 1).ends) == 1
    assert not j.read_snapshot(home, cutoff).ends
    assert not j.read_snapshot(home, cutoff + 1).ends
    monkeypatch.setattr(j, 'MAX_ENDS', 2)
    for i in range(4):
        _done(j, home, now + j.TURN_MS + 5 + i * 2, f'c-{i}')
    old = j.read_snapshot(home, now + j.TURN_MS + 15)
    assert (old.meta['pruned_through'], old.meta['high_water']) == (3, 5)
    assert [r['seq'] for r in old.ends] == [4, 5]
    (home / 'state.db').rename(home / 'old.db')
    (home / 'state.db').touch()
    assert j.read_snapshot(home, now) is None
    assert j.record(home, None, now)
    new = j.read_snapshot(home, now)
    assert new.meta['dataset_id'] != old.meta['dataset_id'] and new.meta['high_water'] == 0


def test_completion_retention_prunes_storage_at_exactly_24_hours(fixture):
    home, j, now = fixture
    _done(j, home, now, 'old')
    _done(j, home, now + 1, 'recent')
    cutoff = now + 1 + j.DAY_MS
    assert j.record(home, None, cutoff - 1)
    with j._database(home, write=False) as db:
        assert db.execute('SELECT seq FROM ends ORDER BY seq').fetchall()[0][0] == 1
    assert j.record(home, None, cutoff)
    with j._database(home, write=False) as db:
        assert [row[0] for row in db.execute('SELECT seq FROM ends ORDER BY seq')] == [2]
        assert tuple(db.execute('SELECT pruned_through,high_water FROM meta').fetchone()) == (1, 2)
    assert j.record(home, None, cutoff + 1)
    with j._database(home, write=False) as db:
        assert not db.execute('SELECT seq FROM ends').fetchall()


def test_capacity_drop_does_not_evict_live_keys_or_refresh_duplicates(fixture, monkeypatch):
    home, j, now = fixture
    monkeypatch.setattr(j, 'MAX_FACTS', 1)
    opened = j.Event('turn', 'writer', ('kept',), 'same', True)
    assert j.record(home, opened, now)
    assert j.record(home, opened, now + 50)
    assert j.record(home, opened._replace(key=('overflow',)), now + 60)
    snapshot = j.read_snapshot(home, now + 61, live=True)
    assert snapshot.meta['gap_epoch'] == 1
    assert [(r['sid'], r['first_ms'], r['expires_ms']) for r in snapshot.facts] == [('same', now, now + j.TURN_MS)]
    assert j.record(home, opened._replace(opening=False, terminal='completed'), now + 100)
    assert j.read_snapshot(home, now + 101).meta['high_water'] == 1


@pytest.mark.parametrize('kind', ['symlink', 'hardlink', 'wide-mode', 'future-schema', 'wal-sidecar', 'corrupt'])
def test_unsafe_and_unknown_journals_are_never_repaired(fixture, kind):
    home, j, now = fixture
    path = home / 'plugin-data/sessioncrew/status-v1.sqlite3'
    outside = home / 'separate'
    if kind in ('hardlink', 'symlink'):
        path.rename(outside)
        if kind == 'symlink':
            path.symlink_to(outside)
        else:
            os.link(outside, path)
    elif kind == 'wide-mode':
        path.chmod(0o644)
    elif kind == 'future-schema':
        with closing(sqlite3.connect(path)) as conn:
            conn.execute('PRAGMA user_version=2')
    elif kind == 'wal-sidecar':
        sidecar = Path(str(path) + '-wal')
        sidecar.touch(mode=0o600)
    else:
        path.write_bytes(b'invalid database')
    before = path.read_bytes()
    assert j.read_snapshot(home, now) is None
    assert not j.record(home, None, now)
    assert path.read_bytes() == before
