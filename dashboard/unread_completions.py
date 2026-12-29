"""Root-owned completion ledger, independent of manual session marks."""
from contextlib import contextmanager
import json
import re
import uuid


FILE = 'unread-completions-v1.sqlite3'
MAX_EVENTS = 5000
MAX_CHARS = 500000
MAX_SEQ = (1 << 53) - 1
REBUILT_NOTICE_MS = 3_600_000  # The ledger outlives every page, so its warning has to end by itself.
_CONTROL = re.compile(r'[\x00-\x1f\x7f\ud800-\udfff]')
# ECMAScript trim includes BOM and does not include Python's extra C0 separators.
_SPACE = '\t\n\v\f\r \u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff'


def wire_id(value):
    return (isinstance(value, str) and bool(value) and not _CONTROL.search(value)
            and value.strip(_SPACE) == value and len(value.encode('utf-16-le')) <= 512)


def _seq(value):
    return type(value) is int and 0 <= value <= MAX_SEQ


def _events(sample):
    """Apply the same continuity and visibility validation as validateCompletionV3."""
    low, high, gap = (sample[k] for k in ('pruned_through', 'high_water', 'gap_epoch'))
    rows = sample['rows']
    if (sample['status'] not in ('ok', 'partial', 'gap') or not wire_id(sample['dataset_id'])
            or not all(map(_seq, (low, high, gap))) or len(rows) > 2000 or high - low != len(rows)):
        return None
    events, hashes = [], set()
    for seq, row in enumerate(rows, low + 1):
        if not _seq(row.get('seq')) or row['seq'] != seq:
            return None
        if row.get('excluded') is True and len(row) == 2:
            continue
        turn, sid, group, source, kind = (row.get(k) for k in
            ('turn_hash', 'session_id', 'group', 'session_source', 'session_kind'))
        if ('excluded' in row or row.get('outcome') != 'completed'
                or kind not in ('normal', 'bot_chat', 'excluded', 'hidden')
                or not all(map(wire_id, (turn, sid, group, source))) or turn in hashes):
            return None
        hashes.add(turn)
        if kind not in ('excluded', 'hidden') and source not in ('oneshot', 'bot_room'):
            events.append(dict(seq=seq, hash=turn, sid=sid, group=group, source=source, kind=kind))
    return events


def merge(prior, sample, now):
    events = _events(sample)
    if events is None:
        return prior, 'partial'
    status = sample['status']
    dataset, gap, low, high = (sample[k] for k in ('dataset_id', 'gap_epoch', 'pruned_through', 'high_water'))
    same_dataset = prior is not None and prior['dataset'] == dataset
    if same_dataset and gap < prior['gap']:
        return prior, 'partial'
    same = same_dataset and gap == prior['gap']
    if same and low <= prior['cursor'] and high < prior['cursor'] and (
            status == 'partial' or status == 'gap' and prior['gapFloor'] == low):
        return prior, 'partial'
    by_seq = {e['seq']: e['hash'] for e in events}
    mismatch = same and any(low < e['seq'] <= high and by_seq.get(e['seq']) != e['hash']
                            for e in prior['unread'])
    same_floor = status != 'gap' or same and prior['gapFloor'] == low < prior['cursor']
    continuous = same and not mismatch and same_floor and low <= prior['cursor'] <= high
    entry = dict(profile=sample['profile'], dataset=dataset, gap=gap, gapFloor=low if status == 'gap' else None,
                 cursor=max(prior['cursor'], high) if same_dataset else high,
                 unread=[], cleared_at_ms=None, rebuilt_at_ms=None)
    if continuous:
        entry['unread'] = prior['unread'] + [dict(e, observed_at_ms=now) for e in events if e['seq'] > prior['cursor']]
        entry['cleared_at_ms'] = prior['cleared_at_ms']
    if prior is not None:
        # A first baseline loses nothing. A lasting gap rebuilds the same baseline on every read: report it once.
        moved = not continuous and any(entry[k] != prior[k] for k in ('dataset', 'gap', 'gapFloor', 'cursor', 'unread'))
        entry['rebuilt_at_ms'] = now if moved else prior['rebuilt_at_ms']
        if entry['rebuilt_at_ms'] is not None and now - entry['rebuilt_at_ms'] > REBUILT_NOTICE_MS:
            entry['rebuilt_at_ms'] = None
    return entry, 'partial' if status == 'partial' else 'ok'


@contextmanager
def edit(journal, root, *, create=True):
    if create:
        journal.journal_dir(root, create=True)
    with journal._database(root, write=True, create=create, name=FILE, timeout=1.0) as db:
        version = db.execute('PRAGMA user_version').fetchone()[0]
        if version == 0 and not db.execute('SELECT 1 FROM sqlite_schema LIMIT 1').fetchone():
            db.execute('CREATE TABLE ledger (id TEXT NOT NULL, revision INTEGER NOT NULL)')
            db.execute('INSERT INTO ledger VALUES (?, 0)', (uuid.uuid4().hex,))
            db.execute('CREATE TABLE profiles (profile TEXT PRIMARY KEY, entry TEXT NOT NULL)')
            db.execute('PRAGMA user_version=1')
        elif version != 1:
            raise ValueError('unsupported completion ledger schema')
        yield db


def _encode(entry):
    return json.dumps(entry, ensure_ascii=True, separators=(',', ':'))


def _write(db, profile, encoded):
    db.execute('INSERT OR REPLACE INTO profiles VALUES (?, ?)', (profile, encoded))


def _stamp(db, changed):
    if changed:
        db.execute('UPDATE ledger SET revision=revision+1')
    row = db.execute('SELECT id, revision FROM ledger').fetchone()
    return dict(ledger_id=row['id'], revision=row['revision'])


def reconcile(db, samples, now):
    stored = {r['profile']: r['entry'] for r in db.execute('SELECT profile,entry FROM profiles')}
    names = {sample['profile'] for sample in samples}
    removed = stored.keys() - names
    db.executemany('DELETE FROM profiles WHERE profile=?', [(profile,) for profile in removed])
    entries = {p: json.loads(raw) for p, raw in stored.items() if p in names}
    count = sum(len(e['unread']) for e in entries.values())
    chars = sum(len(stored[p]) for p in entries)
    changed = bool(removed)
    statuses = {}
    for sample in samples:
        profile = sample['profile']
        prior = entries.get(profile)
        entry, statuses[profile] = merge(prior, sample, now)
        if entry == prior:
            continue
        encoded = _encode(entry)
        new_count = count - (len(prior['unread']) if prior else 0) + len(entry['unread'])
        new_chars = chars - len(stored.get(profile, '')) + len(encoded)
        if new_count > MAX_EVENTS or new_chars > MAX_CHARS:
            # Keep acknowledged cursors and pending events intact. Try the suffix again after reads free space.
            statuses[profile] = 'capacity'
            continue
        _write(db, profile, encoded)
        changed = True
        entries[profile] = entry
        count, chars = new_count, new_chars
    return {**_stamp(db, changed), 'status': 'ok', 'entries': [dict(e, status=statuses[p]) for p, e in entries.items()],
            'capacity': any(status == 'capacity' for status in statuses.values())}


def acknowledge(db, profile, dataset, gap, keys, now, sample):
    row = db.execute('SELECT entry FROM profiles WHERE profile=?', (profile,)).fetchone()
    entry = json.loads(row['entry']) if row else None
    if (not entry or (entry['dataset'], entry['gap']) != (dataset, gap)
            or _events(sample) is not None and (sample['dataset_id'], sample['gap_epoch']) != (dataset, gap)):
        return {**_stamp(db, False), 'status': 'stale', 'removed': 0, 'entry': None}
    unread = [e for e in entry['unread'] if (e['seq'], e['hash']) not in keys]
    removed = len(entry['unread']) - len(unread)
    if removed:
        entry['unread'] = unread
        if not unread:
            entry['cleared_at_ms'] = now
        _write(db, profile, _encode(entry))
    return {**_stamp(db, bool(removed)), 'status': 'ok', 'removed': removed, 'entry': entry}
