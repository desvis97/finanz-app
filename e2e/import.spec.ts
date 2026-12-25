import { expect, test } from '@playwright/test'
import { addAccount, addBooking, noOverflow } from './helpers'

const csv = Buffer.from('Musterbank;Umsätze\n\nBuchungstag;Name Zahlungsbeteiligter;Verwendungszweck;Betrag;Waehrung\n05.01.2026;REWE Markt 12;Einkauf;-23,45;EUR\n05.01.2026;REWE Markt 12;Einkauf;-23,45;EUR\n06.01.2026;Kino;Karten;-20,00;EUR\n07.01.2026;Arbeit GmbH;Gehalt;2.000,00;EUR\n', 'latin1')
const file = { name: 'umsaetze.csv', mimeType: 'text/csv', buffer: csv }

test('Import mit Dublette, Regel, Profil und Rückgängig', async ({ page }) => {
  await addAccount(page, 'Giro', '0')
  await addBooking(page, { amount: '20', payee: 'Kinoabend', date: '2026-01-05' })
  await page.goto('./#/import')
  await page.getByLabel('CSV-Datei').setInputFiles(file)
  await expect(page.getByText('4 Umsätze lesbar.')).toBeVisible()
  await page.getByLabel(/Als Bankprofil merken/).fill('Musterbank')
  await page.getByRole('button', { name: 'Weiter zur Vorschau' }).click()
  await expect(page.getByText('Mögliche Dublette', { exact: true })).toHaveCount(1)
  await noOverflow(page)
  await page.getByLabel('Kategorie für REWE Markt 12').first().selectOption('cat-lebensmittel')
  await page.getByRole('button', { name: 'Als Regel merken' }).click()
  await expect(page.getByLabel('Empfänger oder Zweck enthält')).toHaveValue('REWE Markt')
  await page.getByRole('button', { name: 'Regel speichern' }).click()
  await expect(page.getByLabel('Kategorie für REWE Markt 12').nth(1)).toHaveValue('cat-lebensmittel')
  await page.getByRole('button', { name: '3 Buchungen importieren' }).click()
  await expect(page.getByText('Bisherige Importe')).toBeVisible()

  await page.getByLabel('CSV-Datei').setInputFiles(file)
  await expect(page.getByText('Format „Musterbank“ erkannt.')).toBeVisible()
  await page.getByRole('button', { name: 'Weiter zur Vorschau' }).click()
  await expect(page.getByText('Schon importiert')).toHaveCount(3)
  await expect(page.getByRole('button', { name: '0 Buchungen importieren' })).toBeDisabled()
  await page.getByRole('button', { name: 'Abbrechen' }).click()

  await page.getByRole('main').getByRole('button', { name: 'Rückgängig' }).click()
  await page.getByRole('button', { name: 'Buchungen entfernen' }).click()
  await page.goto('./#/buchungen')
  await expect(page.getByText('1 Buchung', { exact: true })).toBeVisible()
})
