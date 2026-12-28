"""Manual session marks: one fleet file in the root home, owners found from the session id alone."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import json
import sqlite3
import time

import pytest
from hermes_fixture_store import FixtureStore
from persistence.conversation.sessions import NewSession
from test_status_reader import fixture_store, fleet

EMPTY = {'label': None, 'unread': False}
DEFAULTS = [{'id': 'in_progress', 'name': None, 'color': 'orange', 'auto': False},
            {'id': 'needs_reply', 'name': None, 'color': 'red', 'auto': False},
            {'id': 'done', 'name': None, 'color': 'green', 'auto': False}]
SCHEMA_1 = '''CREATE TABLE marks (
                profile TEXT NOT NULL, session_id TEXT NOT NULL, label TEXT CHECK(label IN ('in_progress','needs_reply','done')),
                unread INTEGER NOT NULL CHECK(unread IN (0,1)), updated_at_ms INTEGER NOT NULL,
                PRIMARY KEY(profile,session_id), CHECK(label IS NOT NULL OR unread=1))'''
OLD_MARKS = [('alpha', 'fork', 'done', 0, 11), ('alpha', 'root', None, 1, 12), ('beta', 'gone', 'in_progress', 1, 13),
             ('default', 'default-sid', 'needs_reply', 0, 14)]
SCHEMA_2 = ('''CREATE TABLE marks (
        profile TEXT NOT NULL, session_id TEXT NOT NULL, label TEXT,
        unread INTEGER NOT NULL CHECK(unread IN (0,1)), updated_at_ms INTEGER NOT NULL,
        PRIMARY KEY(profile,session_id), CHECK(label IS NOT NULL OR unread=1))''', '''CREATE TABLE labels (
        position INTEGER PRIMARY KEY, id TEXT NOT NULL UNIQUE, name TEXT, color TEXT NOT NULL)''')
OLD_LABELS = [(2, 'needs_reply', 'Waiting', 'pink'), (3, 'done', None, 'green'), (5, 'custom', '第二', 'blue')]
OLD_LIST = [{'id': label_id, 'name': name, 'color': color, 'auto': False} for _, label_id, name, color in OLD_LABELS]
OLD_MARKS_2 = [('alpha', 'fork', 'custom', 0, 11), ('alpha', 'root', None, 1, 12), ('beta', 'gone', 'done', 1, 13),
               ('default', 'default-sid', 'needs_reply', 0, 14)]


def store_path(fleet):
    return fleet.root / 'plugin-data/sessioncrew/session-marks-v1.sqlite3'


def send(fleet, path, body):
    """The raw body: the client's own encoder refuses lone surrogates and NaN."""
    return fleet.client.post(path, content=json.dumps(body), headers={'content-type': 'application/json'})


def post(fleet, sid, **fields):
    return fleet.client.post('/session-marks', json={'session_id': sid, **fields})


def mark(fleet, sid, **fields):
    reply = post(fleet, sid, **fields)
    assert reply.status_code == 200, reply.text
    return reply.json()['mark']


def listed(fleet):
    reply = fleet.client.get('/session-marks')
    assert reply.status_code == 200, reply.text
    return reply.json()['marks']


def query(fleet, sql):
    db = sqlite3.connect(store_path(fleet))
    try:
        return db.execute(sql).fetchall()
    finally:
        db.close()


def stored(fleet):
    return query(fleet, 'SELECT profile,session_id,label,unread FROM marks ORDER BY profile,session_id')


def post_label(fleet, label_id, label):
    return fleet.client.post('/session-labels', json={'id': label_id, 'label': label})


def change(fleet, label_id, label):
    reply = post_label(fleet, label_id, label)
    assert reply.status_code == 200, reply.text
    return reply.json()['labels']


def labels(fleet):
    reply = fleet.client.get('/session-marks')
    assert reply.status_code == 200, reply.text
    return reply.json()['labels']


def old_store(fleet, version, tables, marks, labels=()):
    path = store_path(fleet)
    path.parent.mkdir(parents=True, mode=0o700)
    path.touch(mode=0o600)
    db = sqlite3.connect(path)
    with db:
        for table in tables:
            db.execute(table)
        db.executemany('INSERT INTO marks VALUES(?,?,?,?,?)', marks)
        if labels:
            db.executemany('INSERT INTO labels VALUES(?,?,?,?)', labels)
        db.execute(f'PRAGMA user_version={version}')
    db.close()
    return path.read_bytes()


def schema_1(fleet):
    return old_store(fleet, 1, [SCHEMA_1], OLD_MARKS)


def schema_2(fleet):
    return old_store(fleet, 2, SCHEMA_2, OLD_MARKS_2, OLD_LABELS)


@contextmanager
def writer(home):
    store = FixtureStore(home / 'state.db')
    try:
        yield store
    finally:
        store.close()


def compress(home, parent, child):
    with writer(home) as store:
        store.end_session(parent, 'compression')
        store.persistence.sessions.create(NewSession(child, 'gui', parent_session_id=parent))


def delete(home, sid):
    with writer(home) as store:
        assert sid in store.persistence.sessions.delete(sid, include_compression_chain=True,
                                                        media_root=str(home / 'media'))


def test_wire_shape_matches_status_identity(fleet):
    before = time.time_ns() // 1_000_000
    reply = post(fleet, 'fork', label='needs_reply').json()
    status = fleet.client.get('/status').json()[0]
    assert set(reply) == {'version', 'source_id', 'server_epoch', 'labels', 'mark'}
    assert (reply['version'], reply['source_id'], reply['server_epoch']) == (1, status['source_id'], status['server_epoch'])
    assert reply['labels'] == DEFAULTS
    row = reply['mark']
    assert row == {'profile': 'alpha', 'session_id': 'fork', 'ids': ['fork'], 'source': 'gui', 'label': 'needs_reply',
                   'unread': False, 'updated_at_ms': row['updated_at_ms']}
    assert type(row['updated_at_ms']) is int and before <= row['updated_at_ms'] <= time.time_ns() // 1_000_000
    body = fleet.client.get('/session-marks').json()
    assert body == {'version': 1, 'source_id': status['source_id'], 'server_epoch': status['server_epoch'],
                    'labels': DEFAULTS, 'marks': [row]}
    reply = post_label(fleet, 'done', {'color': 'blue'}).json()
    assert reply == {'version': 1, 'source_id': status['source_id'], 'server_epoch': status['server_epoch'],
                     'labels': [*DEFAULTS[:2], {**DEFAULTS[2], 'color': 'blue'}]}


def test_set_change_and_clear_with_absent_fields_kept(fleet):
    def values(row):
        return {key: row[key] for key in EMPTY}
    assert values(mark(fleet, 'fork', label='in_progress')) == {'label': 'in_progress', 'unread': False}
    assert values(mark(fleet, 'fork', label='done')) == {'label': 'done', 'unread': False}
    assert values(mark(fleet, 'fork', unread=True)) == {'label': 'done', 'unread': True}
    assert values(mark(fleet, 'fork', label='needs_reply')) == {'label': 'needs_reply', 'unread': True}
    assert values(mark(fleet, 'fork', label=None)) == {'label': None, 'unread': True}
    assert [values(row) for row in listed(fleet)] == [{'label': None, 'unread': True}]
    assert mark(fleet, 'fork', unread=False) is None
    assert listed(fleet) == [] and stored(fleet) == []
    assert mark(fleet, 'fork', label='done', unread=True) and mark(fleet, 'fork', **EMPTY) is None
    assert stored(fleet) == []


def test_clearing_an_unmarked_session_stores_nothing(fleet):
    assert mark(fleet, 'fork', label=None) is None
    assert listed(fleet) == []


def test_every_lineage_id_reaches_the_same_mark(fleet):
    compress(fleet.a, 'root', 'middle')
    compress(fleet.a, 'middle', 'tip')
    row = mark(fleet, 'tip', label='in_progress')
    assert (row['session_id'], row['ids'], row['source']) == ('root', ['root', 'middle', 'tip'], 'gui')
    assert listed(fleet) == [row]
    assert mark(fleet, 'root', unread=True)['label'] == 'in_progress'
    assert mark(fleet, 'middle', label='done')['unread'] is True
    assert stored(fleet) == [('alpha', 'root', 'done', 1)]


def test_a_mark_follows_a_later_compression(fleet):
    mark(fleet, 'root', label='done')
    compress(fleet.a, 'root', 'tip')
    assert listed(fleet)[0]['ids'] == ['root', 'tip']


def test_ambiguous_and_unknown_sessions_write_nothing(fleet):
    assert post(fleet, 'same', label='done').status_code == 409
    assert post(fleet, 'nowhere', label='done').status_code == 404
    assert not (fleet.root / 'plugin-data').exists()


@pytest.mark.parametrize('damage', ['missing', 'corrupt'])
def test_any_unreadable_store_refuses_a_write(fleet, damage):
    state = fleet.b / 'state.db'
    state.rename(fleet.b / 'kept')
    if damage == 'corrupt':
        state.write_bytes(b'not a database' * 400)
    for sid in ('fork', 'nowhere'):  # Neither uniqueness nor absence is proven.
        assert post(fleet, sid, label='done').status_code == 503
    assert not (fleet.root / 'plugin-data').exists()


def test_an_unverifiable_inventory_entry_refuses_a_write(fleet):
    (fleet.root / 'profiles' / 'broken').mkdir()
    assert post(fleet, 'fork', label='done').status_code == 503


@pytest.mark.parametrize('body', [
    {'session_id': 'fork', 'label': 'done', 'profile': 'alpha'},
    {'session_id': 'fork', 'label': 'done', 'extra': None},
    {'session_id': 'fork', 'label': 'Urgent'},
    {'session_id': 'fork', 'label': '-done'},
    {'session_id': 'fork', 'label': 'done\n'},
    {'session_id': 'fork', 'label': 'x' * 65},
    {'session_id': 'fork', 'label': ''},
    {'session_id': 'fork', 'label': 1},
    {'session_id': 'fork', 'label': ['done']},
    {'session_id': 'fork', 'unread': 1},
    {'session_id': 'fork', 'unread': 'true'},
    {'session_id': 'fork', 'unread': None},
    {'session_id': 'fork'},
    {'label': 'done'},
    {'session_id': None, 'label': 'done'},
    {'session_id': 7, 'label': 'done'},
    {'session_id': '', 'label': 'done'},
    {'session_id': ' ', 'label': 'done'},
    {'session_id': 'fork\n', 'label': 'done'},
    {'session_id': 'x' * 257, 'label': 'done'},
    {'session_id': 'fork', 'label': '\ud800'},
    {'session_id': 'fork', 'unread': float('nan')},
    [],
])
def test_invalid_bodies(fleet, body):
    assert send(fleet, '/session-marks', body).status_code == 422
    assert not (fleet.root / 'plugin-data').exists()


def test_reading_an_unmarked_fleet_reports_the_defaults_and_creates_nothing(fleet):
    before = sorted(fleet.root.rglob('*'))
    assert (listed(fleet), labels(fleet)) == ([], DEFAULTS)
    assert sorted(fleet.root.rglob('*')) == before


def test_reading_leaves_the_file_unchanged(fleet):
    mark(fleet, 'fork', label='done')
    path = store_path(fleet)
    before = path.read_bytes(), path.stat().st_mtime_ns, sorted(path.parent.iterdir())
    assert len(listed(fleet)) == 1
    assert (path.read_bytes(), path.stat().st_mtime_ns, sorted(path.parent.iterdir())) == before


def test_one_unreadable_profile_keeps_its_marks_and_hides_no_other(fleet):
    fixture_store(fleet.b, ('only-beta', 'cli'))
    compress(fleet.a, 'root', 'tip')
    for sid in ('tip', 'only-beta', 'default-sid'):
        mark(fleet, sid, label='done')
    (fleet.a / 'state.db').rename(fleet.a / 'kept')
    rows = {row['profile']: row for row in listed(fleet)}
    assert set(rows) == {'default', 'alpha', 'beta'}
    assert (rows['alpha']['session_id'], rows['alpha']['ids'], rows['alpha']['source']) == ('root', ['root'], None)
    assert rows['alpha']['label'] == 'done'
    assert (rows['beta']['ids'], rows['beta']['source']) == (['only-beta'], 'cli')
    (fleet.a / 'kept').rename(fleet.a / 'state.db')
    assert {row['profile']: row['ids'] for row in listed(fleet)}['alpha'] == ['root', 'tip']


def test_get_opens_only_marked_profiles_and_each_once(fleet, monkeypatch):
    for sid in ('fork', 'root', 'default-sid'):
        mark(fleet, sid, label='done')
    opened, real = [], fleet.api._status.open_persistence_reader

    def counted(home, **options):
        opened.append(home.name)
        return real(home, **options)
    monkeypatch.setattr(fleet.api._status, 'open_persistence_reader', counted)
    assert len(listed(fleet)) == 3
    assert sorted(opened) == ['alpha', fleet.root.name]


def test_deleted_sessions_are_omitted_then_removed_by_the_next_write(fleet):
    fixture_store(fleet.b, ('only-beta', 'cli'))
    for sid in ('fork', 'root', 'only-beta'):
        mark(fleet, sid, label='done')
    delete(fleet.a, 'fork')
    delete(fleet.b, 'only-beta')
    assert [row['session_id'] for row in listed(fleet)] == ['root']
    assert len(stored(fleet)) == 3  # Reading never deletes.
    mark(fleet, 'root', unread=True)
    assert [row[:2] for row in stored(fleet)] == [('alpha', 'root'), ('beta', 'only-beta')]


def test_a_session_whose_source_is_not_exportable_is_not_treated_as_deleted(fleet):
    mark(fleet, 'fork', label='done')
    db = sqlite3.connect(fleet.a / 'state.db')
    with db:
        db.execute("UPDATE sessions SET source='' WHERE id='fork'")
    db.close()
    mark(fleet, 'root', label='done')
    row, = [row for row in listed(fleet) if row['session_id'] == 'fork']
    assert (row['ids'], row['source'], row['label']) == (['fork'], None, 'done')


def test_marks_of_a_removed_profile_are_omitted_but_kept(fleet):
    fixture_store(fleet.b, ('only-beta', 'cli'))
    mark(fleet, 'only-beta', label='done')
    fleet.b.rename(fleet.root.parent / 'moved')
    assert listed(fleet) == []
    assert len(stored(fleet)) == 1


@pytest.mark.parametrize('serving', ['root', 'a', 'b'])
def test_every_serving_home_uses_the_single_root_file(fleet, serving):
    fleet.home[0] = getattr(fleet, serving)
    mark(fleet, 'fork', label='done')
    mark(fleet, 'default-sid', unread=True)
    assert [row['profile'] for row in listed(fleet)] == ['default', 'alpha']
    assert store_path(fleet).is_file()
    assert not any((home / 'plugin-data').exists() for home in (fleet.a, fleet.b))


def test_a_runtime_outside_the_inventory_is_refused(fleet):
    fleet.home[0] = fleet.root.parent
    assert fleet.client.get('/session-marks').status_code == 403
    assert post(fleet, 'fork', label='done').status_code == 403
    assert post_label(fleet, 'done', None).status_code == 403
    assert not (fleet.root / 'plugin-data').exists()


def test_owner_only_file_and_directory(fleet):
    mark(fleet, 'fork', label='done')
    path = store_path(fleet)
    assert path.stat().st_mode & 0o777 == 0o600 and path.parent.stat().st_mode & 0o777 == 0o700
    path.chmod(0o644)
    assert fleet.client.get('/session-marks').status_code == 503
    assert post(fleet, 'fork', label=None).status_code == 503
    assert post_label(fleet, 'done', None).status_code == 503


def test_a_symlinked_store_is_refused(fleet):
    mark(fleet, 'fork', label='done')
    path = store_path(fleet)
    elsewhere = fleet.root.parent / 'elsewhere'
    path.rename(elsewhere)
    path.symlink_to(elsewhere)
    before = elsewhere.read_bytes()
    assert fleet.client.get('/session-marks').status_code == 503
    assert post(fleet, 'fork', label=None).status_code == 503
    assert elsewhere.read_bytes() == before


@pytest.mark.parametrize('sql', ['PRAGMA user_version=4', 'PRAGMA user_version=0', 'PRAGMA user_version=-1'])
def test_an_unknown_schema_is_refused_and_left_alone(fleet, sql):
    mark(fleet, 'fork', label='done')
    path = store_path(fleet)
    db = sqlite3.connect(path)
    db.execute(sql)
    db.close()
    before = path.read_bytes()
    assert fleet.client.get('/session-marks').status_code == 503
    assert post(fleet, 'fork', label='in_progress').status_code == 503
    assert post_label(fleet, 'done', None).status_code == 503
    assert path.read_bytes() == before


def test_a_file_left_empty_by_an_interrupted_first_write_is_usable(fleet):
    path = store_path(fleet)
    path.parent.mkdir(parents=True, mode=0o700)
    path.touch(mode=0o600)
    assert (listed(fleet), labels(fleet)) == ([], DEFAULTS)
    assert mark(fleet, 'fork', label='done')
    assert (len(listed(fleet)), labels(fleet)) == (1, DEFAULTS)


def test_a_store_failure_after_the_owner_search_rolls_back(fleet, monkeypatch):
    mark(fleet, 'fork', label='done')
    before = store_path(fleet).read_bytes()

    def broken(*_):
        raise OSError('store went away')
    monkeypatch.setattr(fleet.api._status, 'read_chain', broken)
    assert post(fleet, 'fork', label=None).status_code == 503
    assert store_path(fleet).read_bytes() == before


def test_a_full_table_refuses_only_new_marks(fleet, monkeypatch):
    assert fleet.api._marks.MAX_MARKS == 2000
    monkeypatch.setattr(fleet.api._marks, 'MAX_MARKS', 2)
    mark(fleet, 'fork', label='done')
    mark(fleet, 'root', label='done')
    assert post(fleet, 'sibling', label='done').status_code == 409
    assert mark(fleet, 'sibling', label=None) is None
    assert mark(fleet, 'fork', label='in_progress')['label'] == 'in_progress'
    assert len(stored(fleet)) == 2
    assert change(fleet, 'new', {'name': 'New', 'color': 'blue'})[-1]['id'] == 'new'
    assert change(fleet, 'new', None) == DEFAULTS
    assert mark(fleet, 'fork', label=None) is None
    assert mark(fleet, 'sibling', label='done')
    delete(fleet.a, 'root')
    assert mark(fleet, 'one', label='done')  # Removing the deleted session's mark made room.
    assert [row[1] for row in stored(fleet)] == ['one', 'sibling']


def test_concurrent_writes_and_reads_all_succeed(fleet):
    jobs = [(sid, fields) for sid in ('fork', 'root', 'sibling', 'default-sid')
            for fields in ({'label': 'done'}, {'unread': True})]
    with ThreadPoolExecutor(len(jobs) * 2) as pool:
        writes = [pool.submit(post, fleet, sid, **fields) for sid, fields in jobs]
        reads = [pool.submit(fleet.client.get, '/session-marks') for _ in jobs]
        assert {job.result().status_code for job in writes + reads} == {200}
    assert [row[2:] for row in stored(fleet)] == [('done', 1)] * 4


def test_only_the_label_list_ids_label_unread_and_time_are_stored(fleet):
    with writer(fleet.a) as store:
        store.persistence.sessions.set_title('fork', 'PRIVATE-TITLE-CANARY')
    mark(fleet, 'fork', label='done')
    columns = {table: [row[1] for row in query(fleet, f'PRAGMA table_info({table})')]
               for table, in query(fleet, "SELECT name FROM sqlite_schema WHERE type='table'")}
    assert columns == {'labels': ['position', 'id', 'name', 'color', 'auto'],
                       'marks': ['profile', 'session_id', 'label', 'unread', 'updated_at_ms']}
    assert b'PRIVATE-TITLE-CANARY' not in store_path(fleet).read_bytes()

def test_labels_are_added_changed_and_removed_in_creation_order(fleet):
    first = {'id': 'first', 'name': 'First', 'color': 'blue', 'auto': False}
    second = {'id': 'a-2', 'name': '第二', 'color': 'pink', 'auto': False}
    assert change(fleet, 'first', {'name': 'First', 'color': 'blue'}) == [*DEFAULTS, first]
    assert change(fleet, 'a-2', {'name': '第二', 'color': 'pink'}) == [*DEFAULTS, first, second]
    assert change(fleet, 'first', {'name': 'Renamed'})[3] == {**first, 'name': 'Renamed'}
    assert change(fleet, 'first', {'color': 'gray'})[3] == {**first, 'name': 'Renamed', 'color': 'gray'}
    after = change(fleet, 'first', {'name': 'Both', 'color': 'cyan'})
    assert after == [*DEFAULTS, {**first, 'name': 'Both', 'color': 'cyan'}, second]
    assert labels(fleet) == after
    assert change(fleet, 'first', None) == [*DEFAULTS, second]
    assert change(fleet, 'first', {'name': 'First', 'color': 'blue'}) == [*DEFAULTS, second, first]


def test_a_builtin_can_be_renamed_and_given_its_own_name_back(fleet):
    assert change(fleet, 'needs_reply', {'name': 'Waiting'})[1] == {**DEFAULTS[1], 'name': 'Waiting'}
    assert change(fleet, 'needs_reply', {'color': 'pink'})[1] == {**DEFAULTS[1], 'name': 'Waiting', 'color': 'pink'}
    assert change(fleet, 'needs_reply', {'name': None, 'color': 'red'}) == DEFAULTS


def test_a_removed_builtin_needs_a_name_and_a_color_to_return(fleet):
    kept = [DEFAULTS[0], DEFAULTS[2]]
    assert change(fleet, 'needs_reply', None) == kept
    for label in ({'color': 'red'}, {'name': 'Back'}, {'name': None, 'color': 'red'}):
        assert post_label(fleet, 'needs_reply', label).status_code == 422
    assert labels(fleet) == kept
    assert change(fleet, 'needs_reply', {'name': 'Back', 'color': 'red'}) == [
        *kept, {**DEFAULTS[1], 'name': 'Back'}]
    assert change(fleet, 'needs_reply', {'name': None})[-1] == DEFAULTS[1]


def test_the_list_may_be_empty_and_stays_empty(fleet):
    for label in DEFAULTS:
        change(fleet, label['id'], None)
    assert labels(fleet) == []
    assert post(fleet, 'fork', label='done').status_code == 409
    assert mark(fleet, 'fork', unread=True)['label'] is None
    assert labels(fleet) == []


def test_removing_an_unknown_label_changes_nothing(fleet):
    row = mark(fleet, 'fork', label='done')
    assert change(fleet, 'unknown', None) == DEFAULTS
    assert listed(fleet) == [row]


def test_removing_a_label_clears_it_from_every_profile(fleet):
    fixture_store(fleet.b, ('only-beta', 'cli'), ('beta-unread', 'cli'))
    change(fleet, 'custom', {'name': 'Custom', 'color': 'blue'})
    for sid in ('fork', 'only-beta'):
        mark(fleet, sid, label='custom')
    for sid in ('root', 'beta-unread'):
        mark(fleet, sid, label='custom', unread=True)
    other = mark(fleet, 'default-sid', label='done')
    before = time.time_ns() // 1_000_000
    assert change(fleet, 'custom', None) == DEFAULTS
    assert stored(fleet) == [('alpha', 'root', None, 1), ('beta', 'beta-unread', None, 1), ('default', 'default-sid', 'done', 0)]
    rows = {row['session_id']: row for row in listed(fleet)}
    assert rows['default-sid'] == other
    assert all(rows[sid]['updated_at_ms'] >= before for sid in ('root', 'beta-unread'))


def test_a_removal_that_fails_midway_keeps_the_label_and_its_marks(fleet):
    mark(fleet, 'fork', label='done')
    mark(fleet, 'root', label='done', unread=True)
    db = sqlite3.connect(store_path(fleet))
    with db:
        db.execute("CREATE TRIGGER stop BEFORE UPDATE ON marks BEGIN SELECT RAISE(ABORT,'stop'); END")
    db.close()
    before = store_path(fleet).read_bytes()
    assert post_label(fleet, 'done', None).status_code == 503
    assert store_path(fleet).read_bytes() == before


def test_a_mark_accepts_only_a_listed_label(fleet):
    change(fleet, 'custom', {'name': 'Custom', 'color': 'blue'})
    row = mark(fleet, 'fork', label='custom')
    assert row['label'] == 'custom' and listed(fleet) == [row]
    change(fleet, 'custom', None)
    before = store_path(fleet).read_bytes()
    for label in ('custom', 'unknown'):
        reply = post(fleet, 'fork', label=label, unread=True)
        assert (reply.status_code, reply.json()['detail']) == (409, 'label not found')
    assert store_path(fleet).read_bytes() == before


def test_a_removal_cannot_slip_between_the_label_check_and_the_mark(fleet, monkeypatch):
    change(fleet, 'custom', {'name': 'Custom', 'color': 'blue'})
    monkeypatch.setattr(fleet.api._marks, '_TIMEOUT', .05)
    real_chain, real_find, removals = fleet.api._status.read_chain, fleet.api._find_rows, []

    def during_the_write(store, sid):
        removals.append(post_label(fleet, 'custom', None).status_code)
        return real_chain(store, sid)

    def after_the_owner_search(root, ids):
        found = real_find(root, ids)
        removals.append(post_label(fleet, 'custom', None).status_code)
        return found
    with monkeypatch.context() as patched:
        patched.setattr(fleet.api._status, 'read_chain', during_the_write)
        assert mark(fleet, 'fork', label='custom')['label'] == 'custom'
    monkeypatch.setattr(fleet.api, '_find_rows', after_the_owner_search)
    assert post(fleet, 'root', label='custom').status_code == 409
    assert removals == [503, 200] and stored(fleet) == []


def test_at_most_ten_labels(fleet):
    for number in range(7):
        change(fleet, f'extra-{number}', {'name': f'Extra {number}', 'color': 'blue'})
    full = labels(fleet)
    reply = post_label(fleet, 'eleventh', {'name': 'Eleventh', 'color': 'blue'})
    assert (reply.status_code, reply.json()['detail']) == (409, 'too many labels')
    assert labels(fleet) == full and len(full) == 10
    assert change(fleet, 'extra-0', {'name': 'Extra 0', 'color': 'blue'}) == full
    assert change(fleet, 'extra-0', {'color': 'red'})[3]['color'] == 'red'
    change(fleet, 'done', None)
    assert len(change(fleet, 'eleventh', {'name': 'Eleventh', 'color': 'blue'})) == 10


@pytest.mark.parametrize('name', ['x', 'x' * 16, '標' * 16, '🚀' * 16, '👩\u200d💻 code', 'two words'])
def test_accepted_names(fleet, name):
    assert change(fleet, 'new', {'name': name, 'color': 'blue'})[-1]['name'] == name
    assert labels(fleet)[-1]['name'] == name


@pytest.mark.parametrize('color', ['red', 'orange', 'yellow', 'green', 'cyan', 'blue', 'purple', 'pink', 'gray'])
def test_accepted_colors(fleet, color):
    assert change(fleet, 'x' * 64, {'name': 'New', 'color': color})[-1]['color'] == color


NEW = {'name': 'New', 'color': 'blue'}


@pytest.mark.parametrize('body', [
    *({'id': value, 'label': NEW} for value in ('', 'New', '-new', '_new', 'a b', 'new\n', 'é', '\ud800', 'x' * 65, None, 7)),
    *({'id': 'new', 'label': {**NEW, 'name': value}} for value in (
        '', ' ', ' New', 'New ', '\u3000New', 'x' * 17, '標' * 17, '🚀' * 17, 'a\nb', 'a\x00b', 'a\x7fb', 'a\x85b', 'a\ud800b', 7)),
    *({'id': 'new', 'label': {**NEW, 'color': value}} for value in ('', 'Blue', 'black', '#ff0000', None, 7, ['blue'])),
    {'id': 'new', 'label': {'name': 'New'}},
    {'id': 'new', 'label': {'color': 'blue'}},
    {'id': 'new', 'label': {**NEW, 'name': None}},
    {'id': 'done', 'label': {'color': None}},
    {'id': 'done', 'label': {}},
    {'id': 'done', 'label': {**NEW, 'extra': 1}},
    {'id': 'done', 'label': {'auto': True, 'extra': 1}},
    *({'id': 'done', 'label': {'auto': value}} for value in (None, 0, 1, 'true', 'false', [True])),
    {'id': 'new', 'label': {'auto': True}},
    {'id': 'new', 'label': {'name': 'New', 'auto': True}},
    {'id': 'done', 'label': NEW, 'profile': 'alpha'},
    {'id': 'done', 'label': None, 'extra': None},
    {'id': 'done', 'label': 'done'},
    {'id': 'done', 'label': float('nan')},
    {'id': 'done', 'label': None, '\ud800': 1},
    {'id': 'done'},
    {'label': NEW},
    [],
])
def test_invalid_label_bodies(fleet, body):
    assert send(fleet, '/session-labels', body).status_code == 422
    assert labels(fleet) == DEFAULTS


def test_label_changes_open_no_profile_store(fleet, monkeypatch):
    mark(fleet, 'fork', label='done')

    def refused(*_, **__):
        raise AssertionError('profile store opened')
    monkeypatch.setattr(fleet.api._status, 'open_persistence_reader', refused)
    change(fleet, 'new', NEW)
    change(fleet, 'done', None)
    assert stored(fleet) == []


def test_reading_schema_1_reports_the_defaults_and_leaves_it_unchanged(fleet):
    before = schema_1(fleet)
    assert labels(fleet) == DEFAULTS
    assert [(row['session_id'], row['label'], row['unread'], row['updated_at_ms']) for row in listed(fleet)] == [
        ('default-sid', 'needs_reply', False, 14), ('fork', 'done', False, 11), ('root', None, True, 12)]
    assert store_path(fleet).read_bytes() == before


def test_the_first_label_change_migrates_and_keeps_every_mark(fleet):
    schema_1(fleet)
    assert change(fleet, 'new', NEW) == [*DEFAULTS, {'id': 'new', **NEW, 'auto': False}]
    assert query(fleet, 'SELECT * FROM marks ORDER BY profile,session_id') == OLD_MARKS
    assert query(fleet, 'PRAGMA user_version') == [(3,)]
    assert mark(fleet, 'fork', label='new')['label'] == 'new'


def test_the_first_mark_migrates_and_keeps_every_other_mark(fleet):
    schema_1(fleet)
    row = mark(fleet, 'sibling', label='done')
    assert query(fleet, 'SELECT * FROM marks ORDER BY profile,session_id') == sorted(
        [*OLD_MARKS, ('alpha', 'sibling', 'done', 0, row['updated_at_ms'])], key=lambda old: old[:2])
    assert query(fleet, 'PRAGMA user_version') == [(3,)]
    assert labels(fleet) == DEFAULTS


@pytest.mark.parametrize('old', [schema_1, schema_2])
def test_a_migrated_file_has_the_same_schema_as_a_new_one(fleet, old):
    mark(fleet, 'fork', label='done')
    schema = 'SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY name'
    new = query(fleet, schema)
    store_path(fleet).unlink()
    store_path(fleet).parent.rmdir()
    store_path(fleet).parent.parent.rmdir()
    old(fleet)
    change(fleet, 'done', {'color': 'blue'})
    assert query(fleet, schema) == new
    assert query(fleet, 'PRAGMA integrity_check') == [('ok',)]


@pytest.mark.parametrize('row', ["NULL,'x',NULL,1,1", "'p','x',NULL,0,1", "'p','x','done',2,1", "'p','x','done',0,NULL"])
def test_the_other_mark_constraints_remain(fleet, row):
    schema_1(fleet)
    change(fleet, 'done', {'color': 'blue'})
    with pytest.raises(sqlite3.IntegrityError):
        query(fleet, f'INSERT INTO marks VALUES({row})')


@pytest.mark.parametrize('failure', ['unknown label', 'incomplete label', 'broken store', 'late error'])
@pytest.mark.parametrize('old', [schema_1, schema_2])
def test_a_failing_first_write_leaves_the_old_file(fleet, monkeypatch, failure, old):
    before = old(fleet)

    def broken(*_):
        raise OSError('store went away')
    if failure == 'unknown label':
        assert post(fleet, 'fork', label='unknown').status_code == 409
    elif failure == 'incomplete label':
        assert post_label(fleet, 'new', {'name': 'New'}).status_code == 422
    elif failure == 'broken store':
        monkeypatch.setattr(fleet.api._status, 'read_chain', broken)
        assert post(fleet, 'fork', label='done').status_code == 503
    else:
        monkeypatch.setattr(fleet.api._marks, 'labels', broken)
        assert post_label(fleet, 'new', NEW).status_code == 503
    assert store_path(fleet).read_bytes() == before


def test_concurrent_label_edits_and_marks_stay_consistent(fleet):
    schema_1(fleet)
    change(fleet, 'removed', NEW)
    with ThreadPoolExecutor(12) as pool:
        edits = [pool.submit(post_label, fleet, f'new-{number}', NEW) for number in (1, 1, 2, 3)]
        edits.append(pool.submit(post_label, fleet, 'removed', None))
        marks = [pool.submit(post, fleet, sid, label='removed') for sid in ('fork', 'root', 'sibling', 'default-sid')]
        reads = [pool.submit(fleet.client.get, '/session-marks') for _ in range(3)]
        assert {job.result().status_code for job in edits + reads} == {200}
        assert {job.result().status_code for job in marks} <= {200, 409}
    assert sorted(label['id'] for label in labels(fleet)[3:]) == ['new-1', 'new-2', 'new-3']
    assert 'removed' not in {row[2] for row in stored(fleet)}


def test_reading_schema_2_reports_no_auto_label_and_leaves_it_unchanged(fleet):
    before = schema_2(fleet)
    assert labels(fleet) == OLD_LIST
    assert [(row['session_id'], row['label'], row['unread'], row['updated_at_ms']) for row in listed(fleet)] == [
        ('default-sid', 'needs_reply', False, 14), ('fork', 'custom', False, 11), ('root', None, True, 12)]
    assert store_path(fleet).read_bytes() == before


@pytest.mark.parametrize('route', ['label', 'mark'])
def test_the_first_write_upgrades_schema_2_and_keeps_everything(fleet, route):
    schema_2(fleet)
    expected_labels, expected_marks = OLD_LIST, OLD_MARKS_2
    if route == 'label':
        expected_labels = [*OLD_LIST[:2], {**OLD_LIST[2], 'auto': True}]
        assert change(fleet, 'custom', {'auto': True}) == expected_labels
    else:
        row = mark(fleet, 'sibling', label='custom')
        expected_marks = sorted([*OLD_MARKS_2, ('alpha', 'sibling', 'custom', 0, row['updated_at_ms'])], key=lambda old: old[:2])
    assert labels(fleet) == expected_labels
    assert query(fleet, 'SELECT * FROM marks ORDER BY profile,session_id') == expected_marks
    assert query(fleet, 'SELECT position,id,name,color FROM labels ORDER BY position') == OLD_LABELS
    assert query(fleet, 'PRAGMA user_version') == [(3,)]
    assert change(fleet, 'new', NEW)[-1]['id'] == 'new'


def auto(fleet):
    return [label['id'] for label in labels(fleet) if label['auto']]


def test_at_most_one_label_is_automatic(fleet):
    assert auto(fleet) == []
    assert change(fleet, 'done', {'auto': True}) == [*DEFAULTS[:2], {**DEFAULTS[2], 'auto': True}]
    assert change(fleet, 'in_progress', {'auto': True}) == [{**DEFAULTS[0], 'auto': True}, *DEFAULTS[1:]]
    assert change(fleet, 'in_progress', {'auto': True}) == [{**DEFAULTS[0], 'auto': True}, *DEFAULTS[1:]]
    change(fleet, 'done', {'auto': False})
    assert auto(fleet) == ['in_progress']  # Clearing another label leaves the setting alone.
    assert change(fleet, 'in_progress', {'auto': False}) == DEFAULTS
    with pytest.raises(sqlite3.IntegrityError):
        query(fleet, 'UPDATE labels SET auto=1')


def test_the_automatic_label_combines_with_name_and_color_and_survives_their_change(fleet):
    named = {**DEFAULTS[2], 'name': 'Doing', 'color': 'blue', 'auto': True}
    assert change(fleet, 'done', {'name': 'Doing', 'color': 'blue', 'auto': True})[2] == named
    assert change(fleet, 'done', {'color': 'pink'})[2] == {**named, 'color': 'pink'}
    assert change(fleet, 'new', {**NEW, 'auto': True})[2:] == [
        {**named, 'color': 'pink', 'auto': False}, {'id': 'new', **NEW, 'auto': True}]
    assert change(fleet, 'plain', NEW)[-1]['auto'] is False
    assert auto(fleet) == ['new']
    assert mark(fleet, 'fork', label='done') and post(fleet, 'fork', label='done').json()['labels'] == labels(fleet)


def test_removing_the_automatic_label_turns_the_setting_off(fleet):
    change(fleet, 'done', {'auto': True})
    assert change(fleet, 'done', None) == DEFAULTS[:2]
    assert change(fleet, 'done', {'name': 'Back', 'color': 'green'})[-1]['auto'] is False


def test_a_refused_label_keeps_the_automatic_one(fleet):
    change(fleet, 'done', {'auto': True})
    for number in range(7):
        change(fleet, f'extra-{number}', NEW)
    before = store_path(fleet).read_bytes()
    assert post_label(fleet, 'eleventh', {**NEW, 'auto': True}).status_code == 409
    assert store_path(fleet).read_bytes() == before and auto(fleet) == ['done']
