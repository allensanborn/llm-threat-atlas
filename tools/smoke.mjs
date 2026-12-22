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
  if (!(await page.locator('.c4mount .react-flow__node-element').count())) fails.push(`${r}: diagram drew no nodes`)
}
await page.getByRole('button', { name: /^LLM01/ }).first().click()
await page.getByRole('button', { name: /^Data leaks/ }).click()
await page.waitForTimeout(1500)
const harmView = await page.locator('.c4mount').first().getAttribute('data-view')
if (harmView !== 'llm01_leaks') fails.push(`LLM01 harm filter: view ${harmView}, want llm01_leaks`)
await page.getByRole('button', { name: /^LLM02/ }).first().click()
await page.getByRole('button', { name: /^Data stores/ }).click()
await page.waitForTimeout(1500)
const splitView = await page.locator('.c4mount').first().getAttribute('data-view')
if (splitView !== 'llm02_stores') fails.push(`LLM02 split: view ${splitView}, want llm02_stores`)
if (!(await page.locator('.c4mount .react-flow__node-element').count())) fails.push('LLM02 stores view drew no nodes')
if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm02-stores.png` })
if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm01-leaks.png` })
// clicking a box in the island fills the focus card
await page.locator('.c4mount .react-flow__node-element').first().click()
await page.waitForTimeout(500)
const focus = (await page.locator('#focus h3').textContent().catch(() => '')) ?? ''
if (!focus.trim()) fails.push('node click: focus card stayed empty')
await page.locator('.c4mount .react-flow__edge').first().click({ force: true })
await page.waitForTimeout(500)
const edgeCard = (await page.locator('#focus').innerText().catch(() => '')) ?? ''
if (!/→/.test(edgeCard) || !/S\d+/.test(edgeCard)) fails.push(`edge click: card did not list a step (${edgeCard.slice(0, 60)})`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/llm01-focus.png` })
await page.getByRole('button', { name: /^LLM01/ }).first().click()
await page.getByRole('tab', { name: 'Defenses' }).click()
await page.waitForTimeout(800)
const mcRows = await page.locator('.modelcheck table.mc tbody tr').count()
if (mcRows !== 4) fails.push(`LLM01 model check: ${mcRows} rule rows, want 4`)
await page.getByRole('button', { name: /^LLM03/ }).first().click()
await page.getByRole('tab', { name: 'Defenses' }).click()
await page.waitForTimeout(800)
const eaRows = await page.locator('.modelcheck table.mc tbody tr').count()
if (eaRows !== 2) fails.push(`LLM03 model check: ${eaRows} rule rows, want 2`)
if ((await page.locator('.modelcheck').innerText()).includes('[object ')) fails.push('LLM03 model check: an element rendered as text')
await page.getByRole('button', { name: /^LLM01/ }).first().click()
await page.getByRole('tab', { name: 'Defenses' }).click()
await page.waitForTimeout(500)
if (SHOTS) await page.locator('.modelcheck').screenshot({ path: `${SHOTS}/modelcheck.png` })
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
