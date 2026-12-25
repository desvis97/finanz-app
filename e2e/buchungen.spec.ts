import { expect, test } from '@playwright/test'
import { addAccount, addBooking, noOverflow } from './helpers'

test('Konten, Buchungen, Umbuchung, Suche und Rückgängig', async ({ page }) => {
  await addAccount(page, 'Giro', '1.000,00')
  await addAccount(page, 'Sparen', '500', 'tagesgeld')
  await addBooking(page, { amount: '12,50', category: 'Lebensmittel', payee: 'Markt am Eck' })
  await addBooking(page, { type: 'Einnahme', amount: '2000', category: 'Gehalt' })
  await addBooking(page, { type: 'Umbuchung', amount: '300', to: 'Sparen' })
  await expect(page.getByText('2.687,50 €')).toBeVisible()
  await expect(page.getByText('800,00 €')).toBeVisible()
  await noOverflow(page)

  await page.goto('./#/buchungen')
  await expect(page.getByText('Einnahmen +2.000,00 €')).toBeVisible()
  await expect(page.getByText('Ausgaben −12,50 €')).toBeVisible()
  await noOverflow(page)
  await page.getByLabel('Buchungen durchsuchen').fill('markt eck')
  await expect(page.getByText('1 Buchung', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: /Markt am Eck/ }).click()
  await page.getByRole('button', { name: 'Löschen' }).click()
  await expect(page.getByText('Keine Treffer')).toBeVisible()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expect(page.getByRole('button', { name: /Markt am Eck/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: /Markt am Eck/ })).toBeVisible()
})

test('lehnt ungültige Beträge ab', async ({ page }) => {
  await addAccount(page, 'Giro', '0')
  await page.getByRole('button', { name: 'Neue Buchung' }).click()
  await expect(page.getByLabel('Betrag in €')).toBeFocused()
  await page.getByLabel('Betrag in €').fill('zwölf')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('alert')).toContainText('Bitte einen Betrag')
})
