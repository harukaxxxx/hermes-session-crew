// Controlled Chromium: actual Settings component, React and client-local storage fixture.
import {createRequire} from 'node:module'
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const checkout=process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT
const require=createRequire(checkout+'/package.json')
const {build}=require('esbuild'),{chromium}=require('playwright')
const source=await readFile('desktop/plugin.js','utf8')
const fixture=`import React from 'react'; import {createRoot} from 'react-dom/client'; import {QueryClient,QueryClientProvider} from '@tanstack/react-query'; import {Settings,createPreferences,messages,TranslationContext} from 'fixture-plugin'; const storage={value:{hideOffline:false,showCron:true,hiddenProfiles:['default'],hiddenMessagingSources:['whatsapp','wecom_callback']},async get(){return this.value},async set(k,v){this.value=structuredClone(v)}};const preferences=createPreferences(storage);preferences.observe(['discord','telegram']);window.fixture={preferences,storage};const locale=new URLSearchParams(location.search).get('lang')||'en',t=(key,...args)=>{const value=key.split('.').reduce((part,name)=>part?.[name],messages[locale]);return typeof value==='function'?value(...args):value||key};createRoot(document.getElementById('root')).render(React.createElement(QueryClientProvider,{client:new QueryClient({defaultOptions:{queries:{retry:false}}})},React.createElement(TranslationContext.Provider,{value:t},React.createElement(Settings,{preferences}))));`
const sdk=`export const host={state:{connectionId:{get:()=> 'fixture'},gatewayProfile:{get:()=> 'alpha'}},profiles:{list:async()=>({profiles:['default','alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','profile-kappa','profile-lambda','profile-mu'].map(name=>({name}))})}};export const useValue=a=>a.get();export {useQuery} from '@tanstack/react-query';export const Popover=()=>null,PopoverTrigger=()=>null,PopoverContent=()=>null;`
const out=path.resolve('settings-fixture-bundle.js'),html=path.resolve('settings-fixture.html')
await build({stdin:{contents:fixture,resolveDir:process.cwd(),loader:'js'},bundle:true,format:'iife',outfile:out,nodePaths:[checkout+'/apps/desktop/node_modules',checkout+'/node_modules'],plugins:[{name:'fixture',setup(b){b.onResolve({filter:/^(fixture-plugin|@hermes\/plugin-sdk)$/},args=>({path:args.path,namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:args.path==='fixture-plugin'?source+'\nexport {Settings,createPreferences,messages,TranslationContext};':sdk,resolveDir:process.cwd(),loader:'js'}))}}],logLevel:'silent'})
await writeFile(html,`<!doctype html><html><head><meta charset="utf-8"><style>:root{--ui-bg-editor:#fff;--ui-bg-elevated:#f1f4fa;--ui-text-primary:#252b34;--ui-text-secondary:#858d98;--ui-stroke-secondary:#c5cee0;--ui-accent:#0755ed;--dt-midground-foreground:#fff}*{box-sizing:border-box}body{margin:0;background:var(--ui-bg-editor);color:var(--ui-text-primary);font:14px system-ui}button{font:inherit}</style></head><body><div id="root"></div><script src="settings-fixture-bundle.js"></script></body></html>`)
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
try{
 const page=await browser.newPage({viewport:{width:760,height:480},deviceScaleFactor:1})
 await page.goto(pathToFileURL(html).href)
 const cron=page.getByRole('switch',{name:'Show Cron sessions'}),offline=page.getByRole('switch',{name:'Hide offline profiles'}),alpha=page.getByRole('button',{name:'alpha',exact:true})
 await alpha.waitFor(); await page.waitForFunction(()=>window.fixture.preferences.get().ready)
 assert.equal(await cron.getAttribute('aria-checked'),'true');assert.equal(await offline.getAttribute('aria-checked'),'false');assert.equal(await page.getByRole('button',{name:'default',exact:true}).getAttribute('aria-pressed'),'false')
 await cron.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>window.fixture.storage.value.showCron===false);assert.equal(await cron.getAttribute('aria-checked'),'false')
 const bot=page.getByRole('switch',{name:'Show Bot Chat'});assert.equal(await bot.getAttribute('aria-checked'),'false','legacy storage without showBotChat loads hidden')
 assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('[role=switch]')].slice(0,5).map(x=>x.getAttribute('aria-label'))),['Hide offline profiles','Show Cron sessions','Show Bot Chat','Show avatars','Developer mode'])
 await bot.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>window.fixture.storage.value.showBotChat===true);assert.equal(await bot.getAttribute('aria-checked'),'true');await bot.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>window.fixture.storage.value.showBotChat===false);assert.equal(await bot.getAttribute('aria-checked'),'false')
 await alpha.click();await page.waitForFunction(()=>window.fixture.storage.value.hiddenProfiles.includes('alpha'));assert.equal(await alpha.getAttribute('aria-pressed'),'false')
 await offline.click();await page.waitForFunction(()=>window.fixture.storage.value.hideOffline===true)
 const recent=page.getByRole('group',{name:'Recent sessions'}),option=n=>recent.getByRole('button',{name:String(n),exact:true})
 const assertRecent=async(selected)=>{
  assert.deepEqual(await recent.getByRole('button').allTextContents(),['3','5','10','15'])
  for(const count of [3,5,10,15]){
   assert.equal(await option(count).getAttribute('aria-pressed'),String(count===selected))
   assert.equal(await option(count).isDisabled(),count===selected)
  }
 }
 await assertRecent(5)
 for(const count of [3,10,15,5]){
  await option(count).focus();await page.keyboard.press('Space')
  await page.waitForFunction(n=>!window.fixture.preferences.get().pending&&window.fixture.storage.value.recentSessionCount===n,count)
  await assertRecent(count)
 }
 const geometry=await alpha.evaluate(el=>{const section=el.closest('section'),chips=[...section.querySelectorAll('button')],sw=[...document.querySelectorAll('[role=switch]')],r=e=>e.getBoundingClientRect();return {wrap:chips.some(x=>r(x).top>r(chips[0]).top),switchRight:sw.map(x=>r(x).right),chipHeight:r(chips[0]).height,overflow:document.documentElement.scrollWidth>innerWidth}})
 assert.ok(geometry.wrap&&!geometry.overflow&&Math.abs(geometry.switchRight[0]-geometry.switchRight[1])<1&&geometry.chipHeight>=30,JSON.stringify(geometry))
 for(const locale of ['en','zh-hant'])for(const [width,tag] of [[760,'wide'],[320,'narrow']]){
  await page.setViewportSize({width,height:600});await page.goto(pathToFileURL(html).href+'?lang='+locale);await page.waitForFunction(()=>window.fixture.preferences.get().ready)
  assert.equal(await page.getByRole('switch',{name:locale==='en'?'Developer mode':'開發者模式'}).getAttribute('aria-checked'),'false');assert.equal(await page.getByRole('switch',{name:locale==='en'?'Show Bot Chat':'顯示 Bot Chat'}).count(),1);assert.equal(await page.getByText(locale==='en'?"Shows each profile's Bot Chat in recent sessions and unread dots. Group chat internals stay hidden.":'在近期工作階段與未讀紅點中顯示各 profile 的 Bot Chat；群組聊天的內部工作階段一律隱藏。',{exact:true}).count(),1);assert.equal(await page.getByText(locale==='en'?'Show elapsed time on profile avatars when idle, an input wait, or a completion has been observed.':'有閒置、等待輸入或完成的觀察紀錄時，在設定檔頭像顯示經過時間。',{exact:true}).count(),1)
  const recentGroup=page.getByRole('group',{name:locale==='en'?'Recent sessions':'近期工作階段'})
  assert.deepEqual(await recentGroup.getByRole('button').allTextContents(),['3','5','10','15'])
  const title=page.getByText(locale==='en'?'Messaging platforms':'訊息平台',{exact:true}),help=page.getByText(locale==='en'?'Choose which messaging sessions appear in bubbles and unread dots. Unknown sources remain visible; unread records are preserved.':'選擇要在泡泡及未讀紅點中顯示的訊息平台。來源未知時仍顯示；未讀紀錄會保留。',{exact:true}),showHeader=page.getByRole('button',{name:locale==='en'?'Show all':'全部顯示'}),hideHeader=page.getByRole('button',{name:locale==='en'?'Hide all':'全部隱藏'})
  assert.equal(await page.getByText(locale==='en'?'Recently observed platforms':'近期觀察到的平台',{exact:true}).count(),0)
  const headerGeometry=await title.evaluate((e,{helpText,showText,hideText})=>{const all=[...document.querySelectorAll('*')],find=t=>all.find(x=>x.textContent===t&&x.children.length===0),r=x=>{const b=x.getBoundingClientRect();return {left:b.left,right:b.right,top:b.top,bottom:b.bottom}},show=find(showText),hide=find(hideText);return {title:r(e),help:r(find(helpText)),show:r(show),hide:r(hide),header:r(show.parentElement.parentElement),overflow:document.documentElement.scrollWidth>innerWidth}},{helpText:await help.innerText(),showText:await showHeader.innerText(),hideText:await hideHeader.innerText()})
  assert.equal(headerGeometry.overflow,false,JSON.stringify(headerGeometry));if(tag==='wide'){assert.ok(headerGeometry.show.left>=headerGeometry.help.right&&headerGeometry.show.top<headerGeometry.help.bottom&&Math.abs(headerGeometry.hide.right-headerGeometry.header.right)<1,JSON.stringify(headerGeometry))}
  await title.locator('../..').screenshot({path:path.resolve(`settings-header-${locale}-${tag}.png`)})
  const discord=page.getByRole('switch',{name:'Discord'}),telegram=page.getByRole('switch',{name:'Telegram'}),summary=page.locator('summary')
  assert.deepEqual(await page.evaluate(()=>window.fixture.storage.value.hiddenMessagingSources),['whatsapp','wecom_callback']);assert.equal(await discord.getAttribute('aria-checked'),'true');await discord.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>window.fixture.storage.value.hiddenMessagingSources?.includes('discord'));assert.equal(await telegram.getAttribute('aria-checked'),'true')
  assert.equal(await page.getByRole('checkbox',{name:'WhatsApp'}).count(),0);await summary.focus();await page.keyboard.press('Enter');
  const mixed=page.getByRole('checkbox',{name:'WhatsApp'}),wecom=page.getByRole('checkbox',{name:'WeCom'});assert.equal(await mixed.getAttribute('aria-checked'),'mixed');assert.equal(await wecom.getAttribute('aria-checked'),'mixed');assert.match(await mixed.locator('..').innerText(),locale==='en'?/Partially shown/:/部分顯示/);const visual=await mixed.evaluate(e=>({background:getComputedStyle(e).backgroundColor,thumb:getComputedStyle(e.firstElementChild).left}));assert.equal(visual.thumb,'9px');assert.notEqual(visual.background,'rgba(0, 0, 0, 0)');await page.screenshot({path:path.resolve(`settings-mixed-${locale}-${tag}.png`),fullPage:true});await mixed.locator('..').screenshot({path:path.resolve(`settings-mixed-whatsapp-${locale}-${tag}.png`)});await wecom.locator('..').screenshot({path:path.resolve(`settings-mixed-wecom-${locale}-${tag}.png`)});await mixed.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>!window.fixture.preferences.get().pending&&!window.fixture.storage.value.hiddenMessagingSources.includes('whatsapp'));assert.equal(await page.getByRole('switch',{name:'WhatsApp'}).getAttribute('aria-checked'),'true')
  const whatsapp=page.getByRole('switch',{name:'WhatsApp'});await whatsapp.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>!window.fixture.preferences.get().pending&&['whatsapp','whatsapp_cloud'].every(s=>window.fixture.storage.value.hiddenMessagingSources.includes(s)));await whatsapp.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>!window.fixture.preferences.get().pending&&['whatsapp','whatsapp_cloud'].every(s=>!window.fixture.storage.value.hiddenMessagingSources.includes(s)))
  const hide=page.getByRole('button',{name:locale==='en'?'Hide all':'全部隱藏'}),show=page.getByRole('button',{name:locale==='en'?'Show all':'全部顯示'});await hide.focus();await page.keyboard.press('Space');await page.waitForFunction(()=>!window.fixture.preferences.get().pending&&window.fixture.storage.value.hiddenMessagingSources.includes('telegram'));await show.focus();await page.keyboard.press('Enter');await page.waitForFunction(()=>!window.fixture.preferences.get().pending&&window.fixture.storage.value.hiddenMessagingSources.length===0)
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);const screenshot=path.resolve(`settings-platform-${locale}-${tag}.png`);await page.screenshot({path:screenshot,fullPage:true});console.log('PASS locale, keyboard disclosure and mixed choices:',locale,tag,screenshot)
 }
 console.log('PASS Chromium settings keyboard/click persistence and wrapping',JSON.stringify(geometry))
}finally{await browser.close()}
