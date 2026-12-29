import assert from 'node:assert/strict'
import {act,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const key='completion-snapshot-v3', source_id='fixture-fleet',server_epoch='fixture-server',ledger_id='ledger'
let revision=0,cursor=0,unread=[],all=[],cleared_at_ms=null,legacy=false,unavailable=false,postGate=null
const arrival=(sid,group=sid)=>{
 const e={seq:++cursor,hash:'h'+cursor,sid,group,source:'cli',kind:'normal',observed_at_ms:1730000000000+cursor}
 all.push({seq:e.seq,turn_hash:e.hash,session_id:sid,group,session_source:e.source,session_kind:e.kind,outcome:'completed'})
 unread.push(e);revision++
 return {seq:e.seq,hash:e.hash}
}
const entry=()=>({profile:'alpha',dataset:'d',gap:0,gapFloor:null,cursor,unread:[...unread],cleared_at_ms,rebuilt_at_ms:null})
const snapshot=()=>({version:3,source_id,server_epoch,profiles:[{profile:'alpha',status:'ok',dataset_id:'d',gap_epoch:0,pruned_through:0,high_water:cursor,rows:[...all]}],
 ...(!legacy&&{unread_ledger:unavailable?{version:1,status:'unavailable'}:{version:1,status:'ok',ledger_id,revision,capacity:false,entries:[{...entry(),status:'ok'}]}})})
const calls=[]
const completionRead=async opts=>{
 assert.equal(opts.method,'POST')
 const {profile,dataset,gap,events}=opts.body
 assert.deepEqual([profile,dataset,gap],['alpha','d',0]);calls.push(events)
 if(postGate)await postGate
 const before=unread.length
 unread=unread.filter(e=>!events.some(r=>e.seq===r.seq&&e.hash===r.hash))
 const removed=before-unread.length
 if(removed){revision++;if(!unread.length)cleared_at_ms=1730000100000+revision}
 return {version:1,source_id,server_epoch,ledger_id,revision,status:'ok',entry:entry(),removed}
}
let returnOld=null
const newClient=completion=>railFixture({names:['alpha'],status:()=>[evidence('alpha')],completion,completionRead,events:true})
const a=await newClient(()=>returnOld??snapshot()), b=await newClient(snapshot)
const withDom=(f,fn)=>{f.activateDom();return fn()}
const dot=f=>withDom(f,()=>!!f.avatar('alpha')?.closest('[data-avatar-stack]')?.querySelector('[data-completion-badge]'))
const error=f=>withDom(f,()=>document.querySelector('[data-completion-error]')?.title)
const refresh=f=>withDom(f,()=>f.refresh('completion-snapshot'))
const focus=(f,id)=>withDom(f,()=>act(async()=>{
 f.state.focusedSessionOwner.set(id?{connectionId:'conn',profile:'alpha'}:null);f.state.focusedStoredSessionId.set(id)
}))
const openBulk=async f=>{
 await withDom(f,()=>act(async()=>f.avatar('alpha').click()))
 await until(()=>withDom(f,()=>document.querySelector('[data-completion-read-all]')))
}
const clear=f=>withDom(f,()=>act(async()=>document.querySelector('[data-completion-read-all]').click()))
const stopPost=()=>{
 let resolve,reject
 postGate=new Promise((ok,fail)=>{resolve=ok;reject=fail})
 return {ok:()=>{postGate=null;resolve()},fail:()=>{postGate=null;reject(Error('write failed'))}}
}
try{
 assert.notEqual(a.saved,b.saved)
 a.saved[key]={intentionally:'not a valid local ledger'}
 await withDom(a,a.mount);await withDom(b,b.mount)
 await until(()=>withDom(a,()=>a.avatar('alpha'))&&withDom(b,()=>b.avatar('alpha')))
 assert.ok(!dot(a)&&!dot(b))
 const first=arrival('one');await refresh(a);await refresh(b);await until(()=>dot(a)&&dot(b))
 await openBulk(a)
 const stale=snapshot()
 const pause=stopPost();await clear(a);await until(()=>calls.length===1)
 assert.deepEqual(calls[0],[first]);assert.ok(!dot(a)&&dot(b),'the initiating client is immediately optimistic')
 await refresh(a);assert.ok(!dot(a),'an old GET while POST is pending cannot flash the badge')
 returnOld=stale
 await withDom(a,()=>act(async()=>pause.ok()))
 await until(()=>unread.length===0)
 await refresh(a);assert.ok(!dot(a),'even an older GET after POST does not resurrect it')
 const pollsBefore=b.restCalls.filter(p=>p==='/completion-snapshot').length
 withDom(b,()=>b.emit('plugin.sessioncrew.status.changed',{connectionId:'conn'}))
 await until(()=>!dot(b))
 assert.equal(b.restCalls.filter(p=>p==='/completion-snapshot').length,pollsBefore+1,'push prompts one refetch in the other client')
 returnOld=null
 const second=arrival('two');await refresh(a);await refresh(b);await until(()=>dot(a)&&dot(b))
 if(!withDom(a,()=>document.querySelector('[data-completion-read-all]')))await openBulk(a)
 const fail=stopPost();await clear(a);await until(()=>calls.length===2);assert.ok(!dot(a));assert.deepEqual(calls[1],[second])
 await withDom(a,()=>act(async()=>fail.fail()))
 await until(()=>dot(a)&&error(a)?.includes('Could not save'))
 assert.ok(dot(b),'failed write did not clear the other client')
 unavailable=true;await refresh(a);assert.ok(dot(a)&&error(a)?.includes('Could not save'),'ledger failure preserves the last known badge')
 unavailable=false
 await focus(a,'two');await refresh(a);await until(()=>unread.length===0);await refresh(b);await until(()=>!dot(b))
 await focus(a,'focused-root');const next=arrival('continuation','focused-root')
 const focused=stopPost();await refresh(a);await until(()=>calls.length===4)
 assert.deepEqual(calls[3],[next]);assert.ok(!dot(a),'focused completion never renders a dot')
 await withDom(a,()=>act(async()=>focused.ok()));await until(()=>unread.length===0)
 await refresh(b);assert.ok(!dot(b))
 assert.ok(!a.storageCalls.some(([,k])=>k===key)&&!b.storageCalls.some(([,k])=>k===key),'shared mode never reads or writes local ledger')
 await focus(a,null)
 legacy=true;await refresh(b);await until(()=>b.saved[key]?.owners[0].cursor===cursor)
 assert.ok(!dot(b),'old backend silently baselines in local storage')
 arrival('legacy-next');await refresh(b);await until(()=>dot(b));assert.equal(b.saved[key].owners[0].unread[0].sid,'legacy-next')
 assert.equal(calls.length,4,'old backend never receives a shared acknowledgement')
 console.log('PASS two independent client stores, optimistic read, stale GET fencing, rollback, focused read and old backend')
}finally{
 await withDom(a,a.close);await withDom(b,b.close)
}
