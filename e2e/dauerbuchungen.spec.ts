import { expect, test } from '@playwright/test'
import { addAccount, noOverflow } from './helpers'

test('bucht Fälliges beim Öffnen nach und nur einmal', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-01-31T10:00:00'))
  await addAccount(page, 'Giro', '5.000')
  await page.goto('./#/dauerbuchungen')
  await page.getByRole('button', { name: 'Dauerbuchung', exact: true }).click()
  await page.getByLabel('Bezeichnung').fill('Miete')
  await page.getByLabel('Betrag in €').fill('900')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('nächste am 28.02.2026')).toBeVisible()
  await expect(page.getByText('10.800,00 € pro Jahr')).toBeVisible()
  await noOverflow(page)
  await page.clock.setFixedTime(new Date('2026-04-01T10:00:00'))
  await page.reload()
  await expect(page.getByText('2 fällige Dauerbuchungen eingetragen.')).toBeVisible()
  await page.reload()
  await page.goto('./#/buchungen')
  await expect(page.getByText('3 Buchungen')).toBeVisible()
})
