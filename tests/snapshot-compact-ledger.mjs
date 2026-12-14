import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {test} from 'node:test'
import {createPopoverFixture} from './popover-fixture.mjs'
import {SourceTextModule,SyntheticModule} from 'node:vm'

const require=createRequire((process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT)+'/package.json')
const React=require('react'),{createRoot}=require('react-dom/client'),jsx=require('react/jsx-runtime')
const {JSDOM}=require('jsdom'),{useQuery,QueryClient,QueryClientProvider}=require('@tanstack/react-query')
const dom=new JSDOM('<div id="root"></div>',{url:'https://fixture.invalid'})
Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true})
const key='completion-snapshot-v2',atom=v=>({get:()=>v})
const sdk={host:{state:{connectionId:atom('conn'),gatewayProfile:atom('default')}},useValue:a=>a.get(),useQuery,...createPopoverFixture(React)}
const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8')+'\nexport {useCompletion}')
await mod.link(spec=>{const obj=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)})})
await mod.evaluate()
const preferences={observe:()=>{}},hiddenSources=new Set()
const turn=(seq,status='terminal',session_source='desktop')=>({seq,admission_id:`turn-${seq}-${'a'.repeat(36)}`,session_id:`session-${seq}-${'s'.repeat(36)}`,session_source,status,outcome:status==='terminal'?'completed':null,generation:1})
const history=(start,end)=>Array.from({length:end-start+1},(_,i)=>turn(start+i))
const owner=(rows,{profile='alpha',database_id='db',truncated=false}={})=>({profile,status:'ok',database_id,truncated,high_water:rows.at(-1)?.seq??0,rows})
const coverage=profiles=>({source:JSON.stringify(['conn','source','epoch']),profiles:profiles.map(p=>({owner:p.profile,database_id:p.database_id,high_water:p.high_water,rows:p.rows}))})
const ids=rows=>rows.map(x=>JSON.parse(x.key)[4])

async function fixture(t,profiles,seed){
 const snapshot={version:2,source_root:'default',source_id:'source',server_epoch:'epoch',profiles}
 const local=window.localStorage;local.clear();if(seed)local.setItem(key,JSON.stringify(seed))
 let current,writes=0,reads=0,renders=0
 const storage={get:async k=>{assert.equal(k,key);reads++;return JSON.parse(local.getItem(k))??undefined},set:async(k,v)=>{assert.equal(k,key);writes++;local.setItem(k,JSON.stringify(v))}}
 const rest=async p=>{assert.equal(p,'/completion-snapshot');return structuredClone(snapshot)}
 const client=new QueryClient({defaultOptions:{queries:{retry:false}}}),root=createRoot(document.getElementById('root'))
 function Probe(){renders++;current=mod.namespace.useCompletion(storage,rest,{connection:'conn',profile:'default',epoch:null,generation:0},true,hiddenSources,preferences);return null}
 async function until(fn){for(let i=0;i<150;i++){if(fn())return;await React.act(async()=>{await new Promise(resolve=>setTimeout(resolve,4))})}assert.fail('completion hook did not settle')}
 t.after(async()=>{await React.act(async()=>root.unmount());client.clear()})
 await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},React.createElement(Probe))))
 await until(()=>current.coverageReady)
 return {get ledger(){return JSON.parse(local.getItem(key))},get bytes(){return Buffer.byteLength(local.getItem(key))},get io(){return {writes,reads}},get current(){return current},async update(next){snapshot.profiles=next;const n=renders;await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','completion-snapshot']}));await until(()=>renders>=n+2)}}
}

const largeHistory=()=>[owner([...history(1,1997),turn(1998,'queued'),turn(1999,'started'),turn(2000,'unknown')]),owner(history(1,2000),{profile:'beta'}),owner(history(1,1000),{profile:'gamma'})]

test('5000 rows store only pending coverage; identical polls do not write or read back',async t=>{
 const profiles=largeHistory(),f=await fixture(t,profiles)
 const full=Buffer.byteLength(JSON.stringify({version:2,rows:[],coverage:coverage(profiles)}))
 assert.ok(f.bytes<50000&&f.bytes<full/10,`${full} → ${f.bytes} bytes`)
 assert.deepEqual(f.ledger.coverage.profiles.map(p=>p.rows.map(r=>r.status)),[['queued','started','unknown'],[],[]])
 assert.deepEqual(f.ledger.rows,[])
 assert.deepEqual(f.io,{writes:1,reads:2})
 await f.update(profiles)
 assert.deepEqual(f.io,{writes:1,reads:2})
 t.diagnostic(`${full} → ${f.bytes} JSON bytes`)
})

test('legacy full coverage migrates on write and retains read state',async t=>{
 const profiles=largeHistory(),old=profiles[0].rows[0],legacyCoverage=coverage(profiles),source=legacyCoverage.source
 const row={key:JSON.stringify([source,'alpha','db',old.session_id,old.admission_id]),connection:'"conn"',source,owner:'alpha',database:'db',session:old.session_id,session_source:'desktop',last_known_session_source:'desktop',session_source_conflict:false,read:true}
 const f=await fixture(t,profiles,{version:2,rows:[row],coverage:legacyCoverage})
 assert.deepEqual(f.ledger.rows,[row]);assert.equal(f.ledger.coverage.profiles.flatMap(p=>p.rows).length,3)
 assert.deepEqual(f.io,{writes:1,reads:2});assert.equal(f.current.error,null)
})

test('truncated baseline and continuous window detect pending and new completions only',async t=>{
 const before=owner([...history(1,1999),turn(2000,'started','cron')],{truncated:true})
 const f=await fixture(t,[before]);assert.equal(f.current.covers('alpha'),true);assert.equal(f.current.error,null);assert.deepEqual(f.ledger.rows,[])
 const next=owner([...history(2,1999),turn(2000),turn(2001)],{truncated:true})
 await f.update([next]);assert.equal(f.current.error,null)
 assert.deepEqual(ids(f.ledger.rows),[turn(2000).admission_id,turn(2001).admission_id])
 assert.equal(f.ledger.rows[0].session_source_conflict,true);assert.deepEqual(f.ledger.coverage.profiles[0].rows,[])
 const contiguous=owner(history(2002,4001),{truncated:true});await f.update([contiguous])
 assert.equal(f.current.error,null);assert.equal(f.ledger.rows.length,2002,'exact high_water + 1 boundary keeps existing unread and admits new rows')
})

for(const reason of ['missing seq range','pending row before window'])test(`truncated window skips ${reason}`,async t=>{
 const missing=reason==='missing seq range',initial=missing?[turn(1)]:[turn(1,'started'),turn(2)]
 const f=await fixture(t,[owner(initial)])
 await f.update([owner(history(missing?3:2,missing?2002:2001),{truncated:true})])
 assert.equal(f.current.covers('alpha'),false);assert.ok(f.current.error);assert.deepEqual(f.ledger.rows,[])
 assert.equal(f.ledger.coverage.profiles[0].high_water,initial.at(-1).seq)
})

for(const reason of ['database change','high_water rollback','pending identity change'])test(`${reason} still quarantines unread`,async t=>{
 const f=await fixture(t,[owner([turn(1),turn(2,'started'),turn(3,'queued')])])
 await f.update([owner([turn(1),turn(2),turn(3,'queued')])]);assert.equal(f.current.has('alpha'),true)
 const next=reason==='database change'?owner([turn(1),turn(2),turn(3)],{database_id:'other-db'}):reason==='high_water rollback'?owner([turn(1),turn(2)]):owner([turn(1),turn(2),{...turn(3),session_id:'wrong'}])
 await f.update([next]);assert.ok(f.current.error);assert.equal(f.current.has('alpha'),false);assert.deepEqual(f.ledger.rows,[])
})
