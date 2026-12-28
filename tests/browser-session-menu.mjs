// Session row menu, labels, pins and filter with the real SDK components.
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
await mkdir('evidence',{recursive:true})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
const errors=[]
async function openPage({locale='zh-hant',width=900,height=700,labels={},count=24}={}){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({labels,count})=>{
  const names=['Release checklist','Draft the quarterly summary','Import cleanup','Search tuning','Weekly review','Archive old notes']
  const rows=Array.from({length:count},(_,i)=>({id:'id'+i,title:names[i]??'Session '+i,source:'cli',last_active_at:1000-i}))
  window.fixtureSessionList=async()=>({sessions:structuredClone(rows)})
  window.fixtureProjects=[{id:'long',label:'A very long project name that cannot possibly fit on one line',path:'/fixture/long',sessionIds:['id0','id3'],repos:[]},{id:'short',label:'Website',path:'/fixture/short',sessionIds:rows.filter((_,i)=>i!==0&&i!==3).map(r=>r.id),repos:[]}]
  window.marks=new Map(Object.entries(labels));window.markPosts=[]
  const row=([id,fields])=>({profile:'Aster',session_id:id,ids:[id],source:'cli',label:null,unread:false,updated_at_ms:1,...fields})
  window.fixtureMarks=async({method,body})=>{
   const wrap=x=>({version:1,source_id:'fixture-source',server_epoch:'fixture-epoch',...x})
   if(method==='GET')return wrap({marks:[...window.marks].map(row)})
   window.markPosts.push(body)
   const {session_id:id,...patch}=body,next={label:null,unread:false,...window.marks.get(id),...patch}
   if(next.label||next.unread)window.marks.set(id,next);else window.marks.delete(id)
   return wrap({mark:window.marks.has(id)?row([id,next]):null})
  }
  window.fixtureMutate=async({session_id,operation,payload})=>{
   const target=rows.find(r=>r.id===session_id)
   if(operation==='rename')target.title=payload.title
   if(operation==='delete')rows.splice(rows.indexOf(target),1)
   if('pinned' in payload)target.pinned=payload.pinned
   return {revision:1,execution_generation:1,...(operation==='branch'?{branched_session_id:'branched'}:{})}
  }
  window.copied=[];window.fixtureClipboard=async text=>{window.copied.push(text)}
 },{labels,count})
 await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+'?office&gallery&locale='+locale)
 await page.addStyleTag({url:sdkCss});await page.addStyleTag({url:codiconCss})
 await page.evaluate(()=>document.fonts.ready)
 const ui={page,bubble:page.locator('[data-slot="popover-content"]').first(),avatar:page.getByRole('button',{name:/^Aster · /}),menu:page.getByRole('menu'),
  item:title=>page.locator('[data-recent-item]').filter({has:page.locator('strong').getByText(title,{exact:true})}),
  trigger:title=>ui.item(title).locator('[data-session-menu]'),
  open:async()=>{await ui.avatar.click();await page.locator('[data-recent-row]').first().waitFor();await page.locator('[data-recent-row] strong + span').filter({hasText:'Website'}).first().waitFor();await settled(ui.bubble)},
  choose:async(title,name)=>{await ui.trigger(title).click();await ui.menu.getByText(name,{exact:true}).click();await ui.menu.waitFor({state:'detached'})},
  mutations:()=>page.evaluate(()=>(window.mutateCalls||[]).map(x=>x.params))}
 return ui
}
async function settled(locator){let last;for(let i=0;i<40;i++){const box=JSON.stringify(await locator.boundingBox());if(box===last)return;last=box;await locator.page().waitForTimeout(50)}}
const center=b=>b.x+b.width/2
const inside=(a,b)=>a.x>=b.x-.5&&a.x+a.width<=b.x+b.width+.5&&a.y>=b.y-.5&&a.y+a.height<=b.y+b.height+.5
const shot=(ui,name)=>ui.page.screenshot({path:`evidence/session-menu-${name}.png`})
const labels={id0:{label:'needs_reply'},id1:{label:'in_progress'},id2:{label:'done'},id3:{label:'in_progress'}}
try{
 // Geometry: labels change neither the rows nor the bubble.
 const plainBoxes={}
 for(const locale of ['zh-hant','en']){const plain=await openPage({locale});await plain.open();plainBoxes[locale]=await plain.bubble.boundingBox();assert.equal(await plain.page.locator('[data-label-filters]').count(),0);await plain.page.close()}
 const plainBox=plainBoxes['zh-hant']
 const ui=await openPage({labels}),{page}=ui;await ui.open()
 assert.deepEqual(await ui.bubble.boundingBox(),plainBox,'labels keep the bubble geometry')
 for(const row of await page.locator('[data-recent-row]').all())assert.equal((await row.boundingBox()).height,52)
 const long=ui.item('Release checklist'),label=long.locator('[data-session-label]'),project=long.locator('strong + span > span').first()
 assert.equal(await label.textContent(),'待回覆')
 assert.ok(await project.evaluate(e=>e.scrollWidth>e.clientWidth&&getComputedStyle(e).textOverflow==='ellipsis'),'long project truncates')
 assert.equal(await long.locator('strong + span').getAttribute('title'),'A very long project name that cannot possibly fit on one line')
 const [labelBox,rowBox,triggerBox,checkBox]=await Promise.all([label,long.locator('[data-recent-row]'),long.locator('[data-session-menu]'),page.locator('[data-completion-read-all] .codicon')].map(x=>x.boundingBox()))
 assert.ok(inside(labelBox,rowBox)&&labelBox.x+labelBox.width<=triggerBox.x+.5,'label is whole and clear of the menu button')
 assert.ok(await label.evaluate(e=>e.scrollWidth<=e.clientWidth))
 assert.ok(Math.abs(center(triggerBox)-center(checkBox))<1,`menu ${center(triggerBox)} centres on check-all ${center(checkBox)}`)
 assert.deepEqual(await page.evaluate(()=>[...new Set([...document.querySelectorAll('[data-session-menu]')].map(e=>getComputedStyle(e).opacity+getComputedStyle(e).visibility))]),['1visible'],'always visible')
 await shot(ui,'list')

 // Menu content, checked state and theme glyphs.
 await ui.trigger('Release checklist').click();await ui.menu.waitFor();await settled(ui.menu)
 assert.deepEqual(await ui.menu.locator('[role^=menuitem]').allTextContents(),['進行中','待回覆','已完成','重新命名','釘選','標記為未讀','複製 ID','分支','刪除'])
 assert.equal(await ui.menu.getByRole('menuitemcheckbox',{name:'待回覆',checked:true}).count(),1)
 assert.equal(await ui.menu.getByRole('menuitemcheckbox',{checked:false}).count(),2)
 for(const icon of ['check','edit','pin','mail','copy','repo-forked','trash'])assert.notEqual(await ui.menu.locator('.codicon-'+icon).evaluate(e=>getComputedStyle(e,'::before').content),'none',icon)
 const menuBox=await ui.menu.boundingBox();assert.ok(inside(menuBox,{x:0,y:0,width:900,height:700}))
 assert.ok(await ui.menu.evaluate(e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}),'menu paints above the bubble')
 assert.ok(await ui.bubble.isVisible());assert.equal(await page.evaluate(()=>window.openCalls),undefined,'the trigger does not open the session')
 await shot(ui,'menu')
 await page.keyboard.press('Escape');await ui.menu.waitFor({state:'detached'});assert.ok(await ui.bubble.isVisible(),'Escape closes only the menu')

 // Labels by mouse, then by keyboard.
 await ui.choose('Weekly review','已完成');await ui.item('Weekly review').locator('[data-session-label="done"]').waitFor()
 await ui.choose('Weekly review','已完成');await ui.item('Weekly review').locator('[data-session-label]').waitFor({state:'detached'})
 // Radix focuses the item under a resting pointer.
 await page.mouse.move(700,600);await ui.trigger('Weekly review').focus();await page.keyboard.press('Enter');await ui.menu.waitFor()
 const focused=()=>page.evaluate(()=>document.activeElement?.closest('[role^=menuitem]')?.textContent??document.activeElement?.outerHTML.slice(0,160))
 await page.waitForFunction(()=>document.activeElement?.getAttribute('role')==='menuitemcheckbox',null,{timeout:3000}).catch(async()=>assert.fail('keyboard focus: '+await focused()))
 assert.equal(await focused(),'進行中');await page.keyboard.press('ArrowDown');await page.waitForFunction(()=>document.activeElement?.textContent==='待回覆',null,{timeout:3000})
 await page.keyboard.press('Enter');await ui.item('Weekly review').locator('[data-session-label="needs_reply"]').waitFor()
 assert.deepEqual(await page.evaluate(()=>window.markPosts),[{session_id:'id4',label:'done'},{session_id:'id4',label:null},{session_id:'id4',label:'needs_reply'}])
 await page.waitForFunction(()=>document.activeElement?.matches('[data-session-menu]'),null,{timeout:3000})

 // Rename keeps the bubble; Escape closes only the dialog.
 const rename=page.locator('[data-session-rename]'),input=rename.getByRole('textbox')
 await ui.choose('Import cleanup','重新命名');await input.waitFor();assert.equal(await input.inputValue(),'Import cleanup')
 assert.deepEqual(await input.evaluate(e=>[e.selectionStart,e.selectionEnd,document.activeElement===e]),[0,14,true])
 assert.equal(await rename.getByRole('button',{name:'儲存'}).isDisabled(),true)
 await settled(rename);await shot(ui,'rename')
 await page.keyboard.press('Escape');await rename.waitFor({state:'detached'});assert.ok(await ui.bubble.isVisible())
 await ui.choose('Import cleanup','重新命名');await input.fill('Import rules');await page.keyboard.press('Enter');await rename.waitFor({state:'detached'})
 await ui.item('Import rules').waitFor();assert.ok(await ui.bubble.isVisible())

 // Pin, manual unread, copy.
 await ui.choose('Weekly review','釘選');await ui.item('Weekly review').getByRole('img',{name:'已釘選'}).waitFor()
 assert.equal(await page.locator('[data-recent-row] strong').first().getAttribute('title'),'Weekly review')
 assert.notEqual(await ui.item('Weekly review').locator('.codicon-pinned').evaluate(e=>getComputedStyle(e,'::before').content),'none')
 await ui.choose('Release checklist','標記為未讀');await ui.item('Release checklist').locator('[data-session-completion-badge]').waitFor()
 await ui.page.locator('[data-completion-badge]').first().waitFor();await settled(ui.bubble);await shot(ui,'pinned-unread')
 await ui.choose('Release checklist','標記為已讀');await ui.item('Release checklist').locator('[data-session-completion-badge]').waitFor({state:'detached'})
 await ui.choose('Release checklist','複製 ID');assert.deepEqual(await page.evaluate(()=>window.copied),['id0'])
 await ui.choose('Weekly review','取消釘選');await ui.item('Weekly review').locator('[data-session-pinned]').waitFor({state:'detached'})
 assert.deepEqual((await ui.mutations()).map(x=>[x.session_id,x.operation,x.payload]),[['id2','rename',{title:'Import rules'}],['id4','sidebar',{pinned:true}],['id0','sidebar',{unread:true}],['id0','sidebar',{unread:false}],['id4','sidebar',{pinned:false}]])

 // Delete: red and last, asked through the host's own dialog. Cancel, Escape and a click outside keep the bubble.
 await ui.trigger('Archive old notes').click();await ui.menu.waitFor();const remove=ui.menu.getByRole('menuitem',{name:'刪除'})
 assert.notEqual(await remove.evaluate(e=>getComputedStyle(e).color),await ui.menu.getByRole('menuitem',{name:'分支'}).evaluate(e=>getComputedStyle(e).color));await shot(ui,'menu-delete');await remove.click()
 const question=page.getByRole('dialog').filter({hasText:'刪除工作階段？'});await question.waitFor();await settled(question);await shot(ui,'delete')
 for(const [i,leave] of [()=>question.getByRole('button',{name:/取消|Cancel/}).click(),()=>page.keyboard.press('Escape'),()=>page.mouse.click(860,660)].entries()){
  if(i)await ui.choose('Archive old notes','刪除');await question.waitFor();await page.waitForFunction(()=>document.activeElement?.closest('[role=dialog]')?.textContent.includes('刪除工作階段？'));await settled(question);await leave();await question.waitFor({state:'detached'});await page.waitForTimeout(100)
  assert.ok(await ui.bubble.isVisible(),'bubble stays '+i);assert.ok(await ui.item('Archive old notes').isVisible())
  assert.ok(await page.evaluate(()=>document.activeElement?.matches('[data-session-menu]')),'focus returns '+i+': '+await page.evaluate(()=>document.activeElement?.outerHTML.slice(0,120)))
 }
 assert.equal((await ui.mutations()).length,5)
 await ui.choose('Archive old notes','刪除');await question.getByRole('button',{name:'刪除'}).click();await ui.item('Archive old notes').waitFor({state:'detached'});await question.waitFor({state:'detached'});await page.waitForTimeout(700)
 assert.ok(await ui.bubble.isVisible());assert.deepEqual((await ui.mutations()).slice(5).map(x=>[x.session_id,x.operation,x.payload]),[['id5','delete',{}]])

 // Filter, from the keyboard too.
 const filter=page.locator('[data-label-filter="in_progress"]')
 assert.equal(await filter.textContent(),'進行中2');await filter.click();assert.equal(await filter.getAttribute('aria-pressed'),'true')
 assert.equal(await page.locator('[data-recent-row]').count(),2);assert.deepEqual(await ui.bubble.boundingBox(),plainBox,'filter keeps the bubble geometry')
 assert.notEqual(await filter.evaluate(e=>getComputedStyle(e).backgroundColor),'rgba(0, 0, 0, 0)');await shot(ui,'filter')
 await filter.focus();await page.keyboard.press('Space');assert.equal(await page.locator('[data-recent-row]').count()>2,true)

 // Branch opens through the row path, which closes the bubble.
 await ui.choose('Search tuning','分支');await ui.bubble.waitFor({state:'detached'})
 assert.deepEqual(await page.evaluate(()=>window.openCalls.map(x=>x[0])),['branched']);await page.close()

 // All three filters with two-digit counts must fit in both locales.
 const many=Object.fromEntries(Array.from({length:36},(_,i)=>['id'+i,{label:['in_progress','needs_reply','done'][i%3]}]))
 for(const locale of ['zh-hant','en']){
  const wide=await openPage({locale,labels:many,count:36});await wide.open()
  const strip=wide.page.locator('[data-label-filters]'),[stripBox,check,heading]=await Promise.all([strip,wide.page.locator('[data-completion-read-all]'),wide.page.locator('[data-recent-header] h2')].map(x=>x.boundingBox()))
  assert.deepEqual(await strip.locator('button').allTextContents(),locale==='en'?['Doing12','To reply12','Done12']:['進行中12','待回覆12','已完成12'])
  assert.ok(stripBox.x>=heading.x+heading.width&&stripBox.x+stripBox.width<=check.x+.5)
  for(const button of await strip.locator('button').all())assert.ok(inside(await button.boundingBox(),stripBox),`${locale} filter is not clipped: ${JSON.stringify([await button.boundingBox(),stripBox,heading,check])}`)
  assert.deepEqual(await wide.bubble.boundingBox(),plainBoxes[locale],locale)
  await wide.page.locator('[data-label-filter="done"]').click();assert.equal(await wide.page.locator('[data-recent-row]').count(),12)
  await wide.page.locator('[data-label-filter="done"]').click()
  if(locale==='en')await shot(wide,'en-filters')
  await wide.page.close()
 }

 // Short viewport: the menu scrolls inside the window and its last item stays reachable.
 const short=await openPage({labels,height:300});await short.open();await short.trigger('Release checklist').click();await short.menu.waitFor();await settled(short.menu)
 assert.ok(inside(await short.menu.boundingBox(),{x:0,y:0,width:900,height:300}),JSON.stringify(await short.menu.boundingBox()));await shot(short,'short')
 await short.menu.getByText('刪除',{exact:true}).scrollIntoViewIfNeeded();assert.ok(inside(await short.menu.getByText('刪除',{exact:true}).boundingBox(),await short.menu.boundingBox()))
 await short.page.keyboard.press('Escape');await short.menu.waitFor({state:'detached'});assert.ok(await short.bubble.isVisible())
 await short.page.keyboard.press('Escape');await short.bubble.waitFor({state:'detached'})
 assert.deepEqual(errors,[])
 console.log('PASS session menu actions, layers, keyboard, label geometry, filters, both locales and short viewport')
}finally{await browser.close()}
