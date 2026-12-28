// Controlled Chromium: the "Show avatars" setting drives the real rail and panel header.
import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'
const {chromium}=createRequire((process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT||(()=>{throw Error('Set HERMES_CHECKOUT or HERMES_AGENT_ROOT')})())+'/package.json')('playwright')
const browser=await chromium.launch({headless:true,executablePath:(process.env.CHROME_PATH||(()=>{throw Error('Set CHROME_PATH')})())})
// Shared family name, full-width space, kana, no space, and Latin names, which keep their first letter.
const letters={'高橋 春':'春','高橋 夏美':'夏','高橋　秋子':'秋','森 こはる':'こ','無空格':'無','aster lane':'A','Mika':'M'}
try{
 for(const theme of ['dark','light']){
  const page=await browser.newPage({viewport:{width:1000,height:760},deviceScaleFactor:2,reducedMotion:'reduce'})
  // Google Fonts is stubbed: record what would be sent and answer with a local font under the remote name.
  const sent=[];await page.route(/^https?:/,route=>{sent.push(route.request().url());return route.fulfill({contentType:'text/css',body:'@font-face{font-family:"Kaisei Tokumin";font-weight:800;src:local("Hiragino Mincho ProN")}'})})
  await page.addInitScript(names=>{window.fixtureProfileNames=names},Object.keys(letters))
  await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+'?office&gallery&snapshot&settings'+(theme==='light'?'&light':''))
  // The preview page pins dark tokens; use the host's own, in both themes.
  await page.addStyleTag({url:pathToFileURL(path.resolve('tests/sdk-css/styles.css')).href})
  await page.evaluate(()=>{const sheet=document.styleSheets[0];if(!sheet.cssRules[0].cssText.includes('--ui-success'))throw Error('fixture tokens moved');sheet.deleteRule(0)})
  const hit=name=>page.locator(`.profile-rail-hit[aria-label^="${name} ·"]`),toggle=page.getByRole('switch',{name:/^(Show avatars|顯示頭像)$/})
  const faces=async()=>Object.fromEntries(await Promise.all(Object.keys(letters).map(async n=>[n,await hit(n).locator('[data-avatar]').evaluate(e=>e.tagName==='IMG'?'IMG':e.textContent)])))
  const pictures=Object.fromEntries(Object.keys(letters).map(n=>[n,'IMG']))
  await hit('Mika').locator('img[data-avatar]').waitFor()
  assert.equal(await toggle.getAttribute('aria-checked'),'true','avatars are shown by default');assert.deepEqual(await faces(),pictures);assert.deepEqual(sent,[],'no download while pictures are shown')
  const box=()=>hit('Mika').locator('[data-avatar]').evaluate(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return [r.width,r.height,c.boxShadow,c.borderRadius]}),before=await box()
  await toggle.click();await hit('Mika').locator('span[data-avatar]').waitFor()
  assert.deepEqual(await faces(),letters);assert.equal(await page.evaluate(()=>window.fixtureStorage['display-settings-v1'].showAvatars),false)
  assert.deepEqual(await box(),before,'size, status ring and corners stay the same')
  // Only the one missing character leaves the client; built-in and Latin letters never do.
  await page.waitForFunction(()=>[...document.fonts].some(f=>f.family.includes('SessionCrew Letter')&&f.status==='loaded'))
  assert.deepEqual(sent.map(u=>[new URL(u).host,new URL(u).searchParams.get('text')]),[['fonts.googleapis.com','無']])
  const type=name=>hit(name).locator('[data-avatar]').evaluate(e=>{const c=getComputedStyle(e);return [c.fontFamily.includes('SessionCrew Letter'),c.fontSize,c.fontWeight]})
  assert.deepEqual(await type('高橋 春'),[true,'22px','800']);assert.deepEqual(await type('Mika'),[false,'18px','600'])
  // Subagents: the tile must hide the stacked letters behind it.
  await page.evaluate(async()=>{const p=window.fixtureSnapshot.profiles[0];p.profile=window.fixtureProfiles[0].name;p.activity={version:1,coverage:'observed',observed_active_count:2,observed_child_active:true,observed_child_count:2,observed_at:Date.now()/1000,unknown_reasons:[],definition:'native active-turn lease'};await window.refreshFixtureSnapshot()})
  await page.locator('[data-child-shadow]').first().waitFor()
  const paint=await hit('高橋 春').locator('[data-avatar]').evaluate(e=>{const canvas=document.createElement('canvas').getContext('2d',{willReadFrequently:true}),rgba=(...layers)=>{canvas.clearRect(0,0,1,1);for(const v of layers){canvas.fillStyle=v;canvas.fillRect(0,0,1,1)}return [...canvas.getImageData(0,0,1,1).data]},c=getComputedStyle(e);return {tile:rgba(c.backgroundColor),ink:rgba(c.backgroundColor,c.color),strong:rgba(c.backgroundColor,getComputedStyle(e.parentElement).color)}})
  assert.equal(paint.tile[3],255,'the tile is opaque')
  const light=([r,g,b])=>{const f=v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4;return .2126*f(r)+.7152*f(g)+.0722*f(b)},[hi,lo]=[light(paint.tile),light(paint.ink)].sort((a,b)=>b-a)
  assert.notDeepEqual(paint.ink,paint.strong,'the letter is softer than primary text')
  assert.ok((hi+.05)/(lo+.05)>=4.5,theme+' letter contrast '+(hi+.05)/(lo+.05))
  await page.evaluate(async()=>{Object.assign(window.fixtureStatus.at(-1),{online:false,state:'offline'});await window.officeClient.refetchQueries({queryKey:['sessioncrew','status']})})
  await page.waitForFunction(()=>document.querySelector('.profile-rail-hit[aria-label^="Mika ·"]').dataset.stateName==='offline')
  await hit('高橋 夏美').click();const header=page.locator('[data-panel-avatar]');await header.waitFor()
  assert.equal(await header.textContent(),'夏');assert.equal(await header.evaluate(e=>e.tagName),'SPAN');assert.match(await header.evaluate(e=>getComputedStyle(e).fontFamily),/SessionCrew Letter/)
  await page.screenshot({path:`evidence/letter-avatars-${theme}.png`})
  await page.keyboard.press('Escape');await toggle.click();await hit('Mika').locator('img[data-avatar]').waitFor();assert.deepEqual(await faces(),pictures,'turning it back on restores every picture')
  await page.close()
 }
 console.log('PASS avatar setting: given-name letters, built-in and downloaded glyphs, panel header, geometry, opacity, contrast and restore in both themes')
}finally{await browser.close()}
