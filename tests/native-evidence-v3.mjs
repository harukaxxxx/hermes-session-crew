import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {act,railFixture,until} from './phase2-rail-fixture.mjs'

// The old native integration scripts exercised the removed SQL/lease projection.
// Drive the current hooks, native store and FastAPI routes, then feed their exact
// HTTP payloads to the mounted rail. No network listener or live profile access.
const fixture = String.raw`
import json, os, sys, tempfile
from pathlib import Path

def forbidden(*args, **kwargs):
    raise AssertionError('unexpected real process probe')
os.kill = forbidden
import psutil
psutil.pid_exists = forbidden
psutil.Process = forbidden
sys.path.insert(0, sys.argv[1])
from hermes_fixture_store import use_hermes_checkout
use_hermes_checkout()
from pytest import MonkeyPatch
from test_status_reader import fleet, activated

with tempfile.TemporaryDirectory(prefix='sessioncrew-native-v3-') as directory, MonkeyPatch.context() as mp:
    f = fleet.__wrapped__(Path(directory), mp)
    a = activated(f)
    f.home[0] = f.b
    b = activated(f)
    f.home[0] = f.a
    snapshots = []
    def sample(home):
        f.home[0] = home
        routes = [f.client.get(path) for path in ('/status', '/completion-snapshot')]
        assert all(r.status_code == 200 for r in routes)
        snapshots.append([r.json() for r in routes])

    a.turn('same', 'first'); a.end('same', 'first')
    sample(f.root)
    f.home[0] = f.a
    a.turn('one', 'standalone-one-shot')
    a('subagent_start', parent_session_id='one', parent_turn_id='standalone-one-shot', child_session_id='child', child_subagent_id='child-tag')
    sample(f.a)
    a.turn('same', 'second'); a.turn('sibling', 'sibling')
    a('on_session_prompt', session_id='same', kind='sudo', prompt_id='private-test-key')
    sample(f.a)
    a('subagent_stop', parent_session_id='one', parent_turn_id='standalone-one-shot', child_session_id='child')
    a.end('one', 'standalone-one-shot')
    a('on_session_prompt_settled', session_id='same', kind='sudo', prompt_id='private-test-key', reason='cancelled')
    a.end('same', 'second')
    a.end('sibling', 'sibling', failed=True)
    f.home[0] = f.b
    b.turn('same', 'beta'); b.end('same', 'beta')
    sample(f.b)
    sample(f.root)
    print(json.dumps(snapshots))
`
const home=process.env.HERMES_CHECKOUT,tests=fileURLToPath(new URL('.',import.meta.url))
const result=spawnSync(home+'/.venv/bin/python',['-I','-B','-',tests],{
 input:fixture,encoding:'utf8',timeout:15000,env:{PATH:process.env.PATH,HOME:process.env.HOME,HERMES_AGENT_ROOT:home,TMPDIR:process.env.TMPDIR}
})
assert.equal(result.status,0,result.stderr||result.error?.message)
const phases=JSON.parse(result.stdout)
assert.equal(phases.length,5)
assert.ok(!result.stdout.includes('private-test-key'))
let stage=0
const f=await railFixture({names:['default','alpha','beta'],status:()=>phases[stage][0],completion:()=>phases[stage][1],exports:'\nexport {validateCompletionV3}'})
const state=name=>f.avatar(name)?.dataset.stateName
const avatar=(name,sel)=>f.avatar(name)?.closest('[data-avatar-stack]').querySelector(sel)
const ledger=name=>f.module.validateCompletionV3(phases[stage][1]).unreadLedger.entries.find(p=>p.profile===name)
const update=async(next,focus)=>{
 stage=next
 await act(async()=>{f.state.focusedSessionOwner.set(focus?{connectionId:'conn',profile:focus}:null)})
 await f.refresh('status');await f.refresh('completion-snapshot')
}
try{
 await f.mount();await until(()=>ledger('alpha')?.cursor===1)
 assert.equal(avatar('alpha','[data-completion-badge]'),null,'real historical journal is baseline')
 await until(()=>state('alpha')==='idle') // empty canonical live feed + trusted native journal
 await update(1,'alpha');await until(()=>state('alpha')==='working'&&avatar('alpha','[data-child-shadow]'))
 assert.equal(avatar('alpha','[data-running-count]'),null,'queued child is not a foreground turn')
 assert.equal(state('beta'),'idle','equal session IDs from another owner do not join')
 await update(2,'alpha');await until(()=>avatar('alpha','[data-avatar-waiting]')&&avatar('alpha','[data-running-count]')?.textContent==='x2')
 assert.equal(state('alpha'),'working','a waiting turn does not replace other working groups')
 await update(3,'beta');await until(()=>ledger('alpha')?.cursor===3&&ledger('beta')?.cursor===1&&avatar('alpha','[data-completion-badge]')&&avatar('beta','[data-completion-badge]'))
 assert.equal(avatar('alpha','[data-child-shadow]'),null);assert.equal(avatar('alpha','[data-avatar-waiting]'),null)
 assert.equal(state('alpha'),'idle');assert.equal(ledger('alpha').unread.length,1,'one-shot and failed turns cannot add dots')
 assert.ok(ledger('alpha').unread[0].observed_at_ms>0,'real router observation timestamp survives the renderer parser')
 assert.ok(!f.storageCalls.some(([,key])=>key==='completion-snapshot-v3'),'server ledger must not touch browser storage')
 await update(4,'default');assert.ok(avatar('alpha','[data-completion-badge]'));assert.ok(avatar('beta','[data-completion-badge]'))
 assert.ok(!f.restCalls.includes('/row-owners'))
 console.log('PASS guarded native hooks → disposable Hermes stores/FastAPI → mounted rail, named/default fleet identity, xN/hand/child transitions and completion')
}finally{await f.close()}
