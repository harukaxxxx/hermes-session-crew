// Playwright Test port of tests/browser-dialog-visual.mjs (legacy script kept unchanged).
// The legacy page.screenshot() evidence (evidence/dialog-<h>-{top,footer}.png) becomes
// toHaveScreenshot() baselines under specs/__screenshots__/.
import {test, expect} from '@playwright/test'
import {fixtureUrl, repoPath, injectBreakCss} from './fixture.mjs'

// Fixture palette: real SDK CSS, synthetic theme tokens (not a live host). Identical to legacy.
const themeTokens = ':root{--ui-base:#eeeaf1;--ui-bg-editor:#292a30;--ui-chat-bubble-background:#292a30;--stroke-nous:#575761;--ui-text-primary:#eeeaf1;--ui-text-tertiary:#aaa6af;--ui-text-quaternary:#9a96a0;--conversation-text-font-size:14px;--conversation-caption-font-size:12px;--conversation-caption-line-height:1.4;--z-modal:100;--z-modal-backdrop:99;--foreground:#eeeaf1;--primary:#a7b9de}'

for (const height of [700, 400]) {
  test.describe(`viewport 900x${height}`, () => {
    test.use({viewport: {width: 900, height}, reducedMotion: 'reduce'})

    test(`project dialog fits, scrolls, shows generation error and cancels (${height})`, async ({page}) => {
      await page.goto(fixtureUrl('?office'))
      await page.addStyleTag({path: repoPath('tests/sdk-css/styles.css')})
      await page.addStyleTag({content: themeTokens})
      await injectBreakCss(page)

      await page.getByRole('button', {name: 'Aster · 狀態 工作中'}).click()
      await page.waitForSelector('[data-recent-row]')
      await page.getByRole('button', {name: '▦ 開啟專案'}).click()
      await page.getByRole('button', {name: '新增專案'}).click()
      const dialog = page.locator('[data-slot="dialog-content"]')
      await page.getByRole('heading', {name: '新增專案（Aster）'}).waitFor()

      const info = await dialog.evaluate(el => {
        const r = el.getBoundingClientRect(), s = getComputedStyle(el), body = el.querySelector('[data-slot=dialog-header]').parentElement
        return {x: r.x, y: r.y, w: r.width, h: r.height, position: s.position, overflow: getComputedStyle(body).overflowY, scrollHeight: body.scrollHeight, clientHeight: body.clientHeight}
      })
      test.info().annotations.push({type: 'dialog-geometry', description: JSON.stringify(info)})
      expect(info.position, 'dialog is fixed').toBe('fixed')
      expect(info.overflow, 'dialog body scrolls').toBe('auto')
      expect(info.x >= 0 && info.y >= 0 && info.x + info.w <= 900 && info.y + info.h <= height, `dialog inside viewport ${JSON.stringify(info)}`).toBe(true)
      await expect(page).toHaveScreenshot(`dialog-${height}-top.png`)

      const generate = page.getByRole('button', {name: '生成點子（使用所選設定檔的 LLM）'})
      await generate.scrollIntoViewIfNeeded()
      await generate.click()
      await page.getByRole('alert').waitFor()
      expect(await page.getByRole('alert').innerText()).toMatch(/點子生成失敗/)

      const cancel = page.getByRole('button', {name: '取消'})
      await cancel.scrollIntoViewIfNeeded()
      const cr = await cancel.boundingBox()
      expect(cr.y >= 0 && cr.y + cr.height <= height, `cancel visible ${JSON.stringify(cr)}`).toBe(true)
      if (height === 400) expect(await dialog.evaluate(el => el.querySelector('[data-slot=dialog-header]').parentElement.scrollTop), 'body scrolled at 400px').toBeGreaterThan(0)
      await expect(page).toHaveScreenshot(`dialog-${height}-footer.png`)

      await cancel.click()
      await dialog.waitFor({state: 'detached'})
    })
  })
}
