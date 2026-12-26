import { expect, test } from '@playwright/test'
import { addItem, noOverflow } from './helpers'

test('Monatsplan mit Fixkosten, Budgets und Kategorien', async ({ page }) => {
  await addItem(page, 'Einnahme', 'Gehalt', '3.000')
  await addItem(page, 'Fixkosten', 'Miete', '900', 'Wohnen')
  await addItem(page, 'Fixkosten', 'Hausrat', '120', 'Wohnen', 'Jährlich')
  await addItem(page, 'Budget', 'Einkauf', '400', 'Lebensmittel')
  await expect(page.getByText('▲ +1.690,00 €')).toBeVisible()
  await expect(page.getByText('120,00 € pro Jahr')).toBeVisible()
  await page.getByRole('button', { name: 'Jahr', exact: true }).click()
  await expect(page.getByText('▲ +20.280,00 €')).toBeVisible()
  await page.getByRole('button', { name: 'Monat', exact: true }).click()
  await page.getByRole('button', { name: 'Nach Kategorie' }).click()
  const wohnen = page.locator('section', { has: page.getByRole('heading', { name: 'Wohnen' }) })
  await expect(wohnen.getByText('910,00 €')).toBeVisible()
  await noOverflow(page)
  // Ändern, löschen, rückgängig
  await page.getByRole('button', { name: /^Einkauf/ }).click()
  await page.getByLabel('Betrag in €').fill('')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('alert')).toContainText('Betrag')
  await page.getByRole('button', { name: 'Löschen' }).click()
  await expect(page.getByText('▲ +2.090,00 €')).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByText('▲ +1.690,00 €')).toBeVisible()
  await page.goto('./#/')
  await expect(page.getByRole('button', { name: /^Übrig im Monat/ })).toContainText('1.690,00 €')
})
