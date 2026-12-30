import {persistedSessionsFixture} from './session-list-fixture.mjs'
import {readFile} from 'node:fs/promises'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import assert from 'node:assert/strict'
let response, calls=[]
const host={state:{connectionId:{get:()=> 'c'},gatewayProfile:{get:()=> 'alpha'}},requestProfile:async(route,method,params)=>{calls.push([route,method,params]);return params.scope==='live'?{scope:'live',sessions:[]}:response}}
let options=[]; const sdk={host,useQuery:o=>(options.push(o),{isPending:true}),useValue:()=>null,Popover:()=>null,PopoverContent:()=>null,PopoverTrigger:()=>null}
const React={useState:x=>[x,()=>{}],useRef:x=>({current:x}),useEffect:()=>{},useLayoutEffect:()=>{},useCallback:x=>x,useMemo:f=>f(),useSyncExternalStore:()=>{},createContext:()=>({}),useContext:()=>{}}
const jsx={jsx:()=>null,jsxs:()=>null}
const src=await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8')
host.listPersistedSessions=persistedSessionsFixture(host)
const mod=new SourceTextModule(src+'\nexport {recentData,Recent};');await mod.link(async spec=>{const o=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(o),function(){for(const [k,v] of Object.entries(o))this.setExport(k,v)})});await mod.evaluate()
const a={name:'alpha',connectionId:'c',route:{connectionId:'c',profile:'alpha',targetProfile:'alpha',mode:'remote'}}
response={scope:'stored',sessions:[{id:'old-updated',last_active_at:300,title:'old but active',started_at:100},{id:'new-created',last_active_at:200,title:'new but inactive',started_at:200}]}
assert.deepEqual((await mod.namespace.recentData(a)).rows.map(x=>x.id),['old-updated','new-created'],'picker activity overrides creation time')
response={scope:'stored',sessions:[{id:'first',updated_at:'invalid'},{id:'second',last_active:1793000000},{id:'third',started_at:1794000000},{id:'untimed'}]}
assert.deepEqual((await mod.namespace.recentData(a)).rows.map(x=>x.id),['third','second','first','untimed'],'untimed rows keep relative server order')
mod.namespace.Recent({owner:a,phase:'',completion:{},retryRoutes:()=>{},onOpened:()=>{}})
assert.equal(options[0].queryKey[1],'recent')
assert.equal(options[0].staleTime,10000)
assert.equal(options[0].refetchOnMount,true)
assert.equal(options[0].refetchInterval,15000)
assert.equal(options[0].refetchOnWindowFocus,true)
assert.deepEqual(calls[0],[a.route,'session.list',{limit:500,scope:'stored'}])
const b={name:'beta',connectionId:'c',route:{connectionId:'c',profile:'beta',targetProfile:'beta',mode:'remote'}}
response={scope:'stored',sessions:[{id:'same',title:'beta only',started_at:1}]};assert.equal((await mod.namespace.recentData(b)).rows[0].title,'beta only');assert.deepEqual(calls.at(-1)[0],b.route)
options=[];mod.namespace.Recent({owner:b,phase:'',completion:{},retryRoutes:()=>{},onOpened:()=>{}});assert.notDeepEqual(options[0].queryKey.slice(2),['c','alpha','c','alpha','alpha','remote',0])
console.log('PASS canonical activity ordering and metadata-only output')
