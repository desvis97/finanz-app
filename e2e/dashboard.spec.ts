import { expect, test } from '@playwright/test'
import { noOverflow } from './helpers'

test('Beispieldaten, erklärte Kennzahlen, Auswertung, Aufräumen', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await noOverflow(page)
  await page.getByRole('button', { name: 'Mit Beispieldaten ausprobieren' }).click()
  await expect(page.getByRole('heading', { name: 'Das Wichtigste' })).toBeVisible()
  await expect(page.locator('.recharts-surface').first()).toBeVisible()
  await noOverflow(page)
  const split = page.locator('section', { has: page.getByRole('heading', { name: 'Einnahmen und Ausgaben' }) })
  await expect(split.locator('.recharts-surface')).toHaveCount(0)
  await split.getByRole('button', { name: 'Jahr' }).click()
  await expect(split.getByText(/^Jahr \d{4}, bisher$/)).toBeVisible()
  await noOverflow(page)
  for (const name of ['Nettovermögen', 'Überschuss im Monat', 'Ausgaben im Monat', 'Sparquote', 'Fixkostenquote', 'Notgroschen', 'Schuldenquote', 'Depotentwicklung']) {
    await page.getByRole('button', { name: new RegExp('^' + name) }).click()
    await expect(page.getByRole('heading', { name: 'Was bedeutet das?' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'So wird gerechnet' })).toBeVisible()
    await page.getByRole('button', { name: 'Schließen', exact: true }).click()
  }
  for (const p of ['auswertungen', 'vermoegen', 'buchungen', 'dauerbuchungen', 'import', 'kategorien', 'regeln', 'backup', 'hilfe', 'mehr']) {
    await page.goto('./#/' + p)
    await expect(page.locator('h1')).toBeVisible()
    await noOverflow(page)
  }
  await page.goto('./#/auswertungen')
  await page.getByRole('button', { name: 'Zurück' }).click()
  await expect(page.getByText(/im Vormonat/).first()).toBeVisible()
  await noOverflow(page)
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'CSV-Export' }).click()
  expect((await dl).suggestedFilename()).toMatch(/^buchungen-\d{4}-\d{2}\.csv$/)
  await page.getByRole('button', { name: 'Löschen und selbst starten' }).click()
  await page.getByRole('button', { name: 'Beispieldaten löschen' }).click()
  await page.goto('./#/')
  await expect(page.getByRole('link', { name: 'Erstes Konto anlegen' })).toBeVisible()
  await page.getByRole('link', { name: 'Erstes Konto anlegen' }).click()
  await expect(page.getByRole('dialog', { name: 'Neues Konto' })).toBeVisible()
  expect(errors).toEqual([])
})
