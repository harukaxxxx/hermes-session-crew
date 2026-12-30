// The recent list is the host's persisted read, the native sidebar's own source.
import {readFile} from 'node:fs/promises'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import assert from 'node:assert/strict'
const route={connectionId:'conn',profile:'alpha',targetProfile:'alpha-target',mode:'remote'},owner={name:'alpha',connectionId:'conn',route}
let connection='conn',reply,titled,reads=[],rpc=[]
const host={state:{connectionId:{get:()=>connection},gatewayProfile:{get:()=>'beta'}},
 listPersistedSessions:async(...args)=>{reads.push(args);return typeof reply==='function'?reply():reply},
 requestProfile:async(r,m,p,_timeout,options)=>{rpc.push([r,m,p,options]);return titled()}}
const sdk={host,useQuery:()=>{},useValue:()=>{},Popover:()=>{},PopoverContent:()=>{},PopoverTrigger:()=>{}}
const react={useState:()=>{},useRef:()=>{},useEffect:()=>{},useCallback:()=>{},useSyncExternalStore:()=>{},createContext:()=>({}),useContext:()=>{}}
const jsx={jsx:()=>{},jsxs:()=>{}}
const src=await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8')
const mod=new SourceTextModule(src+'\nexport {recentData,isMessagingSource};')
await mod.link(async spec=>{const o=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:react;return new SyntheticModule(Object.keys(o),function(){for(const [k,v] of Object.entries(o))this.setExport(k,v)})});await mod.evaluate()
const list=async botChat=>(await mod.namespace.recentData(owner,'background',botChat)).rows,ids=async botChat=>(await list(botChat)).map(x=>x.id)
const row=(id,more={})=>({id,title:id,source:'local',ended_at:1,message_count:4,last_active:100,...more})
const reset=sessions=>{reply={sessions};titled=async()=>({sessions:[]});reads=[];rpc=[];connection='conn'}

// Hermes leaves this shape behind when a client goes away without closing: open, and in no gateway list.
reset([row('ended'),row('open',{ended_at:null,last_active:200,pinned:true,preview:'private text'})])
assert.deepEqual(await list(),[{id:'open',title:'open',source:'local',pinned:true,last_activity_at:200},{id:'ended',title:'ended',source:'local',last_activity_at:100}],'open and ended sessions are listed by last activity, metadata only')
assert.deepEqual(reads,[[route,{profile:'alpha-target',limit:500}]],'one read, of the owner route and its target profile')
assert.deepEqual(rpc,[],'the list needs no gateway request')

const internal=['a2a','acp','api_server','kanban','oneshot','push','subagent','tool','webhook']
reset([...internal.map(source=>row('source-'+source,{source})),row('draft',{message_count:0}),row('hidden',{hidden:1}),row('archived',{archived:true}),row(''),null,
 row('voice',{message_count:0,_voice_chat:true}),row('cron',{source:'cron'}),row('discord',{source:'discord'}),row('custom',{source:'custom_plugin'}),row('none',{source:null})])
assert.deepEqual(await ids(),['voice','cron','discord','custom','none'],'internal runs and empty drafts are dropped; cron, messaging and unknown sources stay for the display settings')

reset([row('tip',{_lineage_root_id:'root',_lineage_ids:['root','tip']})])
assert.deepEqual(await ids(),['root'],'a compressed conversation keeps its root id')

reset(Array.from({length:500},(_,i)=>row('s'+i)))
assert.equal((await ids()).length,500,'every row of the read is listed')

const bot=[{id:'bot-root',resolved_id:'bot-tip',title:'Bot Chat',source:'tui',last_active_at:300},{id:'other',title:'Not Bot Chat'}]
reset([row('one')]);titled=async()=>({sessions:bot})
assert.deepEqual(await ids(),['one'],'Bot Chat is looked up only when shown');assert.deepEqual(rpc,[])
assert.deepEqual((await list(true)).map(x=>[x.id,x.botChat]),[['bot-tip',true],['one',undefined]])
assert.deepEqual(rpc,[[route,'session.list',{title:'Bot Chat'},{spawnPriority:'background'}]])
await mod.namespace.recentData(owner,'foreground',true);assert.deepEqual(rpc.at(-1)[3],{spawnPriority:'foreground'})
titled=async()=>{throw Error('no lookup')}
assert.deepEqual(await ids(true),['one'],'a failed Bot Chat lookup costs no other row')

reset([]);assert.deepEqual(await ids(),[],'an empty profile is a successful read')
reply={sessions:[],errors:[{profile:'alpha-target',error:'Could not read the session store.'}]}
await assert.rejects(ids,/Could not read the session store/,'an unreadable store is an error, not an empty list')
for(const bad of [null,{},{sessions:'no'}]){reply=bad;await assert.rejects(ids,/Unsupported session response format/)}
reply=()=>{throw Error('offline')};await assert.rejects(ids,/offline/)
reset([]);reply=async()=>{connection='other';return {sessions:[row('foreign')]}}
await assert.rejects(ids,/connection/i,'a read that outlived its connection is refused')

for(const source of ['telegram','discord','whatsapp','whatsapp_cloud','slack','signal','mattermost','matrix','email','sms','dingtalk','feishu','wecom','wecom_callback','weixin','bluebubbles','qqbot','yuanbao','line','google_chat','teams','irc','simplex'])assert.equal(mod.namespace.isMessagingSource(source),true,source)
assert.equal(mod.namespace.isMessagingSource('custom_plugin'),false)
console.log('PASS recent list from the persisted read')
