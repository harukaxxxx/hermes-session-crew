"""Owner-local, payload-free status journal. Only ``config_stamp`` needs a third-party package
(Hermes' own ruamel.yaml, imported lazily); everything else uses the stdlib."""
from contextlib import contextmanager
import hashlib
import json
import os
from pathlib import Path
import sqlite3
import stat
import threading
from typing import NamedTuple
import unicodedata
import uuid

TURN_MS = 120_000
PROMPT_MS = CHILD_MS = 300_000
DAY_MS = 86_400_000
SKEW_MS = 5_000
MAX_FACTS = 4096
MAX_ENDS = 2000
MAX_INT = (1 << 53) - 1
SCHEMA = 1
TTL = {'turn': TURN_MS, 'prompt': PROMPT_MS, 'human': PROMPT_MS, 'edge': CHILD_MS}


class Event(NamedTuple):
    kind: str
    epoch: str
    key: tuple
    sid: str
    opening: bool
    terminal: str = 'closed'
    parent: str | None = None
    child: str | None = None
    subagent_hash: str | None = None
    generation: int | None = None
    is_child: bool = False


class Snapshot(NamedTuple):
    meta: dict
    facts: list[dict]
    ends: list[dict]


def good_id(value):
    return (isinstance(value, str) and 0 < len(value) <= 256 and bool(value.strip())
            and all(unicodedata.category(c) not in ('Cc', 'Cf', 'Cs') for c in value))


def framed_hash(*parts):
    h = hashlib.sha256()
    for part in parts:
        raw = json.dumps(part, ensure_ascii=True, separators=(',', ':')).encode('ascii')
        h.update(len(raw).to_bytes(4, 'big'))
        h.update(raw)
    return h.hexdigest()


def subagent_hash(value):
    return framed_hash('subagent', value)


def _owned(path, *, directory=False, private=False):
    info = path.lstat()
    kind = stat.S_ISDIR if directory else stat.S_ISREG
    if (not kind(info.st_mode) or not hasattr(os, 'geteuid') or info.st_uid != os.geteuid()
            or (not directory and info.st_nlink != 1)
            or (private and info.st_mode & 0o077)):
        raise OSError('unsafe status path')
    return info


def native_fingerprint(home):
    path = home / 'state.db'
    info = _owned(path)
    if path.resolve(strict=True) != path:
        raise OSError('native store outside owner')
    for suffix in ('-wal', '-shm', '-journal'):
        try:
            _owned(path.with_name(path.name + suffix))
        except FileNotFoundError:
            pass
    return hashlib.sha256(f'{path}:{info.st_dev}:{info.st_ino}'.encode()).hexdigest()


def journal_dir(home, *, create=False):
    if home.resolve(strict=True) != home:
        raise OSError('noncanonical status owner')
    _owned(home, directory=True)
    base = home / 'plugin-data'
    directory = base / 'sessioncrew'
    for path in (base, directory):
        if create:
            path.mkdir(mode=0o700, exist_ok=True)
        info = _owned(path, directory=True, private=(path == directory))
        if info.st_mode & 0o022:
            raise OSError('writable status directory')
    return directory


@contextmanager
def _database(home, *, write, create=True, name='status-v1.sqlite3', timeout=.05):
    path = journal_dir(home) / name
    if write and create:
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600)
        except FileExistsError:
            pass
        else:
            os.close(fd)
    _owned(path, private=True)
    for suffix in ('-journal', '-wal', '-shm'):
        try:
            _owned(path.with_name(path.name + suffix), private=True)
        except FileNotFoundError:
            continue
        if suffix != '-journal':
            raise OSError('unexpected journal mode')
    mode = 'rw' if write else 'ro'
    db = sqlite3.connect(f'{path.as_uri()}?mode={mode}', uri=True, timeout=timeout)
    db.row_factory = sqlite3.Row
    try:
        db.execute('PRAGMA trusted_schema=OFF')
        if write:
            if db.execute('PRAGMA journal_mode').fetchone()[0] != 'delete':
                raise ValueError('unexpected journal mode')
            db.execute('PRAGMA synchronous=FULL')
            db.execute('BEGIN IMMEDIATE')
        else:
            db.execute('PRAGMA query_only=ON')
            db.execute('BEGIN')
        yield db
        if write:
            db.commit()
    finally:
        try:
            db.rollback()
        finally:
            db.close()


_CONFIG_LIMIT = 1 << 20


def config_stamp(home):
    """Fingerprint only SessionCrew's own switches in the profile config.

    Edits to unrelated settings (model, tools, other plugins) leave the stamp unchanged; enabling or
    disabling SessionCrew or ``observe_status`` changes it. Unreadable config raises ``OSError``.
    """
    path = home / 'config.yaml'
    try:
        _owned(path)
    except FileNotFoundError:
        return 'absent'
    with path.open('rb') as stream:
        raw = stream.read(_CONFIG_LIMIT + 1)
    if len(raw) > _CONFIG_LIMIT:
        raise OSError('config too large')
    try:
        from ruamel.yaml import YAML
        parser = YAML(typ='safe', pure=True)
        parser.version = (1, 1)
        data = parser.load(raw.decode('utf-8-sig')) or {}
    except Exception as exc:
        raise OSError('config unreadable') from exc
    plugins = data.get('plugins') if isinstance(data, dict) else None
    plugins = plugins if isinstance(plugins, dict) else {}
    listed = plugins.get('enabled')
    enabled = isinstance(listed, list) and 'sessioncrew' in listed
    entries = plugins.get('entries')
    entry = entries.get('sessioncrew') if isinstance(entries, dict) else None
    observe = None
    if isinstance(entry, dict):
        for subtree in ('settings', 'config'):
            values = entry.get(subtree)
            if isinstance(values, dict) and 'observe_status' in values:
                observe = values['observe_status']
                break
    return framed_hash('sessioncrew-switches', enabled, observe is True)


def _meta(db, home, fingerprint, *, write):
    version = db.execute('PRAGMA user_version').fetchone()[0]
    owner = framed_hash(str(home))
    if version == 0 and write and not db.execute('SELECT 1 FROM sqlite_schema LIMIT 1').fetchone():
        db.execute('''CREATE TABLE IF NOT EXISTS meta (
            singleton INTEGER PRIMARY KEY CHECK(singleton=1), dataset_id TEXT NOT NULL,
            owner TEXT NOT NULL, fingerprint TEXT NOT NULL, high_water INTEGER NOT NULL,
            pruned_through INTEGER NOT NULL, gap_epoch INTEGER NOT NULL)''')
        db.execute('''CREATE TABLE IF NOT EXISTS facts (
            kind TEXT NOT NULL, key_hash TEXT NOT NULL, epoch TEXT NOT NULL, sid TEXT NOT NULL,
            parent TEXT, child TEXT, subagent_hash TEXT, generation INTEGER, is_child INTEGER NOT NULL,
            state TEXT NOT NULL, first_ms INTEGER NOT NULL, last_ms INTEGER NOT NULL,
            expires_ms INTEGER NOT NULL, end_sid TEXT, PRIMARY KEY(kind,key_hash))''')
        db.execute('CREATE INDEX fact_age ON facts(last_ms)')
        db.execute("CREATE INDEX child_edge ON facts(child) WHERE kind='edge'")
        db.execute('''CREATE TABLE IF NOT EXISTS ends (
            seq INTEGER PRIMARY KEY, turn_hash TEXT NOT NULL UNIQUE, start_sid TEXT NOT NULL,
            session_id TEXT NOT NULL, terminal_ms INTEGER NOT NULL, outcome TEXT NOT NULL)''')
        db.execute('INSERT INTO meta VALUES(1,?,?,?,0,0,0)', (uuid.uuid4().hex, owner, fingerprint))
        db.execute(f'PRAGMA user_version={SCHEMA}')
    elif version != SCHEMA:
        raise ValueError('unsupported journal schema')
    meta = db.execute('SELECT * FROM meta WHERE singleton=1').fetchone()
    if meta is None or meta['owner'] != owner:
        raise ValueError('journal owner mismatch')
    if meta['fingerprint'] != fingerprint:
        if not write:
            raise ValueError('native store changed')
        db.execute('DELETE FROM facts')
        db.execute('DELETE FROM ends')
        db.execute('UPDATE meta SET dataset_id=?,fingerprint=?,high_water=0,pruned_through=0,gap_epoch=0',
                   (uuid.uuid4().hex, fingerprint))
        meta = db.execute('SELECT * FROM meta WHERE singleton=1').fetchone()
    if not (good_id(meta['dataset_id']) and 0 <= meta['pruned_through'] <= meta['high_water'] <= MAX_INT
            and 0 <= meta['gap_epoch'] <= MAX_INT):
        raise ValueError('invalid journal meta')
    return dict(meta)


def _expired_ends(db, now):
    return db.execute('SELECT COALESCE(MAX(seq),0) FROM ends WHERE terminal_ms<=?', (now - DAY_MS,)).fetchone()[0]


def _gap(db):
    db.execute('UPDATE meta SET gap_epoch=gap_epoch+1')


def _prune(db, now):
    db.execute('''DELETE FROM facts WHERE rowid IN
        (SELECT rowid FROM facts WHERE last_ms<=? ORDER BY last_ms LIMIT 128)''', (now - DAY_MS,))
    # Prune the bounded completion prefix, including older rows on upgrade.
    # The read projection also enforces the age limit when no writer runs.
    high, low = db.execute('SELECT high_water,pruned_through FROM meta').fetchone()
    age_low = _expired_ends(db, now)
    cutoff = max(low, age_low, high - MAX_ENDS)
    if cutoff > low:
        db.execute('DELETE FROM ends WHERE seq<=?', (cutoff,))
        db.execute('UPDATE meta SET pruned_through=?', (cutoff,))


def _insert_fact(db, event, key, now, state):
    if db.execute('SELECT count(*) FROM facts').fetchone()[0] >= MAX_FACTS:
        _gap(db)
        return
    db.execute('INSERT INTO facts VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
               (event.kind, key, event.epoch, event.sid, event.parent, event.child, event.subagent_hash,
                event.generation, event.is_child, state, now, now, now + TTL[event.kind],
                None if event.opening else event.sid))


def _apply(db, meta, event, now):
    key = framed_hash(meta['dataset_id'], event.kind, event.epoch, *event.key)
    previous = db.execute('SELECT * FROM facts WHERE kind=? AND key_hash=?', (event.kind, key)).fetchone()
    if previous is None:
        _insert_fact(db, event, key, now, 'open' if event.opening else 'unmatched')
        return
    if previous['state'] == 'conflict':
        return
    if event.opening:
        if (event.kind != 'turn' or previous['state'] != 'open' or previous['sid'] == event.sid):
            return
    elif (previous['state'] == 'open' and previous['first_ms'] <= now < previous['first_ms'] + DAY_MS):
        terminal = event.terminal if event.kind == 'turn' else 'closed'
        db.execute('UPDATE facts SET state=?,last_ms=?,end_sid=? WHERE kind=? AND key_hash=?',
                   (terminal, now, event.sid, event.kind, key))
        child_edge = terminal == 'completed' and db.execute(
            "SELECT 1 FROM facts WHERE kind='edge' AND state!='unmatched' AND child IN (?,?) LIMIT 1",
            (previous['sid'], event.sid)).fetchone()
        if terminal == 'completed' and not previous['is_child'] and not event.is_child and not child_edge:
            seq = meta['high_water'] + 1
            db.execute('INSERT INTO ends VALUES(?,?,?,?,?,?)',
                       (seq, key, previous['sid'], event.sid, now, terminal))
            db.execute('UPDATE meta SET high_water=?', (seq,))
        return
    elif (previous['state'] == 'unmatched' or event.kind != 'turn' or
          (previous['state'], previous['end_sid']) == (event.terminal, event.sid)):
        return
    db.execute('UPDATE facts SET state=?,last_ms=? WHERE kind=? AND key_hash=?', ('conflict', now, event.kind, key))
    db.execute("UPDATE ends SET outcome='excluded' WHERE turn_hash=?", (key,))
    _gap(db)


_failure_lock = threading.Lock()
_failures: dict[Path, list[int]] = {}


def _after_fork():
    global _failure_lock, _failures
    _failure_lock, _failures = threading.Lock(), {}


if hasattr(os, 'register_at_fork'):
    os.register_at_fork(after_in_child=_after_fork)


def record(home, event, now_ms, *, observing=None):
    """Commit a sanitized event and/or the producer's config observation."""
    if type(now_ms) is not int or not 0 < now_ms < MAX_INT - DAY_MS:
        return False
    try:
        fingerprint = native_fingerprint(home)
        create = event is not None or observing is not False
        if create:
            journal_dir(home, create=True)
        with _database(home, write=True, create=create) as db:
            meta = _meta(db, home, fingerprint, write=create)
            if observing is not None:
                marker = None if observing is False else framed_hash(meta['dataset_id'], observing)
                if marker != meta.get('observer_stamp'):
                    if 'observer_stamp' not in meta:
                        db.execute('ALTER TABLE meta ADD COLUMN observer_stamp TEXT')
                    db.execute('UPDATE meta SET observer_stamp=?', (marker,))
            with _failure_lock:
                pending = tuple(_failures.get(home, (0, 0)))
            if pending[0] > pending[1]:
                _gap(db)
            if event is not None:
                _apply(db, meta, event, now_ms)
            _prune(db, now_ms)
            if native_fingerprint(home) != fingerprint:
                raise OSError('native store replaced during write')
        with _failure_lock:
            if home in _failures:
                _failures[home][1] = max(_failures[home][1], pending[0])
        return True
    except (OSError, sqlite3.Error, ValueError, TypeError, OverflowError):
        if event is not None:
            with _failure_lock:
                if len(_failures) < 128 or home in _failures:
                    count = _failures.setdefault(home, [0, 0])
                    count[0] += 1
        return False


def read_snapshot(home, now_ms, *, live=False):
    """Read one coherent bounded snapshot without creating or repairing anything."""
    try:
        fingerprint = native_fingerprint(home)
        with _database(home, write=False) as db:
            meta = _meta(db, home, fingerprint, write=False)
            if live:
                try:
                    meta['observing'] = meta.get('observer_stamp') == framed_hash(meta['dataset_id'], config_stamp(home))
                except OSError:
                    meta['observing'] = False
                facts = [dict(row) for row in db.execute('SELECT * FROM facts WHERE last_ms>? LIMIT ?',
                                                        (now_ms - DAY_MS, MAX_FACTS))]
                ends = []
            else:
                meta['pruned_through'] = max(meta['pruned_through'], meta['high_water'] - MAX_ENDS, _expired_ends(db, now_ms))
                ends = [dict(row) for row in db.execute('SELECT * FROM ends WHERE seq>? ORDER BY seq LIMIT ?',
                                                       (meta['pruned_through'], MAX_ENDS))]
                facts = []
            if native_fingerprint(home) == fingerprint:
                return Snapshot(meta, facts, ends)
    except (OSError, sqlite3.Error, ValueError, TypeError, OverflowError):
        pass
    return None
