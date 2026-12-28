// Session labels, manual unread and native row actions against a mocked backend and gateway.
import assert from 'node:assert/strict'
import {act,evidence,railFixture,until} from './phase2-rail-fixture.mjs'

const sent=(id,fields)=>({profile:id.startsWith('b-')?betaTarget:'alpha',session_id:id,ids:[id],source:'cli',label:null,unread:false,updated_at_ms:1,...fields})
const fence=(reason,revision,execution_generation)=>Object.assign(Error(reason),{code:4009,data:{reason,revision,execution_generation}})
const menus=(React,client,host)=>{
 const Menu=React.createContext(null),h=React.createElement
 Composer=React.createContext(null);createElement=h
 const pass=tag=>({children,onInteractOutside,onOpenAutoFocus,onCloseAutoFocus,className,...props})=>h(tag,props,children)
 return {queryClient:client,randomUuid:()=>'req-'+(++uuid),writeClipboardText:async text=>{copied.push(text)},
  Codicon:({name})=>h('i',{'data-icon':name}),
  DropdownMenu:({open,onOpenChange,children})=>{const [own,setOwn]=React.useState(false);return h(Menu.Provider,{value:{open:open??own,set:onOpenChange??setOwn}},children)},
  DropdownMenuTrigger:({children})=>{const menu=React.useContext(Menu);return React.cloneElement(children,{onClick:()=>menu.set(!menu.open)})},
  DropdownMenuContent:({children})=>React.useContext(Menu).open?h('div',{role:'menu'},children):null,
  DropdownMenuSeparator:()=>h('hr'),
  DropdownMenuItem:({children,onSelect,disabled,...props})=>{const menu=React.useContext(Menu);return h('button',{role:'menuitem',...props,disabled,onClick:()=>{onSelect?.();menu.set(false)}},children)},
  ...(composerSlot?{COMPOSER_AREAS:{top:'composer.top'},useComposerSession:()=>React.useContext(Composer)}:{}),
  ConfirmDialog:({title,description,confirmLabel,onConfirm,onClose})=>{const [error,setError]=React.useState('');return h('section',{'data-confirm':true},h('h2',null,title),h('p',null,description),error&&h('p',{role:'alert'},error),h('button',{onClick:onClose},'Cancel'),h('button',{onClick:async()=>{try{await onConfirm();onClose()}catch(e){setError(e.message)}}},confirmLabel))},
  Dialog:({children})=>children,DialogContent:pass('section'),DialogHeader:pass('header'),DialogTitle:pass('h2'),DialogDescription:pass('p'),DialogFooter:pass('footer'),Input:pass('input'),Button:({variant,size,...props})=>h('button',props)}
}
let betaTarget='beta',uuid=0,copied=[],opened=[],stored=new Map(),posts=[],mutations=[],labels,labelPosts=[],labelGate=null,labelError=null,gate=null,postGate=null,postError=null,missing=false,mutate,sessions,events=[],strips=[],notices=[],composerSlot=true,hostEvents=false,Composer,createElement
const marksChanged='plugin.sessioncrew.marks.changed'
const builtIns=(auto=null)=>[['in_progress','orange'],['needs_reply','red'],['done','green']].map(([id,color])=>({id,name:null,color,auto:id===auto}))
// The backend before the automatic label.
const withoutAuto=()=>builtIns().map(({auto,...label})=>label)
const applyLabel=({id,label})=>{
 if(!label){labels=labels.filter(l=>l.id!==id);for(const [key,mark] of stored)if(mark.label===id){if(mark.unread)stored.set(key,{...mark,label:null});else stored.delete(key)}}
 else{
  const old=labels.length>0&&labels.every(l=>!('auto' in l));assert.ok(!old||!('auto' in label),'an older backend refuses auto')
  if(labels.some(l=>l.id===id))labels=labels.map(l=>l.id===id?{...l,...label}:label.auto?{...l,auto:false}:l)
  else{assert.ok(label.name&&label.color,'a create is complete');labels=[...labels,{id,...(old?{}:{auto:false}),...label}]}
 }
}
const marksRoute=async(opts,path)=>{
 assert.ok(!JSON.stringify(opts).match(/profile|owner|alias/),'marks requests never name a profile')
 const wrap=fields=>({version:1,source_id:'fixture-fleet',server_epoch:'fixture-server',...fields})
 if(missing)throw Object.assign(Error('Not Found'),{status:404})
 if(opts.method==='GET'){
  const marks=[...stored.values(),{profile:'alpha',ids:'broken',label:'done',unread:false},sent('one',{label:'Not a label'})]
  const list=labels&&{labels:structuredClone(labels)}
  if(gate)await gate
  return wrap({marks,...list})
 }
 if(path==='/session-labels'){
  assert.equal(opts.method,'POST');assert.deepEqual(Object.keys(opts.body).sort(),['id','label']);labelPosts.push(structuredClone(opts.body))
  if(labelGate)await labelGate
  if(labelError){if(labelError.saved)applyLabel(opts.body);throw labelError}
  applyLabel(opts.body);return wrap({labels})
 }
 assert.equal(opts.method,'POST');posts.push(opts.body)
 if(postGate)await postGate
 if(postError)throw postError
 const {session_id:id,...patch}=opts.body,key=[...stored].find(([,m])=>m.ids.includes(id))?.[0]??id
 if(labels&&patch.label&&!labels.some(l=>l.id===patch.label))throw Error('label not found')
 const mark=sent(id,{...stored.get(key),...patch})
 if(mark.label||mark.unread)stored.set(key,mark);else stored.delete(key)
 return wrap({mark:stored.get(key)??null,...(labels&&{labels})})
}
const reset=()=>{
 betaTarget='beta';uuid=0;copied=[];opened=[];stored=new Map();posts=[];mutations=[];gate=postGate=postError=labelGate=labelError=null;labels=builtIns();labelPosts=[];missing=false;events=[];strips=[];notices=[];composerSlot=true;hostEvents=false
 mutate=()=>({revision:5,execution_generation:2})
 sessions={
  alpha:[{id:'one',title:'One',source:'cli',last_active_at:300},{id:'two',title:'Two',source:'cli',last_active_at:200},{id:'three',title:'Three',source:'cli',last_active_at:100,pinned:true}],
  beta:[{id:'b-one',title:'Beta one',source:'cli',last_active_at:100}]}
}
async function scenario(name,run,setup){
 reset();setup?.()
 const f=await railFixture({sdkExtras:menus,exports:'\nexport {messages}',marks:marksRoute,events:hostEvents,
  status:()=>[evidence('alpha'),evidence(betaTarget)],
  completion:()=>({version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',profiles:['alpha',betaTarget].map(profile=>({profile,status:'ok',dataset_id:'journal-'+profile,gap_epoch:0,pruned_through:0,high_water:profile==='alpha'?events.length:0,rows:profile==='alpha'?events:[]}))}),
  request:(route,method,params)=>{
   if(method==='session.list'&&params.title!==undefined)return {sessions:[{id:'bot',title:params.title,source:'tui',last_active_at:50}]}
   if(method==='session.list')return {scope:params.scope,sessions:params.scope==='stored'?structuredClone(sessions[route.profile]):[]}
   if(method==='session.mutate'){
    mutations.push({route,params});const result=mutate(params,route),row=sessions[route.profile].find(x=>x.id===params.session_id)
    if(row&&!result.then&&'pinned' in params.payload)row.pinned=params.payload.pinned
    return result
   }
  }})
 f.host.openSession=async(...args)=>{opened.push(args)};f.host.notify=x=>{notices.push(x)}
 f.routes[1].targetProfile=betaTarget
 Object.assign(f,{
  open:async name=>{await until(()=>f.avatar(name));await act(async()=>f.avatar(name).click());await until(()=>document.querySelector('[data-recent-row]'))},
  item:title=>f.row(title)?.closest('[data-recent-item]'),
  menu:async title=>{await act(async()=>f.item(title).querySelector('[data-session-menu]').click());assert.ok(document.querySelector('[role=menu]'),'menu opens')},
  items:()=>[...document.querySelectorAll('[role=menu] button')],
  pick:async text=>{const item=f.items().find(x=>x.textContent===text);assert.ok(item,`${text} in ${f.items().map(x=>x.textContent)}`);assert.equal(item.disabled,false,text+' enabled');await act(async()=>item.click())},
  choose:async(title,text)=>{await f.menu(title);await f.pick(text)},
  label:title=>f.item(title)?.querySelector('[data-session-label]')?.textContent??null,
  dot:title=>!!f.item(title)?.querySelector('[data-session-completion-badge]'),
  avatarDot:name=>!!f.avatar(name)?.closest('[data-avatar-stack]').querySelector('[data-completion-badge]'),
  order:()=>[...document.querySelectorAll('[data-recent-row] strong')].map(x=>x.title),
  alert:()=>[...document.querySelectorAll('[role=alert]')].map(x=>x.textContent).join('|'),
  focus:(profile,id)=>act(async()=>{f.state.focusedSessionOwner.set(profile?{connectionId:'conn',profile}:null);f.state.focusedStoredSessionId.set(id)}),
  // One strip per composer, the way the host scopes them.
  composers:(...ids)=>{strips=ids;return f.mount(...ids.map((id,i)=>createElement(Composer.Provider,{key:i,value:{sessionId:id&&'run-'+id,storedSessionId:id}},createElement('section',{'data-strip':i},f.composer.render()))))},
  strip:(i=0)=>document.querySelector(`[data-strip="${i}"]`),
  stripMenu:async(i=0)=>{await act(async()=>f.strip(i).querySelector('button').click());assert.ok(document.querySelector('[role=menu]'),'strip menu opens')},
  // The label editor.
  editor:()=>document.querySelector('[data-label-settings]'),
  labelRow:id=>document.querySelector(`[data-label-row="${id}"]`),
  field:id=>f.labelRow(id).querySelector('input'),
  names:()=>[...document.querySelectorAll('[data-label-row] input')].map(x=>x.value),
  type:(id,value)=>act(async()=>{const input=f.field(id);input.focus();input[Object.keys(input).find(k=>k.startsWith('__reactProps$'))].onChange({target:{value},nativeEvent:{}})}), // real typing runs in Chromium
  key:(id,key,init)=>act(async()=>{f.field(id).dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...init}))}),
  blur:id=>act(async()=>f.field(id).blur()),
  color:async(id,key)=>{await act(async()=>f.labelRow(id).querySelector('button[aria-expanded]').click());await act(async()=>f.labelRow(id).querySelector(`[data-label-color="${key}"]`).click())},
  trash:id=>act(async()=>f.labelRow(id).querySelector('input + button').click()),
  add:async()=>{await act(async()=>document.querySelector('[data-label-add]').click());return document.querySelector('[data-label-draft]').dataset.labelRow},
  editing:()=>until(()=>f.editor()&&!document.querySelector('[data-label-add]').disabled),
  auto:()=>f.editor().querySelector('[role=switch]'),
  radio:id=>f.editor().querySelector(`[role=radio][data-auto-label="${id}"]`),
  radios:()=>[...f.editor().querySelectorAll('[role=radiogroup] [role=radio]')].map(x=>x.textContent),
  chosen:()=>[...f.editor().querySelectorAll('[role=radio][aria-checked=true]')].map(x=>x.dataset.autoLabel).join(),
  // Not assert.equal: its diff of two DOM nodes exhausts memory.
  hasFocus:(el,message='focus')=>assert.ok(document.activeElement===el,`${message}: ${document.activeElement?.outerHTML.slice(0,120)}`),
  press:el=>act(async()=>{el.focus();el.click()}),
  reads:()=>f.restCalls.filter(x=>x==='/session-marks').length-posts.length,
  push:fields=>act(async()=>f.emit(marksChanged,{payload:{},...fields})),
  wait:ms=>act(async()=>{await new Promise(r=>setTimeout(r,ms))}),
  filters:()=>[...document.querySelectorAll('[data-label-filter]')].map(x=>x.textContent),
  settle:()=>act(async()=>{await new Promise(r=>setTimeout(r,40))})})
 try{await f.mount();await run(f);console.log('ok',name)}
 catch(error){error.message=`${name}: ${error.message}`;throw error}
 finally{await f.close()}
 assert.equal(f.listeners(marksChanged),0,name+': no listener outlives its component')
}
const native=()=>mutations.map(({params:{operation,payload}})=>[operation,payload])

await scenario('label set, replace and clear',async f=>{
 await f.open('alpha');await until(()=>f.label('Two')==='To reply')
 assert.equal(f.label('One'),null,'malformed marks are ignored')
 await f.choose('One','Doing');await until(()=>f.label('One')==='Doing')
 await f.menu('One');assert.deepEqual(f.items().slice(0,3).map(x=>x.getAttribute('aria-checked')),['true','false','false']);await f.pick('Done')
 await until(()=>f.label('One')==='Done');await f.choose('One','Done');await until(()=>f.label('One')===null&&posts.length===3)
 assert.deepEqual(posts,[{session_id:'one',label:'in_progress'},{session_id:'one',label:'done'},{session_id:'one',label:null}])
 assert.deepEqual(mutations,[],'labels never write native state')
},()=>stored.set('two',sent('root',{ids:['root','two'],label:'needs_reply'})))

await scenario('optimistic rollback',async f=>{
 await f.open('alpha');await f.settle()
 let release;postGate=new Promise(r=>{release=r});postError=Error('store full')
 await f.choose('One','Done');assert.equal(f.label('One'),'Done','painted before the reply')
 await act(async()=>release());await until(()=>f.label('One')===null)
 assert.match(f.alert(),/Could not save the label: store full/)
})

await scenario('an older poll cannot undo a newer label',async f=>{
 await f.open('alpha');await f.settle()
 let release;gate=new Promise(r=>{release=r})
 const poll=f.client.refetchQueries({queryKey:['sessioncrew','session-marks'],type:'active'});await f.settle()
 await f.choose('One','Done');await until(()=>posts.length===1);await f.settle()
 gate=null;await act(async()=>release());await poll;await f.settle()
 assert.equal(f.label('One'),'Done');await f.refresh('session-marks');assert.equal(f.label('One'),'Done')
})

await scenario('missing backend',async f=>{
 await f.open('alpha');await f.settle();await f.menu('One')
 const disabled=f.items().filter(x=>x.disabled).map(x=>x.textContent)
 assert.deepEqual(disabled,['Doing','To reply','Done','Mark as unread'])
 assert.equal(document.querySelectorAll('[data-completion-error]').length,0,'no persistent rail warning')
 await f.pick('Copy ID');assert.deepEqual(copied,['one'])
 await f.choose('One','Pin');await until(()=>f.item('One').querySelector('[data-session-pinned]'))
},()=>{missing=true})

for(const reason of ['revision_conflict','stale_generation'])await scenario('fence retry: '+reason,async f=>{
 await f.open('alpha')
 mutate=p=>{if(p.expected_revision!==7)throw fence(reason,7,3);return {revision:8,execution_generation:3}}
 await f.choose('One','Pin');await until(()=>f.item('One').querySelector('[data-session-pinned]'))
 assert.deepEqual(mutations.map(({params:p})=>[p.request_id,p.expected_revision,p.operation,p.payload,p.profile]),[['req-1',0,'sidebar',{pinned:true},'alpha'],['req-2',7,'sidebar',{pinned:true},'alpha']])
 mutate=()=>({revision:9,execution_generation:3});await f.choose('One','Unpin');await until(()=>mutations.length===3)
 assert.equal(mutations[2].params.expected_revision,8,'remembers the acknowledged fence')
})

await scenario('fence retry is never a loop',async f=>{
 await f.open('alpha');let n=20
 mutate=()=>{throw fence('revision_conflict',++n,1)}
 await f.choose('One','Pin');await until(()=>/Could not change the pin/.test(f.alert()));assert.equal(mutations.length,2)
 assert.equal(f.item('One').querySelectorAll('[data-session-pinned]').length,0)
 for(const error of [fence('runtime_busy',30,1),fence('revision_conflict','30',1),Error('socket closed')]){
  mutations=[];mutate=()=>{throw error};await f.choose('One','Pin');await until(()=>f.alert().includes(error.message));assert.equal(mutations.length,1,error.message)
 }
})

await scenario('rename',async f=>{
 await f.open('alpha');await f.choose('One','Rename')
 const input=()=>document.querySelector('input[aria-label="Session name"]'),save=()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Save')
 assert.equal(input().value,'One');assert.equal(save().disabled,true,'unchanged')
 const type=value=>act(async()=>{const props=Object.keys(input()).find(k=>k.startsWith('__reactProps$'));input()[props].onChange({target:{value}})}) // real typing runs in Chromium
 await type('   ');assert.equal(save().disabled,true,'blank')
 await type(' Renamed ');assert.equal(save().disabled,false)
 // A list request that started before the write must not restore the old title.
 let release;const list=f.host.requestProfile;let hold=true
 f.host.requestProfile=async(route,method,params,...rest)=>{const value=await list(route,method,params,...rest);if(hold&&method==='session.list')await new Promise(r=>{const old=release;release=()=>{old?.();r()}});return value}
 void f.client.refetchQueries({queryKey:['sessioncrew','recent'],type:'active'});await f.settle()
 mutate=()=>{sessions.alpha[0].title='Renamed';return {revision:6,execution_generation:1,title:'Renamed'}}
 await act(async()=>save().click());await until(()=>f.row('Renamed'));hold=false;await act(async()=>release());await f.settle()
 assert.ok(f.row('Renamed'));assert.ok(!f.row('One'));assert.deepEqual(native(),[['rename',{title:'Renamed'}]])
})

await scenario('branch opens its session; a lost reply is reported once',async f=>{
 await f.open('alpha')
 mutate=()=>{throw Error('request timed out')}
 const lists=()=>f.calls.filter(x=>x.method==='session.list').length,before=lists()
 await f.choose('One','Branch');await until(()=>/may have been created/.test(f.alert()))
 assert.equal(mutations.length,1);await until(()=>lists()>before);assert.deepEqual(opened,[])
 mutate=()=>{throw fence('runtime_busy',1,1)};await f.choose('One','Branch');await until(()=>/Could not branch the session/.test(f.alert()))
 mutate=p=>{assert.equal(p.expected_generation,0);assert.deepEqual(p.payload,{});return {revision:1,execution_generation:1,branched_session_id:'branched'}}
 await f.choose('One','Branch');await until(()=>opened.length===1);assert.equal(opened[0][0],'branched');await until(()=>!f.row('One'))
})

await scenario('delete asks first, then removes the row and its unread state',async f=>{
 const dialog=()=>document.querySelector('[data-confirm]'),press=text=>act(async()=>[...dialog().querySelectorAll('button')].find(x=>x.textContent===text).click())
 await until(()=>f.saved['completion-snapshot-v3']);await f.open('alpha');await f.settle()
 events.push({seq:1,turn_hash:'h',session_id:'one',group:'one',session_source:'cli',session_kind:'normal',outcome:'completed'})
 await f.refresh('completion-snapshot');await until(()=>f.dot('One')&&f.avatarDot('alpha'))
 await f.choose('One','Delete');assert.match(dialog().textContent,/permanently delete “One”.*cannot be undone/);assert.deepEqual(mutations,[],'nothing is sent before the answer')
 await press('Cancel');assert.equal(dialog(),null);assert.deepEqual(mutations,[]);assert.ok(f.row('One'))
 // The first fence is unknown, and a list request that started before the write must not bring the row back.
 let release;const list=f.host.requestProfile;let hold=true
 f.host.requestProfile=async(route,method,params,...rest)=>{const value=await list(route,method,params,...rest);if(hold&&method==='session.list')await new Promise(r=>{const old=release;release=()=>{old?.();r()}});return value}
 void f.client.refetchQueries({queryKey:['sessioncrew','recent'],type:'active'});await f.settle()
 mutate=p=>{if(p.expected_revision!==7)throw fence('revision_conflict',7,3);sessions.alpha=sessions.alpha.filter(x=>x.id!=='one');stored.delete('one');return {revision:8,execution_generation:3,deleted_ids:['one']}}
 await f.choose('One','Delete');await press('Delete');await until(()=>!f.row('One'));hold=false;await act(async()=>release());await f.settle()
 assert.ok(!f.row('One'));assert.ok(f.row('Two'));assert.equal(f.alert(),'')
 assert.deepEqual(mutations.map(({params:p})=>[p.session_id,p.operation,p.payload,p.expected_revision,p.expected_generation,p.profile]),[['one','delete',{},0,0,'alpha'],['one','delete',{},7,3,'alpha']])
 await until(()=>!f.avatarDot('alpha'));assert.deepEqual(opened,[])
},()=>stored.set('one',sent('one',{label:'done',unread:true})))

const deleteRow=async(f,title,ids)=>{
 const id=Object.values(sessions).flat().find(x=>x.title===title).id;mutate=(p,route)=>{sessions[route.profile]=sessions[route.profile].filter(x=>x.id!==id);return {revision:1,execution_generation:1,deleted_ids:ids??[id]}}
 await f.choose(title,'Delete');await act(async()=>[...document.querySelectorAll('[data-confirm] button')].find(x=>x.textContent==='Delete').click());await until(()=>!f.row(title));await f.settle()
}
await scenario('deleting the chat in view opens the most recent one left',async f=>{
 await f.focus('alpha','one');await f.open('alpha');await deleteRow(f,'One')
 assert.deepEqual(opened.map(x=>[x[0],x[1].route.profile]),[['two','alpha']],'by activity, not the pinned one')
})
await scenario('deleting a chat opened under an earlier id of its lineage also moves on',async f=>{
 await f.focus('alpha','root');await f.open('alpha');await deleteRow(f,'Two',['two','root']);assert.deepEqual(opened.map(x=>x[0]),['one'])
})
await scenario('deleting another chat leaves the view alone',async f=>{
 await f.focus('alpha','two');await f.open('alpha');await deleteRow(f,'One');assert.deepEqual(opened,[]);assert.ok(f.row('Two'),'the list stays open')
 await f.focus('beta','two');await deleteRow(f,'Two');assert.deepEqual(opened,[],'the same ID in another profile is another chat')
})
await scenario('deleting the last chat starts a new one in its profile',async f=>{
 const drafts=[];f.host.newChat=async route=>{drafts.push(route.profile)};await f.focus('beta','b-one');await f.open('beta');await until(()=>f.row('Beta one'));await deleteRow(f,'Beta one')
 assert.deepEqual(drafts,['beta']);assert.deepEqual(opened,[])
})

await scenario('a refused or unanswered delete keeps the row and is sent once',async f=>{
 await f.open('alpha');const press=text=>act(async()=>[...document.querySelectorAll('[data-confirm] button')].find(x=>x.textContent===text).click()),remove=async()=>{await f.choose('One','Delete');await press('Delete')}
 const lists=()=>f.calls.filter(x=>x.method==='session.list').length
 for(const [error,text] of [[fence('session_busy',1,1),/still running or has queued work/],[fence('unknown_execution',1,1),/still running or has queued work/],[fence('permission_denied',1,1),/Could not delete the session: permission_denied/],[Error('request timed out'),/may have been deleted/]]){
  mutations=[];mutate=()=>{throw error};const before=lists();await remove();await until(()=>text.test(f.alert()));assert.equal(mutations.length,1);assert.ok(f.row('One'))
  if(!/still running/.test(f.alert()))await until(()=>lists()>before)
  await press('Cancel');assert.equal(f.alert(),'')
 }
})

await scenario('owner routing',async f=>{
 await f.open('beta');await until(()=>f.row('Beta one'));await f.choose('Beta one','Pin');await until(()=>mutations.length===1)
 assert.equal(mutations[0].route.profile,'beta');assert.equal(mutations[0].params.profile,'beta-backend')
 await until(()=>f.item('Beta one').querySelector('[data-session-pinned]'))
 await f.choose('Beta one','Mark as unread');await until(()=>f.avatarDot('beta')&&mutations.length===2)
 assert.equal(mutations[1].route.profile,'beta');assert.equal(f.avatarDot('alpha'),false)
 assert.deepEqual(posts,[{session_id:'b-one',unread:true}])
},()=>{betaTarget='beta-backend'})

await scenario('a late result leaves another panel alone',async f=>{
 await f.open('alpha');let fail;mutate=()=>new Promise((_,reject)=>{fail=reject})
 await f.choose('One','Pin');await until(()=>fail);await f.menu('One')
 assert.deepEqual(f.items().filter(x=>x.disabled).map(x=>x.textContent),['Rename','Pin','Branch','Delete'],'one write at a time')
 await f.pick('Copy ID');await f.open('beta');await until(()=>f.row('Beta one'));await act(async()=>fail(Error('late failure')));await f.settle()
 assert.doesNotMatch(document.body.textContent,/late failure/)
})

await scenario('manual unread and focus',async f=>{
 await f.focus('alpha','one');await f.open('alpha');await f.settle()
 mutate=()=>{throw Error('native refused')}
 await f.choose('One','Mark as unread');await until(()=>f.dot('One')&&f.avatarDot('alpha'));await f.settle()
 assert.ok(f.dot('One'),'the focused session stays unread');assert.equal(f.alert(),'','native failure is silent');assert.deepEqual(native(),[['sidebar',{unread:true}]])
 await f.focus('beta','one');await f.settle();assert.ok(f.dot('One'),'the same ID in another profile does not read it')
 await f.focus('alpha','two');await f.settle();assert.ok(f.dot('One'))
 await f.focus('alpha','one');await until(()=>!f.dot('One')&&!f.avatarDot('alpha'));assert.deepEqual(posts.at(-1),{session_id:'one',unread:false})
 await f.choose('Two','Mark as unread');await until(()=>f.dot('Two'))
 await act(async()=>f.row('Two').click());await until(()=>posts.length===4);assert.deepEqual(posts.at(-1),{session_id:'two',unread:false});await until(()=>!f.avatarDot('alpha'))
})

await scenario('focus matches any lineage id',async f=>{
 await until(()=>f.avatarDot('alpha'));await f.focus('alpha','root');await until(()=>!f.avatarDot('alpha'));assert.equal(posts.length,1)
},()=>stored.set('two',sent('root',{ids:['root','two'],unread:true})))

await scenario('mark read clears both kinds; mark all clears every session',async f=>{
 await until(()=>f.saved['completion-snapshot-v3']);await f.open('alpha');await f.settle()
 events.push(...['one','two'].map((id,i)=>({seq:i+1,turn_hash:'h'+i,session_id:id,group:id,session_source:'cli',session_kind:'normal',outcome:'completed'})))
 await f.refresh('completion-snapshot');await until(()=>f.dot('One')&&f.dot('Two'))
 const ledger=()=>f.saved['completion-snapshot-v3'].owners.find(x=>x.profile==='alpha').unread.map(x=>x.sid)
 await f.choose('One','Mark as read');await until(()=>!f.dot('One'));assert.deepEqual(ledger(),['two']);assert.deepEqual(posts.at(-1),{session_id:'one',unread:false})
 assert.ok(f.dot('Two'))
 await f.choose('Three','Mark as unread');await until(()=>f.dot('Three'))
 await act(async()=>document.querySelector('[data-completion-read-all]').click());await until(()=>!f.dot('Two')&&!f.dot('Three')&&!f.avatarDot('alpha'));assert.deepEqual(ledger(),[])
},()=>stored.set('one',sent('one',{unread:true})))

await scenario('hidden sources keep the avatar quiet',async f=>{
 await f.open('alpha');await until(()=>f.label('Two')==='Done');assert.equal(f.avatarDot('alpha'),false)
},()=>{stored.set('cron',sent('cron',{source:'cron',unread:true}));stored.set('two',sent('two',{label:'done'}))})

await scenario('pins lead the list but not openLatest; filter',async f=>{
 await f.open('alpha');await until(()=>f.label('Two'));assert.deepEqual(f.order(),['Three','One','Two'])
 const filters=()=>[...document.querySelectorAll('[data-label-filter]')]
 assert.deepEqual(filters().map(x=>x.textContent),['To reply1','Done1'])
 await act(async()=>filters()[0].click());assert.deepEqual(f.order(),['Two']);assert.equal(filters()[0].getAttribute('aria-pressed'),'true')
 await act(async()=>filters()[0].click());assert.equal(f.order().length,3)
 await act(async()=>filters()[0].click());await f.choose('Two','To reply');await until(()=>f.order().length===3)
 assert.deepEqual(filters().map(x=>x.textContent),['Done1'],'an empty label removes its filter')
 await act(async()=>f.avatar('alpha').click());await until(()=>!f.row('One'))
 await act(async()=>f.avatar('alpha').dispatchEvent(new window.MouseEvent('contextmenu',{bubbles:true,cancelable:true})))
 const latest=()=>[...document.querySelectorAll('button')].find(x=>x.textContent==='Open latest'&&x.getAttribute('aria-disabled')!=='true')
 await until(latest);await act(async()=>latest().click());await until(()=>opened.length);assert.equal(opened[0][0],'one')
},()=>{stored.set('two',sent('two',{label:'needs_reply'}));stored.set('three',sent('three',{label:'done'}))})

await scenario('Bot Chat items',async f=>{
 const toggle=await (async()=>{const find=()=>document.querySelector('[role=switch][aria-label="Show Bot Chat"]');await until(find);return find()})()
 await act(async()=>toggle.click())
 await f.open('alpha');await until(()=>f.row('Bot Chat'));await f.settle();await f.menu('Bot Chat')
 assert.deepEqual(f.items().map(x=>x.textContent),['Doing','To reply','Done','Mark as unread','Copy ID'])
})

await scenario('composer label and list share one state',async f=>{
 await f.focus('alpha','one');await f.composers('one','two');await f.open('alpha');await until(()=>f.strip(1).textContent==='Done')
 assert.equal(f.strip(0).textContent,'Session label')
 await f.stripMenu();assert.deepEqual(f.items().map(x=>[x.textContent,x.getAttribute('aria-checked')]),[['Doing','false'],['To reply','false'],['Done','false']])
 let release;postGate=new Promise(r=>{release=r});await f.pick('To reply')
 assert.equal(f.strip(0).textContent,'To reply');assert.equal(f.label('One'),'To reply','the list paints before the reply');assert.equal(f.strip(1).textContent,'Done','another composer keeps its own')
 // A poll that began before the reply belongs to the rail or the strip; neither may undo the change.
 let read;gate=new Promise(r=>{read=r});const poll=f.client.refetchQueries({queryKey:['sessioncrew','session-marks'],type:'active'});await f.settle()
 await act(async()=>release());postGate=null;await f.settle();gate=null;await act(async()=>read());await poll;await f.settle()
 assert.equal(f.strip(0).textContent,'To reply');assert.equal(f.label('One'),'To reply')
 assert.equal(f.strip(0).querySelector('button').getAttribute('aria-label'),'Label: To reply')
 await f.choose('Two','Doing');await until(()=>f.strip(1).textContent==='Doing')
 await f.stripMenu();await f.pick('To reply');await until(()=>f.label('One')===null&&posts.length===3);assert.equal(f.strip(0).textContent,'Session label')
 assert.deepEqual(posts,[{session_id:'one',label:'needs_reply'},{session_id:'two',label:'in_progress'},{session_id:'one',label:null}]);assert.deepEqual(mutations,[])
},()=>stored.set('two',sent('two',{label:'done'})))

await scenario('composer label without a known owner',async f=>{
 await f.composers('b-one');await f.open('beta');await until(()=>f.row('Beta one'))
 let release;postGate=new Promise(r=>{release=r})
 await f.stripMenu();await f.pick('Doing');await f.stripMenu();await f.pick('Done');assert.equal(f.strip().textContent,'Done')
 await act(async()=>release());postGate=null;await until(()=>f.label('Beta one')==='Done'&&posts.length===2);await f.settle();assert.equal(f.strip().textContent,'Done')
 await f.stripMenu();await f.pick('Done');await until(()=>f.label('Beta one')===null);assert.equal(f.strip().textContent,'Session label');assert.equal(stored.size,0)
 await f.refresh('session-marks');assert.equal(f.strip().textContent,'Session label')
})

await scenario('composer label belongs to the focused owner, then follows its session',async f=>{
 await f.focus('alpha','one');await f.composers('one');await f.settle()
 assert.equal(f.strip().textContent,'Session label','the same id in another profile is not this session')
 await f.focus('alpha','two');await f.settle();assert.equal(f.strip().textContent,'Session label','the owner is kept when the focus moves away')
 await f.composers('two');await until(()=>f.strip().textContent==='To reply')
 stored.set('two',sent('two',{ids:['two','two-next'],label:'needs_reply'}))
 await f.composers('two-next');await until(()=>f.strip().textContent==='To reply')
},()=>{stored.set('beta-copy',sent('one',{profile:'beta',label:'done'}));stored.set('two',sent('two',{label:'needs_reply'}))})

await scenario('composer label on a draft, while loading, and on another connection',async f=>{
 await f.composers(null);await f.settle();assert.equal(f.strip().innerHTML,'','a new draft has no strip')
 await f.focus('alpha','one');assert.equal(f.strip().textContent,'');assert.equal(f.strip().children.length,1,'the row is held while the session loads')
 await f.composers('one');await until(()=>f.strip().textContent==='Session label')
 await act(async()=>{f.state.focusedSessionOwner.set({connectionId:'elsewhere',profile:'alpha'})});assert.equal(f.strip().innerHTML,'')
})

await scenario('composer label failure',async f=>{
 await f.focus('alpha','one');await f.composers('one');await until(()=>f.strip().textContent==='Session label')
 postError=Error('store full');await f.stripMenu();await f.pick('Done');await until(()=>notices.length)
 assert.deepEqual(notices,[{kind:'error',message:'Could not save the label: store full'}]);await until(()=>f.strip().textContent==='Session label')
})

await scenario('composer label without the backend',async f=>{
 await f.focus('alpha','one');await f.composers('one');await f.settle();assert.equal(f.strip().innerHTML,'')
},()=>{missing=true})

await scenario('a host without the composer area keeps the rail',async f=>{
 assert.equal(f.composer,undefined);await f.open('alpha');await f.choose('One','Done');await until(()=>f.label('One')==='Done')
},()=>{composerSlot=false})

await scenario('locales',async f=>{
 const {en,'zh-hant':zh}=f.module.messages,keys=['rename','pin','unpin','markUnread','markRead','copyId','branch','delete']
 assert.deepEqual(keys.map(k=>en.session[k]),['Rename','Pin','Unpin','Mark as unread','Mark as read','Copy ID','Branch','Delete'])
 assert.deepEqual(keys.map(k=>zh.session[k]),['重新命名','釘選','取消釘選','標記為未讀','標記為已讀','複製 ID','分支','刪除'])
 assert.deepEqual(en.session.labels,{in_progress:'Doing',needs_reply:'To reply',done:'Done'})
 assert.deepEqual(zh.session.labels,{in_progress:'進行中',needs_reply:'待回覆',done:'已完成'})
 assert.deepEqual([en.session.addLabel,zh.session.addLabel],['Session label','對話標籤'])
})
const uuid1='req-1',wide='一二三四五六七八九十一二三四五六'
const dotStyle=el=>el.querySelector('span[aria-hidden]').getAttribute('style')

await scenario('rename and recolour show everywhere at once',async f=>{
 await f.focus('alpha','one');await f.composers('one');await f.open('alpha');await until(()=>f.label('One')==='To reply');await f.editing()
 assert.deepEqual(f.names(),['Doing','To reply','Done']);assert.equal(f.editor().querySelector('[data-label-note]'),null)
 let release;labelGate=new Promise(r=>{release=r})
 await f.type('needs_reply','  Ask me ');await f.key('needs_reply','Enter')
 for(const text of [f.label('One'),f.strip().textContent])assert.equal(text,'Ask me','painted before the reply')
 assert.deepEqual(f.filters(),['Ask me1'])
 await f.color('needs_reply','blue')
 assert.match(dotStyle(f.item('One').querySelector('[data-session-label]')),/--ui-blue/);assert.match(dotStyle(f.strip()),/--ui-blue/);assert.match(dotStyle(document.querySelector('[data-label-filter]')),/--ui-blue/)
 await act(async()=>release());labelGate=null;await until(()=>labelPosts.length===2);await f.settle()
 assert.deepEqual(labelPosts,[{id:'needs_reply',label:{name:'Ask me'}},{id:'needs_reply',label:{color:'blue'}}],'only the changed field is sent')
 await f.menu('One');assert.deepEqual(f.items().slice(0,3).map(x=>x.textContent),['Doing','Ask me','Done']);await f.pick('Done')
 await until(()=>f.label('One')==='Done');await f.stripMenu();assert.deepEqual(f.items().map(x=>x.textContent),['Doing','Ask me','Done'])
 await f.refresh('session-marks');assert.deepEqual(f.names(),['Doing','Ask me','Done']);assert.equal(labels[0].name,null,'an untouched built-in keeps its null name')
},()=>stored.set('one',sent('one',{label:'needs_reply'})))

await scenario('add a label and use it before the reply',async f=>{
 await f.open('alpha');await f.editing();const id=await f.add();assert.equal(id,uuid1)
 assert.equal(document.activeElement,f.field(id));assert.match(dotStyle(f.labelRow(id)),/--ui-yellow/,'first unused colour');assert.deepEqual(labelPosts,[])
 await f.color(id,'pink');assert.deepEqual(labelPosts,[],'a nameless draft is local')
 let release;labelGate=new Promise(r=>{release=r})
 await f.type(id,wide+'七');assert.equal(f.field(id).value,wide,'sixteen code points');await f.key(id,'Enter')
 await f.choose('One',wide);assert.equal(f.label('One'),wide);assert.deepEqual(posts,[],'the queue keeps the order')
 await act(async()=>release());await until(()=>posts.length===1);await f.settle()
 assert.deepEqual(labelPosts,[{id,label:{name:wide,color:'pink'}}]);assert.equal(f.label('One'),wide);assert.equal(document.querySelectorAll('[data-label-draft]').length,0)
 const emoji=await f.add();await f.type(emoji,'🧪'.repeat(17));assert.equal([...f.field(emoji).value].length,16);await f.key(emoji,'Escape')
})

await scenario('remove: at once when unused, after a question otherwise',async f=>{
 await f.open('alpha');await until(()=>f.label('One')==='Done'&&f.dot('One'));await f.editing()
 await f.trash('in_progress');await until(()=>labelPosts.length===1);assert.deepEqual(f.names(),['To reply','Done']);assert.equal(document.activeElement,document.querySelector('[data-label-add]'))
 await f.trash('done');assert.match(f.labelRow('done').textContent,/“Done” is on 2 conversations/);assert.equal(document.activeElement.textContent,'Cancel');assert.equal(labelPosts.length,1)
 await act(async()=>document.activeElement.click());assert.equal(document.activeElement,f.labelRow('done').querySelector('input + button'));assert.doesNotMatch(f.labelRow('done').textContent,/conversations/)
 await f.trash('done');const reads=()=>f.restCalls.filter(x=>x==='/session-marks').length,before=reads()
 await act(async()=>[...f.labelRow('done').querySelectorAll('button')].find(x=>x.textContent==='Remove').click())
 assert.equal(f.label('One'),null);assert.equal(f.label('Two'),null);assert.ok(f.dot('One'),'unread survives its label')
 await until(()=>reads()>before);await f.settle();assert.deepEqual(labelPosts,[{id:'in_progress',label:null},{id:'done',label:null}]);assert.ok(f.dot('One'));assert.deepEqual(f.filters(),[])
},()=>{stored.set('one',sent('one',{label:'done',unread:true}));stored.set('two',sent('two',{label:'done'}))})

await scenario('an unknown label id reads as no label but keeps unread',async f=>{
 await f.composers('one');await f.open('alpha');await until(()=>f.dot('One')&&f.avatarDot('alpha'));assert.equal(f.label('One'),null);assert.equal(f.strip().textContent,'Session label');assert.deepEqual(f.filters(),[])
 await f.menu('One');assert.equal(document.querySelectorAll('[role=menu] [aria-checked=true]').length,0);await f.pick('Doing');await until(()=>f.label('One')==='Doing');assert.ok(f.dot('One'))
},()=>stored.set('one',sent('one',{label:'gone',unread:true})))

await scenario('malformed and future lists',async f=>{
 await f.open('alpha');await until(()=>f.label('One')==='Fine');await f.editing()
 assert.deepEqual(f.names(),['Fine','Done']);assert.match(dotStyle(f.labelRow('fine')),/--ui-accent/,'unknown colour')
 labels='broken';await f.refresh('session-marks');await f.settle();assert.deepEqual(f.names(),['Doing','To reply','Done']);assert.equal(document.querySelector('[data-label-add]').disabled,true)
 labels=Array.from({length:12},(_,i)=>({id:'l'+i,name:'L'+i,color:'red'}));await f.refresh('session-marks');await until(()=>f.names().length===10)
},()=>{stored.set('one',sent('one',{label:'fine'}));labels=[null,7,{id:'fine',name:'Fine',color:'ultraviolet'},{id:'fine',name:'Twice',color:'red'},{id:'Upper',name:'x',color:'red'},{id:'custom',name:null,color:'red'},{id:'long',name:wide+'七',color:'red'},{id:'space',name:' x',color:'red'},{id:'control',name:'a\u0007b',color:'red'},{id:'nocolor',name:'x'},{id:'done',name:null,color:'green'}]})

await scenario('an older poll cannot undo a newer label list',async f=>{
 await f.open('alpha');await f.editing();let release;gate=new Promise(r=>{release=r})
 const poll=f.client.refetchQueries({queryKey:['sessioncrew','session-marks'],type:'active'});await f.settle()
 await f.type('done','Shipped');await f.key('done','Enter');await until(()=>labelPosts.length===1);await f.settle()
 gate=null;await act(async()=>release());await poll;await f.settle();assert.deepEqual(f.names(),['Doing','To reply','Shipped'])
 await f.refresh('session-marks');assert.deepEqual(f.names(),['Doing','To reply','Shipped'])
})

await scenario('a failed change returns to the stored value; a create retries with its id',async f=>{
 await f.open('alpha');await f.editing();labelError=Error('store is read-only')
 await f.color('done','cyan');await until(()=>/Could not save the label change: store is read-only/.test(f.editor().querySelector('[role=alert]')?.textContent));assert.match(dotStyle(f.labelRow('done')),/--ui-green/)
 const id=await f.add();await f.type(id,'Later');await f.key(id,'Enter');await until(()=>labelPosts.length===2);await f.settle()
 assert.equal(f.field(id).value,'Later');assert.ok(f.labelRow(id).hasAttribute('data-label-draft'),'still a draft')
 labelError=Object.assign(Error('request timed out'),{saved:true});await f.key(id,'Enter');await until(()=>labelPosts.length===3&&!document.querySelector('[data-label-draft]'));await f.settle()
 assert.deepEqual(labels.map(l=>l.id),['in_progress','needs_reply','done',id],'the lost reply had created it');assert.deepEqual(labelPosts[2],labelPosts[1]);assert.equal(f.names().length,4)
 labelError=null;await f.color(id,'gray');await until(()=>labelPosts.length===4);await until(()=>!f.editor().querySelector('[role=alert]'))
})

await scenario('names: blank, Escape, unchanged, leaving the field and IME',async f=>{
 await f.open('alpha');await f.editing()
 await f.type('done','   ');await f.key('done','Enter');assert.equal(f.field('done').value,'Done')
 await f.type('done','Other');await f.key('done','Escape');assert.equal(f.field('done').value,'Done');await f.type('done','Done ');await f.blur('done');assert.deepEqual(labelPosts,[])
 await f.type('done','ㄨㄢ');await f.key('done','Enter',{isComposing:true});await f.key('done','Escape',{isComposing:true});assert.deepEqual(labelPosts,[]);assert.equal(f.field('done').value,'ㄨㄢ')
 await f.type('done','完');await f.blur('done');await until(()=>labelPosts.length===1);assert.deepEqual(labelPosts[0],{id:'done',label:{name:'完'}})
 let id=await f.add();await f.key(id,'Escape');assert.equal(document.querySelector('[data-label-draft]'),null)
 id=await f.add();await f.key(id,'Enter');assert.equal(document.querySelector('[data-label-draft]'),null);id=await f.add();await f.blur(id);assert.equal(document.querySelector('[data-label-draft]'),null)
 id=await f.add();await f.trash(id);assert.equal(document.querySelector('[data-label-draft]'),null);assert.equal(labelPosts.length,1)
})

await scenario('empty list',async f=>{
 await f.focus('alpha','one');await f.composers('one');await f.open('alpha');await f.editing();await f.settle();assert.equal(f.strip().innerHTML,'');assert.deepEqual(f.filters(),[]);await f.menu('One')
 assert.deepEqual([...document.querySelector('[role=menu]').children].map(x=>x.tagName==='HR'?'-':x.textContent),['Rename','Pin','Mark as unread','Copy ID','-','Branch','-','Delete']);await f.pick('Copy ID')
 const id=await f.add();await f.type(id,'First');await f.key(id,'Enter');await until(()=>f.strip().textContent==='Session label')
},()=>{labels=[]})

await scenario('ten labels are the limit',async f=>{
 await f.open('alpha');await f.editing();const id=await f.add();assert.equal(document.querySelector('[data-label-add]').disabled,true)
 await f.type(id,'Ten');await f.key(id,'Enter');await until(()=>labelPosts.length===1);assert.match(f.editor().textContent,/You can have up to 10 labels/)
 await f.trash(id);await until(()=>labelPosts.length===2);assert.equal(document.activeElement,document.querySelector('[data-label-add]'));assert.doesNotMatch(f.editor().textContent,/up to 10/)
},()=>{labels=Array.from({length:9},(_,i)=>({id:'l'+i,name:'L'+i,color:'red'}))})

await scenario('an older backend keeps labels working and the editor disabled',async f=>{
 await f.open('alpha');await until(()=>f.label('Two')==='Done');assert.match(f.editor().querySelector('[data-label-note]').textContent,/switch SessionCrew off and on again/)
 assert.deepEqual(f.names(),['Doing','To reply','Done']);assert.ok([...f.editor().querySelectorAll('button,input')].every(x=>x.disabled));await f.choose('One','Doing');await until(()=>f.label('One')==='Doing'&&posts.length===1)
 labels=builtIns();await f.refresh('session-marks');await f.editing()
},()=>{labels=null;stored.set('two',sent('two',{label:'done'}))})

for(const [name,setup,text] of [['no route',()=>{missing=true},/switch SessionCrew off and on again/],['unreachable',()=>{gate=Promise.reject(Error('socket closed'));gate.catch(()=>{})},/cannot be reached/],['loading',()=>{gate=new Promise(()=>{})},/Loading labels/]])await scenario('label editor: '+name,async f=>{
 await until(()=>text.test(f.editor()?.querySelector('[data-label-note]')?.textContent));assert.ok([...f.editor().querySelectorAll('button,input')].every(x=>x.disabled))
},setup)

await scenario('label editor locales',async f=>{
 const {en,'zh-hant':zh}=f.module.messages
 assert.deepEqual([en.settings.labels,zh.settings.labels,en.settings.addLabel,zh.settings.addLabel],['Session labels','對話標籤','Add label','新增標籤'])
 assert.equal(en.settings.removeLabelConfirm('A',1),'“A” is on 1 conversation. Removing it takes the label off.');assert.match(zh.settings.removeLabelConfirm('甲',3),/有 3 個對話使用「甲」/)
})

await scenario('automatic label: on, another label, off',async f=>{
 await until(()=>f.auto()&&!f.auto().disabled);assert.equal(f.auto().getAttribute('aria-label'),'Label new conversations automatically')
 assert.equal(f.auto().getAttribute('aria-checked'),'false');assert.deepEqual(f.radios(),[]);assert.equal(f.editor().querySelector('[data-label-note]'),null)
 let release;labelGate=new Promise(r=>{release=r});await f.press(f.auto())
 assert.equal(f.auto().getAttribute('aria-checked'),'true','painted before the reply');f.hasFocus(f.auto());assert.deepEqual(f.radios(),['Doing','To reply','Done']);assert.equal(f.chosen(),'in_progress')
 await f.press(f.radio('done'));assert.equal(f.chosen(),'done','one label at a time while both changes wait');f.hasFocus(f.radio('done'))
 await f.press(f.radio('done'));await act(async()=>release());labelGate=null;await until(()=>labelPosts.length===2);await f.settle()
 assert.deepEqual(labelPosts,[{id:'in_progress',label:{auto:true}},{id:'done',label:{auto:true}}],'the server clears the other; the chosen one sends nothing')
 assert.deepEqual(labels.map(l=>l.auto),[false,false,true]);await f.refresh('session-marks');assert.equal(f.chosen(),'done')
 await f.type('done','Shipped');await f.key('done','Enter');assert.deepEqual(f.radios(),['Doing','To reply','Shipped']);await f.color('done','blue');assert.match(dotStyle(f.radio('done')),/--ui-blue/);assert.equal(f.chosen(),'done')
 const id=await f.add();assert.equal(f.radios().length,3,'a draft is not offered');await f.type(id,'Later');await f.key(id,'Enter');await until(()=>labelPosts.length===5);assert.deepEqual(f.radios(),['Doing','To reply','Shipped','Later'])
 await f.press(f.auto());await until(()=>labelPosts.length===6);await f.settle();assert.deepEqual(labelPosts[5],{id:'done',label:{auto:false}});assert.deepEqual(f.radios(),[]);assert.ok(labels.every(l=>!l.auto));assert.equal(f.auto().getAttribute('aria-checked'),'false')
 assert.deepEqual(f.storageCalls.filter(([kind,key])=>kind==='set'&&key==='display-settings-v1'),[],'not a client setting')
})

await scenario('automatic label by keyboard',async f=>{
 await until(()=>f.radio('done'));const key=(id,key,init)=>act(async()=>{f.radio(id).dispatchEvent(new window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true,...init}))})
 const stops=()=>[...f.editor().querySelectorAll('[role=radio]')].filter(x=>x.tabIndex===0).map(x=>x.dataset.autoLabel).join()
 assert.equal(stops(),'done');await act(async()=>f.radio('done').focus());await key('done','ArrowRight');assert.equal(f.chosen(),'in_progress');f.hasFocus(f.radio('in_progress'));assert.equal(stops(),'in_progress')
 await key('in_progress','ArrowUp');assert.equal(f.chosen(),'done');await key('done','ArrowLeft',{metaKey:true});assert.equal(f.chosen(),'done');await until(()=>labelPosts.length===2)
},()=>{labels=builtIns('done')})

await scenario('automatic label: a refused change returns, with the focus',async f=>{
 await until(()=>f.auto()&&!f.auto().disabled);labelError=Error('store is read-only');let release
 await f.press(f.auto());await until(()=>/Could not save the label change: store is read-only/.test(f.editor().querySelector('[role=alert]')?.textContent));assert.equal(f.auto().getAttribute('aria-checked'),'false');f.hasFocus(f.auto())
 labelGate=new Promise(r=>{release=r});await f.press(f.auto());assert.equal(f.editor().querySelector('[role=alert]'),null);await act(async()=>f.radio('in_progress').focus())
 await act(async()=>release());labelGate=null;await until(()=>f.radios().length===0);f.hasFocus(f.auto(),'the choice went away under the focus')
 labelError=null;await f.press(f.auto());await until(()=>labels[0].auto);await f.settle()
 labelError=Error('store is read-only');await f.press(f.radio('done'));await until(()=>f.chosen()==='in_progress');f.hasFocus(f.radio('done'));assert.ok(f.editor().querySelector('[role=alert]'))
 await f.press(f.auto());await until(()=>f.auto().getAttribute('aria-checked')==='true'&&f.chosen()==='in_progress')
})

await scenario('removing the automatic label turns the setting off',async f=>{
 await until(()=>f.chosen()==='done');await f.trash('done');assert.equal(f.auto().getAttribute('aria-checked'),'false');assert.deepEqual(f.radios(),[]);await until(()=>labelPosts.length===1);await f.settle();assert.deepEqual(labelPosts,[{id:'done',label:null}])
 await f.press(f.auto());await until(()=>labelPosts.length===2);await f.settle();await act(async()=>f.radio('in_progress').focus())
 labels=[{id:'needs_reply',name:null,color:'red',auto:true}];await f.refresh('session-marks');await until(()=>f.radios().length===1);f.hasFocus(f.radio('needs_reply'),'removed on another device: the focus moves to the chosen one')
 labels=[{id:'needs_reply',name:null,color:'red',auto:false}];await f.refresh('session-marks');await until(()=>!f.radios().length);f.hasFocus(f.auto())
},()=>{labels=builtIns('done')})

await scenario('automatic label without the first built-in, then without labels',async f=>{
 await until(()=>f.auto()&&!f.auto().disabled);await f.press(f.auto());await until(()=>labelPosts.length===1);assert.deepEqual(labelPosts[0],{id:'needs_reply',label:{auto:true}})
 labels=[];await f.refresh('session-marks');await until(()=>f.auto().disabled);assert.equal(f.auto().getAttribute('aria-checked'),'false');assert.deepEqual(f.radios(),[]);assert.equal(f.editor().querySelector('[data-label-note]'),null)
 const id=await f.add();assert.equal(f.auto().disabled,true,'a draft is no label yet');await f.type(id,'First');await f.key(id,'Enter');await until(()=>labelPosts.length===2);await f.settle();assert.equal(f.auto().disabled,false);await f.press(f.auto());assert.equal(f.chosen(),id);await until(()=>labels[0].auto)
},()=>{labels=builtIns().slice(1)})

await scenario('a backend without the automatic label',async f=>{
 await f.editing();const notes=()=>[...f.editor().querySelectorAll('[data-label-note]')].map(x=>x.textContent)
 assert.equal(f.auto().disabled,true);assert.equal(f.auto().getAttribute('aria-checked'),'false');assert.equal(notes().length,1);assert.match(notes()[0],/switch SessionCrew off and on again/)
 await f.type('done','Shipped');await f.key('done','Enter');await until(()=>labelPosts.length===1);await f.settle();assert.deepEqual(f.names(),['Doing','To reply','Shipped']);assert.equal(f.auto().disabled,true)
 const id=await f.add();await f.type(id,'Later');await f.key(id,'Enter');await until(()=>labels.length===4);assert.equal(f.auto().disabled,true)
 labels=null;await f.refresh('session-marks');await until(()=>document.querySelector('[data-label-add]').disabled);assert.equal(notes().length,1,'the section says it once');assert.equal(f.auto().disabled,true)
 labels=builtIns('done');await f.refresh('session-marks');await until(()=>f.chosen()==='done');assert.deepEqual(notes(),[])
},()=>{labels=withoutAuto()})

await scenario('an auto that is not a boolean counts as off',async f=>{
 await f.editing();assert.deepEqual(f.names(),['Doing','To reply','Done']);assert.equal(f.auto().disabled,false);assert.equal(f.auto().getAttribute('aria-checked'),'false');assert.deepEqual(f.radios(),[])
},()=>{labels=builtIns().map((l,i)=>({...l,auto:['yes',1,null][i]}))})

for(const events of ['context',true])await scenario('a pushed mark shows without the poll: '+(events===true?'host':'plugin')+' events',async f=>{
 const alone=f.listeners(marksChanged);await f.composers('one','two','three');assert.equal(f.listeners(marksChanged),alone+3);await f.open('alpha');await until(()=>f.strip().textContent==='Session label');await f.settle()
 stored.set('one',sent('one',{label:'in_progress'}));let before=f.reads()
 await f.push({connectionId:'elsewhere'});await f.wait(360);assert.equal(f.reads(),before,'another connection is ignored');assert.equal(f.label('One'),null)
 await f.push({connectionId:'conn'});await until(()=>f.label('One')==='Doing');assert.equal(f.strip().textContent,'Doing');await f.wait(360);assert.equal(f.reads(),before+1,'one refetch for every reader')
 for(let i=0;i<5;i++)await f.push();await f.wait(400);assert.equal(f.reads(),before+2,'a burst is one refetch')
 // The gateway moves to another scope while the refetch waits.
 before=f.reads();await f.push();await act(async()=>f.epoch.set(2));await f.settle();const moved=f.reads();await f.wait(360);assert.equal(f.reads(),moved,'nothing for the scope that was left');assert.ok(moved>before)
 await f.composers();assert.equal(f.listeners(marksChanged),alone,'an unmounted composer stops listening')
},()=>{hostEvents=events})

await scenario('a pushed refetch cannot undo a newer change',async f=>{
 await f.focus('alpha','one');await f.composers('one');await f.open('alpha');await until(()=>f.label('One')==='Doing');await f.editing()
 let release;gate=new Promise(r=>{release=r});stored.set('two',sent('two',{label:'in_progress'}));const before=f.reads()
 await f.push();await until(()=>f.reads()===before+1);await f.choose('One','Done');await f.press(f.auto());await until(()=>posts.length===1&&labelPosts.length===1);await f.settle()
 gate=null;await act(async()=>release());await until(()=>f.label('Two')==='Doing');assert.equal(f.label('One'),'Done');assert.equal(f.strip().textContent,'Done');assert.equal(f.chosen(),'in_progress')
 // The user changes it again after the event but before its refetch, and the write is still open.
 postGate=new Promise(r=>{release=r});await f.push();await f.choose('One','To reply');await f.wait(400);assert.equal(f.label('One'),'To reply');await act(async()=>release());postGate=null;await f.settle();assert.equal(f.label('One'),'To reply');await f.refresh('session-marks');assert.equal(f.label('One'),'To reply')
},()=>{hostEvents='context';stored.set('one',sent('one',{label:'in_progress'}))})

await scenario('a host without events keeps the poll',async f=>{
 await f.composers('one');await until(()=>f.strip().textContent==='Session label');assert.equal(f.listeners(marksChanged),0)
 const [query]=f.client.getQueryCache().findAll({queryKey:['sessioncrew','session-marks'],type:'active'});assert.equal(query.options.refetchInterval,30000)
 stored.set('one',sent('one',{label:'done'}));await f.refresh('session-marks');await until(()=>f.strip().textContent==='Done')
})

await scenario('automatic label locales',async f=>{
 const {en,'zh-hant':zh}=f.module.messages
 assert.deepEqual([zh.settings.autoLabel,zh.settings.autoLabelHelp],['新對話自動加上標籤','在 Hermes 開始新對話並送出第一則訊息時，自動加上選定的標籤。排程、子代理和通訊平台的對話不受影響。'])
 for(const key of ['autoLabel','autoLabelHelp','autoLabelChoice'])assert.ok(en.settings[key]&&zh.settings[key]&&en.settings[key]!==zh.settings[key])
})
console.log('PASS session labels, label editor, automatic label, marks push, composer label, manual unread, row actions, fences, routing, filter and fallbacks')
