import assert from 'node:assert/strict'
import {act,activeRow,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const change='plugin.sessioncrew.status.changed',real=Date.now,HOUR=3600000
const hoursAgo=n=>Date.now()-n*HOUR-5000 // the rail's display clock may lag by its one-second tick
const names=['alpha','beta','gamma','delta','epsilon']
const pause=ms=>act(async()=>new Promise(resolve=>setTimeout(resolve,ms)))
const settled=(name,fields={})=>evidence(name,{authoritative:true,state:'idle',last_activity_ms:hoursAgo(1),...fields})
const turn=(sid,ttl_ms=120000)=>({sid,group:sid,phase:'working',ttl_ms})
async function scenario(options,run){
 const f=await railFixture({events:'context',completion:()=>({version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',profiles:[]}),...options})
 const badge=(name,s)=>f.avatar(name)?.closest('[data-avatar-stack]').querySelector(s)??null
 const t={
  badge,state:name=>f.avatar(name)?.dataset.stateName,timer:name=>badge(name,'[data-idle-minutes]')?.textContent??null,
  order:()=>[...document.querySelectorAll('.profile-rail-hit')].map(x=>x.getAttribute('aria-label').split(' · ')[0].toLowerCase()),
  reads:name=>f.calls.filter(x=>(!name||x.route.profile===name)&&(['session.active_list','subagent.roster'].includes(x.method)||x.method==='session.list'&&x.params.include_hidden)),
  // Interval, focus and reconnect fetches need an enabled observer; the fixture's query client runs no timers.
  observed:()=>f.client.getQueryCache().findAll({queryKey:['sessioncrew','profile-input-waiting'],type:'active'}).length,
  rest:path=>f.restCalls.filter(x=>x===path).length,
  focus:()=>act(async()=>window.dispatchEvent(new window.Event('focus')))
 }
 try{await run(f,t)}finally{Date.now=real;await f.close()}
}

// One /status answer: every timer in one commit, in origin order, without an owner read. Beta has no recorded activity.
{
 let release,rows=null
 await scenario({names,status:()=>rows??new Promise(resolve=>{release=resolve})},async(f,t)=>{
  await f.mount();await until(()=>release&&names.every(name=>f.avatar(name)));await pause(50)
  assert.equal(t.reads().length,0,'a pending first /status starts no owner read')
  const counts=new Set(),observer=new window.MutationObserver(()=>counts.add(document.querySelectorAll('[data-idle-minutes]').length))
  observer.observe(document.body,{childList:true,subtree:true})
  rows=[3,null,1,25,2].map((n,i)=>settled(names[i],{last_activity_ms:n&&hoursAgo(n)}))
  await act(async()=>release(rows));await until(()=>names.every(name=>name==='beta'||t.timer(name)));observer.disconnect()
  assert.deepEqual([...counts].filter(Boolean),[4],'all timers arrive in the same commit')
  assert.equal(t.rest('/status'),1);assert.equal(t.reads().length,0);assert.equal(t.observed(),0)
  assert.deepEqual(t.order(),['gamma','epsilon','alpha','delta','beta'])
  assert.deepEqual(names.map(t.timer),['3h0m',null,'1h0m','>24h','2h0m'])

  let before=['/status','/completion-snapshot'].map(t.rest)
  rows[0]=settled('alpha',{state:'working',turns:[turn('one')]})
  await act(async()=>f.emit(change,{payload:{}}));await until(()=>t.state('alpha')==='working')
  assert.deepEqual(['/status','/completion-snapshot'].map((path,i)=>t.rest(path)-before[i]),[1,1]);assert.equal(t.order()[0],'alpha')
  before=t.rest('/status')
  await act(async()=>f.emit('gateway.ready',{connectionId:'conn',profile:'default'}));await until(()=>t.rest('/status')>before)
  await t.focus();await pause(50)
  assert.equal(t.reads().length,0,'push, gateway.ready and focus send no owner read');assert.equal(t.observed(),0)
 })
}

// Working, hand, background and child evidence comes from the row; an older owner sample cannot contradict it.
{
 let row=evidence('alpha')
 await scenario({names:['alpha'],status:()=>[row],request:(_r,method)=>method==='session.active_list'?{sessions:[activeRow('one','waiting'),activeRow('two','working')]}:method==='subagent.roster'?{sessions:[{session_id:'two',subagents:1,background:0,tasks:[{subagent_id:'stale-child',status:'running'}]}]}:undefined},async(f,t)=>{
  const assign=async fields=>{row=settled('alpha',fields);await f.refresh('status')}
  const marks=name=>['[data-session-waiting]','[data-session-arc]'].map(s=>!!f.row(name)?.querySelector(s))
  await f.mount();await until(()=>t.state('alpha')==='working'&&t.badge('alpha','[data-avatar-waiting]')&&t.badge('alpha','[data-child-shadow]'))
  await act(async()=>f.avatar('alpha').click());await until(()=>marks('One')[0]&&marks('Two')[1])
  const before=t.reads().length;assert.ok(before>0)
  await assign({});await until(()=>t.state('alpha')==='idle'&&t.timer('alpha')==='1h0m')
  assert.equal(t.badge('alpha','[data-avatar-waiting]'),null);assert.equal(t.badge('alpha','[data-child-shadow]'),null)
  assert.deepEqual([marks('One'),marks('Two')],[[false,false],[false,false]])
  await assign({state:'working',turns:[turn('one'),turn('two')]});await until(()=>t.state('alpha')==='working'&&marks('One')[1]&&marks('Two')[1])
  assert.equal(t.badge('alpha','[data-running-count]')?.textContent,'x2');assert.equal(t.badge('alpha','[data-avatar-waiting]'),null)
  await assign({state:'online_unobserved',hands:[{sid:'two',ttl_ms:300000}]});await until(()=>t.state('alpha')==='waiting'&&t.badge('alpha','[data-avatar-waiting]'))
  assert.deepEqual([marks('One'),marks('Two')],[[false,false],[true,false]])
  await assign({state:'waiting',background_parents:['one']});await until(()=>t.state('alpha')==='waiting'&&marks('One')[1])
  assert.equal(t.badge('alpha','[data-avatar-waiting]'),null);assert.deepEqual(marks('Two'),[false,false])
  await assign({state:'online_unobserved',children:[{parent_sid:'one',child_sid:'child',subagent_hash:'hash',phase:'running',ttl_ms:300000}]})
  await until(()=>t.state('alpha')==='online_unobserved'&&t.badge('alpha','[data-child-shadow]'));assert.equal(t.timer('alpha'),null)
  await assign({online:false,state:'offline'});await until(()=>t.state('alpha')==='offline')
  // Activity listed in the row always beats a contradicting idle state.
  await assign({turns:[turn('one')]});await until(()=>t.state('alpha')==='working');assert.equal(t.timer('alpha'),null)
  assert.equal(t.reads().length,before,'no owner read while the row decides')
 })
}

// Only a profile without an authoritative row is read, and it still becomes idle through its owner.
for(const beta of [()=>evidence('beta',{authoritative:false,last_activity_ms:hoursAgo(2)}),()=>evidence('beta',{last_activity_ms:hoursAgo(2)})])
 await scenario({names:['alpha','beta','gamma'],status:()=>[settled('alpha'),beta(),settled('gamma')]},async(f,t)=>{
  await f.mount();await until(()=>['alpha','beta','gamma'].every(name=>t.state(name)==='idle'))
  assert.equal(t.timer('beta'),'2h0m');assert.deepEqual(t.reads('beta').map(x=>x.method).sort(),['session.active_list','subagent.roster'])
  assert.equal(t.reads().length,2);assert.equal(t.observed(),2)
 })
// An older backend: every profile is read as before.
await scenario({names:['alpha','beta'],status:()=>[evidence('alpha'),evidence('beta')]},async(f,t)=>{
 await f.mount();await until(()=>['alpha','beta'].every(name=>t.state(name)==='idle'));assert.equal(t.reads('alpha').length,2);assert.equal(t.reads('beta').length,2)
})
// The flag cannot vouch for evidence this client had to downgrade, nor for unusable coverage.
const ok={gateway:'ok',turns:'ok',prompts:'ok',children:'ok',background:'ok'}
for(const [label,fields,read] of [
 ['malformed turn',{turns:[{sid:'one'}]},true],
 ['missing hands',{hands:null},true],
 ['malformed background',{background_parents:['']},true],
 ['malformed item under partial background',{coverage:{...ok,background:'partial'},background_parents:['']},true],
 ['partial turns',{coverage:{...ok,turns:'partial'}},true],
 ['unavailable background',{coverage:{...ok,background:'unavailable'}},true],
 ['truthy flag',{authoritative:'yes'},true],
 ['partial background',{coverage:{...ok,background:'partial'}},false]
])await scenario({names:['alpha','beta'],status:()=>[settled('alpha',fields),settled('beta')]},async(f,t)=>{
 await f.mount();await until(()=>t.state('beta')==='idle'&&t.reads('alpha').length===(read?2:0));await pause(30)
 assert.equal(t.reads('alpha').length,read?2:0,label);assert.equal(t.reads('beta').length,0,label);if(!read)assert.equal(t.state('alpha'),'idle',label)
})
// Evidence that expires before its row ends the row's authority.
await scenario({names:['alpha','beta'],status:()=>[settled('alpha',{state:'online_unobserved',hands:[{sid:'one',ttl_ms:6000}]}),settled('beta')]},async(f,t)=>{
 await f.mount();await until(()=>t.state('alpha')==='waiting');assert.equal(t.reads().length,0)
 Date.now=()=>real()+7000;await until(()=>t.reads('alpha').length===2);assert.equal(t.reads('beta').length,0);assert.equal(t.badge('alpha','[data-avatar-waiting]'),null)
})

// Failure is degraded mode: every visible profile is read, until /status answers again.
{
 let fail=true
 await scenario({names:['alpha','beta'],status:()=>{if(fail)throw Error('fixture status unavailable');return [settled('alpha'),settled('beta')]}},async(f,t)=>{
  await f.mount();await until(()=>['alpha','beta'].every(name=>t.reads(name).length===2))
  fail=false;await f.refresh('status');await until(()=>['alpha','beta'].every(name=>t.timer(name)==='1h0m'))
  const before=t.reads().length;await t.focus();await pause(50);assert.equal(t.reads().length,before);assert.equal(t.observed(),0)
  fail=true;await f.refresh('status');await until(()=>t.observed()===4)
 })
}

// An expired snapshot waits for its refetch; only that scope's last answer is remembered.
{
 let answer=()=>[settled('alpha'),settled('beta'),evidence('gamma')],release
 const hold=()=>new Promise((resolve,reject)=>{release={resolve,reject}}),trio=['alpha','beta','gamma']
 await scenario({names:trio,status:()=>answer()},async(f,t)=>{
  let skew=0
  const expire=async()=>{skew+=46000;Date.now=()=>real()+skew;await until(()=>t.state('alpha')==='unknown')}
  await f.mount();await until(()=>trio.every(name=>t.state(name)==='idle'));assert.equal(t.reads('gamma').length,2)
  const next=answer;answer=hold;await expire()
  await t.focus();await until(()=>release);await pause(50)
  assert.equal(t.reads('alpha').length+t.reads('beta').length,0,'a slow refetch starts no burst');assert.ok(t.reads('gamma').length>2,'an unproven profile is still read')
  answer=next;await act(async()=>release.resolve(next()));await until(()=>trio.every(name=>t.state(name)==='idle'))
  assert.equal(t.reads('alpha').length+t.reads('beta').length,0)

  release=null;answer=hold;await expire();await t.focus();await until(()=>release);assert.equal(t.reads('alpha').length,0)
  await act(async()=>release.reject(Error('fixture refetch failed')));await until(()=>['alpha','beta'].every(name=>t.reads(name).length===2))

  answer=()=>[settled('alpha')]
  await act(async()=>f.epoch.set(2));await until(()=>t.state('alpha')==='idle'&&t.reads('beta').length===4)
  const before=t.reads('alpha').length;answer=hold;release=null;await expire();await t.focus();await until(()=>release&&t.reads('beta').length>4)
  assert.equal(t.reads('alpha').length,before);assert.equal(t.observed(),4,'beta and gamma are not remembered from the previous scope')
 })
}
console.log('PASS authoritative /status rows decide alone: one commit, no owner reads, downgrade, expiry, failure and scope fallbacks')
