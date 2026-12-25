// Shared paths for the SessionCrew controlled fixtures (tests/sdk-preview.html).
// sdk-preview.html loads the generated tests/sdk-bundle.js and tests/sdk-css/ (gitignored);
// build them first with `node tests/build-sdk.mjs` from the repo root.
import path from 'node:path'
import {pathToFileURL} from 'node:url'

export const repoRoot = path.resolve(import.meta.dirname, '../../..')
export const fixtureUrl = (query = '') => pathToFileURL(path.join(repoRoot, 'tests/sdk-preview.html')).href + query
export const repoPath = (...parts) => path.join(repoRoot, ...parts)

// Test-only negative-proof hook: when PW_PILOT_BREAK_CSS is set, inject that CSS after the
// fixture loads to deliberately perturb the page (used to prove assertions and screenshot
// comparisons fail). Inert when unset. Never touches plugin runtime files.
export async function injectBreakCss(page) {
  const css = process.env.PW_PILOT_BREAK_CSS
  if (css) await page.addStyleTag({content: css})
}
