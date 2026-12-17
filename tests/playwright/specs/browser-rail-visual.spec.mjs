// Playwright Test port of tests/browser-rail-visual.mjs (legacy script kept unchanged).
import {test, expect} from '@playwright/test'
import {fixtureUrl, injectBreakCss} from './fixture.mjs'

test.use({viewport: {width: 900, height: 500}, reducedMotion: 'reduce'})

test('centered unknown avatar stays stable through hover, focus, selection; hidden scrollbar and reduced motion', async ({page}) => {
  await page.goto(fixtureUrl())
  await injectBreakCss(page)
  const hit = page.getByRole('button', {name: 'Aster · 狀態 未知'})
  await hit.waitFor()
  const measure = () => hit.evaluate(e => {
    const rail = e.closest('[data-profile-rail]'), face = e.querySelector('[data-avatar]')
    const r = rail.getBoundingClientRect(), a = face.getBoundingClientRect()
    return {left: a.left - r.left, rail: r.width, hidden: getComputedStyle(rail).scrollbarWidth, transform: getComputedStyle(face).transform}
  })
  await page.waitForFunction(() => document.querySelector('[data-avatar-stack]')?.getBoundingClientRect().width === 34)

  const idle = await measure()
  // Same checks as the legacy script, in the same order.
  expect(Math.abs(idle.left - (idle.rail - 34) / 2), 'avatar centered in rail').toBeLessThan(1)
  expect(idle.hidden, 'rail scrollbar hidden').toBe('none')
  expect(idle.transform, 'no avatar transform under reduced motion').toBe('none')

  await hit.hover()
  expect((await measure()).left, 'stable on hover').toBe(idle.left)
  await hit.focus()
  expect((await measure()).left, 'stable on focus').toBe(idle.left)
  await hit.click()
  expect((await measure()).left, 'stable after selection').toBe(idle.left)
})
