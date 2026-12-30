import {persistedSessionsFixture} from './session-list-fixture.mjs'
import {createPopoverFixture} from './popover-fixture.mjs'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import assert from 'node:assert/strict'
const require=createRequire((process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT)+'/package.json')
const React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom'),jsx=require('react/jsx-runtime'),{useQuery,QueryClient,QueryClientProvider}=require('@tanstack/react-query')
const dom=new JSDOM('<div id="root"></div>',{url:'https://fixture.invalid'});globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true
const atom=v=>({get:()=>v,subscribe:()=>()=>{}})
const names=['plain','dot','hand','both','idle-old','idle-new','working','office-wait','offline']
const routes=names.map(profile=>({connectionId:'conn',mode:'remote',profile,targetProfile:profile}))
const active=Object.fromEntries(names.map(n=>[n,[]]))
const record=n=>({id:n,session_key:n,source:'cli',status:'waiting'})
const host={state:{gateway:atom('open'),connectionId:atom('conn'),gatewayProfile:atom('default')},profiles:{list:async()=>({profiles:names.map(name=>({name}))})},profileRoutes:async()=>routes,request:async()=>({found:false}),requestProfile:async(r,m,p)=>m==='session.active_list'?{sessions:structuredClone(active[r.profile])}:m==='session.list'?{scope:p.scope,sessions:[]}:{projects:[]}}
let saved={};const storage={get:async k=>saved[k],set:async(k,v)=>{saved[k]=structuredClone(v)}}
const snapshot={version:2,source_root:'default',source_id:'source',server_epoch:'epoch',profiles:names.map(profile=>({profile,status:'ok',database_id:'db-'+profile,high_water:0,truncated:false,rows:[]}))}
const status=names.map(profile=>({profile,online:profile!=='offline',state:profile==='working'?'working':profile==='office-wait'?'waiting':'idle',idle_since:profile==='idle-new'?50:profile==='idle-old'?10:20}))
const rest=async(p,opts)=>p==='/status'?structuredClone(status):p==='/row-owners'?{owners:Object.fromEntries(opts.body.ids.map(id=>[id,id])),sources:Object.fromEntries(opts.body.ids.map(id=>[id,'cli']))}:structuredClone(snapshot)
const sdk={host,useValue:a=>a.get(),useQuery,...createPopoverFixture(React)}
host.listPersistedSessions=persistedSessionsFixture(host)
const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8'));await mod.link(async spec=>{const o=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(o),function(){for(const [k,v] of Object.entries(o))this.setExport(k,v)})});await mod.evaluate()
let contribution,settingsPage;mod.namespace.default.register({storage,rest,register:x=>contribution=x,registerSettingsPage:x=>settingsPage=x});const client=new QueryClient({defaultOptions:{queries:{retry:false}}}),root=createRoot(document.getElementById('root'))
async function until(fn){const end=Date.now()+3000;while(Date.now()<end){await React.act(async()=>{await new Promise(r=>setTimeout(r,5))});if(fn())return}throw Error('fixture timeout: '+document.body.textContent)}
const entries=()=>[...document.querySelectorAll('.profile-rail-hit')].map(x=>({name:x.getAttribute('aria-label').split(' · ')[0].toLowerCase(),status:x.dataset.stateName,hand:!!x.closest('[data-avatar-stack]').querySelector('[data-avatar-waiting]'),dot:!!x.closest('[data-avatar-stack]').querySelector('[data-completion-badge]')}))
const order=()=>entries().map(x=>x.name)
try{
 await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},contribution.render(),settingsPage.render())))
 await until(()=>saved['completion-snapshot-v2']?.coverage&&order().length===names.length)
 for(const name of ['dot','both']){const p=snapshot.profiles.find(p=>p.profile===name);p.high_water=1;p.rows=[{seq:1,admission_id:name,session_id:name,status:'terminal',outcome:'completed',generation:1}]}
 const plain=snapshot.profiles.find(p=>p.profile==='plain');plain.high_water=1;plain.rows=[{seq:1,admission_id:'oneshot',session_id:'oneshot',session_source:'oneshot',status:'terminal',outcome:'completed',generation:1}]
 active.hand=[record('hand')];active.both=[record('both')]
 await React.act(async()=>{await client.refetchQueries({queryKey:['sessioncrew','completion-snapshot']});await client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']})})
 await until(()=>entries().filter(x=>x.hand).length===2&&entries().some(x=>x.name==='dot'&&x.dot))
 assert.deepEqual(order(),['working','office wait','hand','both','dot','idle new','plain','idle old','offline'],'status first, then visible hand, visible dot, and idle timestamp; office waiting is not an input hand')
 assert.equal(entries().find(x=>x.name==='both').dot,false,'hand hides retained unread')
 assert.equal(entries().find(x=>x.name==='plain').dot,false,'oneshot does not create profile attention priority')
 active.both=[]
 await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']}))
 await until(()=>entries().find(x=>x.name==='both')?.dot)
 assert.deepEqual(order(),['working','office wait','hand','dot','both','idle new','plain','idle old','offline'],'resolving input reveals unread and reorders by idle/index within dots')
 await React.act(async()=>[...document.querySelectorAll('.profile-rail-hit')].find(x=>x.getAttribute('aria-label').startsWith('Dot ·')).click())
 await until(()=>document.querySelector('[data-completion-read-all]'))
 await React.act(async()=>document.querySelector('[data-completion-read-all]').click())
 await until(()=>!entries().find(x=>x.name==='dot')?.dot)
 assert.deepEqual(order(),['working','office wait','hand','both','dot','idle new','plain','idle old','offline'],'final acknowledgement uses the clear time without clearing another profile')
 active.hand=[]
 await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']}))
 await until(()=>!entries().some(x=>x.hand))
 assert.deepEqual(order(),['working','office wait','both','dot','idle new','plain','idle old','hand','offline'],'hand removal does not restore a stale idle tie-break')
 await new Promise(r=>setTimeout(r,5))
 await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','status']}))
 await until(()=>order().indexOf('hand')<order().indexOf('idle old'))
 assert.deepEqual(order(),['working','office wait','both','dot','idle new','plain','hand','idle old','offline'],'fresh idle restores the idle tie-break')
 active.offline=[record('offline')]
 await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']}))
 await until(()=>entries().find(x=>x.name==='offline')?.hand)
 assert.equal(order().at(-1),'offline','a displayed hand cannot promote an offline avatar')
 assert.equal(entries().find(x=>x.name==='office wait').hand,false,'office waiting does not produce an avatar hand')
 const handStatus=status.find(p=>p.profile==='hand')
 for(const state of ['online_unobserved','unknown']){
  Object.assign(handStatus,{state,idle_since:null})
  await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','status']}))
  await until(()=>entries().some(x=>x.name==='hand'&&x.status===state))
  assert.deepEqual(order(),['working','office wait','both','dot','idle new','plain','idle old','hand','offline'],'without verified input, the original status order applies')
  active.hand=[record('hand')]
  await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']}))
  await until(()=>entries().some(x=>x.name==='hand'&&x.hand))
  assert.equal(entries().find(x=>x.name==='hand').status,state,'promoting a hand does not change the displayed status')
  assert.deepEqual(order(),['working','office wait','hand','both','dot','idle new','plain','idle old','offline'],`verified input beats idle and unread even with ${state} status`)
  active.hand=[]
  await React.act(async()=>client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting']}))
  await until(()=>entries().some(x=>x.name==='hand'&&!x.hand))
  assert.deepEqual(order(),['working','office wait','both','dot','idle new','plain','idle old','hand','offline'],'clearing the hand restores status order')
 }
 // Two online-but-unobserved red dots must sit above a plain 0h2m idle avatar.
 const dot=snapshot.profiles.find(p=>p.profile==='dot');dot.high_water=2;dot.rows.push({seq:2,admission_id:'new-dot',session_id:'new-dot',status:'terminal',outcome:'completed',generation:1})
 for(const name of ['dot','both','hand'])Object.assign(status.find(p=>p.profile===name),{state:'online_unobserved',idle_since:null})
 status.find(p=>p.profile==='idle-new').idle_since=Date.now()/1000-125
 active.hand=[record('hand')]
 const refresh=key=>React.act(async()=>client.refetchQueries({queryKey:['sessioncrew',key]}))
 await refresh('completion-snapshot');await refresh('status');await refresh('profile-input-waiting')
 await until(()=>entries().find(x=>x.name==='dot')?.dot&&entries().find(x=>x.name==='hand')?.hand&&entries().filter(x=>x.status==='online_unobserved').length===3)
 const avatar=name=>[...document.querySelectorAll('.profile-rail-hit')].find(x=>x.getAttribute('aria-label').split(' · ')[0].toLowerCase()===name)
 const minutes=(name,selector='[data-idle-minutes]')=>avatar(name).closest('[data-avatar-stack]').querySelector(selector)?.textContent??null
 const assertCounterexample=()=>{
  assert.deepEqual(order().slice(0,6),['working','office wait','hand','dot','both','idle new'],'verified hand > two unobserved red dots > plain idle')
  for(const name of ['dot','both'])assert.deepEqual(entries().find(x=>x.name===name),{name,status:'online_unobserved',hand:false,dot:true},'marker priority does not assert idle')
 }
 assert.equal(minutes('idle new'),null,'developer mode initially off')
 assertCounterexample()
 await React.act(async()=>document.querySelector('[role="switch"][aria-label="Developer mode"]').click())
 await until(()=>minutes('idle new')==='0h2m')
 for(const name of ['dot','both'])assert.equal(minutes(name,'[data-idle-minutes], [data-elapsed-minutes]'),null,'no timer needed to promote a dot')
 assertCounterexample()
 const bothStatus=status.find(p=>p.profile==='both')
 Object.assign(bothStatus,{busy:null,status_observation:'fresh_shared_gateway_no_observed_owner_work',shared_gateway_observation:'positive'})
 const both=snapshot.profiles.find(p=>p.profile==='both');both.high_water=2;both.rows.push({seq:2,admission_id:'new-both',session_id:'new-both',status:'terminal',outcome:'completed',generation:1})
 await refresh('status');await refresh('completion-snapshot');await until(()=>minutes('both','[data-elapsed-minutes]')==='0h0m')
 assertCounterexample()
 bothStatus.state='unknown';await refresh('status')
 await until(()=>entries().find(x=>x.name==='both')?.status==='unknown')
 assert.ok(entries().find(x=>x.name==='both').dot&&order().indexOf('both')>order().indexOf('idle new'),'an unknown dot stays below idle without a verified hand')
 console.log('PASS profile attention ordering uses displayed markers, including two unobserved dots above plain 0h2m idle')
}finally{await React.act(async()=>root.unmount());client.clear()}
