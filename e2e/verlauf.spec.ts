import { expect, test } from '@playwright/test'
import { addAsset, noOverflow } from './helpers'

test('Vermögensentwicklung nach Stand, Monat und Jahr', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2026-08-15T12:00:00'))
  await addAsset(page, 'Girokonto', 'Giro', 'Bank', '1.000', '2026-06-01')
  await expect(page.getByText('Sobald du an einem weiteren Tag')).toBeVisible()
  await addAsset(page, 'ETF', 'Welt-ETF', 'Broker', '5.000', '2026-06-10')
  await addAsset(page, 'Kredit', 'Auto', 'Bank', '2.000', '2026-06-10')
  await page.getByRole('button', { name: /^Welt-ETF/ }).click()
  await expect(page.getByRole('heading', { name: 'Entwicklung', exact: true })).toHaveCount(0)
  await page.getByLabel('Kurswert in €').fill('5.500')
  await page.getByRole('button', { name: 'Stand speichern' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  const card = page.locator('section', { has: page.getByRole('heading', { name: 'Vermögensentwicklung' }) })
  await expect(card).toContainText(/Seit 01\.06\.2026: ▲ \+3\.500,00/)
  const chart = card.getByRole('img', { name: /^Nettovermögen/ })
  // Je Stand: Giro dreimal, ETF und Kredit je zweimal
  await expect(chart.locator('.recharts-bar-rectangle path')).toHaveCount(7)
  await expect(card).toContainText('am 15.08.2026')
  // Antippen zeigt die Werte dieses Tages
  const b = (await chart.boundingBox())!
  const at = { x: 64 + (b.width - 72) / 2, y: b.height / 2 }
  if (info.project.name === 'handy') await chart.tap({ position: at })
  else await chart.hover({ position: at })
  await expect(card).toContainText('am 10.06.2026')
  await expect(card).toContainText(/4\.000,00/)
  await noOverflow(page)
  await card.getByRole('button', { name: 'Monat' }).click()
  await expect(card).toContainText('Seit Juni 2026')
  await card.getByRole('button', { name: 'Jahr' }).click()
  await expect(card).toContainText('noch nicht genug Stände')
  await card.getByRole('button', { name: 'Nach Stand' }).click()
  await card.getByRole('button', { name: 'Als Tabelle' }).click()
  await expect(card.getByRole('row', { name: /^15\.08\.2026/ })).toContainText(/4\.500,00.*1\.000,00.*5\.500,00.*−2\.000,00/)
  await noOverflow(page)
  await page.getByRole('button', { name: /^Welt-ETF/ }).click()
  await expect(page.getByRole('dialog').getByText(/Seit 10\.06\.2026/)).toContainText('+500,00')
  await noOverflow(page)
})
