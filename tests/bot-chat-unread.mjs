import {persistedSessionsFixture,sessionListFixture} from './session-list-fixture.mjs'
// Controlled React/SDK fixture: canonical Bot Chat visibility (showBotChat).
// Bot Chat is identified by the backend's session_kind ('bot_chat' lineage of the hidden session
// titled exactly 'Bot Chat'); group-chat plumbing ('hidden' kind or source 'bot_room') never shows.
// No installation, gateway or live Desktop.
import {createPopoverFixture} from './popover-fixture.mjs'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import assert from 'node:assert/strict'
const checkout=process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT
if(!checkout)throw Error('Set HERMES_CHECKOUT or HERMES_AGENT_ROOT')
const require=createRequire(checkout+'/package.json'),React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom'),jsx=require('react/jsx-runtime'),{useQuery,QueryClient,QueryClientProvider}=require('@tanstack/react-query')
const dom=new JSDOM('<div id="root"></div>',{url:'https://fixture.invalid'});globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true
// Legacy saved settings predate showBotChat (and may carry the abandoned showBotRooms key).
const legacy={hideOffline:false,showCron:false,hiddenProfiles:[],showBotRooms:true}
let value={'display-settings-v1':structuredClone(legacy)},settingWrites=0;const atom=v=>({get:()=>v}),route={connectionId:'conn',mode:'remote',profile:'alpha',targetProfile:'alpha'}
const connection=atom('conn'),gateway=atom('open')
// session.list never returns hidden rows; the exact-title lookup returns the canonical Bot Chat
// root with its compression tip as resolved_id. A visible bot_room row must still never list.
const listCalls=[],opened=[];let titleLookup='ok'
const listed=[{id:'normal1',title:'normal',source:'desktop'},{id:'room-visible',title:'Group: leaked room',source:'bot_room'}]
const host={onEvent:()=>()=>{},openSession:async(id,opts)=>{opened.push([id,opts])},state:{connectionId:connection,gatewayProfile:atom('default'),gateway},profiles:{list:async()=>({profiles:[{name:'alpha'}]})},profileRoutes:async()=>[route],request:async()=>({}),
 requestProfile:async(r,m,params)=>{
  if(m==='session.active_list'||m==='subagent.roster')return {sessions:[]}
  if(m!=='session.list')return {projects:[]}
  listCalls.push(structuredClone(params))
  if(params?.title!==undefined){if(titleLookup==='error')throw Error('invalid params for session.list: title');if(titleLookup==='rpc-error')return {error:{message:'nope'}};return {sessions:params.title==='Bot Chat'?[{id:'botroot',resolved_id:'bottip',title:'Bot Chat',source:'tui'}]:[]}}
  return {sessions:structuredClone(listed)}}}
const storage={get:async k=>value[k],set:async(k,v)=>{if(k==='display-settings-v1')settingWrites++;value[k]=structuredClone(v)}};const sdk={host:{...host,requestProfile:(...args)=>sessionListFixture(host.requestProfile,...args),listPersistedSessions:persistedSessionsFixture(host)},useValue:a=>a.get(),useQuery,...createPopoverFixture(React)}
const row=(seq,id,source,kind)=>({seq,admission_id:'a-'+id,session_id:id,session_source:source,...(kind===undefined?{}:{session_kind:kind}),status:'started',outcome:null,generation:1})
let snapshot={version:2,source_root:'default',source_id:'source1',server_epoch:'epoch1',profiles:[{profile:'alpha',status:'ok',database_id:'db1',high_water:5,truncated:false,rows:[row(1,'bottip','tui','bot_chat'),row(2,'groupA','tui','hidden'),row(3,'room1','bot_room','hidden'),row(4,'room-visible','bot_room',null),row(5,'normal1','desktop',null)]}]}
const complete=id=>{const r=snapshot.profiles[0].rows.find(x=>x.session_id===id);r.status='terminal';r.outcome='completed'}
const rest=async(p,opts)=>p==='/completion-snapshot'?structuredClone(snapshot):p==='/row-owners'?{owners:Object.fromEntries(opts.body.ids.map(id=>[id,'alpha'])),sources:{}}:{}
const source=await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8')
const link=async m=>{await m.link(async spec=>{const obj=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)})});await m.evaluate()}
const mod=new SourceTextModule(source);await link(mod)
let rail,settings;mod.namespace.default.register({storage,rest,register:c=>rail=c,registerSettingsPage:c=>settings=c})
let client=new QueryClient({defaultOptions:{queries:{retry:false}}}),root=createRoot(document.getElementById('root'))
async function until(fn,label='condition'){const end=Date.now()+4000;while(Date.now()<end){await React.act(async()=>{await new Promise(r=>setTimeout(r,5))});if(fn())return}throw Error('timeout '+label+': '+document.body.textContent)}
const dot=()=>!!document.querySelector('[data-completion-badge]'),ledger=()=>value['completion-snapshot-v2'].rows,unread=()=>ledger().filter(x=>!x.read),unreadIds=()=>unread().map(x=>x.session).sort()
const refetch=async()=>React.act(async()=>{await client.refetchQueries({queryKey:['sessioncrew','completion-snapshot']})})
const mount=async()=>{await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},React.createElement(React.Fragment,null,rail.render(),settings.render()))));await until(()=>value['completion-snapshot-v2']?.coverage,'coverage')}
const switchFor=name=>[...document.querySelectorAll('[role=switch]')].find(x=>x.getAttribute('aria-label').includes(name))
const botToggle=()=>switchFor('Bot Chat'),cronToggle=()=>switchFor('Cron')
async function unmount(){await React.act(async()=>root.unmount());client.clear()}
async function remount(){client=new QueryClient({defaultOptions:{queries:{retry:false}}});root=createRoot(document.getElementById('root'));await mount()}
const settle=()=>React.act(async()=>{await new Promise(r=>setTimeout(r,60))})
const recentText=()=>[...document.querySelectorAll('[data-recent-row]')].map(x=>x.textContent).join('|')
const openRecent=async()=>{if(!document.querySelector('[data-recent-row]'))await React.act(async()=>document.querySelector('.profile-rail-hit').click());await until(()=>document.querySelector('[data-recent-row]'),'recent rows')}
const titleCalls=()=>listCalls.filter(p=>p.title!==undefined)
const setBot=async on=>{if((botToggle().getAttribute('aria-checked')==='true')!==on)await React.act(async()=>botToggle().click());await until(()=>value['display-settings-v1'].showBotChat===on,'showBotChat '+on)}

// Legacy settings load with Bot Chat hidden, the stray key is tolerated, and the toggle follows Cron.
await mount();await until(()=>botToggle(),'bot toggle')
const switches=[...document.querySelectorAll('[role=switch]')].map(x=>x.getAttribute('aria-label'))
assert.equal(switches.indexOf('Show Bot Chat'),switches.indexOf('Show Cron sessions')+1,'Bot Chat toggle follows Cron toggle: '+switches)
assert.equal(botToggle().getAttribute('aria-checked'),'false','legacy settings without showBotChat load hidden (showBotRooms ignored)');assert.equal(settingWrites,0,'loading legacy settings does not write')
assert.match(document.body.textContent,/Shows each profile's Bot Chat in recent sessions and unread dots\. Group chat internals stay hidden\./)

// Default off: Bot Chat and every group-chat completion are recorded unread but never dot.
for(const id of ['bottip','groupA','room1','room-visible'])complete(id)
await refetch();await until(()=>unread().length===4,'four unread');await settle()
assert.equal(ledger().find(x=>x.session==='bottip').session_kind,'bot_chat','kind persisted in the ledger')
assert.equal(ledger().find(x=>x.session==='groupA').session_kind,'hidden');assert.equal(ledger().find(x=>x.session==='room-visible').session_kind,undefined)
assert.equal(dot(),false,'Bot Chat and group plumbing hidden by default')
// Cron is independent.
await React.act(async()=>cronToggle().click());await until(()=>value['display-settings-v1'].showCron===true,'cron on');await settle();assert.equal(dot(),false,'Cron toggle must not reveal Bot Chat')
await React.act(async()=>cronToggle().click());await until(()=>value['display-settings-v1'].showCron===false,'cron off')
// Recent list (off): no Bot Chat lookup, no Bot Chat row, never a group row.
await openRecent();assert.match(recentText(),/normal/);assert.doesNotMatch(recentText(),/Bot Chat/);assert.doesNotMatch(recentText(),/Group/,'bot_room rows never list');assert.equal(titleCalls().length,0,'no Bot Chat lookup while off')

// On: the Bot Chat unread dots; hidden kinds and bot_room still never dot.
await setBot(true);await until(dot,'dot after enabling');assert.equal(botToggle().getAttribute('aria-checked'),'true')
await until(()=>/Bot Chat/.test(recentText()),'Bot Chat row listed when on');assert.doesNotMatch(recentText(),/Group/,'group plumbing never lists');assert.deepEqual(titleCalls().at(-1),{title:'Bot Chat'})
// Off again: dot hidden, record still unread, row gone.
await setBot(false);await until(()=>!dot(),'dot hidden after disabling');await settle();assert.deepEqual(unreadIds(),['bottip','groupA','room-visible','room1']);assert.equal(ledger().find(x=>x.session==='bottip').read,false,'hiding must not mark the record read')
await until(()=>!/Bot Chat/.test(recentText()),'Bot Chat row hidden when off')

// Hidden kinds never dot on their own even when Bot Chat is shown.
await setBot(true);await until(dot,'dot on');await openRecent()
const botRow=[...document.querySelectorAll('[data-recent-row]')].find(x=>/Bot Chat/.test(x.textContent));assert.ok(botRow,'Bot Chat row present')
await React.act(async()=>botRow.click());await until(()=>!unreadIds().includes('bottip'),'Bot Chat acknowledged')
assert.equal(opened.at(-1)[0],'bottip','Bot Chat opens its live compression tip through the normal open path');assert.deepEqual(opened.at(-1)[1],{route,intent:'in-place'})
await settle();assert.deepEqual(unreadIds(),['groupA','room-visible','room1']);assert.equal(dot(),false,"'hidden' kind and bot_room never dot even when Bot Chat is shown")

// Remount: the persisted kind survives even if a later snapshot omits it (older backend).
snapshot.profiles[0].rows.push({...row(6,'bottip','tui','bot_chat'),admission_id:'a-bottip-2'});complete('bottip');snapshot.profiles[0].rows.at(-1).status='terminal';snapshot.profiles[0].rows.at(-1).outcome='completed';snapshot.profiles[0].high_water=6
await refetch();await until(()=>unreadIds().includes('bottip'),'second Bot Chat completion');await until(dot,'dot for second completion')
await setBot(false);await until(()=>!dot(),'off');await unmount()
for(const r of snapshot.profiles[0].rows)delete r.session_kind
await remount();await settle();assert.equal(dot(),false,'ledger kind keeps Bot Chat and group rows hidden after remount');assert.equal(ledger().find(x=>x.session==='bottip'&&!x.read).session_kind,'bot_chat');assert.equal(ledger().find(x=>x.session==='groupA').session_kind,'hidden')
await setBot(true);await until(dot,'re-enable after remount restores dot')
await unmount();await remount();await until(dot,'persisted show');assert.equal(botToggle().getAttribute('aria-checked'),'true')

// Bot Chat lookup failure degrades to no Bot Chat row, without failing the list.
for(const mode of ['error','rpc-error']){titleLookup=mode;await unmount();await remount();await openRecent();await settle();assert.match(recentText(),/normal/);assert.doesNotMatch(recentText(),/Bot Chat/,mode)}
titleLookup='ok';await setBot(false);await until(()=>!dot(),'off before legacy ledger')

// Legacy ledger rows (and an older backend) without a kind keep source-only behaviour:
// bot_room is always excluded, a kind-less tui row still dots as before this change.
await unmount()
const strip=read=>{value['completion-snapshot-v2'].rows=ledger().map(x=>{const {session_kind,...rest}=x;return {...rest,read:rest.session==='groupA'?read:rest.session==='bottip'?true:rest.read}})}
strip(true);await remount();await settle();assert.deepEqual(unreadIds(),['room-visible','room1']);assert.equal(dot(),false,'kind-less bot_room rows never dot')
await unmount();strip(false);await remount();await settle();assert.equal(ledger().find(x=>x.session==='groupA').session_kind,undefined);assert.equal(dot(),true,'kind-less legacy tui row keeps its dot')
await unmount()

// Pure preference model: legacy saves load as false; invalid types are rejected; stray keys tolerated.
const pmod=new SourceTextModule(source+'\nexport {createPreferences}');await link(pmod)
const load=async saved=>{const p=pmod.namespace.createPreferences({get:async()=>structuredClone(saved),set:async()=>{}});for(let i=0;i<50&&!p.get().ready&&!p.get().error;i++)await new Promise(r=>setTimeout(r,2));return p.get()}
const base={hideOffline:false,showCron:false,hiddenProfiles:[]}
assert.equal((await load(base)).showBotChat,false);assert.equal((await load(undefined)).showBotChat,false);assert.equal((await load({...base,showBotRooms:true})).showBotChat,false);assert.equal((await load({...base,showBotChat:true})).showBotChat,true)
const bad=await load({...base,showBotChat:'yes'});assert.equal(bad.ready,false);assert.equal(bad.error.translationKey,'settings.readFailed')
console.log('bot-chat-unread: ok')
