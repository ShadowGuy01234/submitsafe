import { test, expect } from '@playwright/test'
test('discard survives reload and editing resumes autosave', async ({ page }) => {
  await page.goto('/apply')
  const click = (name: string) => page.getByRole('button', { name, exact: true }).click()
  await click('Fill sample data')
  await expect(page.getByText('Draft saved locally')).toBeVisible()
  await click('Discard draft')
  await expect(page.getByLabel('Full name')).toHaveValue('')
  await page.reload()
  await expect(
    page.getByText('Restore saved draft?').or(page.getByText('Fill sample data')),
  ).toBeVisible()
  await expect(page.getByText('Restore saved draft?')).toHaveCount(0)
  await click('Fill sample data')
  await click('Continue')
  await page.getByLabel('University').fill('New School')
  await expect
    .poll(() =>
      page.evaluate(
        async () =>
          new Promise((resolve) => {
            const open = indexedDB.open('submitsafe')
            open.onsuccess = () => {
              const get = open.result.transaction('drafts').objectStore('drafts').get('current')
              get.onsuccess = () => {
                resolve(get.result?.data.university)
                open.result.close()
              }
            }
          }),
      ),
    )
    .toBe('New School')
  await page.reload()
  await click('Restore draft')
  await expect(page.getByLabel('Email')).toHaveValue('')
})
