import {persistedSessionsFixture} from './session-list-fixture.mjs'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import {createPopoverFixture} from './popover-fixture.mjs'

const require=createRequire(process.env.HERMES_CHECKOUT+'/package.json')
const React=require('react'),jsx=require('react/jsx-runtime'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom')
const {QueryClient,QueryClientProvider,useQuery}=require('@tanstack/react-query')
const dom=new JSDOM('<div id="root"></div>')
globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true
const atom=value=>{const listeners=new Set();return {get:()=>value,set(next){value=next;for(const f of listeners)f()},subscribe(f){listeners.add(f);return()=>listeners.delete(f)}}}
const state={connectionId:atom('connection'),gatewayProfile:atom('socket-home'),gateway:atom('open'),profile:atom('focused-a'),focusedSessionOwner:atom({connectionId:'connection',profile:'focused-a'}),focusedStoredSessionId:atom('chat-a')}
const route={connectionId:'connection',profile:'alpha',targetProfile:'alpha',mode:'remote'}
const rpc=[],opens=[],restCalls=[],settings={hideOffline:false,showCron:false,developerMode:true,hiddenProfiles:[]}
const now=Date.now()/1000
const host={state,profiles:{list:async()=>({profiles:[{name:'alpha'}]})},profileRoutes:async()=>[route],request:async()=>({}),openSession:async(...args)=>opens.push(args),requestProfile:async(r,m,p)=>{
 rpc.push([r,m,p]);assert.deepEqual(r,route)
 if(m==='session.list')return {scope:p.scope,sessions:p.scope==='live'?[]:[{id:'one',title:'Older',last_active_at:now-100},{id:'two',title:'Recently active',last_active_at:now-10,started_at:now-200},{id:'three',title:'Untimed'}]}
 return {sessions:[],projects:[]}
}}
const sdk={host,useValue:a=>React.useSyncExternalStore(a.subscribe,a.get,a.get),useQuery,useGatewayActivationEpoch:()=>4,gatewayActivationEpoch:()=>4,...createPopoverFixture(React)}
host.listPersistedSessions=persistedSessionsFixture(host)
const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8'))
await mod.link(name=>{const exports=name==='@hermes/plugin-sdk'?sdk:name==='react'?React:jsx;return new SyntheticModule(Object.keys(exports),function(){for(const [key,value] of Object.entries(exports))this.setExport(key,value)})})
await mod.evaluate()
const snapshot={version:2,source_root:'default',source_id:'fixture',server_epoch:'boot',profiles:[{profile:'alpha',status:'ok',database_id:'db',high_water:1,truncated:false,rows:[{seq:1,admission_id:'turn',session_id:'two',session_source:'desktop',status:'started',outcome:null,generation:1}]}]}
const idle={profile:'alpha',online:true,state:'idle',idle_since:now-123,status_observation:'fresh_shared_gateway_zero_observed_owner_work'},uncertain={profile:'alpha',online:true,state:'online_unobserved',busy:null,idle_since:null,status_observation:'fresh_shared_gateway_no_observed_owner_work',shared_gateway_observation:'positive'}
let completeReads=0,statusReads=0,statusGate,snapshotGate,contribution
const rest=async(path,opts)=>{
 restCalls.push(path)
 if(path==='/row-owners')return {owners:{},sources:{}}
 if(path==='/status'){
  assert.deepEqual(opts,{method:'GET',timeoutMs:10000})
  if(++statusReads===1)return [idle]
  await statusGate;return [uncertain]
 }
 assert.equal(path,'/completion-snapshot');assert.deepEqual(opts,{method:'GET',timeoutMs:30000})
 if(++completeReads===1)throw Error('transient gateway startup failure')
 if(completeReads>2){await snapshotGate;const next=structuredClone(snapshot);Object.assign(next.profiles[0].rows[0],{status:'terminal',outcome:'completed'});return next}
 return structuredClone(snapshot)
}
const storage=new Map([['display-settings-v1',settings]])
mod.namespace.default.register({rest,storage:{get:async k=>storage.get(k),set:async(k,v)=>storage.set(k,structuredClone(v))},register:c=>contribution=c})
// Hosts without paneVisibility keep the rail on 'main', the only role ⌘B does not fold.
{const {placement,headerVeto,uncloseable,dock}=contribution.data;assert.deepEqual({placement,headerVeto,uncloseable,dock},{placement:'main',headerVeto:true,uncloseable:true,dock:{pane:'workspace',pos:'left'}});assert.ok(contribution.order>0)}
// With it, the rail is 'left' (refuses dragged sessions) while the native list shows and 'main' while it is hidden.
{const list=atom(true),seen=[],stops=[],asked=[];host.paneVisibility=id=>{asked.push(id);return list}
 mod.namespace.default.register({storage:{get:async()=>null,set:async()=>{}},register:c=>seen.push(c),onDispose:f=>stops.push(f)});delete host.paneVisibility
 list.set(false);list.set(false);list.set(true)
 assert.deepEqual(asked,['sessions']);assert.deepEqual(seen.map(c=>c.data.placement),['left','main','left'])
 assert.equal(new Set(seen.map(c=>c.render)).size,1,'one render reference keeps the rail mounted')
 stops.forEach(f=>f());list.set(false);assert.equal(seen.length,3,'unload stops following the native list')}
const client=new QueryClient(),root=createRoot(document.getElementById('root'))
const cache=key=>client.getQueryCache().findAll({queryKey:['sessioncrew',key]})
const rowTitles=()=>[...document.querySelectorAll('[data-recent-row] strong')].map(x=>x.textContent)
const elapsed=()=>document.querySelector('[data-idle-minutes],[data-elapsed-minutes]')?.textContent
async function until(predicate,label){const limit=Date.now()+4500;while(Date.now()<limit){await React.act(async()=>{await new Promise(r=>setTimeout(r,5))});if(predicate())return}throw Error(label+': '+document.body.textContent)}
try {
 await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},contribution.render())))
 await until(()=>elapsed()==='0h2m','initial idle history')
 await until(()=>cache('completion-snapshot')[0]?.state.status==='success','completion auto-retries')
 assert.equal(completeReads,2)
 assert.equal(cache('completion-snapshot')[0].options.refetchInterval,15000,'completion polling remains enabled after errors')
 assert.equal(cache('status')[0].options.refetchInterval,5000)
 const avatar=document.querySelector('.profile-rail-hit')
 await React.act(async()=>avatar.click())
 await until(()=>rowTitles().length===3,'foreign-owner recents render')
 assert.deepEqual(rowTitles(),['Recently active','Older','Untimed'])
 assert.deepEqual(cache('recent')[0].state.data.rows.map(r=>r.last_activity_at),[now-10,now-100,null])
 assert.ok(rpc.filter(([,m])=>m==='session.list').every(([r])=>r===route))
 assert.equal(document.querySelector('[role="alert"]'),null)
 assert.ok(!restCalls.includes('/recent-activity'))
 const keys=['status','completion-snapshot','roster','recent']
 const before=keys.map(key=>cache(key)[0])
 let releaseStatus,releaseSnapshot
 statusGate=new Promise(r=>releaseStatus=r);snapshotGate=new Promise(r=>releaseSnapshot=r)
 let inflight
 await React.act(async()=>{inflight=Promise.all(keys.slice(0,2).map(key=>client.refetchQueries({queryKey:['sessioncrew',key]},{throwOnError:true})))})
 await until(()=>statusReads===2&&completeReads===3,'both fleet reads in flight')
 await React.act(async()=>{state.profile.set('focused-b');state.focusedSessionOwner.set({connectionId:'connection',profile:'focused-b'});state.focusedStoredSessionId.set('chat-b')})
 assert.deepEqual(keys.map(key=>cache(key)),before.map(query=>[query]),'focus change does not re-key any fleet query')
 assert.equal(elapsed(),'0h2m')
 await React.act(async()=>{releaseStatus()})
 await until(()=>document.querySelector('.profile-rail-hit')?.dataset.stateName==='online_unobserved','in-flight status completed')
 assert.equal(elapsed(),'0h2m','unobserved status retains the idle history across focus change')
 await React.act(async()=>{releaseSnapshot();await inflight})
 await until(()=>document.querySelector('[data-session-completion-badge]'),'completion was compared against the retained baseline')
 assert.equal(statusReads,2);assert.equal(completeReads,3)
 await React.act(async()=>document.querySelector('[data-recent-row]').click())
 assert.deepEqual(opens,[['two',{route,intent:'in-place'}]])
 console.log('PASS v1: stable fleet query scope/history, native recent rows and cross-owner open, bounded completion recovery')
} finally {
 await React.act(async()=>root.unmount());client.clear();dom.window.close()
}
