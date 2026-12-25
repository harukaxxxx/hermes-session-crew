# Playwright Test pilot: report

Scope: controlled fixture (`tests/sdk-preview.html`) in headless Chromium only. This is **not** a live Desktop/backend acceptance run, a validator run or an official review (see AGENTS.md, "交付與驗證").

- Branch: `test/playwright-test-pilot`, created from `dev`. Nothing committed.
- Date: 2026-12-18, macOS 26.6.2 arm64, Node v22.23.1, npm (Hermes tool copy).

## Files

| File | Purpose |
|---|---|
| `tests/playwright/package.json` | Isolated harness manifest. `private`, pins `@playwright/test` **exactly** at `1.65.0`. There is no `package.json` at the repo root. |
| `tests/playwright/package-lock.json` | Lockfile: `@playwright/test@1.65.0` → `playwright@1.65.0` → `playwright-core@1.65.0`. |
| `tests/playwright/playwright.config.mjs` | Sets Chromium path, retries=1, trace `on-first-retry`, list + HTML reporter, deterministic `toHaveScreenshot` defaults and the documented threshold. |
| `tests/playwright/specs/fixture.mjs` | Repo-root paths, fixture URL, and the `PW_PILOT_BREAK_CSS` negative-test hook (does nothing unless set). |
| `tests/playwright/specs/browser-rail-visual.spec.mjs` | Port of `tests/browser-rail-visual.mjs`. |
| `tests/playwright/specs/browser-dialog-visual.spec.mjs` | Port of `tests/browser-dialog-visual.mjs`, with 4 screenshot baselines. |
| `tests/playwright/specs/__screenshots__/browser-dialog-visual.spec.mjs/dialog-{700,400}-{top,footer}-darwin.png` | Screenshot baselines. Checked by eye against the legacy `evidence/dialog-400-footer.png`; they look the same. |
| `tests/playwright/PILOT-REPORT.md` | This report. |
| `.gitignore` (modified) | Ignores `/tests/playwright/{node_modules,test-results,playwright-report,blob-report}/`. |

The legacy `tests/browser-rail-visual.mjs` and `tests/browser-dialog-visual.mjs` are unchanged. No runtime file (`desktop/`, `dashboard/`, `plugin.yaml`, `__init__.py`) was touched.

## Pinned versions and browser

- `@playwright/test` 1.65.0 (exact). The Hermes checkout `/Users/haruka/.hermes/hermes-agent` also has `playwright@1.65.0` in its pnpm store.
- Chromium: **no download was needed.** The harness reuses the browser Hermes already installed, `~/.hermes/tools/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing`. Revision 1254 is Chrome for Testing 158.0.8127.18, the revision `playwright-core@1.65.0/browsers.json` expects.
- The config uses this order: `CHROME_PATH` env if set; otherwise the Hermes path above if it exists; otherwise Playwright's own default.
- The install ran with `PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1`. `npx playwright install` was **not** run.

## Commands

```sh
# install (run inside tests/playwright)
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install --save-exact --no-audit --no-fund   # exit 0, "added 3 packages"

# create the baselines once
npx playwright test --update-snapshots=missing        # exit 0, 3 passed, 4 baselines written

# run the new suite
npx playwright test                                   # inside tests/playwright
npx playwright show-report playwright-report          # HTML report

# legacy scripts (run from the repo root)
NODE_PATH=/Users/haruka/.hermes/hermes-agent/node_modules/.pnpm/playwright@1.65.0/node_modules \
HERMES_CHECKOUT=/Users/haruka/.hermes/hermes-agent \
CHROME_PATH="$HOME/.hermes/tools/chromium-1254/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing" \
node tests/browser-rail-visual.mjs                    # same env for browser-dialog-visual.mjs
```

Without `NODE_PATH`, both legacy scripts fail right away with `Cannot find module 'playwright'` (exit 1). The current Hermes checkout does not hoist `playwright` to `node_modules/`; it exists only in the pnpm store. `run-controlled.mjs` already passes `NODE_PATH` through.

Both specs need the generated `tests/sdk-bundle.js` and `tests/sdk-css/` (these are gitignored). Both were already present in this checkout. In a clean checkout, run `node tests/build-sdk.mjs` first.

## Old vs new

| | Legacy `.mjs` (library + `node:assert`) | New `.spec.mjs` (`@playwright/test`) |
|---|---|---|
| **rail**: assertions | 1 viewport (900×500, `reducedMotion: 'reduce'`). Checks: centered (<1px), scrollbar `none`, transform `none`, same `left` after hover, focus and click (6 checks). | The same 6 checks in the same order, with named messages. Same viewport, reducedMotion and fixture URL. No screenshot, because the legacy script captured none. |
| **dialog**: assertions | 2 viewports (900×700, 900×400), `?office` fixture, SDK CSS + synthetic token style tag. Checks: `fixed`, `overflow auto`, inside viewport, alert matches `/點子生成失敗/`, Cancel inside viewport, scrollTop>0 at 400, dialog detached after Cancel. Writes 4 PNGs to `evidence/`. | The same 7 checks per viewport, the same injected styles and URL. The 4 PNGs became `toHaveScreenshot()` baselines. The geometry JSON is kept as a test annotation. |
| Result | rail PASS (exit 0), dialog PASS 700 + 400 (exit 0). Each script was run twice. | 3/3 tests pass (exit 0). |
| Run time (wall) | rail 3.43s / 0.91s; dialog 5.33s / 3.76s. Measured with `time`; the first run each time was cold. | Whole suite 3.27–3.74s per run (one outlier at 9.2s, see stability). Per test: rail 0.47–0.82s, dialog 1.7–2.4s each, 2 workers. |
| Stability | Not repeated beyond 2 runs. | 6 full runs, all 3/3 passed with 0 flaky, at both thresholds. Final config (0.2%): 3.41s, 9.22s, 3.27s. In the 9.22s run the 3 tests still took 0.75–2.1s each, so the extra time was outside the tests; the cause was not investigated. Earlier 3 runs at 1%: 3.46s, 3.26s, 3.74s. |
| Failure output | First `AssertionError` only; screenshots are written but never compared. | Named expectation, received vs expected value, a screenshot on failure, actual/expected/diff PNGs, and `trace.zip` from the retry. |

### Negative proofs

All were run with the env hook `PW_PILOT_BREAK_CSS`. It injects CSS into the fixture page only, and nothing needed restoring afterwards.

| Break | Command (inside tests/playwright) | Result |
|---|---|---|
| Rail assertion: `[data-avatar]{transform:translateX(3px)}` | `PW_PILOT_BREAK_CSS=... npx playwright test specs/browser-rail-visual.spec.mjs --reporter=line` | **exit 1**. Failure: `avatar centered in rail`, `Expected: < 1, Received: 3`. Failed on the first attempt and on retry #1, and the retry produced `trace.zip` (trace on-first-retry works). |
| Dialog assertion: `[data-slot="dialog-content"]{position:absolute !important}` | `... specs/browser-dialog-visual.spec.mjs --retries=0 --reporter=line` | **exit 1**, 2 failed. Failure: `dialog is fixed`, `Expected "fixed", Received "absolute"`. |
| Screenshot, 6px red outline on the dialog | `... -g "\(700\)"` (at the earlier 1% threshold) | **exit 1**. `toHaveScreenshot` failed with 8,749 px different; expected/actual/diff PNGs and a retry trace were attached. |
| Screenshot, 2px red outline | `... --retries=0` (final 0.2% threshold) | **exit 1**, 2 failed: 2,407 px (700) and 2,054 px (400) different. At 1% this would have **passed**, which is why the threshold was tightened. |
| Screenshot, 1px red outline | `... --retries=0` (0.2%) | **exit 0, NOT detected.** The comparator appears to discount 1px lines (probably its anti-aliasing tolerance; the cause was not checked). This is a known blind spot. |
| Reset | `npx playwright test` with no env set, 3 times | 3/3 passed each time. |

### Screenshot threshold

The threshold is `maxDiffPixelRatio: 0.002`, plus Playwright's default per-pixel color threshold of 0.2.

- That allows 1,260 px of 630,000 at 900×700, and 720 px of 360,000 at 900×400.
- Other screenshot settings: `animations: 'disabled'`, `caret: 'hide'`, `scale: 'css'`, a fixed viewport and `reducedMotion: 'reduce'`.
- 1% was tried first and rejected, because it would let the 2px outline change pass.

## Limitations / not run

- The baselines are suffixed `-darwin` and are only valid for this Chromium build (1254) on macOS. A different OS, CPU or browser revision needs new baselines from `--update-snapshots`.
- The legacy dialog script compared nothing visually; it only wrote PNGs. So the screenshot coverage is new, not something carried over from the old script.
- The new rail spec has no screenshot, because the legacy script captured none.
- `retries: 1` is needed for trace on-first-retry. A test that passes only on retry is reported as **flaky**, not passed. The stability runs showed 0 flaky.
- `tests/run-controlled.mjs` was not changed, so it still runs the legacy scripts and does not run the specs.
  - It copies all of `tests/` (only `__pycache__` and the generated bundles are filtered out), so it will also copy `tests/playwright/node_modules/` into each scratch run. That is extra disk and time, but should not change behavior.
  - The full `run-controlled.mjs` suite was **not** run.
- `hermes plugins validate --install-deps` was **not** run (not authorized). It is unverified whether a nested `tests/playwright/package.json` affects catalog validation or dependency install. Check this before merging.
- Not done (not authorized): commit, merge, push, enabling plugins, restarting services, live Desktop acceptance.
