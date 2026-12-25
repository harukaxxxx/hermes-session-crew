// Playwright Test pilot for SessionCrew browser regressions (controlled fixtures only; not live).
import {defineConfig} from '@playwright/test'
import {existsSync} from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// Default: the Chrome for Testing build Hermes already installed. Revision 1254 is the one
// @playwright/test 1.65.0 expects (playwright-core browsers.json), so no download is needed.
// Override with CHROME_PATH (same variable the legacy tests/*.mjs scripts use).
const hermesChromium = path.join(os.homedir(), '.hermes/tools/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing')
const executablePath = process.env.CHROME_PATH || (existsSync(hermesChromium) ? hermesChromium : undefined)

export default defineConfig({
  testDir: './specs',
  testMatch: '**/*.spec.mjs',
  outputDir: './test-results',
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}-{platform}{ext}',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // One retry so trace 'on-first-retry' can capture a failing attempt. A test that only
  // passes on retry is reported as "flaky" (not "passed"); stability runs must show 0 flaky.
  retries: 1,
  workers: 2,
  timeout: 30_000,
  reporter: [['list'], ['html', {open: 'never', outputFolder: 'playwright-report'}]],
  expect: {
    toHaveScreenshot: {
      // Deterministic capture: CSS animations/transitions finished, caret hidden, CSS-pixel scale.
      animations: 'disabled',
      caret: 'hide',
      scale: 'css',
      // Up to 0.2% of pixels may differ (900x700 = 630,000 px -> 1,260 px; 900x400 = 360,000 px
      // -> 720 px), counted after the default per-pixel color threshold of 0.2. Measured on the
      // pinned build: a 2px red outline on the dialog differs by 2,407 / 2,054 px (fails); a
      // 6px outline by 8,749 px (fails); a 1px outline was NOT detected even here (the
      // comparator appears to discount 1px lines; not root-caused). 1% (6,300 / 3,600 px) was
      // tried first and rejected: it would let the 2px change through. Baselines are
      // platform-suffixed (-darwin) and only valid for the pinned Chromium build.
      maxDiffPixelRatio: 0.002,
    },
  },
  use: {
    browserName: 'chromium',
    headless: true,
    launchOptions: {executablePath},
    reducedMotion: 'reduce',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
})
