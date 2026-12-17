// Smoke test: load the built site in headless Chrome, open each risk tab, fail on console errors.
// Usage: URL=http://127.0.0.1:8791/ SHOTS=dir node tools/smoke.mjs   (uses the locally installed Chrome)
import { chromium } from 'playwright-core'
const URL = process.env.URL ?? 'http://127.0.0.1:8791/'
const SHOTS = process.env.SHOTS
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } })
const errors = []
page.on('console', m => m.type() === 'error' && errors.push(m.text()))
page.on('pageerror', e => errors.push(String(e)))
await page.goto(URL + '#LLM01/spread', { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm01-spread.png` })
const fails = []
for (const tab of ['Attack scenarios', 'Defenses', 'Examples', 'Frameworks']) {
  await page.getByRole('tab', { name: tab }).click()
  const cards = await page.locator('.tabbody .card, .tabbody .fw').count()
  if (!cards) fails.push(`LLM01 ${tab}: empty`)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm01-${tab.split(' ')[0].toLowerCase()}.png`, fullPage: false })
}
for (const r of ['LLM04', 'LLM08', 'LLM10']) {
  await page.getByRole('button', { name: new RegExp(`^${r}`) }).first().click()
  await page.waitForTimeout(1200)
  if (!(await page.locator('likec4-view').count())) fails.push(`${r}: no diagram`)
}
await page.getByRole('button', { name: /^LLM01/ }).first().click()
await page.getByRole('button', { name: /^Data leaks/ }).click()
await page.waitForTimeout(1500)
const harmView = await page.locator('likec4-view').getAttribute('view-id')
if (harmView !== 'llm01_leaks') fails.push(`LLM01 harm filter: view ${harmView}, want llm01_leaks`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm01-leaks.png` })
await page.fill('#lookup-q', 'AML.TA0004')
const hits = await page.locator('#lookup-out .hit').count()
if (!hits) fails.push('lookup AML.TA0004: no hits')
await page.goto(URL + 'c4/#/view/llm01_s9/', { waitUntil: 'networkidle' })
await page.waitForTimeout(2500)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/c4-llm01-s9.png` })
await browser.close()
const all = [...fails, ...errors.map(e => `console: ${e}`)]
console.log(all.length ? all.join('\n') : `OK (lookup hits: ${hits})`)
process.exit(all.length ? 1 : 0)
