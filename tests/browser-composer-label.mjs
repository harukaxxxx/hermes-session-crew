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
async function openPage(shell,{locale='zh-hant',width=900,height=700,label=null,light=false,repo=false,labels=null}={}){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({label,labels})=>{
  window.fixtureSessionList=async()=>({sessions:[{id:'id0',title:'Release checklist',source:'cli',last_active_at:2},{id:'id1',title:'Import cleanup',source:'cli',last_active_at:1}]})
  window.marks=new Map(label?[['id0',label]]:[]);window.markPosts=[]
  const row=([id,label])=>({profile:'Aster',session_id:id,ids:[id],source:'cli',label,unread:false,updated_at_ms:1})
  window.fixtureMarks=async({method,body})=>{
   const wrap=x=>({version:1,source_id:'fixture-source',server_epoch:'fixture-epoch',...x})
   if(method==='GET')return wrap({marks:[...window.marks].map(row),...(labels&&{labels})})
   window.markPosts.push(body)
   if(body.label)window.marks.set(body.session_id,body.label);else window.marks.delete(body.session_id)
   return wrap({mark:body.label?row([body.session_id,body.label]):null,...(labels&&{labels})})
  }
 },{label,labels})
 await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+`?office&composer=${shell}&locale=${locale}${light?'&light':''}${repo?'&repo':''}`)
 if(light)await page.addStyleTag({content:'body,.chat p{background:#fff!important}'})
 await page.addStyleTag({url:sdkCss});await page.addStyleTag({url:codiconCss})
 if(shell==='portal')for(const file of ['tokens/color.css','tokens/shape.css','portal-composer.css'])await page.addStyleTag({path:redesign+file})
 // The preview page pins dark tokens; the light theme is judged with the host's own.
 if(light)await page.evaluate(()=>{const sheet=document.styleSheets[0];if(!sheet.cssRules[0].cssText.includes('--ui-success'))throw Error('fixture tokens moved');sheet.deleteRule(0)})
 await page.evaluate(()=>document.fonts.ready)
 const strip=page.locator('[data-composer-label]');await strip.waitFor()
 return {page,strip,button:strip.locator('button'),chip:id=>strip.locator(`[data-composer-label-option=${id}]`),pressed:strip.locator('[aria-pressed=true]'),card:page.locator('[data-slot=composer-surface]'),input:page.getByRole('textbox',{name:'Message'}),menu:page.getByRole('menu')}
}
try{
 for(const shell of ['portal','classic']){
  const ui=await openPage(shell),{page}=ui
  assert.deepEqual(await ui.button.allTextContents(),['進行中','待回覆','已完成']);assert.equal(await ui.pressed.count(),0);assert.equal(await ui.strip.getAttribute('aria-label'),'對話標籤')
  const ids=['in_progress','needs_reply','done'],looks=()=>Promise.all(ids.map(id=>ui.chip(id).evaluate(e=>[e,e.firstElementChild].map(x=>getComputedStyle(x).backgroundColor).join())))
  const gray=await looks();assert.equal(new Set(gray).size,1,'all gray until one is chosen')
  const [card,body]=await Promise.all([ui.card,page.locator('[data-fixture-body]')].map(x=>x.boundingBox())),chips=()=>Promise.all(ids.map(id=>ui.chip(id).boundingBox())),placed=await chips()
  for(const chip of placed){
   assert.ok(inside(chip,card)&&chip.x-card.x>=6&&chip.y-card.y>=3,`${shell} clears the card edge: ${JSON.stringify([chip,card])}`)
   assert.ok(chip.y+chip.height<=body.y+3.5,'above the input')
  }
  const strip=await ui.strip.boundingBox();assert.ok(await page.evaluate(([x,y])=>!document.elementFromPoint(x,y).closest('[data-composer-label]'),[strip.x+strip.width-10,strip.y+strip.height-1]),'the empty part of the row leaves the input clickable')
  await page.mouse.move(700,60);await page.screenshot({path:`evidence/composer-label-${shell}-empty.png`})

  // One click colours a label, another label replaces it, and the draft keeps its caret.
  await ui.input.click();await page.keyboard.type('draft');await ui.chip('done').click();await page.locator('[data-composer-label=done]').waitFor()
  await ui.chip('needs_reply').click();await page.locator('[data-composer-label=needs_reply]').waitFor();await page.keyboard.type('ed');assert.equal(await ui.input.textContent(),'drafted')
  assert.deepEqual(await ui.pressed.allTextContents(),['待回覆']);const set=await looks();assert.deepEqual([set[0],set[2]],[gray[0],gray[2]],'only the chosen one has a colour');assert.notEqual(set[1],gray[1])
  assert.deepEqual(await ui.card.boundingBox(),card,'the card keeps its size when a label is set');assert.deepEqual(await chips(),placed,'nothing moves')
  await page.mouse.move(700,60);await page.screenshot({path:`evidence/composer-label-${shell}-set.png`})

  // The same state in the session list, in both directions.
  await page.getByRole('button',{name:/^Aster · /}).click();const row=page.locator('[data-recent-item]').filter({hasText:'Release checklist'})
  await row.locator('[data-session-label="needs_reply"]').waitFor();await page.screenshot({path:`evidence/composer-label-${shell}-list.png`})
  await row.locator('[data-session-menu]').click();await ui.menu.getByText('已完成',{exact:true}).click();await page.locator('[data-composer-label=done]').waitFor()
  await page.keyboard.press('Escape');await page.locator('[data-recent-row]').first().waitFor({state:'detached'})

  // A second click clears it; the keyboard does the same and stays on the label.
  await ui.chip('done').click();await page.locator('[data-composer-label=""]').waitFor();assert.deepEqual(await looks(),gray)
  await ui.chip('in_progress').focus();await page.keyboard.press('Tab');await page.keyboard.press('Space');await page.locator('[data-composer-label=needs_reply]').waitFor()
  await page.keyboard.press('Enter');await page.locator('[data-composer-label=""]').waitFor();assert.ok(await ui.chip('needs_reply').evaluate(e=>e===document.activeElement))
  assert.deepEqual(await page.evaluate(()=>window.markPosts.map(x=>x.label)),['done','needs_reply','done',null,'needs_reply',null])

  // A new draft gives the row back; a loading session holds it.
  await page.evaluate(()=>window.fixtureSetComposer(null));await ui.strip.waitFor({state:'detached'})
  assert.equal((await ui.card.boundingBox()).height<card.height,true);await page.close()
 }
 // Only a row too short for every label folds into one menu button, and unfolds when there is room again.
 const many=Array.from({length:7},(_,i)=>({id:'l'+i,name:'Label number '+i,color:['red','orange','yellow','green','cyan','blue','gray'][i],auto:false}))
 const narrow=await openPage('portal',{locale:'en',width:900,height:320,label:'l6',labels:many}),folded=yes=>narrow.page.waitForFunction(yes=>document.querySelector('[data-composer-label]').hasAttribute('data-compact')===yes,yes)
 await folded(true);assert.deepEqual(await narrow.button.allTextContents(),['Label number 6']);assert.equal(await narrow.button.getAttribute('aria-label'),'Label: Label number 6')
 await narrow.button.click();await narrow.menu.waitFor();assert.ok(inside(await narrow.menu.boundingBox(),{x:0,y:0,width:900,height:320}));await narrow.page.screenshot({path:'evidence/composer-label-folded-en.png'})
 await narrow.menu.getByText('Label number 6',{exact:true}).click();await narrow.page.locator('[data-composer-label=""]').waitFor();assert.equal(await narrow.button.textContent(),'Session label');await narrow.page.close()
 const resized=await openPage('portal',{locale:'en',label:'in_progress'}),fold=yes=>resized.page.waitForFunction(yes=>document.querySelector('[data-composer-label]').hasAttribute('data-compact')===yes,yes)
 await fold(false);await resized.page.setViewportSize({width:330,height:500});await fold(true);assert.equal(await resized.button.textContent(),'Doing')
 await resized.page.setViewportSize({width:420,height:500});await fold(false);assert.equal(await resized.button.count(),3)
 for(const chip of await resized.button.all())assert.ok(inside(await chip.boundingBox(),await resized.card.boundingBox()))
 await resized.page.screenshot({path:'evidence/composer-label-narrow-en.png'})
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
 const light=await openPage('portal',{light:true,label:'in_progress'});await light.pressed.waitFor()
 // Contrast as painted, translucent inks and tints included.
 const contrast=await light.button.evaluateAll(all=>all.map(e=>{
  const c=Object.assign(document.createElement('canvas'),{width:1,height:1}).getContext('2d'),fill=color=>{c.fillStyle=color;c.fillRect(0,0,1,1)}
  const read=()=>{const [r,g,b]=[...c.getImageData(0,0,1,1).data].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b}
  fill('#fff');fill(getComputedStyle(e).backgroundColor);const back=read();fill(getComputedStyle(e).color);const ink=read();return (Math.max(back,ink)+.05)/(Math.min(back,ink)+.05)
 }))
 console.log('light contrast',contrast.map(x=>x.toFixed(1)).join());assert.ok(contrast[0]>=7&&contrast.every(x=>x>=4.5),'every label reads clearly');await light.page.screenshot({path:'evidence/composer-label-light.png'})
 assert.deepEqual(errors,[])
 console.log('PASS composer label in both shells: geometry, toggles, list sync, keyboard, drafts and folding')
}finally{await browser.close()}
