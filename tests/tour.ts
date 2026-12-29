import { chromium } from '@playwright/test'
const browser = await chromium.launch()
const baseURL = process.env.BASE_URL || 'http://127.0.0.1:4173'
const ctx = await browser.newContext({
  baseURL,
  viewport: { width: 1440, height: 960 },
  recordVideo: { dir: 'local', size: { width: 1440, height: 960 } },
})
const page = await ctx.newPage()
page.setDefaultTimeout(45000)
try {
  await page.goto('/')
  await page.waitForTimeout(1800)
  await page.screenshot({ path: 'local/home.png' })
  await page.getByText('Open failure lab').click()
  await page.waitForTimeout(3000)
  const run = () => page.getByText('Run experiment').click()
  await run()
  await page.getByText('Recovered', { exact: true }).waitFor()
  await page.screenshot({ path: 'local/lab.png' })
  await page.waitForTimeout(3500)
  await page.mouse.wheel(0, 430)
  await page.waitForTimeout(3200)
  await page.mouse.wheel(0, -750)
  await page.getByText('Concurrent requests', { exact: false }).first().click()
  await page.waitForTimeout(1400)
  await run()
  await page.getByText('Protected', { exact: true }).waitFor()
  await page.waitForTimeout(3500)
  await page.goto('/apply')
  await page.getByText('Fill sample data').click()
  await page.waitForTimeout(1400)
  await page.reload()
  await page.waitForTimeout(2000)
  await page.getByText('Restore draft', { exact: true }).click()
  await page.getByText('Fill sample data').click()
  for (let i = 0; i < 3; i++) {
    await page.waitForTimeout(1600)
    await page.getByText('Continue', { exact: true }).click()
  }
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: /Ignore response/ }).click()
  await page.waitForTimeout(2000)
  await page.getByText('Submit application', { exact: true }).click()
  await page.getByText('Receipt recovered').waitFor()
  await page.waitForTimeout(3400)
  await page.goto('/diagnostics')
  await page.waitForTimeout(2400)
  await page.mouse.wheel(0, 500)
  await page.waitForTimeout(3600)
} finally {
  await ctx.close()
  await browser.close()
  console.log(await page.video()?.path())
}
