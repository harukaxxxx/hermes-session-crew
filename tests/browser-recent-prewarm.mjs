import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'

const root=process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT
const {chromium}=createRequire(path.join(root,'package.json'))('playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
const page=await browser.newPage({viewport:{width:900,height:500},reducedMotion:'reduce'})
page.setDefaultTimeout(4000)
const url=pathToFileURL(path.resolve('tests/sdk-preview.html')).href+'?locale=en'
const avatar=name=>page.getByRole('button',{name:new RegExp('^'+name+' ·')})
const rows=page.locator('[data-recent-row]')
const menu=page.locator('[data-avatar-context]')
const latest=menu.getByRole('button',{name:'Open latest',exact:true})
const starts=()=>page.evaluate(()=>window.calls.filter(c=>c.scope==='stored').map(c=>[c.epoch,c.name,c.priority]))
const allCalls=()=>page.evaluate(()=>window.calls.map(({epoch,name,scope})=>[epoch,name,scope]))
const quiet=async(expected,why)=>{await page.clock.runFor(650);assert.deepEqual(await starts(),expected,why)}
const pending=async(name,epoch=1)=>{
 await page.waitForFunction(key=>Object.hasOwn(window.gates,key),`${epoch}:${name}`)
}
const finish=(name,{epoch=1,error=false}={})=>page.evaluate(([key,error])=>window.gates[key](error),[`${epoch}:${name}`,error])
const assertNext=async(name,options,expected,why)=>{
 await page.clock.pauseAt(await page.evaluate(()=>Date.now()+1000))
 await finish(name,options)
 await page.clock.runFor(16)
 assert.deepEqual(await starts(),expected,why)
 await page.clock.resume()
}
const loading=page.getByText('Loading sessions…')
const cached=(name,kind='recent',at=7)=>page.evaluate(([name,kind,at])=>window.officeClient.getQueryCache().findAll({queryKey:['sessioncrew',kind]}).filter(q=>q.queryKey[at]===name&&q.state.data).length,[name,kind,at])
const visible=hidden=>page.evaluate(hidden=>window.setHidden(hidden),hidden)
const routes=async()=>{
 await page.waitForFunction(()=>typeof window.releaseRoutes==='function')
 await page.evaluate(()=>window.releaseRoutes())
}
const idle=()=>page.waitForFunction(()=>!window.officeClient.isFetching({queryKey:['sessioncrew','recent']}))
const closePanel=()=>page.getByRole('button',{name:'Close panel'}).click()
const dismissMenu=async()=>{await page.keyboard.press('Escape');await menu.waitFor({state:'detached'})}
try{
 await page.clock.install()
 await page.addInitScript(()=>{
  let hidden=new URLSearchParams(location.search).has('hidden'),epoch=1
  Object.defineProperty(document,'visibilityState',{get:()=>hidden?'hidden':'visible'})
  Object.defineProperty(document,'hidden',{get:()=>hidden})
  window.setHidden=value=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'))}
  window.fixtureProfileNames=['Mika','Aster','Nova','Iris','Orin','Jules','Kira','Rogue']
  window.fixtureProfileRoutes=()=>new Promise(resolve=>{
   window.releaseRoutes=()=>{
    delete window.releaseRoutes
    resolve(window.fixtureProfiles.filter(p=>p.name!=='Rogue').map(({name})=>({connectionId:'fixture',mode:'remote',profile:name,targetProfile:name})))
   }
  })
  window.calls=[]
  window.gates={}
  window.nextActivation=()=>window.fixtureSetActivation(++epoch)
  window.fixtureSessionList=(route,{scope},_timeout,{spawnPriority:priority})=>{
   const name=route.profile,key=`${epoch}:${name}`
   window.calls.push({epoch,name,scope,priority})
   if(scope==='live')return {scope,sessions:[]}
   return new Promise((resolve,reject)=>{
    if(window.gates[key])throw Error('duplicate stored request for '+key)
    window.gates[key]=error=>{
     delete window.gates[key]
     if(error)reject(Error('fixture cold list failure'))
     else resolve({scope,sessions:[{id:`${key}-session`,title:`${name} session ${epoch}`,source:'desktop'}]})
    }
   })
  }
 })
 await page.goto(url+'&hidden')
 await avatar('Mika').waitFor()
 const displayed=await page.locator('[data-profile-rail] button[aria-label]').evaluateAll(nodes=>nodes.map(node=>node.getAttribute('aria-label').split(' ·')[0]))
 assert.deepEqual(displayed,['Mika','Aster','Nova','Iris','Orin','Jules','Kira','Rogue'])
 await visible(false)
 await quiet([],'routes have not resolved')
 await visible(true);await routes()
 await quiet([],'a ready but hidden page does not start a warm')
 await visible(false)
 try{await pending('Nova')}catch(error){throw Error('expected the first three displayed owners to prewarm before any click',{cause:error})}
 const first=[[1,'Mika','background'],[1,'Aster','background'],[1,'Nova','background']]
 await quiet(first,'three slow warms hold the next owner')
 assert.deepEqual((await allCalls()).filter(c=>c[1]==='Mika'),[[1,'Mika','stored'],[1,'Mika','live']],'the live list does not wait for the stored one')
 assert.equal(await page.evaluate(()=>window.officeClient.getQueryCache().findAll({queryKey:['sessioncrew','projects']}).length),0)
 await avatar('Iris').click({button:'right'});await pending('Iris')
 const clicked=[...first,[1,'Iris','foreground']]
 assert.deepEqual(await starts(),clicked,'a click takes the foreground path while the warm budget is full')
 await dismissMenu()
 await finish('Mika')
 await quiet(clicked,'the foreground request counts against the budget')
 const throughOrin=[...clicked,[1,'Orin','background']]
 await assertNext('Nova',{},throughOrin,'Orin starts without a cooldown after a slot frees up')
 const reusedCalls=async()=>(await allCalls()).filter(([,name])=>name==='Mika'||name==='Nova')
 const beforeOpen=await reusedCalls()
 await avatar('Mika').click()
 assert.equal(await rows.first().locator('strong').textContent(),'Mika session 1')
 await closePanel()
 await avatar('Nova').click({button:'right'});await latest.waitFor()
 assert.equal(await latest.getAttribute('aria-disabled'),null)
 assert.deepEqual(await reusedCalls(),beforeOpen,'first warm panel and fresh compact open do not refetch')
 await dismissMenu()
 await avatar('Aster').click({button:'right'})
 await menu.getByRole('button',{name:'Loading latest...'}).waitFor()
 await quiet(throughOrin,'the cold menu joins the existing same-owner warm')
 await finish('Aster');await latest.waitFor()
 assert.equal(await latest.getAttribute('aria-disabled'),null)
 assert.deepEqual((await allCalls()).filter(c=>c[1]==='Aster'),[[1,'Aster','stored'],[1,'Aster','live']])
 // Reorder midway, remove one pending owner, and age a directly fetched owner.
 await page.evaluate(async()=>{
  const client=window.officeClient
  const recent=client.getQueryCache().findAll({queryKey:['sessioncrew','recent']}).find(q=>q.queryKey[7]==='Nova')
  client.setQueryData(recent.queryKey,recent.state.data,{updatedAt:Date.now()-10001})
  window.fixtureProfiles=window.fixtureProfiles.filter(p=>p.name!=='Jules').reverse()
  await client.refetchQueries({queryKey:['sessioncrew','roster']})
 })
 await avatar('Jules').waitFor({state:'detached'})
 await quiet(throughOrin,'the open compact menu pauses new background work')
 const completed=[...throughOrin,[1,'Kira','background']]
 await dismissMenu();await pending('Kira')
 await finish('Orin',{error:true});await finish('Iris');await finish('Kira');await idle()
 await page.evaluate(async()=>{
  const client=window.officeClient
  for(const q of client.getQueryCache().findAll({queryKey:['sessioncrew','recent']})){
   if(q.state.data)client.setQueryData(q.queryKey,q.state.data,{updatedAt:Date.now()-15001})
  }
  await client.refetchQueries({queryKey:['sessioncrew','roster']})
 })
 await quiet(completed,'no loop, no removed or invalid owners, and no second automatic fetch for stale lists')
 await avatar('Orin').click({button:'right'});await pending('Orin')
 const retried=[...completed,[1,'Orin','foreground']]
 assert.deepEqual(await starts(),retried,'failed warm leaves a cold user retry')
 await finish('Orin',{error:true});await menu.getByRole('alert').getByText(/fixture cold list failure/).waitFor()
 await dismissMenu()
 console.log('PASS ordered warm of at most three, parallel lists, immediate foreground, dedupe, first warm open, invalid/removed skips, stale skip and cold error')

 // The host drops unobserved queries after five minutes; the last list must still open at once.
 await page.clock.fastForward(6*60*1000)
 assert.equal(await cached('Mika'),0,'the host has collected the unobserved list')
 assert.equal(await cached('Mika','projects',3),1,'project labels outlive the default collection')
 await avatar('Mika').click();await pending('Mika')
 await rows.first().waitFor()
 assert.equal(await rows.first().locator('strong').textContent(),'Mika session 1','a collected list opens with its last rows')
 assert.equal(await loading.count(),0,'no loading message while the kept rows refresh')
 assert.deepEqual(await starts(),[...retried,[1,'Mika','foreground']],'the opened list refreshes once')
 await finish('Mika',{error:true})
 await page.getByRole('alert').getByText(/fixture cold list failure/).waitFor()
 assert.equal(await rows.count(),1,'a failed refresh keeps the last rows and reports the failure')
 await closePanel()
 console.log('PASS last list survives query collection, refreshes in place and reports a failed refresh')

 await page.goto(url);await avatar('Mika').waitFor();await routes();await pending('Nova')
 await visible(true);await finish('Mika');await finish('Aster');await finish('Nova');await idle()
 const pair=name=>[[1,name,'stored'],[1,name,'live']]
 assert.deepEqual(await allCalls(),['Mika','Aster','Nova'].flatMap(pair),'hide does not cancel the already-running shared lists')
 await quiet(first,'hide stops the next dispatch')
 await avatar('Mika').click({button:'right'});await latest.waitFor()
 assert.equal(await latest.getAttribute('aria-disabled'),null)
 assert.deepEqual(await allCalls(),['Mika','Aster','Nova'].flatMap(pair),'first compact open uses prewarmed rows without another request')
 await visible(false)
 await quiet(first,'show does not bypass the open compact menu')
 await dismissMenu();await pending('Jules')
 const second=[...first,...['Iris','Orin','Jules'].map(name=>[1,name,'background'])]
 await page.evaluate(()=>{window.fixtureSetProfile('away');window.fixtureSetProfile('Aster');window.nextActivation()})
 await routes()
 await quiet(second,'requests of the previous activation still count against the budget')
 await finish('Iris');await pending('Iris',2)
 assert.deepEqual(await starts(),[...second,[2,'Iris','background']],'a new activation keeps recent lists and only reloads the one it had to reject')
 await finish('Orin');await finish('Jules');await pending('Jules',2)
 const reactivated=[...second,...['Iris','Orin','Jules'].map(name=>[2,name,'background'])]
 await quiet(reactivated,'same-scope reactivation cannot dispatch the old queue')
 await avatar('Mika').click();await pending('Mika',2)
 assert.equal(await rows.first().locator('strong').textContent(),'Mika session 1','a new activation opens with the last rows')
 assert.equal(await loading.count(),0,'no loading message after a new activation')
 await finish('Mika',{epoch:2})
 await rows.getByText('Mika session 2',{exact:true}).waitFor()
 await closePanel()
 for(const name of ['Iris','Orin','Jules'])await finish(name,{epoch:2})
 await pending('Kira',2);await finish('Kira',{epoch:2});await idle()
 await page.clock.fastForward(6*60*1000)
 await page.evaluate(()=>window.nextActivation());await routes();await pending('Nova',3)
 assert.deepEqual((await starts()).filter(([epoch])=>epoch===3),['Mika','Aster','Nova'].map(name=>[3,name,'background']),'an activation refreshes lists older than five minutes')
 console.log('PASS visibility pause/resume, in-flight completion on hide, activation fencing, kept rows across activations and aged refresh')
}finally{await browser.close()}
