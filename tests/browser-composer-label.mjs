// The label strip inside the host composer's own card styles, in both shells.
import {createRequire} from 'node:module'
import {mkdir} from 'node:fs/promises'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT
const require=createRequire(root+'/package.json')
const {chromium}=require('playwright')
const codiconCss=pathToFileURL(require.resolve('@vscode/codicons/dist/codicon.css',{paths:[root+'/apps/desktop',root]})).href
const sdkCss=pathToFileURL(path.resolve('tests/sdk-css/styles.css')).href
const redesign=root+'/apps/desktop/src/app/redesign/'
await mkdir('evidence',{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
const errors=[]
const inside=(a,b)=>a.x>=b.x-.5&&a.x+a.width<=b.x+b.width+.5&&a.y>=b.y-.5&&a.y+a.height<=b.y+b.height+.5
async function openPage(shell,{locale='zh-hant',width=900,height=700,label=null,light=false,repo=false}={}){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(label=>{
  window.fixtureSessionList=async()=>({sessions:[{id:'id0',title:'Release checklist',source:'cli',last_active_at:2},{id:'id1',title:'Import cleanup',source:'cli',last_active_at:1}]})
  window.marks=new Map(label?[['id0',label]]:[]);window.markPosts=[]
  const row=([id,label])=>({profile:'Aster',session_id:id,ids:[id],source:'cli',label,unread:false,updated_at_ms:1})
  window.fixtureMarks=async({method,body})=>{
   const wrap=x=>({version:1,source_id:'fixture-source',server_epoch:'fixture-epoch',...x})
   if(method==='GET')return wrap({marks:[...window.marks].map(row)})
   window.markPosts.push(body)
   if(body.label)window.marks.set(body.session_id,body.label);else window.marks.delete(body.session_id)
   return wrap({mark:body.label?row([body.session_id,body.label]):null})
  }
 },label)
 await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+`?office&composer=${shell}&locale=${locale}${light?'&light':''}${repo?'&repo':''}`)
 if(light)await page.addStyleTag({content:'body,.chat p{background:#fff!important}'})
 await page.addStyleTag({url:sdkCss});await page.addStyleTag({url:codiconCss})
 if(shell==='portal')for(const file of ['tokens/color.css','tokens/shape.css','portal-composer.css'])await page.addStyleTag({path:redesign+file})
 await page.evaluate(()=>document.fonts.ready)
 const strip=page.locator('[data-composer-label]');await strip.waitFor()
 return {page,strip,button:strip.locator('button'),card:page.locator('[data-slot=composer-surface]'),input:page.getByRole('textbox',{name:'Message'}),menu:page.getByRole('menu')}
}
try{
 for(const shell of ['portal','classic']){
  const ui=await openPage(shell),{page}=ui
  assert.equal(await ui.button.textContent(),'對話標籤')
  assert.notEqual(await ui.button.locator('.codicon-tag').evaluate(e=>getComputedStyle(e,'::before').content),'none')
  const [card,strip,button,body]=await Promise.all([ui.card,ui.strip,ui.button,page.locator('[data-fixture-body]')].map(x=>x.boundingBox()))
  assert.ok(inside(button,card)&&button.x-card.x>=6&&button.y-card.y>=3,`${shell} clears the card edge: ${JSON.stringify([button,card])}`)
  assert.ok(button.y+button.height<=body.y+3.5,'above the input');assert.ok(strip.width<200,'the row leaves the rest of the input clickable')
  await page.screenshot({path:`evidence/composer-label-${shell}-empty.png`})

  // The menu opens over the card and leaves the draft alone.
  await ui.input.click();await page.keyboard.type('draft');await ui.button.click();await ui.menu.waitFor()
  assert.deepEqual(await ui.menu.locator('[role^=menuitem]').allTextContents(),['進行中','待回覆','已完成'])
  const menu=await ui.menu.boundingBox();assert.ok(inside(menu,{x:0,y:0,width:900,height:700})&&menu.y+menu.height<=button.y+.5,'opens upwards, unclipped')
  assert.ok(await ui.menu.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))
  await page.screenshot({path:`evidence/composer-label-${shell}-menu.png`})
  await ui.menu.getByText('待回覆',{exact:true}).click();await ui.menu.waitFor({state:'detached'})
  assert.equal(await ui.button.textContent(),'待回覆');assert.equal(await ui.button.getAttribute('aria-label'),'標籤：待回覆');assert.equal(await ui.input.textContent(),'draft')
  assert.deepEqual(await ui.card.boundingBox(),card,'the card keeps its size when a label is set')
  await page.mouse.move(700,60);await page.screenshot({path:`evidence/composer-label-${shell}-set.png`})

  // The same state in the session list, in both directions.
  await page.getByRole('button',{name:/^Aster · /}).click();const row=page.locator('[data-recent-item]').filter({hasText:'Release checklist'})
  await row.locator('[data-session-label="needs_reply"]').waitFor();await page.screenshot({path:`evidence/composer-label-${shell}-list.png`})
  await row.locator('[data-session-menu]').click();await ui.menu.getByText('已完成',{exact:true}).click();await page.locator('[data-composer-label=done]').waitFor()
  await page.keyboard.press('Escape');await page.locator('[data-recent-row]').first().waitFor({state:'detached'})

  // Keyboard: open, choose the current label again to clear it, and return to the button.
  // Radix focuses the item under a resting pointer.
  await page.mouse.move(700,60);await ui.button.focus();await page.keyboard.press('Enter');await ui.menu.waitFor();await page.waitForTimeout(300)
  await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='menuitemcheckbox');await page.keyboard.press('End');await page.waitForFunction(()=>document.activeElement?.textContent==='已完成')
  await page.keyboard.press('Enter');await page.locator('[data-composer-label=""]').waitFor()
  await page.waitForFunction(()=>document.activeElement?.closest('[data-composer-label]'))
  assert.deepEqual(await page.evaluate(()=>window.markPosts),[{session_id:'id0',label:'needs_reply'},{session_id:'id0',label:'done'},{session_id:'id0',label:null}])

  // A new draft gives the row back; a loading session holds it.
  await page.evaluate(()=>window.fixtureSetComposer(null));await ui.strip.waitFor({state:'detached'})
  assert.equal((await ui.card.boundingBox()).height<card.height,true);await page.close()
 }
 const narrow=await openPage('portal',{locale:'en',width:420,height:320,label:'in_progress'})
 assert.equal(await narrow.button.textContent(),'Doing');await narrow.button.click();await narrow.menu.waitFor()
 assert.ok(inside(await narrow.menu.boundingBox(),{x:0,y:0,width:420,height:320}));await narrow.page.screenshot({path:'evidence/composer-label-narrow-en.png'})
 // Under the host's repo row the label sits midway between the divider and the first line of the draft.
 for(const shell of ['portal','classic']){
  const ui=await openPage(shell,{repo:true});await ui.input.click();await ui.page.keyboard.type('提問')
  const gaps=await ui.page.evaluate(()=>{
   const line=el=>{const walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT),text=walk.nextNode(),range=document.createRange();range.selectNodeContents(text);const box=range.getBoundingClientRect(),half=parseFloat(getComputedStyle(text.parentElement).fontSize)/2,middle=box.y+box.height/2;return [middle-half,middle+half]}
   const label=line(document.querySelector('[data-composer-label] button')),input=line(document.querySelector('[role=textbox]'))
   return [label[0]-document.querySelector('[data-fixture-repo]').getBoundingClientRect().bottom,input[0]-label[1]]
  })
  assert.ok(Math.abs(gaps[0]-gaps[1])<=3,`${shell} gaps ${gaps}`);await ui.page.screenshot({path:`evidence/composer-label-${shell}-repo.png`});await ui.page.close()
 }
 const light=await openPage('portal',{light:true});await light.page.screenshot({path:'evidence/composer-label-light.png'})
 assert.deepEqual(errors,[])
 console.log('PASS composer label in both shells: geometry, menu, list sync, keyboard, drafts and a small window')
}finally{await browser.close()}
