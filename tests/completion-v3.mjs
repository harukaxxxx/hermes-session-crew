import assert from 'node:assert/strict'
import {act,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const key='completion-snapshot-v3',old='completion-snapshot-v2'
const event=(seq,session_id,fields={})=>({seq,turn_hash:'hash-'+seq+'-'+session_id,session_id,group:session_id,session_source:'cli',session_kind:'normal',outcome:'completed',...fields})
const owner=(profile,rows=[],meta={})=>({profile,status:'ok',dataset_id:'journal-'+profile,gap_epoch:0,pruned_through:0,high_water:rows.at(-1)?.seq||0,rows,...meta})
let alpha=[event(1,'old')],beta=[],am={},bm={},error=false,omitBeta=false
let snapshot=()=>({version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',profiles:[owner('alpha',alpha,am),...omitBeta?[]:[owner('beta',beta,bm)]]})
const f=await railFixture({status:()=>['alpha','beta'].map(name=>evidence(name)),completion:()=>{if(error)throw Error('offline');return snapshot()}})
const find=name=>f.saved[key]?.owners.find(p=>p.profile===name)
const unread=(name='alpha')=>find(name)?.unread.map(e=>e.sid)??[]
const dot=name=>!!f.avatar(name)?.closest('[data-avatar-stack]').querySelector('[data-completion-badge]')
const refresh=()=>f.refresh('completion-snapshot')
const focus=(profile,id,connectionId='conn')=>act(async()=>{f.state.focusedSessionOwner.set(profile?{connectionId,profile}:null);f.state.focusedStoredSessionId.set(id)})
try{
 const legacy={version:2,rows:[],coverage:null};f.saved[old]=legacy
 await f.mount();await until(()=>find('alpha')?.cursor===1&&find('beta')?.cursor===0)
 assert.equal(dot('alpha'),false,'first v3 snapshot is a silent baseline')
 assert.ok(!f.storageCalls.some(([,k])=>k===old),'v3 cannot read or write the v2 ledger')
 await focus('beta','one')
 alpha.push(event(2,'one'),{seq:3,excluded:true},event(4,'off-page'));beta.push(event(1,'one'),event(2,'other'))
 await refresh();await until(()=>find('alpha').cursor===4&&find('beta').cursor===2)
 assert.deepEqual(unread(),['one','off-page']);assert.deepEqual(unread('beta'),['other'],'incoming exact focused completion is already read')
 await until(()=>dot('alpha')&&dot('beta'))
 const writes=f.storageCalls.filter(([op,k])=>op==='set'&&k===key).length
 await refresh();assert.equal(f.storageCalls.filter(([op,k])=>op==='set'&&k===key).length,writes,'replay produces no ledger mutation')
 await act(async()=>f.avatar('alpha').click());await until(()=>f.row('One'));assert.ok(f.row('One').querySelector('[data-session-completion-badge]'))
 await act(async()=>f.row('One').click());await until(()=>!f.row('One'));assert.deepEqual(unread(),['one','off-page'],'openSession success without confirmed focus does not acknowledge')
 await focus('alpha','one');await until(()=>unread().join()=='off-page');assert.deepEqual(unread('beta'),['other'])
 await focus(null,null)
 error=true;await refresh();assert.ok(dot('alpha')&&dot('beta'),'transport failure retains verified unread')
 error=false;omitBeta=true;alpha.push(event(6,'after-hole'));await refresh()
 assert.equal(find('alpha').cursor,4,'malformed gap cannot leap a cursor');assert.ok(dot('alpha')&&dot('beta'),'missing owner preserves verified unread')
 alpha.splice(-1,1,{seq:5,excluded:true},event(6,'compressed',{group:'root-of-compression'}),event(7,'fork',{group:'fork-root'}))
 await refresh();await until(()=>find('alpha').cursor===7);await focus('alpha','root-of-compression');await until(()=>!unread().includes('compressed'));assert.ok(unread().includes('fork'))
 await focus(null,null);omitBeta=false
 await act(async()=>f.avatar('alpha').click());await until(()=>f.row('One'))
 let release,block=true
 const get=f.storage.get
 f.storage.get=async k=>{if(block&&k===key){block=false;await new Promise(resolve=>{release=resolve})}return get(k)}
 alpha.push(event(8,'arrived-while-bulk-queued'))
 await refresh();await until(()=>release)
 await act(async()=>document.querySelector('[data-completion-read-all]').click())
 await act(async()=>release());await until(()=>unread().join()==='arrived-while-bulk-queued')
 assert.deepEqual(unread('beta'),['other'],'bulk read preserves other owners and the queued new event')
 am={status:'gap',pruned_through:8};alpha=[event(9,'gap-baseline')]
 await refresh();await until(()=>find('alpha').cursor===9);assert.deepEqual(unread(),[]);assert.ok(dot('beta'))
 alpha.push(event(10,'after-gap'));await refresh();await until(()=>unread().includes('after-gap'))
 const set=f.storage.set
 f.storage.set=async(k,v)=>{if(k!==key)await set(k,v)}
 alpha.push(event(11,'failed-readback'));await refresh();await until(()=>document.querySelector('[data-completion-error]')?.title.includes('Could not save'))
 assert.equal(find('alpha').cursor,10);assert.deepEqual(unread(),['after-gap']);assert.ok(dot('alpha'))
 f.storage.set=set;await refresh();await until(()=>find('alpha').cursor===11);assert.deepEqual(unread(),['after-gap','failed-readback'])
 alpha=[event(1,'replacement')];am={dataset_id:'new-journal-alpha'};await refresh();await until(()=>find('alpha').dataset==='new-journal-alpha');assert.deepEqual(unread(),[]);assert.ok(dot('beta'))
 alpha.push(event(2,'cron',{session_source:'cron'}),event(3,'bot',{session_kind:'bot_chat'}),event(4,'hidden',{session_kind:'hidden'}),event(5,'oneshot',{session_source:'oneshot'}),event(6,'room',{session_source:'bot_room'}))
 await refresh();await until(()=>find('alpha').cursor===6);assert.deepEqual(unread(),['cron','bot']);assert.equal(dot('alpha'),false)
 const toggle=name=>document.querySelector(`[role=switch][aria-label="${name}"]`)
 await act(async()=>toggle('Show Cron sessions').click());await until(()=>dot('alpha'))
 await act(async()=>toggle('Show Cron sessions').click());await until(()=>!dot('alpha'));assert.deepEqual(unread(),['cron','bot'],'preferences hide, never acknowledge')
 const retained=structuredClone(f.saved[key]);snapshot=()=>({version:2,source_id:'old-source',source_root:'default',server_epoch:'old-epoch',profiles:[{profile:'alpha',status:'ok',database_id:'old-db',high_water:0,truncated:false,rows:[]}]})
 await refresh();await until(()=>f.saved[old]?.coverage);assert.deepEqual(f.saved[key],retained,'v2 rollback uses only the v2 ledger')
 console.log('PASS v3 baseline, replay, focus, aliases, scoped bulk, transient loss, gap, read-back recovery, dataset replacement and v2 rollback')
}finally{await f.close()}
