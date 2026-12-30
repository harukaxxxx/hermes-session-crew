// The label editor, and lists with many or long labels, with the real SDK components.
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
const errors=[],wide='等待設計團隊確認最後版本再回覆我',emoji='🧪'.repeat(16)
const builtIns=[['in_progress','orange'],['needs_reply','red'],['done','green']].map(([id,color])=>({id,name:null,color,auto:false}))
const colors=['red','orange','yellow','green','cyan','blue','purple','pink','gray']
const ten=(name=i=>'Label '+i)=>Array.from({length:10},(_,i)=>({id:'l'+i,name:name(i),color:colors[i%9],auto:false}))
async function openPage(query,{locale='zh-hant',width=1200,height=760,labels=builtIns,marks={},count=8,light=false,mode=null}={}){
 const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'})
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(({labels,marks,count,mode})=>{
  const names=['Release checklist','Draft the quarterly summary','Import cleanup','Search tuning']
  const rows=Array.from({length:count},(_,i)=>({id:'id'+i,title:names[i]??'Session '+i,source:'cli',last_active_at:1000-i}))
  window.fixtureSessionList=async()=>({sessions:structuredClone(rows)})
  window.fixtureProjects=[{id:'long',label:'A very long project name that cannot possibly fit on one line',path:'/fixture/long',sessionIds:['id0','id2'],repos:[]},{id:'short',label:'Website',path:'/fixture/short',sessionIds:rows.filter((_,i)=>i!==0&&i!==2).map(r=>r.id),repos:[]}]
  window.labels=labels;window.marks=new Map(Object.entries(marks));window.posts=[];window.reads=0;window.mode=mode
  const row=([id,label])=>({profile:'Aster',session_id:id,ids:[id],source:'cli',label,unread:false,updated_at_ms:1})
  window.fixtureMarks=async({method,body},path)=>{
   const wrap=x=>({version:1,source_id:'fixture-source',server_epoch:'fixture-epoch',...x}),old=window.mode==='old'
   if(window.mode==='down')throw Error('socket closed')
   if(method==='GET'){window.reads++;return wrap({marks:[...window.marks].map(row),...(old?{}:{labels:structuredClone(window.labels)})})}
   window.posts.push(body);if(window.hold)await window.hold
   if(window.refuse)throw Error(window.refuse)
   if(path==='/session-marks'){
    if(body.label)window.marks.set(body.session_id,body.label);else window.marks.delete(body.session_id)
    return wrap({mark:body.label?row([body.session_id,body.label]):null,...(old?{}:{labels:window.labels})})
   }
   const {id,label}=body
   if(!label){window.labels=window.labels.filter(l=>l.id!==id);for(const [key,value] of window.marks)if(value===id)window.marks.delete(key)}
   else if(window.labels.some(l=>l.id===id))window.labels=window.labels.map(l=>l.id===id?{...l,...label}:label.auto?{...l,auto:false}:l)
   else window.labels=[...window.labels,{id,auto:false,...label}]
   return wrap({labels:window.labels})
  }
 },{labels,marks,count,mode})
 await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+`?office&${query}&locale=${locale}${light?'&light':''}`)
 await page.addStyleTag({url:sdkCss});await page.addStyleTag({url:codiconCss});await page.evaluate(()=>document.fonts.ready)
 // The preview page pins dark tokens; the settings page is judged with the host's own, in both themes.
 if(query.startsWith('settings'))await page.evaluate(()=>{const sheet=document.styleSheets[0];if(!sheet.cssRules[0].cssText.includes('--ui-success'))throw Error('fixture tokens moved');sheet.deleteRule(0)})
 if(!light)await page.evaluate(()=>document.documentElement.style.setProperty('--theme-foreground','#f5f5f5'))
 const editor=page.locator('[data-label-settings]')
 const ui={page,editor,add:editor.locator('[data-label-add]'),alert:editor.getByRole('alert'),menu:page.getByRole('menu'),strip:page.locator('[data-composer-label]'),tag:page.locator('[data-composer-label] [aria-pressed=true]'),bubble:page.locator('[data-slot="popover-content"]').first(),filters:page.locator('[data-label-filters]'),
  row:id=>editor.locator(`[data-label-row="${id}"]`),field:id=>ui.row(id).locator('input'),swatch:id=>ui.row(id).locator('button').first(),trash:id=>ui.row(id).locator('input + button'),
  auto:editor.getByRole('switch'),choice:editor.getByRole('radiogroup'),radio:id=>editor.locator(`[role=radio][data-auto-label="${id}"]`),note:editor.locator('[data-label-note]'),
  draft:editor.locator('[data-label-draft]'),posts:()=>page.evaluate(()=>window.posts),
  item:title=>page.locator('[data-recent-item]').filter({has:page.locator('strong').getByText(title,{exact:true})}),
  open:async()=>{await page.getByRole('button',{name:/^Aster · /}).click();await page.locator('[data-recent-row] strong + span').filter({hasText:'Website'}).first().waitFor();await settled(ui.bubble)},
  focused:test=>page.waitForFunction(test,null,{timeout:3000}),
  shot:async(name,target=page)=>{await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await target.screenshot({path:`evidence/label-${name}.png`})}}
 return ui
}
async function settled(locator){let last;for(let i=0;i<40;i++){const box=JSON.stringify(await locator.boundingBox());if(box===last)return;last=box;await locator.page().waitForTimeout(50)}}
const inside=(a,b)=>a.x>=b.x-.5&&a.x+a.width<=b.x+b.width+.5&&a.y>=b.y-.5&&a.y+a.height<=b.y+b.height+.5
const boxes=(...items)=>Promise.all(items.map(x=>x.boundingBox()))
const paint=(locator,property='backgroundColor')=>locator.evaluate((e,p)=>getComputedStyle(e)[p],property)
// Contrast of the text as painted, translucent inks included.
const contrast=locator=>locator.evaluate(e=>{
 const c=Object.assign(document.createElement('canvas'),{width:1,height:1}).getContext('2d'),stack=[];for(let n=e;n;n=n.parentElement)stack.unshift(getComputedStyle(n).backgroundColor)
 const read=()=>{const [r,g,b]=[...c.getImageData(0,0,1,1).data].map(v=>{v/=255;return v<=.03928?v/12.92:((v+.055)/1.055)**2.4});return .2126*r+.7152*g+.0722*b},fill=color=>{c.fillStyle=color;c.fillRect(0,0,1,1)}
 stack.forEach(fill);const back=read();fill(getComputedStyle(e).color);const ink=read();return (Math.max(back,ink)+.05)/(Math.min(back,ink)+.05)
})
const overflow=page=>page.evaluate(()=>{const e=document.querySelector('[data-fixture-settings]');return e.scrollWidth>e.clientWidth})
try{
 // By mouse, with the composer strip in view.
 const ui=await openPage('settings&composer=portal',{marks:{id0:'needs_reply',id1:'done',id2:'done'}}),{page}=ui
 await ui.swatch('needs_reply').waitFor();assert.equal(await ui.tag.textContent(),'待回覆')
 const heads=await page.locator('[data-fixture-settings] div').evaluateAll(all=>all.filter(e=>!e.children.length&&['近期工作階段','對話標籤','訊息平台'].includes(e.textContent)).map(e=>{const s=getComputedStyle(e);return [e.textContent,s.fontSize,s.fontWeight]}))
 assert.deepEqual(heads,[['近期工作階段','13px','600'],['對話標籤','13px','600'],['訊息平台','13px','600']],'place and title style')
 for(const icon of ['trash','add'])assert.notEqual(await ui.editor.locator('.codicon-'+icon).first().evaluate(e=>getComputedStyle(e,'::before').content),'none',icon)
 await ui.shot('zh-dark')
 await ui.swatch('needs_reply').click();const palette=ui.row('needs_reply').getByRole('group')
 assert.deepEqual(await palette.getByRole('button').evaluateAll(all=>all.map(e=>e.title)),['紅色','橘色','黃色','綠色','青色','藍色','紫色','粉紅色','灰色'])
 assert.equal(await palette.getByRole('button',{pressed:true}).getAttribute('title'),'紅色');assert.equal(await ui.swatch('needs_reply').getAttribute('aria-expanded'),'true')
 const [field,colorsBox]=await boxes(ui.field('needs_reply'),palette);assert.ok(colorsBox.y>=field.y+field.height,'the palette opens below the row')
 assert.equal(new Set(await palette.locator('span').evaluateAll(all=>all.map(e=>getComputedStyle(e).backgroundColor))).size,9,'nine different colours');await ui.shot('palette')
 await palette.getByRole('button',{name:'藍色'}).click();await palette.waitFor({state:'detached'})
 const blue=await paint(ui.swatch('needs_reply').locator('span'));await page.waitForFunction(c=>getComputedStyle(document.querySelector('[data-composer-label] [aria-pressed=true] span')).backgroundColor===c,blue)
 await ui.field('needs_reply').fill('等我看');await page.mouse.click(1180,10);await page.waitForFunction(()=>document.querySelector('[data-composer-label] [aria-pressed=true]').textContent==='等我看')
 await ui.trash('done').click();const question=ui.row('done').getByRole('group');assert.match(await question.textContent(),/有 2 個對話使用「已完成」/);await ui.shot('remove')
 await question.getByRole('button',{name:'取消'}).click();assert.equal(await ui.row('done').count(),1)
 await ui.add.click();await ui.focused(()=>document.activeElement?.closest('[data-label-draft]'));await ui.shot('draft')
 // A blank draft keeps its field while its own colour is chosen, and goes when the focus leaves.
 await ui.draft.locator('button').first().click();await ui.draft.getByRole('button',{name:'紫色'}).click();await ui.focused(()=>document.activeElement?.matches('[data-label-draft] input'))
 await page.mouse.click(1180,10);await ui.draft.waitFor({state:'detached'})
 await ui.add.click();await page.keyboard.type('研究');await ui.add.click();await ui.focused(()=>document.querySelectorAll('[data-label-row]').length===5&&document.querySelectorAll('[data-label-draft]').length===1)
 await ui.draft.locator('input + button').click();await ui.draft.waitFor({state:'detached'})
 let posts=await ui.posts();assert.deepEqual(posts.slice(0,2),[{id:'needs_reply',label:{color:'blue'}},{id:'needs_reply',label:{name:'等我看'}}]);assert.equal(posts.length,3);assert.deepEqual(posts[2].label,{name:'研究',color:'red'},'the first free colour');assert.match(posts[2].id,/^[0-9a-f-]{36}$/)
 // A change still being saved already shows in the list; its refusal puts the open list back.
 await page.evaluate(()=>{window.refuse='store is read-only';window.hold=new Promise(r=>{window.release=r})})
 await ui.field('needs_reply').fill('晚點回');await page.keyboard.press('Enter');await ui.open();const live=ui.item('Release checklist').locator('[data-session-label]');assert.equal(await live.textContent(),'晚點回')
 await page.evaluate(()=>window.release());await page.waitForFunction(()=>document.querySelector('[data-session-label]').textContent==='等我看');assert.equal(await ui.tag.textContent(),'等我看');assert.equal(await paint(live.locator('span')),blue)
 assert.match(await ui.alert.textContent(),/標籤變更無法儲存：store is read-only/);assert.equal(await ui.field('needs_reply').inputValue(),'等我看')
 await page.evaluate(()=>{window.refuse=window.hold=null});await ui.item('Release checklist').locator('[data-session-menu]').click();assert.deepEqual((await ui.menu.locator('[role^=menuitem]').allTextContents()).slice(0,4),['進行中','等我看','已完成','研究'])
 await page.keyboard.press('Escape');await ui.menu.waitFor({state:'detached'});await page.keyboard.press('Escape');await ui.bubble.waitFor({state:'detached'})
 await ui.trash('done').click();await question.getByRole('button',{name:'移除'}).click();await ui.row('done').waitFor({state:'detached'});await ui.focused(()=>document.activeElement?.matches('[data-label-add]'));assert.equal(await ui.alert.count(),0)
 await ui.open();assert.equal(await ui.item('Import cleanup').locator('[data-session-label]').count(),0);await page.close()

 // By keyboard alone.
 const keys=await openPage('settings&composer=portal',{locale:'en',marks:{id0:'done'}}),press=(...all)=>all.reduce((p,k)=>p.then(()=>keys.page.keyboard.press(k)),Promise.resolve())
 await keys.swatch('done').focus();await press('Enter');await keys.focused(()=>document.activeElement?.dataset.labelColor==='green')
 await press('Escape');await keys.focused(()=>document.activeElement?.matches('[data-label-row=done] button'));assert.equal(await keys.row('done').getByRole('group').count(),0)
 await press('Enter','Tab','Space');await keys.focused(()=>document.activeElement?.matches('[data-label-row=done] button'));await keys.page.waitForFunction(()=>window.posts.length===1)
 await press('Tab');await press('ControlOrMeta+a');await keys.page.keyboard.type('Shipped');await press('Enter');await keys.page.waitForFunction(()=>document.querySelector('[data-composer-label] [aria-pressed=true]').textContent==='Shipped')
 await press('ControlOrMeta+a');await keys.page.keyboard.type('Nope');await press('Escape');assert.equal(await keys.field('done').inputValue(),'Shipped')
 await press('Tab','Enter');await keys.focused(()=>document.activeElement?.textContent==='Cancel');assert.match(await keys.row('done').textContent(),/“Shipped” is on 1 conversation\./)
 await press('Escape');await keys.focused(()=>document.activeElement?.matches('[data-label-row=done] input + button'));assert.equal(await keys.row('done').getByRole('group').count(),0)
 await press('Tab','Enter');await keys.focused(()=>document.activeElement?.matches('[data-label-draft] input'));await keys.page.keyboard.type('Research');await press('Enter');await keys.draft.waitFor({state:'detached'})
 assert.ok(await keys.page.evaluate(()=>document.activeElement?.value==='Research'),'the field keeps the focus once its label exists')
 await press('Tab','Enter');await keys.focused(()=>document.activeElement?.matches('[data-label-add]'));await press('Enter');await keys.draft.waitFor();await press('Escape');await keys.draft.waitFor({state:'detached'})
 posts=await keys.posts();assert.deepEqual(posts.map(x=>x.label),[{color:'cyan'},{name:'Shipped'},{name:'Research',color:'yellow'},null]);assert.ok(posts.every(x=>Object.keys(x).sort().join()==='id,label'))
 await keys.page.mouse.move(5,5);await keys.shot('en')
 // An input method: Enter picks a candidate, and the text being composed is not cut.
 const cdp=await keys.page.context().newCDPSession(keys.page);await keys.field('done').focus();await press('ControlOrMeta+a')
 await cdp.send('Input.imeSetComposition',{text:'ㄉㄥˇㄉㄞˋ',selectionStart:6,selectionEnd:6})
 await keys.field('done').evaluate(e=>e.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true})));assert.equal((await keys.posts()).length,4)
 await cdp.send('Input.insertText',{text:'等待'});assert.equal(await keys.field('done').inputValue(),'等待');await press('Enter');await keys.page.waitForFunction(()=>window.posts.length===5);assert.deepEqual((await keys.posts())[4],{id:'done',label:{name:'等待'}})
 await press('ControlOrMeta+a');await keys.page.keyboard.insertText(wide+'多');assert.equal(await keys.field('done').inputValue(),wide);await press('Escape');await keys.page.close()

 // The automatic label by mouse: nothing moves when the choice appears, changes or is refused.
 const auto=await openPage('settings&composer=portal',{marks:{id2:'done'},height:1000}),same=async(list,before)=>assert.equal(JSON.stringify(await boxes(...list)),before),place=async(...list)=>JSON.stringify(await boxes(...list))
 await auto.swatch('done').waitFor();assert.equal(await auto.auto.getAttribute('aria-checked'),'false');assert.equal(await auto.choice.count(),0);await auto.shot('auto-off-zh-dark')
 const others=await auto.page.getByRole('switch',{name:'隱藏離線設定檔'}).evaluate(e=>[e.offsetWidth,e.offsetHeight,Math.round(e.getBoundingClientRect().right)]);assert.deepEqual(await auto.auto.evaluate(e=>[e.offsetWidth,e.offsetHeight,Math.round(e.getBoundingClientRect().right)]),others,'the look and column of the other switches')
 const still=[auto.auto,auto.add,auto.field('done')],stillAt=await place(...still);await auto.auto.click();await auto.choice.waitFor();await same(still,stillAt)
 const radios=['in_progress','needs_reply','done'].map(auto.radio),radiosAt=await place(...radios);assert.equal(await auto.choice.getByRole('radio',{checked:true}).textContent(),'進行中')
 assert.ok(await auto.auto.evaluate(e=>e.getBoundingClientRect().bottom<=document.querySelector('[role=radiogroup]').getBoundingClientRect().top),'below the switch')
 assert.notEqual(await paint(auto.radio('in_progress'),'borderTopColor'),await paint(auto.radio('done'),'borderTopColor'));await auto.page.mouse.move(5,5);await auto.shot('auto-on-zh-dark')
 await auto.radio('done').click();await auto.page.waitForFunction(()=>window.posts.length===2);assert.equal(await auto.choice.getByRole('radio',{checked:true}).textContent(),'已完成');await same(radios,radiosAt)
 await auto.page.evaluate(()=>{window.refuse='store is read-only'});await auto.radio('needs_reply').click();await auto.alert.waitFor();assert.equal(await auto.choice.getByRole('radio',{checked:true}).textContent(),'已完成');await same(still,stillAt);await same(radios,radiosAt);await auto.focused(()=>document.activeElement?.dataset.autoLabel==='needs_reply')
 await auto.page.evaluate(()=>{window.refuse=null});await auto.field('done').fill('收工');await auto.page.keyboard.press('Enter');await auto.page.waitForFunction(()=>document.querySelector('[data-auto-label=done]').textContent==='收工');assert.equal(await auto.alert.count(),0)
 // A conversation the gateway has just labelled: the open list and the strip follow the push, with one read.
 await auto.open();const title='Release checklist';assert.equal(await auto.item(title).locator('[data-session-label]').count(),0);assert.equal(await auto.tag.count(),0)
 const reads=await auto.page.evaluate(()=>{window.marks.set('id0','done');const n=window.reads;window.emitFixtureGatewayEvent({type:'plugin.sessioncrew.marks.changed',connectionId:'fixture',profile:'Aster',payload:{}});return n})
 await auto.item(title).locator('[data-session-label]').waitFor({timeout:3000});assert.equal(await auto.item(title).locator('[data-session-label]').textContent(),'收工');assert.equal(await auto.tag.textContent(),'收工');await auto.page.waitForTimeout(400);assert.equal(await auto.page.evaluate(()=>window.reads),reads+1);await auto.shot('auto-push')
 await auto.page.keyboard.press('Escape');await auto.bubble.waitFor({state:'detached'});await auto.auto.click();await auto.choice.waitFor({state:'detached'});await auto.page.waitForFunction(()=>window.posts.length===5)
 assert.deepEqual(await auto.posts(),[{id:'in_progress',label:{auto:true}},{id:'done',label:{auto:true}},{id:'needs_reply',label:{auto:true}},{id:'done',label:{name:'收工'}},{id:'done',label:{auto:false}}]);await auto.page.close()

 // And by keyboard, in English.
 const typed=await openPage('settings=alone',{locale:'en',width:760}),type=(...all)=>all.reduce((p,k)=>p.then(()=>typed.page.keyboard.press(k)),Promise.resolve()),on=id=>typed.page.waitForFunction(id=>document.activeElement?.dataset.autoLabel===id&&document.activeElement.getAttribute('aria-checked')==='true',id,{timeout:3000})
 await typed.add.focus();await type('Tab');await typed.focused(()=>document.activeElement?.getAttribute('aria-label')==='Label new conversations automatically');await type('Space');await typed.choice.waitFor();await typed.focused(()=>document.activeElement?.getAttribute('role')==='switch')
 await type('Tab');await on('in_progress');await type('ArrowRight');await on('needs_reply');await type('ArrowDown','ArrowDown');await on('in_progress');await type('ArrowLeft');await on('done');await typed.shot('auto-on-en')
 assert.notDeepEqual(await typed.radio('done').evaluate(e=>[getComputedStyle(e).outlineStyle,getComputedStyle(e).boxShadow]),['none','none'],'the focus is visible')
 await type('Tab');await typed.focused(()=>!document.activeElement?.closest('[data-label-settings]'));await type('Shift+Tab');await on('done');await type('Shift+Tab','Space');await typed.choice.waitFor({state:'detached'});await typed.focused(()=>document.activeElement?.getAttribute('role')==='switch')
 await typed.page.waitForFunction(()=>window.posts.length===6);assert.deepEqual((await typed.posts()).map(x=>[x.id,x.label.auto]),[['in_progress',true],['needs_reply',true],['done',true],['in_progress',true],['done',true],['done',false]]);await typed.page.close()

 // Ten labels of sixteen wide characters on a narrow page.
 const digits='一二三四五六七八九十';for(const [locale,light] of [['zh-hant',false],['en',true]]){
  const many=await openPage('settings=alone',{locale,light,width:360,height:1500,labels:ten(i=>wide.slice(0,15)+digits[i]).map((l,i)=>({...l,auto:i===9}))});await many.choice.waitFor();assert.equal(await overflow(many.page),false)
  const section=await many.editor.boundingBox(),all=await many.choice.getByRole('radio').all();assert.equal(all.length,10);for(const item of [many.auto,...all])assert.ok(inside(await item.boundingBox(),section),locale)
  for(const item of all){assert.ok(await item.evaluate(e=>e.scrollWidth<=e.clientWidth));assert.ok(await contrast(item)>=7,locale)}
  assert.equal(await many.choice.getByRole('radio',{checked:true}).getAttribute('data-auto-label'),'l9');await many.auto.scrollIntoViewIfNeeded();await many.shot('auto-360-'+locale);await many.page.close()
 }
 const bright=await openPage('settings=alone',{light:true,width:760,labels:builtIns.map(l=>({...l,auto:l.id==='in_progress'}))});await bright.choice.waitFor();await bright.editor.scrollIntoViewIfNeeded();assert.ok(await contrast(bright.radio('in_progress'))>=7);await bright.shot('auto-on-zh-light');await bright.page.close()
 // The backend from before this setting: the switch waits, the editor works.
 const before=await openPage('settings=alone',{width:760,labels:builtIns.map(({auto,...l})=>l)});await before.note.waitFor();assert.equal(await before.note.count(),1);assert.match(await before.note.textContent(),/SessionCrew 關閉再開啟/);assert.equal(await before.auto.isDisabled(),true);assert.equal(await before.auto.getAttribute('aria-checked'),'false');assert.equal(await before.field('done').isDisabled(),false);assert.equal(await before.add.isDisabled(),false);await before.shot('auto-old-backend');await before.page.close()

 // States, both locales and themes, wide and at 360px.
 for(const locale of ['zh-hant','en'])for(const light of [false,true]){
  const tag=(locale==='en'?'en':'zh')+(light?'-light':'-dark'),narrow=await openPage('settings=alone',{locale,light,width:360,labels:[...builtIns,{id:'long',name:wide,color:'pink'}],marks:{id0:'long'}})
  await narrow.swatch('long').click();assert.equal(await overflow(narrow.page),false,tag);const section=await narrow.editor.boundingBox()
  for(const button of await narrow.editor.getByRole('button').all())assert.ok(inside(await button.boundingBox(),section),tag)
  assert.ok(await narrow.field('long').evaluate(e=>e.scrollWidth<=e.clientWidth),'sixteen characters fit the field')
  for(const [part,least] of [[narrow.editor.locator('> div').first(),7],[narrow.editor.locator('> p').first(),4.5],[narrow.field('long'),7],[narrow.add,7]]){const ratio=await contrast(part);assert.ok(ratio>=least,`${tag} contrast ${ratio}`)}
  await narrow.shot('360-'+tag)
  await narrow.page.keyboard.press('Escape');await narrow.trash('long').click();assert.equal(await overflow(narrow.page),false,tag);await narrow.editor.scrollIntoViewIfNeeded();await narrow.shot('360-remove-'+tag);await narrow.page.close()
 }
 const lit=await openPage('settings&composer=portal',{light:true});await lit.swatch('done').waitFor();await lit.shot('zh-light');await lit.page.close()
 for(const [mode,text,rows] of [['old',/請到外掛頁面將 SessionCrew 關閉再開啟/,3],['down',/無法連上 SessionCrew 後端/,0]]){
  const off=await openPage('settings=alone',{mode,width:700});await off.editor.getByText(text).waitFor();assert.equal(await off.editor.locator('[data-label-row]').count(),rows)
  for(const control of await off.editor.locator('button,input').all())assert.equal(await control.isDisabled(),true,mode);await off.shot('state-'+mode);await off.page.close()
 }

 // Sixteen characters beside a long project name are shown whole and clear of the menu button.
 const names=[{id:'cjk',name:wide,color:'purple'},{id:'emoji',name:emoji,color:'gray'},{id:'latin',name:'W'.repeat(16),color:'cyan'}]
 const long=await openPage('composer=portal',{labels:names,marks:{id0:'cjk',id1:'latin',id2:'emoji'}});await long.open()
 for(const title of ['Release checklist','Draft the quarterly summary','Import cleanup']){
  const label=long.item(title).locator('[data-session-label]'),[labelBox,row,menu]=await boxes(label,long.item(title).locator('[data-recent-row]'),long.item(title).locator('[data-session-menu]'))
  assert.ok(inside(labelBox,row)&&labelBox.x+labelBox.width<=menu.x+.5,`${title}: ${JSON.stringify([labelBox,row,menu])}`);assert.ok(await label.evaluate(e=>e.scrollWidth<=e.clientWidth))
 }
 assert.ok(await long.item('Release checklist').locator('strong + span > span').first().evaluate(e=>e.scrollWidth>e.clientWidth),'the project name gives way')
 const [chosen,card]=await boxes(long.tag.or(long.strip.locator('[aria-haspopup]')),long.page.locator('[data-slot=composer-surface]'));assert.ok(inside(chosen,card));assert.match(await long.strip.textContent(),new RegExp(wide))
 await long.shot('list-16');await long.page.close()

 // The filter: names, then dots and counts, then scrolling. The header never moves.
 const share=(labels,count)=>Object.fromEntries(Array.from({length:count},(_,i)=>['id'+i,labels[i%labels.length].id]))
 for(const locale of ['zh-hant','en']){
  let base
  for(const [state,labels,count] of [['none',builtIns,36],['full',builtIns,36],['compact',ten().slice(0,5),60],['scroll',ten(),120]]){
   const f=await openPage('gallery',{locale,labels,count,marks:state==='none'?{}:share(labels,count)})
   // One pixel is rounding.
   await f.page.evaluate(()=>{window.clipped=0;const look=()=>{const e=document.querySelector('[data-label-filters]');if(e&&!e.dataset.compact&&e.scrollWidth>e.clientWidth+1)window.clipped++;requestAnimationFrame(look)};look()})
   await f.open();const geometry=JSON.stringify(await boxes(f.bubble,f.page.locator('[data-recent-header]'),f.page.locator('[data-completion-read-all]')));base??=geometry
   assert.equal(geometry,base,`${locale} ${state} keeps the header`);if(state==='none'){assert.equal(await f.filters.count(),0);await f.page.close();continue}
   const buttons=f.filters.locator('button'),strip=await f.filters.boundingBox();assert.equal(await buttons.count(),labels.length)
   assert.equal(await f.filters.getAttribute('data-compact'),state==='full'?null:'true',locale+state);assert.equal(await f.page.evaluate(()=>window.clipped),0,'never painted clipped')
   const scrolls=await f.filters.evaluate(e=>[e.scrollWidth>e.clientWidth+1,e.offsetHeight-e.clientHeight]);assert.deepEqual(scrolls,[state==='scroll',0])
   if(state!=='full'){assert.equal(await buttons.first().textContent(),'12');assert.match(await buttons.first().getAttribute('aria-label'),/Label 0/);assert.equal(await buttons.first().getAttribute('title'),await buttons.first().getAttribute('aria-label'))}
   if(state!=='scroll')for(const button of await buttons.all())assert.ok(inside(await button.boundingBox(),strip),state)
   else{
    await buttons.first().focus();for(let i=1;i<10;i++)await f.page.keyboard.press('Tab');assert.ok(inside(await buttons.last().boundingBox(),strip),'keyboard focus scrolls to the last')
    for(let i=1;i<10;i++)await f.page.keyboard.press('Shift+Tab');assert.ok(inside(await buttons.first().boundingBox(),strip),'and back')
    await buttons.first().hover();await f.page.mouse.wheel(0,400);await f.page.waitForFunction(()=>document.querySelector('[data-label-filters]').scrollLeft>0)
   }
   await buttons.last().click();assert.equal(await f.page.locator('[data-recent-row]').count(),12);assert.equal(JSON.stringify(await boxes(f.bubble,f.page.locator('[data-recent-header]'),f.page.locator('[data-completion-read-all]'))),base)
   await f.shot(`filter-${state}-${locale}`)
    // Fewer labels in use: names return as soon as they fit.
   if(state==='compact'){await buttons.last().click();await f.page.evaluate(()=>{window.marks=new Map([...window.marks].filter(([,l])=>l==='l0'||l==='l1'))});await f.page.evaluate(()=>window.officeClient.refetchQueries({queryKey:['sessioncrew','session-marks']}));await f.page.waitForFunction(()=>!document.querySelector('[data-label-filters]').dataset.compact);assert.deepEqual(await buttons.allTextContents(),['Label 012','Label 112']);assert.equal(await f.page.evaluate(()=>window.clipped),0)}
   await f.page.close()
  }
 }

 // Ten labels in the row menu of a short window.
 const short=await openPage('gallery',{labels:ten(i=>i?'標籤 '+i:wide),marks:{id0:'l0'},height:320});await short.open();await short.item('Release checklist').locator('[data-session-menu]').click();await short.menu.waitFor();await settled(short.menu)
 const menuBox=await short.menu.boundingBox();assert.ok(inside(menuBox,{x:0,y:0,width:1200,height:320}),JSON.stringify(menuBox));assert.equal(await short.menu.getByRole('menuitemcheckbox').count(),10);await short.shot('menu-ten')
 const last=short.menu.getByText('刪除',{exact:true});await last.scrollIntoViewIfNeeded();assert.ok(inside(await last.boundingBox(),menuBox));await short.page.close()

 // No labels at all.
 const none=await openPage('settings&composer=portal',{labels:[]});await none.add.waitFor();await none.strip.waitFor({state:'detached'});await none.open();await none.item('Release checklist').locator('[data-session-menu]').click()
 assert.equal((await none.menu.locator('[role^=menuitem]').allTextContents())[0],'重新命名');assert.equal(await none.menu.locator('> *').first().getAttribute('role'),'menuitem');await none.page.close()
 assert.deepEqual(errors,[])
 console.log('PASS label editor by mouse, keyboard and input method, automatic label, marks push, states, 360px, themes, long labels, filter fit and ten labels in a short window')
}finally{await browser.close()}
