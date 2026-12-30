import {persistedSessionsFixture} from './session-list-fixture.mjs'
import {createPopoverFixture} from './popover-fixture.mjs'
import {readFile} from 'node:fs/promises'
import {execFileSync} from 'node:child_process'
import {createRequire} from 'node:module'
import {SourceTextModule,SyntheticModule} from 'node:vm'
import assert from 'node:assert/strict'
const home=(process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT||(()=>{throw Error('Set HERMES_CHECKOUT or HERMES_AGENT_ROOT')})())
const require=createRequire(home+'/package.json'),React=require('react'),{createRoot}=require('react-dom/client'),{JSDOM}=require('jsdom'),jsx=require('react/jsx-runtime'),{useQuery,QueryClient,QueryClientProvider}=require('@tanstack/react-query')
const dom=new JSDOM('<div id="root"></div>',{url:'https://fixture.invalid'});globalThis.window=dom.window;globalThis.document=dom.window.document;globalThis.IS_REACT_ACT_ENVIRONMENT=true
const script=`from gateway.session_settlement_recovery import completion_payload\nfrom gateway.session_events import SessionEvents\nimport json\nx=SessionEvents()\nx.observers.add(lambda frame: print(json.dumps(frame['params'])))\nx.publish('s-one',completion_payload({'admission_id':'turn-one'},{'outcome':'completed'},'',{}),execution={'authority_epoch':1,'execution_generation':1,'admission_id':'turn-one'})`
const actual=JSON.parse(execFileSync(home+'/.venv/bin/python',['-c',`import os\ndef forbid(*a, **k): raise AssertionError('process probe forbidden')\nos.kill=forbid\nimport psutil\npsutil.Process=forbid\npsutil.pid_exists=forbid\n`+script],{cwd:home,encoding:'utf8'}))
assert.equal(actual.type,'message.complete');assert.equal(actual.payload.status,'complete');assert.equal(actual.payload.outcome,'completed');assert.ok(actual.replay_epoch);assert.ok(actual.seq)
let value={},events=new Map(),disposals=0,opens=[],acks=[];const atom=v=>({get:()=>v}),route={connectionId:'conn',mode:'remote',profile:'alpha',targetProfile:'alpha'}
const host={onEvent:(type,fn)=>{events.set(type,fn);return()=>{events.delete(type);disposals++}},openSession:async(...args)=>opens.push(args),state:{connectionId:atom('conn'),gatewayProfile:atom('default')},profiles:{list:async()=>({profiles:[{name:'alpha'}]})},profileRoutes:async()=>[route],request:async()=>({}),requestProfile:async(_r,method,params)=>method==='session.list'?{scope:params.scope,sessions:params.scope==='live'?[]:[{id:'s-one',title:'one'},{id:'s-two',title:'two'}]}:{projects:[]}}
let dropWrites=false;const storage={get:async key=>value[key],set:async(key,val)=>{if(!dropWrites)value[key]=structuredClone(val)}}
const sdk={host,ackStoredSessionId:(...a)=>acks.push(a),useValue:a=>a.get(),useQuery,...createPopoverFixture(React)}

let snapshot={version:2,source_root:'default',source_id:'source1',server_epoch:'epoch1',profiles:[{profile:'alpha',status:'ok',database_id:'db1',high_water:2,truncated:false,rows:[{seq:1,admission_id:'old',session_id:'s-one',status:'terminal',outcome:'completed',generation:1},{seq:2,admission_id:'pending',session_id:'s-one',status:'started',outcome:null,generation:2}]}]};let calls=0
const rest=async(path,opts)=>{assert.equal(path,'/completion-snapshot');calls++;return structuredClone(snapshot)}
host.listPersistedSessions=persistedSessionsFixture(host)
const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8'));await mod.link(async spec=>{const obj=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)})});await mod.evaluate();let contribution;mod.namespace.default.register({storage,rest,register:c=>contribution=c});const client=new QueryClient({defaultOptions:{queries:{retry:false}}}),root=createRoot(document.getElementById('root'))
async function until(fn){const end=Date.now()+3000;while(Date.now()<end){await React.act(async()=>{await new Promise(r=>setTimeout(r,5))});if(fn())return}throw Error('timeout '+document.body.textContent)}

host.profiles.list=async()=>({profiles:[{name:'alpha'},{name:'beta'}]});host.profileRoutes=async()=>[route,{...route,profile:'beta',targetProfile:'beta'}];
snapshot.profiles.push({profile:'beta',status:'ok',database_id:'db-beta',high_water:1,truncated:false,rows:[{seq:1,admission_id:'beta-turn',session_id:'s-one',status:'started',outcome:null,generation:1}]});
await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},contribution.render())));await until(()=>document.querySelectorAll('.profile-rail-hit').length===2);await until(()=>value['completion-snapshot-v2']?.coverage);
snapshot.profiles[0].rows[1].status='terminal';snapshot.profiles[0].rows[1].outcome='completed';snapshot.profiles[1].rows[0].status='terminal';snapshot.profiles[1].rows[0].outcome='completed';await React.act(async()=>{await client.refetchQueries({queryKey:['sessioncrew','completion-snapshot']})});await until(()=>document.querySelectorAll('[data-completion-badge]').length===2);
const hits=document.querySelectorAll('.profile-rail-hit');await React.act(async()=>hits[0].click());await until(()=>document.querySelectorAll('[data-recent-row]').length===2);await React.act(async()=>document.querySelector('[data-recent-row]').click());await until(()=>document.querySelectorAll('[data-completion-badge]').length===1);assert.equal(Boolean(hits[0].closest('[data-avatar-stack]').querySelector('[data-completion-badge]')),false);assert.equal(Boolean(hits[1].closest('[data-avatar-stack]').querySelector('[data-completion-badge]')),true,'same session ID of a different owner stays unread');assert.equal(value['completion-snapshot-v2'].rows.find(x=>x.owner==='beta').read,false);
await React.act(async()=>root.unmount());client.clear();console.log('PASS duplicate session ID remains owner-qualified');
