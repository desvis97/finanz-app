import { expect, test } from '@playwright/test'
import { noOverflow } from './helpers'

test('Beispieldaten, erklärte Kennzahlen, alle Seiten, Aufräumen', async ({ page }) => {
  const errors: string[] = []
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto('./')
  await noOverflow(page)
  await page.getByRole('button', { name: 'Mit Beispieldaten ausprobieren' }).click()
  await expect(page.locator('.recharts-surface').first()).toBeVisible()
  await noOverflow(page)
  for (const name of ['Übrig im Monat', 'Nettovermögen', 'Fixkosten', 'Budgets', 'Notgroschen', 'Freistellung frei']) {
    await page.getByRole('button', { name: new RegExp('^' + name) }).click()
    await expect(page.getByRole('heading', { name: 'Was bedeutet das?' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'So wird gerechnet' })).toBeVisible()
    await page.getByRole('button', { name: 'Schließen', exact: true }).click()
  }
  for (const p of ['plan', 'vermoegen', 'freistellung', 'ziele', 'wissen', 'kategorien', 'backup', 'hilfe', 'mehr']) {
    await page.goto('./#/' + p)
    await expect(page.locator('h1')).toBeVisible()
    await noOverflow(page)
  }
  await page.getByRole('button', { name: 'Löschen und selbst starten' }).click()
  await page.getByRole('button', { name: 'Beispieldaten löschen' }).click()
  await page.goto('./#/')
  await page.getByRole('link', { name: 'Monatsplan anlegen' }).click()
  await expect(page.getByRole('heading', { name: 'Monatsplan' })).toBeVisible()
  expect(errors).toEqual([])
})
