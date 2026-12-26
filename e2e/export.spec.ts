import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { noOverflow } from './helpers'

test('Export als PDF, Excel und CSV, auch offline', async ({ page, context }, info) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('./')
  await page.getByRole('button', { name: 'Mit Beispieldaten ausprobieren' }).click()
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.goto('./#/buchungen')
  for (const [label, ext, magic] of [['PDF', 'pdf', '%PDF'], ['Excel', 'xlsx', 'PK'], ['CSV', 'csv', '\ufeff"Finanz']]) {
    await page.getByRole('button', { name: 'Exportieren', exact: true }).click()
    await page.getByRole('button', { name: label, exact: true }).click()
    await page.getByLabel('Zeitraum').selectOption('last')
    await expect(page.getByRole('status')).toContainText(/\d+ Buchungen und Vermögenswerte/)
    await noOverflow(page)
    const dl = page.waitForEvent('download')
    await page.getByRole('button', { name: `Als ${label} speichern` }).click()
    const file = await dl
    expect(file.suggestedFilename()).toMatch(new RegExp(`^finanzen-export-\\d{4}-\\d{2}-\\d{2}\\.${ext}$`))
    const path = info.outputPath('export.' + ext)
    await file.saveAs(path)
    expect(readFileSync(path, 'utf8').startsWith(magic)).toBe(true)
  }
  expect(errors).toEqual([])
})
