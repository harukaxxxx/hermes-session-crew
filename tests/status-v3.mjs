import assert from 'node:assert/strict'
import {act,activeRow,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const names=['alpha','beta','gamma','delta','epsilon']
let status=names.map(name=>evidence(name)),active=[activeRow('one','working')],failure=null,roster=[],release,pending,holdOwner=false,finishRoster,holdRoster=false,liveFallback=[{id:'one',session_id:'one',source:'cli',running:true}],holdAll=true,inFlight=0,peak=0
const ownerReleases=[]
let more={}
const f=await railFixture({names,status:()=>status,completion:()=>({version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',profiles:[]}),request:(r,m,p)=>{
 if(m==='subagent.roster'){
  if(r.profile==='alpha'&&holdRoster)return new Promise((_,reject)=>{finishRoster=()=>reject(Error('fixture roster unavailable'))})
  return {sessions:r.profile==='alpha'?roster:[]}
 }
 if(m==='session.list'&&p.include_hidden)return {scope:'live',sessions:liveFallback}
 if(m!=='session.active_list')return
 if(holdAll){inFlight++;peak=Math.max(peak,inFlight);return new Promise(resolve=>ownerReleases.push(()=>{inFlight--;resolve({sessions:[]})}))}
 if(r.profile==='beta')return {sessions:[activeRow('one','idle')]}
 if(r.profile!=='alpha')return {sessions:[]}
 if(holdOwner)return new Promise(resolve=>{release=()=>resolve({sessions:[activeRow('one','working')]})})
 if(failure)throw failure
 return {sessions:active,...more}
}})
const state=(name='alpha')=>f.avatar(name)?.dataset.stateName
const badge=(s,n='alpha')=>f.avatar(n)?.closest('[data-avatar-stack]').querySelector(s)
const refresh=()=>f.refresh('profile-input-waiting')
const phase=async(next,expected)=>{active=next;await refresh();await until(()=>state()===expected)}
const assign=async(fields)=>{status[0]=evidence('alpha',fields);await f.refresh('status')}
const methods=(name='alpha')=>f.calls.filter(x=>x.route.profile===name&&['session.active_list','session.list'].includes(x.method))
try{
 await f.mount();await until(()=>ownerReleases.length===3);assert.equal(peak,3)
 holdAll=false;await act(async()=>ownerReleases.forEach(fn=>fn()));await until(()=>f.calls.filter(x=>x.method==='session.active_list').length===names.length)
 await refresh();await until(()=>state()==='working'&&state('beta')==='idle')
 assert.deepEqual(methods()[0].params,{})
 assert.equal(JSON.stringify(f.client.getQueriesData({queryKey:['sessioncrew','profile-input-waiting']})).includes('PRIVATE-'),false,'activity cache strips content')
 assert.ok(!f.restCalls.includes('/row-owners'))
 await phase([activeRow('one','starting')],'working');assert.equal(badge('[data-running-count]'),null)
 holdRoster=true;active=[activeRow('one','waiting')]
 await act(async()=>{pending=f.client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting'],type:'active'})})
 await until(()=>finishRoster&&state()==='waiting');assert.ok(badge('[data-avatar-waiting]'),'a slow roster does not delay the hand')
 holdRoster=false;await act(async()=>{finishRoster();await pending});assert.equal(state(),'waiting')
 await act(async()=>f.avatar('alpha').click());await until(()=>f.row('One')?.querySelector('[data-session-waiting]'))
 const counts=f.calls.length,reads=f.restCalls.length
 await act(async()=>{f.state.profile.set('beta');f.state.focusedSessionOwner.set({connectionId:'conn',profile:'beta'});f.state.focusedStoredSessionId.set('one')})
 assert.equal(state(),'waiting');assert.ok(f.row('One')?.querySelector('[data-session-waiting]'));assert.equal(f.calls.length,counts);assert.equal(f.restCalls.length,reads)
 await assign({hands:[{sid:'one',ttl_ms:300000},{sid:'two',ttl_ms:300000}],turns:[{sid:'one',group:'one',phase:'working',ttl_ms:120000},{sid:'sibling',group:'sibling',phase:'working',ttl_ms:120000}]})
 await until(()=>state()==='working'&&f.row('Two')?.querySelector('[data-session-waiting]'))
 assert.ok(badge('[data-avatar-waiting]'),'working sibling preserves the hand')
 await phase([activeRow('one','idle'),activeRow('two','idle')],'working')
 await until(()=>!badge('[data-avatar-waiting]')&&!f.row('One').querySelector('[data-session-waiting]')&&!f.row('Two').querySelector('[data-session-waiting]'))
 await assign({});await until(()=>state()==='idle');assert.match(f.avatar('alpha').title,/observed/i)
 // A complete canonical empty feed is idle only while the hook journal is trusted.
 await phase([],'idle')
 const timer=()=>badge('[data-idle-minutes]')?.textContent??null,real=Date.now
 let skew=0
 const sample=async(ms,dataset_id)=>{skew+=ms;Date.now=()=>real()+skew;await assign({dataset_id});await refresh();await until(()=>state()==='idle')} // flush a render per sample
 try{
  await sample(0,'empty-a');await until(()=>state()==='idle'&&timer()==='0h0m')
  for(let i=0;i<7;i++)await sample(10000,'empty-a') // each step stays inside STATUS_TTL
  await until(()=>timer()==='0h1m')
  await sample(10000,'empty-b');await until(()=>state()==='idle'&&timer()==='0h0m')
  // The journal's last activity is the idle origin; it survives evidence expiry (hidden window/reload).
  const ago=Date.now()-2*3600000
  const journalSample=async(ms,fields)=>{skew+=ms;Date.now=()=>real()+skew;await assign(fields);await refresh();await until(()=>state()==='idle')}
  await journalSample(0,{dataset_id:'journal-origin',last_activity_ms:ago});await until(()=>timer()==='2h0m')
  skew+=21000;Date.now=()=>real()+skew;await f.refresh('status');await until(()=>state()==='online_unobserved'&&timer()===null)
  await journalSample(0,{dataset_id:'journal-origin',last_activity_ms:ago});await until(()=>timer()==='2h0m')
  await journalSample(0,{dataset_id:'journal-reload',last_activity_ms:ago});await until(()=>timer()==='2h0m') // a new dataset (reload) still uses the journal origin
  for(const [i,bad] of [Date.now()+60000,-5,1.5,'1000',Number.MAX_SAFE_INTEGER+2,0].entries()){
   await journalSample(0,{dataset_id:'journal-bad-'+i,last_activity_ms:bad});await until(()=>timer()==='0h0m')
  }
  // A trusted journal with no activity in 24 h shows ">24h", also after evidence expiry; a real origin past 24 h too.
  await journalSample(0,{dataset_id:'journal-day',last_activity_ms:null});await until(()=>timer()==='>24h')
  skew+=21000;Date.now=()=>real()+skew;await f.refresh('status');await until(()=>state()==='online_unobserved'&&timer()===null)
  await journalSample(0,{dataset_id:'journal-day',last_activity_ms:null});await until(()=>timer()==='>24h')
  await journalSample(0,{dataset_id:'journal-old',last_activity_ms:Date.now()-25*3600000});await until(()=>timer()==='>24h')
  // Idle order follows the journal origin (the shown timer): newer idle above older, ">24h" last.
  status[2]=evidence('gamma',{last_activity_ms:Date.now()-30*60000});status[3]=evidence('delta',{last_activity_ms:null})
  await journalSample(0,{dataset_id:'journal-order',last_activity_ms:ago})
  const rail=()=>[...document.querySelectorAll('.profile-rail-hit')].map(x=>x.getAttribute('aria-label').split(' · ')[0].toLowerCase())
  await until(()=>{const o=rail();return ['alpha','gamma','delta'].every(n=>state(n)==='idle')&&o.indexOf('gamma')<o.indexOf('alpha')&&o.indexOf('alpha')<o.indexOf('delta')})
  // Several ">24h" profiles share one fixed origin: roster order, never reshuffled by render timing.
  status[2]=evidence('gamma',{last_activity_ms:null});status[4]=evidence('epsilon',{last_activity_ms:null})
  await journalSample(0,{dataset_id:'journal-stale',last_activity_ms:null})
  await until(()=>['alpha','gamma','delta','epsilon'].every(n=>state(n)==='idle'))
  for(let i=0;i<40;i++){
   const o=rail(),stale=o.filter(n=>['alpha','gamma','delta','epsilon'].includes(n))
   assert.deepEqual(stale,['alpha','gamma','delta','epsilon'],'stale idle order must follow the roster on every render')
   const ticks=Date.now();while(Date.now()===ticks){}
   await f.refresh('status');await act(async()=>{await new Promise(r=>setTimeout(r,5))})
  }
  status[2]=evidence('gamma');status[3]=evidence('delta');status[4]=evidence('epsilon')
  await assign({dataset_id:'journal-origin',last_activity_ms:ago,turns:[{sid:'one',group:'one',phase:'working',ttl_ms:120000}]})
  await until(()=>state()==='working'&&timer()===null)
 }finally{Date.now=real}
 await assign({});await refresh();await until(()=>state()==='idle')
 const ok={gateway:'ok',turns:'ok',prompts:'ok',children:'ok',background:'ok'}
 for(const turns of ['partial','unavailable']){await assign({coverage:{...ok,turns}});await refresh();await until(()=>state()==='online_unobserved')}
 await assign({});await refresh();await until(()=>state()==='idle')
 more={next_cursor:'more'};await phase([],'online_unobserved');more={}
 await phase([activeRow('one','idle','oneshot')],'online_unobserved')
 await phase([activeRow('one','idle'),activeRow('one','idle','other')],'online_unobserved')
 await phase([activeRow('one','idle')],'idle')
 failure=Object.assign(Error('permission denied'),{code:-32001});const beforeDenied=methods().filter(x=>x.params.include_hidden).length
 await refresh();await until(()=>state()==='online_unobserved');assert.equal(methods().filter(x=>x.params.include_hidden).length,beforeDenied)
 failure=Object.assign(Error('Method not found'),{code:-32601})
 await refresh();await until(()=>state()==='working')
 const call=methods().filter(x=>x.params.include_hidden).at(-1);assert.deepEqual(call.params,{scope:'live',limit:200,include_hidden:true,picker:false})
 const tried=methods().filter(x=>x.method==='session.active_list').length
 liveFallback=[{id:'one',source:'cli',running:false}];await refresh();await until(()=>state()==='online_unobserved');assert.equal(methods().filter(x=>x.method==='session.active_list').length,tried)
 const fallbackReads=methods().length;liveFallback=[];await refresh();await until(()=>methods().length>fallbackReads)
 assert.equal(state(),'online_unobserved','an empty non-canonical live list is not idle');liveFallback=[{id:'one',source:'cli',running:false}]
 await assign({hands:[{sid:'one',ttl_ms:6000}]});await until(()=>badge('[data-avatar-waiting]'))
 const clock=Date.now
 try{Date.now=()=>clock()+7000;await until(()=>!badge('[data-avatar-waiting]')&&state()==='online_unobserved')}finally{Date.now=clock}
 failure=null;active=[activeRow('one','idle')];await assign({});await act(async()=>f.epoch.set(2));await until(()=>state()==='idle')
 try{Date.now=()=>clock()+21000;await f.refresh('status');await until(()=>state()==='online_unobserved')}finally{Date.now=clock}
 holdOwner=true;await act(async()=>{pending=f.client.refetchQueries({queryKey:['sessioncrew','profile-input-waiting'],type:'active'})});await until(()=>release)
 await act(async()=>{f.routes[0].targetProfile='new-target';release();await pending});await until(()=>state()!=='working')
 assert.notEqual(state('beta'),'working','same ID under another owner never inherits the stale sample')
 holdOwner=false;f.routes[0].targetProfile='alpha';await refresh()
 await assign({online:false,state:'offline',turns:[{sid:'nonresident',group:'nonresident',ttl_ms:120000,phase:'working'}]});await until(()=>state()==='working')
 await assign({online:false,state:'offline',background_parents:['two'],children:[{parent_sid:'one',child_sid:'child',subagent_hash:'child-hash',phase:'starting',ttl_ms:300000}]})
 await until(()=>state()==='waiting'&&badge('[data-child-shadow]')&&f.row('Two')?.querySelector('[data-session-arc]'))
 assert.equal(badge('[data-avatar-waiting]'),null,'background delivery is not a human hand')
 assert.equal(f.restCalls.includes('/row-owners'),false)
 console.log('PASS v3 routed activity, cap, denial, fallback, stale/ambiguous evidence, focus, overlap and projected row/avatar indicators')
}finally{await f.close()}
