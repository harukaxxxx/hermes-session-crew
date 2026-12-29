import {createRequire} from 'node:module'
import {pathToFileURL} from 'node:url'
import path from 'node:path'
import assert from 'node:assert/strict'

const checkout=process.env.HERMES_CHECKOUT||process.env.HERMES_AGENT_ROOT
if(!checkout||!process.env.CHROME_PATH||!process.env.RAIL_TEST_SCRATCH) throw Error('Set HERMES_CHECKOUT, CHROME_PATH and RAIL_TEST_SCRATCH')
const {chromium}=createRequire(path.join(checkout,'package.json'))('playwright')
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH})
try {
 for(const height of [700,300]) {
  const page=await browser.newPage({viewport:{width:900,height},reducedMotion:'reduce'})
  await page.goto(pathToFileURL(path.resolve('tests/sdk-preview.html')).href+'?office&gallery')
  const warning=page.locator('[data-completion-error]'), rail=page.locator('[data-profile-rail]')
  await warning.waitFor(); await page.locator('.profile-rail-hit').first().waitFor()
  assert.equal(await warning.textContent(),'⚠️')
  assert.equal(await warning.getAttribute('title'),await warning.getAttribute('aria-label'))
  assert.ok(await warning.getAttribute('title'))
  assert.equal(await warning.evaluate(e=>e.tagName),'BUTTON')
  const geometry=await page.evaluate(()=>{
   const panel=document.querySelector('#pane').getBoundingClientRect(), warning=document.querySelector('[data-completion-error]').getBoundingClientRect(),rail=document.querySelector('[data-profile-rail]').getBoundingClientRect()
   const style=getComputedStyle(document.querySelector('[data-completion-error]'))
   return {right:panel.right-warning.right,bottom:panel.bottom-warning.bottom,railBottom:rail.bottom,warningTop:warning.top,border:style.borderTopWidth}
  })
  assert.ok(geometry.right>0&&geometry.right<=12&&geometry.bottom>0&&geometry.bottom<=12,JSON.stringify(geometry))
  assert.equal(geometry.border,'0px',JSON.stringify(geometry))
  assert.ok(geometry.warningTop-geometry.railBottom>=4,JSON.stringify(geometry))
  // The footer keeps its height without a warning, so the avatars never move when one appears.
  const railHeight=await rail.evaluate(e=>e.clientHeight)
  await warning.evaluate(e=>{e.style.display='none'})
  assert.equal(await rail.evaluate(e=>e.clientHeight),railHeight)
  assert.equal(await page.locator('[data-rail-footer]').evaluate(e=>e.offsetHeight),32)
  await warning.evaluate(e=>{e.style.display=''})
  const fade=()=>rail.evaluate(e=>({fade:parseFloat(e.style.getPropertyValue('--sessioncrew-rail-fade')),mask:getComputedStyle(e).maskImage,left:e.scrollHeight-e.clientHeight}))
  const top=await fade()
  assert.ok(top.left>32,'the fixture overflows '+JSON.stringify(top))
  assert.equal(top.fade,32); assert.match(top.mask,/linear-gradient/);
  await page.screenshot({path:path.join(process.env.RAIL_TEST_SCRATCH,`rail-footer-top-${height}.png`)})
  await rail.evaluate(e=>{e.scrollTop=e.scrollHeight})
  await page.waitForFunction(()=>parseFloat(document.querySelector('[data-profile-rail]').style.getPropertyValue('--sessioncrew-rail-fade'))<1,null,{timeout:2000})
  await page.screenshot({path:path.join(process.env.RAIL_TEST_SCRATCH,`rail-footer-end-${height}.png`)})
  const last=page.locator('.profile-rail-hit').last()
  await rail.evaluate(e=>{e.scrollTop=e.scrollHeight})
  await last.scrollIntoViewIfNeeded()
  await last.click()
  await page.locator('[data-recent-row]').first().waitFor()
  await page.keyboard.press('Escape')
  await rail.evaluate(e=>{e.scrollTop=0})
  await page.screenshot({path:path.join(process.env.RAIL_TEST_SCRATCH,`completion-warning-${height}.png`)})
  await page.close()
 }
 console.log('PASS completion warning symbol, accessible label, bottom-right padding, and scrollable avatar interaction at 700px/300px')
} finally {await browser.close()}
