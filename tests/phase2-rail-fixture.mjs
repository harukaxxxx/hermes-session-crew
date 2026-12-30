import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {createRequire} from 'node:module'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import {createPopoverFixture} from './popover-fixture.mjs'
import {persistedSessionsFixture} from './session-list-fixture.mjs'

const require=createRequire(process.env.HERMES_CHECKOUT+'/package.json')
const React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom'),jsx=require('react/jsx-runtime'),{useQuery,useQueryClient,QueryClient,QueryClientProvider}=require('@tanstack/react-query')
export function atom(initial){let value=initial;const listeners=new Set();return {get:()=>value,set:v=>{value=v;listeners.forEach(fn=>fn())},subscribe:fn=>(listeners.add(fn),()=>listeners.delete(fn))}}
export const evidence=(profile,fields={})=>({profile,online:true,state:'online_unobserved',evidence_version:3,source_id:'fixture-fleet',server_epoch:'fixture-server',dataset_id:'journal-'+profile,as_of_ms:Date.now(),coverage:{gateway:'ok',turns:'ok',prompts:'ok',children:'ok',background:'ok'},turns:[],hands:[],children:[],background_parents:[],...fields})
export const activeRow=(id,status,source='cli')=>({id,session_key:id,source,status,title:'PRIVATE-TITLE',preview:'PRIVATE-PREVIEW',model:'PRIVATE-MODEL'})
export const act=React.act
export async function until(fn){const start=performance.now();while(performance.now()-start<3000){await act(async()=>{await new Promise(r=>setTimeout(r,5))});if(fn())return}throw Error('Timed out: '+document.body.textContent)}

export async function railFixture({names=['alpha','beta'],status,completion,completionRead,request,events=false,marks,sdkExtras,exports=''}){
 const listeners=new Map()
 const onEvent=(type,fn)=>{
  if(!listeners.has(type))listeners.set(type,new Set())
  listeners.get(type).add(fn)
  return()=>listeners.get(type).delete(fn)
 }
 const dom=new JSDOM('<div id="root"></div>',{url:'https://fixture.invalid',pretendToBeVisual:true})
 const activateDom=()=>{globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true}
 activateDom()
 // JSDOM has no layout; supply the rail slot's width so AvatarLayers can render shadows.
 Object.defineProperty(dom.window.HTMLElement.prototype,'clientWidth',{get:()=>80})
 // React loads before this DOM exists, so it takes its legacy input path when a field is focused.
 dom.window.HTMLElement.prototype.attachEvent=dom.window.HTMLElement.prototype.detachEvent=()=>{}
 const state={connectionId:atom('conn'),gatewayProfile:atom('default'),gateway:atom('open'),profile:atom('default'),focusedSessionOwner:atom(null),focusedStoredSessionId:atom(null)}
 const epoch=atom(1),routes=names.map(profile=>({connectionId:'conn',profile,targetProfile:profile,mode:'local'})),calls=[],restCalls=[]
 const host={state,profiles:{list:async()=>({profiles:names.map(name=>({name}))})},profileRoutes:async connection=>structuredClone(connection?routes.filter(r=>r.connectionId===connection):routes),request:async()=>({found:false}),requestProfile:async(route,method,params)=>{
  calls.push({route,method,params});const result=request?.(route,method,params)
  if(result!==undefined)return result
  if(method==='session.list')return {scope:params.scope,sessions:params.scope==='stored'?[{id:'one',title:'One',source:'cli'},{id:'two',title:'Two',source:'cli'}]:[]}
  if(method==='projects.tree')return {projects:[]}
  return {sessions:[]}
 },openSession:async()=>{},...(events?{onEvent}:{})}
 host.listPersistedSessions=persistedSessionsFixture(host)
 const client=new QueryClient({defaultOptions:{queries:{retry:false,gcTime:0}}}),useValue=a=>React.useSyncExternalStore(a.subscribe,a.get,a.get)
 const sdk={host,useValue,useQuery,useQueryClient,gatewayActivationEpoch:epoch.get,useGatewayActivationEpoch:()=>useValue(epoch),...createPopoverFixture(React),...sdkExtras?.(React,client,host)}
 const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8')+exports)
 await mod.link(async spec=>{const o=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(o),function(){for(const [k,v] of Object.entries(o))this.setExport(k,v)})});await mod.evaluate()
 const saved={'display-settings-v1':{developerMode:true,hideOffline:false,showCron:false,hiddenProfiles:[]}},storageCalls=[]
 const storage={get:async k=>{storageCalls.push(['get',k]);return structuredClone(saved[k])},set:async(k,v)=>{storageCalls.push(['set',k]);saved[k]=structuredClone(v)}}
 let contribution,settingsPage,composer
 mod.namespace.default.register({storage,...(events==='context'?{onEvent}:{}),rest:async(path,opts)=>{
  restCalls.push(path)
  if(path==='/status'||path==='/completion-snapshot'){
   assert.equal(opts.method,'GET');assert.equal(Object.hasOwn(opts,'body'),false)
   return structuredClone(await (path==='/status'?status():completion()))
  }
  if(path==='/completion-read'&&completionRead)return structuredClone(await completionRead(opts))
  if(path==='/row-owners')return {owners:Object.fromEntries(opts.body.ids.map(id=>[id,'alpha'])),sources:Object.fromEntries(opts.body.ids.map(id=>[id,'cli']))}
  if(['/session-marks','/session-labels'].includes(path)&&marks)return structuredClone(await marks(opts,path))
  throw Error('Unexpected REST call: '+path)
 },register:x=>x.area==='composer.top'?composer=x:contribution=x,registerSettingsPage:x=>settingsPage=x})
 const root=createRoot(document.getElementById('root'))
 return {host,composer,module:mod.namespace,state,epoch,routes,calls,restCalls,saved,storage,storageCalls,client,activateDom,
  listeners:type=>listeners.get(type)?.size??0,
  emit:(type,fields={})=>{for(const fn of [...listeners.get(type)??[]])fn({type,...fields})},
  mount:(...extra)=>act(async()=>root.render(React.createElement(QueryClientProvider,{client},contribution.render(),settingsPage.render(),...extra))),
  close:async()=>{await act(async()=>root.unmount());client.clear();dom.window.close()},
  refresh:key=>act(async()=>client.refetchQueries({queryKey:['sessioncrew',key],type:'active'})),
  avatar:name=>[...document.querySelectorAll('.profile-rail-hit')].find(button=>button.getAttribute('aria-label')?.toLowerCase().startsWith(name+' ·')),
  row:name=>[...document.querySelectorAll('[data-recent-row]')].find(row=>row.querySelector('strong')?.textContent===name)}
}
