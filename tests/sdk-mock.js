export { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover.tsx'
export { Codicon } from '@/components/ui/codicon.tsx'
export { ColorSwatches } from '@/components/ui/color-swatches.tsx'
export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu.tsx'
export { PROFILE_SWATCHES } from '@/lib/profile-color.ts'
export { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog.tsx'
export { Button } from '@/components/ui/button.tsx'
export { Input } from '@/components/ui/input.tsx'
export { Textarea } from '@/components/ui/textarea.tsx'
import { QueryClient } from '@tanstack/react-query'
export { useQuery } from '@tanstack/react-query'
export const queryClient = new QueryClient({defaultOptions:{queries:{retry:false}}})

import {createElement,lazy,Suspense,useSyncExternalStore} from 'react'
// The dialog's module starts the host's shell theme, which restyles every icon. Load it on first use only.
const LazyConfirmDialog=lazy(()=>import('@/components/ui/confirm-dialog.tsx').then(m=>({default:m.ConfirmDialog})))
export const ConfirmDialog=props=>createElement(Suspense,{fallback:null},createElement(LazyConfirmDialog,props))
// Existing visual baselines are Traditional Chinese. Tests can opt into the
// plugin's English default with ?locale=en; use the public SDK i18n contract.
let fixtureLocale=new URLSearchParams(location.search).get('locale')||'zh-hant';const localeListeners=new Set();window.fixtureSetLocale=value=>{fixtureLocale=value;for(const notify of localeListeners)notify()}
let fixtureMessages={}
const translate=(key,...args)=>{const get=locale=>key.split('.').reduce((node,part)=>node?.[part],fixtureMessages[locale]);const value=get(fixtureLocale)??get('en');return typeof value==='function'?value(...args):typeof value==='string'?value:key}
export const fixtureI18n={register:messages=>{fixtureMessages=messages},t:translate}
export const usePluginI18n=()=>{const locale=useSyncExternalStore(fn=>{localeListeners.add(fn);return()=>localeListeners.delete(fn)},()=>fixtureLocale);return (key,...args)=>{const get=l=>key.split('.').reduce((node,part)=>node?.[part],fixtureMessages[l]);const value=get(locale)??get('en');return typeof value==='function'?value(...args):typeof value==='string'?value:key}}
const atom=value=>{const listeners=new Set();return {get:()=>value,set:v=>{value=v;for(const f of listeners)f()},subscribe:f=>{listeners.add(f);return()=>listeners.delete(f)}}}
const activationAtom=atom(1);window.fixtureSetActivation=v=>activationAtom.set(v)
export const gatewayActivationEpoch=activationAtom.get
export const useGatewayActivationEpoch=()=>useValue(activationAtom)
const profileAtom=atom(new URLSearchParams(location.search).has('snapshot')?'default':'Aster');window.fixtureSetProfile=v=>profileAtom.set(v)
const gatewayAtom=atom('open');window.fixtureSetGateway=v=>gatewayAtom.set(v)
const listeners=new Map();window.emitFixtureGatewayEvent=event=>{for(const fn of listeners.get(event.type)||[])fn(event)}
export const host = {...(window.fixtureOpenProjectDialog?{openProjectDialog:route=>window.fixtureOpenProjectDialog(route)}:{}),onEvent:(type,fn)=>{if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn);return()=>listeners.get(type)?.delete(fn)},state:{connectionId:atom('fixture'),gatewayProfile:profileAtom,profile:profileAtom},profiles:{list:async()=>({profiles:window.fixtureProfiles})},profileRoutes:async()=>window.fixtureProfiles.map(p=>({connectionId:'fixture',mode:'remote',profile:p.name,targetProfile:p.name})),request:async(method,params)=>{if(method==='profiles.get_asset'&&new URLSearchParams(location.search).has('gallery')){const canvas=document.createElement('canvas');canvas.width=canvas.height=37;const c=canvas.getContext('2d'),i=Math.max(0,window.fixtureProfiles.findIndex(p=>p.name===params.name));c.fillStyle=['#4d7385','#805a69','#6d7887','#6e806e'][i%4];c.fillRect(0,0,37,37);c.fillStyle='#e0c4ac';c.beginPath();c.arc(18.5,14,7,0,Math.PI*2);c.fill();c.fillStyle='#273940';c.beginPath();c.ellipse(18.5,34,14,12,0,0,Math.PI*2);c.fill();return {found:true,data:canvas.toDataURL('image/png')}}return {found:false}},openSession:async(...args)=>{window.openCalls=(window.openCalls||[]).concat([args])},requestProfile:async(route,method,params)=>method==='projects.create'?(window.projectCreateCalls=(window.projectCreateCalls||[]).concat([{route,params}]),{project:{id:'fixture-project',name:params.name,primary_path:params.primary_path}}):method==='session.create'?(window.createCalls=(window.createCalls||[]).concat([{route,params}]),{stored_session_id:'fixture-new'}):method==='session.list'?(new URLSearchParams(location.search).has('error')?Promise.reject(Error('fixture session error')):{sessions:Array.from({length:24},(_,i)=>({id:'id'+i,title:i?'Session '+i:'Very long session title '.repeat(8),last_active:24-i}))}):new URLSearchParams(location.search).has('pending')?new Promise(()=>{}):{projects:window.fixtureProjects||[{id:'p',label:'Very long project title '.repeat(8),path:'/fixture/project',sessionIds:['id0'],repos:[]}]}}
host.activeConnectionId=()=>host.state.connectionId.get()
const fixtureOpenSession=host.openSession
host.openSession=async (...args)=>{await fixtureOpenSession(...args);await window.fixtureOpenSession?.(...args)}
host.state.gateway=gatewayAtom
if(window.fixtureProfileRoutes)host.profileRoutes=window.fixtureProfileRoutes
// The recent list reads the host's persisted sessions; serve the rows the session.list fixtures describe.
host.listPersistedSessions=async(route,{limit})=>{const reply=await host.requestProfile(route,'session.list',{limit,scope:'stored'});if(reply?.error)throw reply.error;return reply}
const fixtureRequestProfile=host.requestProfile
host.requestProfile=async(route,method,params,...rest)=>{
 if(method==='session.list'){
  const request=window.fixtureSessionList?(r,_m,p,...options)=>window.fixtureSessionList(r,p,...options):fixtureRequestProfile
  const value=await request(route,method,params,...rest)
  if(!Array.isArray(value?.sessions))return value
  const rows=value.scope||params.scope!=='live'?value.sessions:[]
  const times=window.fixtureSessionTimes?.[route.profile]
  return {...value,scope:value.scope??params.scope,sessions:times?rows.map(row=>({...row,last_active_at:times[row.id]??row.last_active_at})):rows}
 }
 if(method==='session.mutate'){
  window.mutateCalls=(window.mutateCalls||[]).concat([{route,params}])
  if(!window.fixtureMutate)throw Error('fixture mutation unavailable')
  return window.fixtureMutate(params,route)
 }
 if(method.startsWith('projects.')&&window.fixtureProjectRequest)return window.fixtureProjectRequest(route,method,params)
 if(method==='session.active_list'||method==='subagent.roster'){
  window.fixtureActivityCalls=(window.fixtureActivityCalls||[]).concat([{route,method,params}])
  if(window.fixtureActivityRequest)return window.fixtureActivityRequest(route,method,params)
  return Promise.resolve(structuredClone(method==='session.active_list'?(window.fixtureActivity||{sessions:[]}):(window.fixtureRoster||{sessions:[]})))
 }
 const result=fixtureRequestProfile(route,method,params,...rest)
 return method==='session.create'&&window.fixtureCreateSession?window.fixtureCreateSession(route,params):result
}
window.fixtureSetConnection = value => host.state.connectionId.set(value)
export async function writeClipboardText(text){
 if(window.fixtureClipboard)return window.fixtureClipboard(text)
 return navigator.clipboard.writeText(text)
}
// The host scopes useComposerSession per composer; this fixture shows one.
const composerSession=atom({sessionId:'run-id0',storedSessionId:'id0'});window.fixtureSetComposer=id=>composerSession.set({sessionId:id&&'run-'+id,storedSessionId:id})
export const COMPOSER_AREAS={top:'composer.top'}
export const useComposerSession=()=>useValue(composerSession)
export const randomUuid = () => crypto.randomUUID()
export const useValue = x => useSyncExternalStore(x.subscribe,x.get,x.get)
