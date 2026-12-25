import { expect, test } from '@playwright/test'
import { addAccount, noOverflow } from './helpers'

test('Wertpapier, Kredit und Vorsorge ergeben das Nettovermögen', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-03-05T10:00:00'))
  await addAccount(page, 'Giro', '10.000')
  await page.getByRole('button', { name: 'Wertpapier anlegen' }).click()
  await page.getByLabel('Name').fill('Welt-ETF')
  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('button', { name: 'Kauf', exact: true }).click()
  await page.getByLabel('Stückzahl').fill('10,5')
  await page.getByLabel('Kurs je Stück in €').fill('100')
  await page.getByLabel('Verrechnungskonto').selectOption({ label: 'Giro' })
  await page.getByLabel('Gebühren in €').fill('1')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Kauf gespeichert.')).toBeVisible()
  await page.getByRole('button', { name: 'Schließen', exact: true }).click()
  await page.getByRole('button', { name: 'Kurse pflegen' }).click()
  await page.getByLabel('Welt-ETF in €').fill('110')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('▲ +105,00 € (+10,0 %)').first()).toBeVisible()

  await page.getByRole('button', { name: 'Kredit', exact: true }).click()
  await page.getByLabel('Name').fill('Autokredit')
  await page.getByLabel('Restschuld in €').fill('5.000')
  await page.getByLabel('Stichtag', { exact: true }).fill('2026-02-01')
  await page.getByLabel('Sollzins').fill('6')
  await page.getByLabel('Monatsrate').fill('500')
  await page.getByLabel('Erste Rate').fill('2026-02-28')
  await page.getByLabel('Von Konto').selectOption({ label: 'Giro' })
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('−4.525,00 €').first()).toBeVisible() // 25 Zinsen, 475 Tilgung
  await page.getByRole('button', { name: /Autokredit/ }).click()
  await expect(page.getByText(/Voraussichtlich abbezahlt im Dezember 2026/)).toBeVisible()
  await page.getByRole('button', { name: 'Schließen', exact: true }).click()

  await page.getByRole('button', { name: 'Vertrag', exact: true }).click()
  await page.getByLabel('Name').fill('Riester-Rente')
  await page.getByLabel('Aktueller Wert in €').fill('3.000')
  await page.getByRole('button', { name: 'Speichern' }).click()
  // 10.000 − 1.051 − 500 + 1.155 − 4.525 + 3.000
  await expect(page.getByText('8.079,00 €')).toBeVisible()
  await noOverflow(page)
})
