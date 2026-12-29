import { chromium } from '@playwright/test'
import { strict as assert } from 'node:assert'
import { writeFileSync } from 'node:fs'
const browser = await chromium.launch()
const p = await browser.newPage({ baseURL: 'http://127.0.0.1:4173' })
const click = (name: string) => p.getByRole('button', { name, exact: true }).click()
const rows = []
try {
  for (let i = 0; i < 10; i++) {
    await p.goto('/apply')
    await click('Fill sample data')
    await p.getByText('Draft saved locally').waitFor()
    await click('Discard draft')
    await p.getByLabel('Full name').filter({ visible: true }).waitFor()
    await p.waitForFunction(() => document.querySelector('input')?.value === '')
    await p.reload()
    await p.getByText('Fill sample data').waitFor()
    assert.equal(await p.getByText('Restore saved draft?').count(), 0)
    await click('Fill sample data')
    for (let j = 0; j < 3; j++) await click('Continue')
    await p.getByRole('checkbox').check()
    let id = ''
    await p.route('**/api/submissions', async (route) => {
      const r = await route.fetch()
      assert.equal(r.status(), 201)
      id = (await r.json()).receipt_id
      await route.abort()
    })
    await p.route('**/api/submissions/*/status', (route) => route.abort())
    await click('Submit application')
    await p.getByText('Reconnect and check the receipt again.').waitFor()
    await p.unrouteAll({ behavior: 'wait' })
    await p.reload()
    await p.getByText('Receipt recovered').waitFor()
    assert.equal(await p.locator('code').innerText(), id)
    rows.push({ trial: i + 1, discardPrompt: false, recoveredOriginal: true })
    await click('New application')
    await p.getByText('Fill sample data').waitFor()
  }
  writeFileSync('browser-evidence.json', JSON.stringify(rows, null, 2))
  console.log(rows.length, 'cycles passed')
} finally {
  await browser.close()
}
