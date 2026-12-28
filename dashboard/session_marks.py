"""The label list, manual session labels and unread flags for the whole fleet, in one owner-only file in the root home."""
from contextlib import contextmanager
import importlib.util
from pathlib import Path
from typing import Literal

_spec = importlib.util.spec_from_file_location('sessioncrew_status_journal', Path(__file__).with_name('status_journal.py'))
assert _spec is not None and _spec.loader is not None
_journal = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_journal)

Color = Literal['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'gray']
BUILT_IN = {'in_progress': 'orange', 'needs_reply': 'red', 'done': 'green'}
SCHEMA = 3
MAX_MARKS = 2000
MAX_LABELS = 10
_FILE = 'session-marks-v1.sqlite3'
_TIMEOUT = 1.0  # A user is waiting on this write; the journal's 50 ms suits hooks that may drop an event.
_HOOK_TIMEOUT = .25  # A turn is waiting, but its label has no second chance.


class Conflict(Exception):
    """The request is valid but the stored state refuses it; the message is safe to show."""


class Incomplete(Exception):
    """A new label without all of its fields."""


def _version(db):
    """The stored schema, 0 for an empty file: a first write that never committed."""
    version = db.execute('PRAGMA user_version').fetchone()[0]
    if version not in (0, 1, 2, SCHEMA) or version == 0 and db.execute('SELECT 1 FROM sqlite_schema LIMIT 1').fetchone():
        raise ValueError('unsupported marks schema')
    return version


def _defaults():
    return [{'id': label_id, 'name': None, 'color': color, 'auto': False} for label_id, color in BUILT_IN.items()]


def labels(db, version=SCHEMA):
    if version < 2:
        return _defaults()
    auto = 'auto' if version == SCHEMA else '0 AS auto'
    return [{**row, 'auto': bool(row['auto'])}
            for row in map(dict, db.execute(f'SELECT id,name,color,{auto} FROM labels ORDER BY position'))]


def read(root):
    """The label list and every stored mark, without creating, migrating or repairing anything."""
    try:
        with _journal._database(root, write=False, name=_FILE, timeout=_TIMEOUT) as db:
            version = _version(db)
            rows = db.execute('SELECT * FROM marks ORDER BY profile,session_id').fetchall() if version else []
            return labels(db, version), [{**row, 'unread': bool(row['unread'])} for row in map(dict, rows)]
    except FileNotFoundError:
        return _defaults(), []


def _upgrade(db, version):
    """Create the current schema, rebuilding older tables so that every file ends up with the same one."""
    if version < 2:  # SQLite cannot drop schema 1's CHECK on ``label``.
        marks = []
        if version:
            marks = db.execute('SELECT profile,session_id,label,unread,updated_at_ms FROM marks').fetchall()
            db.execute('DROP TABLE marks')
        db.execute('''CREATE TABLE marks (
        profile TEXT NOT NULL, session_id TEXT NOT NULL, label TEXT,
        unread INTEGER NOT NULL CHECK(unread IN (0,1)), updated_at_ms INTEGER NOT NULL,
        PRIMARY KEY(profile,session_id), CHECK(label IS NOT NULL OR unread=1))''')
        db.executemany('INSERT INTO marks VALUES(?,?,?,?,?)', marks)
        rows = [(None, item['id'], item['name'], item['color']) for item in _defaults()]
    else:
        rows = db.execute('SELECT position,id,name,color FROM labels').fetchall()
        db.execute('DROP TABLE labels')
    db.execute('''CREATE TABLE labels (
        position INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, name TEXT, color TEXT NOT NULL,
        auto INTEGER NOT NULL DEFAULT 0 CHECK(auto IN (0,1)))''')
    db.execute('CREATE UNIQUE INDEX one_auto ON labels(auto) WHERE auto=1')
    db.executemany('INSERT INTO labels(position,id,name,color) VALUES(?,?,?,?)', rows)
    db.execute(f'PRAGMA user_version={SCHEMA}')


@contextmanager
def edit(root):
    """One write transaction, upgrade included, committed only when the block succeeds."""
    _journal.journal_dir(root, create=True)
    with _journal._database(root, write=True, name=_FILE, timeout=_TIMEOUT) as db:
        version = _version(db)
        if version != SCHEMA:
            _upgrade(db, version)
        yield db


def change_label(db, label_id, changes, now):
    """Create a label or merge ``changes`` into it; ``None`` removes it, also from every mark."""
    if changes is None:
        db.execute('DELETE FROM labels WHERE id=?', (label_id,))
        db.execute('DELETE FROM marks WHERE label=? AND unread=0', (label_id,))
        db.execute('UPDATE marks SET label=NULL,updated_at_ms=? WHERE label=?', (now, label_id))
        return
    row = db.execute('SELECT name,color,auto FROM labels WHERE id=?', (label_id,)).fetchone()
    if row is None:
        if changes.get('name') is None or 'color' not in changes:
            raise Incomplete
        if db.execute('SELECT count(*) FROM labels').fetchone()[0] >= MAX_LABELS:
            raise Conflict('too many labels')
    if changes.get('auto'):
        db.execute('UPDATE labels SET auto=0 WHERE auto=1')
    values = {**(dict(row) if row else {'auto': False}), **changes, 'id': label_id}
    db.execute('UPDATE labels SET name=:name,color=:color,auto=:auto WHERE id=:id' if row else
               'INSERT INTO labels(id,name,color,auto) VALUES(:id,:name,:color,:auto)', values)


def marked(db, profile):
    return [row[0] for row in db.execute('SELECT session_id FROM marks WHERE profile=?', (profile,))]


def forget(db, profile, ids):
    db.executemany('DELETE FROM marks WHERE profile=? AND session_id=?', [(profile, sid) for sid in ids])


def apply(db, profile, sid, changes, now):
    """Merge ``changes`` into one mark; ``None`` when nothing is left to store."""
    label = changes.get('label')
    if label is not None and not db.execute('SELECT 1 FROM labels WHERE id=?', (label,)).fetchone():
        raise Conflict('label not found')
    row = db.execute('SELECT label,unread FROM marks WHERE profile=? AND session_id=?', (profile, sid)).fetchone()
    mark = {'label': row['label'] if row else None, 'unread': bool(row and row['unread']), **changes}
    if mark['label'] is None and not mark['unread']:
        forget(db, profile, [sid])
        return None
    if row is None and db.execute('SELECT count(*) FROM marks').fetchone()[0] >= MAX_MARKS:
        raise Conflict('session marks are full')
    db.execute('INSERT OR REPLACE INTO marks VALUES(?,?,?,?,?)', (profile, sid, mark['label'], mark['unread'], now))
    return {**mark, 'updated_at_ms': now}


def _auto(db):
    row = db.execute('SELECT id FROM labels WHERE auto=1').fetchone() if _version(db) == SCHEMA else None
    return row and row['id']


def has_auto(root):
    """Whether new conversations get a label; raises when there is no readable store."""
    with _journal._database(root, write=False, name=_FILE, timeout=_HOOK_TIMEOUT) as db:
        return _auto(db) is not None


def label_new(root, profile, chain, now):
    """Give a conversation without any mark the automatic label; whether one was stored.

    Never creates or upgrades the store, and raises when it is missing, locked or full.
    """
    with _journal._database(root, write=True, create=False, name=_FILE, timeout=_HOOK_TIMEOUT) as db:
        label = _auto(db)
        if label is None or not set(chain).isdisjoint(marked(db, profile)):
            return False
        apply(db, profile, chain[0], {'label': label}, now)
        return True
