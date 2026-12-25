import assert from 'node:assert/strict'
import {act,activeRow,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const change='plugin.sessioncrew.status.changed'
const pause=ms=>act(async()=>new Promise(resolve=>setTimeout(resolve,ms)))
for(const events of ['context',false]){
 const coverage={gateway:'ok',turns:'ok',prompts:'ok',children:'ok',background:'partial'}
 let background=[],turns='ok'
 const f=await railFixture({names:['alpha'],events,status:()=>[evidence('alpha',{coverage:{...coverage,turns},background_parents:background})],
  completion:()=>({version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',profiles:[]}),
  request:(_route,method)=>method==='session.active_list'?{sessions:[activeRow('one','idle')]}:undefined})
 const state=()=>f.avatar('alpha')?.dataset.stateName
 const query=key=>f.client.getQueryCache().findAll({queryKey:['sessioncrew',key],type:'active'})
 const counts=()=>['/status','/completion-snapshot'].map(path=>f.restCalls.filter(x=>x===path).length)
  .concat(['session.active_list','subagent.roster'].map(method=>f.calls.filter(x=>x.method===method).length))
 const delta=before=>counts().map((n,i)=>n-before[i])
 try{
  await f.mount();await until(()=>state()==='idle'&&counts().every(n=>n>0))
  assert.equal(f.listeners(change),events?1:0)
  for(const [key,count,interval,stale] of [
   ['status',1,events?30000:5000,events?30000:15000],
   ['completion-snapshot',1,events?60000:15000,events?60000:0],
   ['profile-input-waiting',2,events?30000:10000,events?30000:10000]
  ]){
   const queries=query(key);assert.equal(queries.length,count)
   for(const {options} of queries){assert.equal(options.refetchInterval,interval);assert.equal(options.staleTime,stale);assert.equal(options.refetchOnWindowFocus,'always')}
  }
  if(!events){
   const before=counts();turns='partial'
   await act(async()=>window.dispatchEvent(new window.Event('focus')))
   await until(()=>state()==='online_unobserved'&&delta(before).every(n=>n>0))
   continue
  }

  let before=counts()
  background=['two']
  await act(async()=>f.emit(change,{connectionId:'other',payload:{}}))
  await pause(330)
  assert.deepEqual(delta(before),[0,0,0,0],'another connection cannot refresh the active scope')
  await act(async()=>{for(let i=0;i<12;i++)f.emit(change,{payload:{}})})
  assert.deepEqual(delta(before),[0,0,0,0],'a burst does not refetch immediately')
  await until(()=>state()==='waiting'&&delta(before).every(n=>n>0))
  assert.deepEqual(delta(before),[1,1,1,1],'a burst invalidates each active status query once')

  before=counts();background=[]
  await act(async()=>window.dispatchEvent(new window.Event('focus')))
  await until(()=>state()==='idle'&&delta(before).every(n=>n>0))
  const clock=Date.now
  try{
   Date.now=()=>clock()+32000
   await pause(1100) // let the rail's display clock render without refreshing the samples
   assert.equal(state(),'idle','evidence remains fresh beyond the 30-second fallback')
  }finally{Date.now=clock}

  before=counts()
  await act(async()=>f.emit('gateway.ready',{connectionId:'other',profile:'default'}))
  assert.deepEqual(delta(before),[0,0,0,0])
  await act(async()=>f.emit('gateway.ready',{connectionId:'conn',profile:'default'}))
  await until(()=>delta(before).every(n=>n>0))

  before=counts();await act(async()=>f.epoch.set(2))
  await until(()=>state()==='idle'&&delta(before).every(n=>n>0))
  before=counts();f.emit(change,{payload:{}})
  await f.close();assert.equal(f.listeners(change),0)
  await pause(320);assert.deepEqual(delta(before),[0,0,0,0],'unmount cancels the pending refresh')
 }finally{if(!events||f.listeners(change)>0)await f.close()}
}
console.log('PASS status push coalescing, cleanup, refocus, reconnect, activation, fallback timings and journal-backed idle')
