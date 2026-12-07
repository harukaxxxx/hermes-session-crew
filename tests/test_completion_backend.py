import importlib.util
import sqlite3
from pathlib import Path
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]

def load():
    assert (ROOT / 'dashboard/plugin_api.py').is_file(), 'completion snapshot backend not implemented'
    spec = importlib.util.spec_from_file_location('sessioncrew_api', ROOT / 'dashboard/plugin_api.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module

def db(home):
    home.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(home / 'state.db')
    conn.executescript('''CREATE TABLE sessions(id TEXT PRIMARY KEY, source TEXT NOT NULL);
      CREATE TABLE session_admissions(seq INTEGER PRIMARY KEY, admission_id TEXT, target_session_id TEXT, status TEXT, outcome TEXT, generation INTEGER);
      INSERT INTO sessions VALUES ('same','desktop'), ('child','subagent');
      INSERT INTO session_admissions VALUES (1,'old','same','terminal','completed',1),
        (2,'pending','same','started',NULL,2), (3,'nope','same','terminal','interrupted',3),
        (4,'child-turn','child','terminal','completed',1);''')
    conn.commit()
    conn.close()

def test_root_snapshot_only_metadata_and_known_session_ownership(tmp_path):
    api = load()
    db(tmp_path)
    db(tmp_path / 'profiles' / 'alpha')
    (tmp_path / 'profiles' / 'broken').mkdir(parents=True)
    (tmp_path / 'profiles' / 'broken' / 'state.db').write_text('bad database')
    result = api.collect_snapshot(tmp_path, limit=20)
    assert {p['profile'] for p in result['profiles']} == {'default','alpha','broken'}
    for p in result['profiles']:
        if p['profile'] == 'broken':
            assert p['status'] == 'unavailable'
            continue
        assert p['status'] == 'ok' and not p['truncated']
        assert [row['admission_id'] for row in p['rows']] == ['old','pending','nope']
        assert p['rows'][1] == {'seq':2,'admission_id':'pending','session_id':'same','session_source':'desktop','status':'started','outcome':None,'generation':2,'session_kind':None}
        assert p['high_water'] == 3
        assert all(set(row)=={'seq','admission_id','session_id','session_source','status','outcome','generation','session_kind'} for row in p['rows'])

def test_snapshot_caps_and_preserves_unknown_not_fake_empty(tmp_path):
    api=load();db(tmp_path)
    result=api.collect_snapshot(tmp_path,limit=2)['profiles'][0]
    assert result['truncated'] is True and result['high_water']==3
    assert [x['seq'] for x in result['rows']]==[2,3]

def test_snapshot_exposes_preexisting_started_to_completed_transition(tmp_path):
    api=load();db(tmp_path)
    before=api.collect_snapshot(tmp_path,limit=20)['profiles'][0]
    conn=sqlite3.connect(tmp_path/'state.db');conn.execute("UPDATE session_admissions SET status='terminal',outcome='completed' WHERE admission_id='pending'");conn.commit();conn.close()
    after=api.collect_snapshot(tmp_path,limit=20)['profiles'][0]
    b=next(x for x in before['rows'] if x['admission_id']=='pending');a=next(x for x in after['rows'] if x['admission_id']=='pending')
    assert b['seq']==a['seq']==2 and b['status']=='started' and a['status']=='terminal' and a['outcome']=='completed'

def test_snapshot_classifies_cron_beyond_recent_session_limit(tmp_path):
    api=load();db(tmp_path)
    conn=sqlite3.connect(tmp_path/'state.db')
    conn.execute("INSERT INTO sessions VALUES ('cron-old','cron')")
    conn.execute("INSERT INTO session_admissions VALUES (5,'cron-turn','cron-old','terminal','completed',1)")
    conn.executemany('INSERT INTO sessions VALUES (?,?)', [(f'extra-{i}','desktop') for i in range(250)])
    conn.commit();conn.close()
    row=next(r for r in api.collect_snapshot(tmp_path,limit=20)['profiles'][0]['rows'] if r['admission_id']=='cron-turn')
    assert row['session_id']=='cron-old' and row['session_source']=='cron'


def kind_db(home):
    home.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(home / 'state.db')
    conn.executescript('''CREATE TABLE sessions(id TEXT PRIMARY KEY, source TEXT NOT NULL, parent_session_id TEXT, end_reason TEXT,
        model_config TEXT, title TEXT, hidden INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE session_admissions(seq INTEGER PRIMARY KEY, admission_id TEXT, target_session_id TEXT, status TEXT, outcome TEXT, generation INTEGER);''')
    conn.executemany('INSERT INTO sessions VALUES (?,?,?,?,?,?,?)', [
        ('bot', 'tui', None, 'compression', '{"follow_profile_config": true}', 'Bot Chat', 1),
        ('bot2', 'tui', 'bot', 'compression', '{"follow_profile_config": true}', None, 0),
        ('bot3', 'tui', 'bot2', None, None, None, 0),
        ('group', 'bot_room', None, None, '{"follow_profile_config": true}', 'Group: room', 1),
        ('group-tui', 'tui', None, 'compression', '{"follow_profile_config": true}', 'Group: a · b', 1),
        ('group-tip', 'tui', 'group-tui', None, None, None, 0),
        ('plain', 'desktop', None, None, None, 'Bot Chat ideas', 0),
        ('branch', 'tui', 'bot', None, '{"_branched_from": "bot"}', 'Branch', 0),
        ('hidden-other', 'cli', None, None, None, 'Something', 1),
        ('loop-a', 'tui', 'loop-b', 'compression', None, None, 0),
        ('loop-b', 'tui', 'loop-a', 'compression', None, None, 0),
    ])
    ids = ['bot', 'bot3', 'group', 'group-tip', 'plain', 'branch', 'hidden-other', 'loop-a']
    conn.executemany('INSERT INTO session_admissions VALUES (?,?,?,?,?,?)',
                     [(i + 1, f'a-{sid}', sid, 'terminal', 'completed', 1) for i, sid in enumerate(ids)])
    conn.commit()
    conn.close()


def test_snapshot_classifies_bot_chat_lineage_and_hidden_plumbing(tmp_path):
    api = load(); kind_db(tmp_path)
    rows = {r['session_id']: r for r in api.collect_snapshot(tmp_path, limit=20)['profiles'][0]['rows']}
    assert rows['bot']['session_kind'] == 'bot_chat'
    assert rows['bot3']['session_kind'] == 'bot_chat', 'compression continuation resolves to the Bot Chat root'
    assert rows['group']['session_kind'] == 'hidden' and rows['group']['session_source'] == 'bot_room'
    assert rows['group-tip']['session_kind'] == 'hidden', 'unhidden continuation inherits the hidden group root'
    assert rows['plain']['session_kind'] is None, 'only the exact title is canonical'
    assert rows['branch']['session_kind'] is None, 'an explicit branch is not part of the Bot Chat lineage'
    assert rows['hidden-other']['session_kind'] == 'hidden'
    assert rows['loop-a']['session_kind'] is None, 'cyclic lineage is bounded'


def test_session_kind_budget_and_legacy_schema(tmp_path, monkeypatch):
    api = load(); kind_db(tmp_path)
    # Newest admissions classify first: loop-a + loop-b (2 lookups), hidden-other (1), then the budget is spent.
    monkeypatch.setattr(api, '_KIND_LOOKUPS', 3)
    rows = {r['session_id']: r for r in api.collect_snapshot(tmp_path, limit=20)['profiles'][0]['rows']}
    assert rows['hidden-other']['session_kind'] == 'hidden'
    assert rows['bot']['session_kind'] is None and rows['group']['session_kind'] is None, 'exhausted budget fails to unknown, not to a kind'
    monkeypatch.setattr(api, '_KIND_LOOKUPS', 4096); monkeypatch.setattr(api, '_KIND_DEPTH', 2)
    rows = {r['session_id']: r for r in api.collect_snapshot(tmp_path, limit=20)['profiles'][0]['rows']}
    assert rows['bot3']['session_kind'] is None and rows['bot']['session_kind'] == 'bot_chat'
    legacy = tmp_path / 'legacy'; db(legacy)
    assert {r['session_kind'] for r in api.collect_snapshot(legacy, limit=20)['profiles'][0]['rows']} == {None}


def test_http_route_root_and_named_gate(monkeypatch,tmp_path):
    api=load();db(tmp_path);db(tmp_path/'profiles'/'alpha');db(tmp_path/'profiles'/'beta')
    monkeypatch.setattr(api,'get_default_hermes_root',lambda:tmp_path)
    app=FastAPI();app.include_router(api.router,prefix='/api/plugins/sessioncrew');client=TestClient(app)
    for home in (tmp_path, tmp_path/'profiles'/'alpha', tmp_path/'profiles'/'beta'):
        monkeypatch.setattr(api,'get_hermes_home',lambda:home)
        response=client.get('/api/plugins/sessioncrew/completion-snapshot')
        assert response.status_code==200
        assert response.json()['profiles'][0]['rows'][0]['admission_id']=='old'
        assert response.json()['source_root']=='default'


def test_unrecognized_runtime_forbidden(monkeypatch,tmp_path):
    api=load();monkeypatch.setattr(api,'get_default_hermes_root',lambda:tmp_path);monkeypatch.setattr(api,'get_hermes_home',lambda:tmp_path/'arbitrary')
    try:api.snapshot()
    except HTTPException as exc:assert exc.status_code==403
    else:raise AssertionError('unknown runtime must not execute fleet scan')
