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
const host={onEvent:(type,fn)=>{events.set(type,fn);return()=>{events.delete(type);disposals++}},openSession:async(...args)=>opens.push(args),state:{connectionId:atom('conn'),gatewayProfile:atom('default')},profiles:{list:async()=>({profiles:[{name:'alpha'}]})},profileRoutes:async()=>[route],request:async()=>({}),requestProfile:async(_r,method)=>method==='session.list'?{sessions:[{id:'s-one',title:'one'},{id:'s-two',title:'two'}]}:{projects:[]}}
let dropWrites=false;const storage={get:async key=>value[key],set:async(key,val)=>{if(!dropWrites)value[key]=structuredClone(val)}}
const sdk={host,ackStoredSessionId:(...a)=>acks.push(a),useValue:a=>a.get(),useQuery,...createPopoverFixture(React)}

let calls=0;const rest=async path=>{if(path==='/completion-snapshot')calls++;throw Error('404')};
host.listPersistedSessions=persistedSessionsFixture(host)
const mod=new SourceTextModule(await readFile(new URL('../desktop/plugin.js',import.meta.url),'utf8'));await mod.link(async spec=>{const obj=spec==='@hermes/plugin-sdk'?sdk:spec==='react/jsx-runtime'?jsx:React;return new SyntheticModule(Object.keys(obj),function(){for(const [k,v] of Object.entries(obj))this.setExport(k,v)})});await mod.evaluate();let contribution;mod.namespace.default.register({storage,rest,register:c=>contribution=c});const client=new QueryClient(),root=createRoot(document.getElementById('root'));
async function until(fn){const end=Date.now()+4500;while(Date.now()<end){await React.act(async()=>{await new Promise(r=>setTimeout(r,5))});if(fn())return}throw Error('timeout')}
await React.act(async()=>root.render(React.createElement(QueryClientProvider,{client},contribution.render())));await until(()=>document.querySelector('[data-completion-error]'));assert.equal(calls,3,'initial request plus two bounded retries');const query=client.getQueryCache().find({queryKey:['sessioncrew','completion-snapshot'],exact:false});assert.equal(query.options.refetchInterval,15000,'failed query still polls');await React.act(async()=>document.querySelector('[data-completion-error]').click());await until(()=>calls===4);await React.act(async()=>root.unmount());client.clear();
host.state.gatewayProfile=atom('alpha');calls=0;const client2=new QueryClient(),root2=createRoot(document.getElementById('root'));await React.act(async()=>root2.render(React.createElement(QueryClientProvider,{client:client2},contribution.render())));await until(()=>document.querySelector('[data-completion-error]'));assert.equal(calls,3);assert.equal(document.querySelector('[data-completion-error]').tagName,'BUTTON');await React.act(async()=>document.querySelector('[data-completion-error]').click());await until(()=>calls===4);await React.act(async()=>root2.unmount());client2.clear();console.log('PASS failed default and named backend bounded retry, polling and manual retry');
