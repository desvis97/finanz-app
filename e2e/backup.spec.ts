import { expect, test } from '@playwright/test'
import { addAccount, addBooking, noOverflow } from './helpers'

test('Backup erstellen und auf leerem Gerät einspielen', async ({ page, browser }) => {
  await addAccount(page, 'Giro', '1.000,00')
  await addBooking(page, { amount: '12,50' })
  await page.goto('./#/backup')
  await noOverflow(page)
  await page.getByRole('button', { name: 'Backup erstellen' }).click()
  await page.getByLabel('Passwort', { exact: true }).fill('geheim-genug-1')
  await page.getByLabel('Passwort wiederholen').fill('geheim-genug-1')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Verschlüsseln und speichern' }).click()
  const path = await (await dl).path()

  const other = await (await browser.newContext({ baseURL: 'http://localhost:4173' })).newPage()
  await other.goto('./#/backup')
  await other.getByLabel('Backup-Datei').setInputFiles(path)
  await other.getByLabel('Passwort').fill('falsch')
  await other.getByRole('button', { name: 'Öffnen' }).click()
  await expect(other.getByRole('alert')).toContainText('Passwort stimmt nicht')
  await other.getByLabel('Passwort').fill('geheim-genug-1')
  await other.getByRole('button', { name: 'Öffnen' }).click()
  await expect(other.getByText('Neueste Buchung')).toBeVisible()
  await other.getByRole('button', { name: 'Alle Daten ersetzen' }).click()
  await other.goto('./#/vermoegen')
  await expect(other.getByText('987,50 €').first()).toBeVisible()
})

test('startet offline und lädt nichts von fremden Servern', async ({ page, context }) => {
  const foreign: string[] = []
  const errors: string[] = []
  page.on('request', (r) => { if (!/^(http:\/\/localhost:4173|data:|blob:)/.test(r.url())) foreign.push(r.url()) })
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()) })
  await page.goto('./')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  await context.setOffline(true)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Alle Finanzen an einem Ort' })).toBeVisible()
  expect(foreign).toEqual([])
  expect(errors).toEqual([])
})
