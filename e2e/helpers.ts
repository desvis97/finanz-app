import { expect, type Page } from '@playwright/test'

export async function addAccount(page: Page, name: string, balance: string, type = 'giro', date = '2026-01-01') {
  await page.goto('./#/vermoegen')
  await page.getByRole('button', { name: 'Konto', exact: true }).click()
  await page.getByLabel('Name').fill(name)
  await page.getByLabel('Art').selectOption(type)
  await page.getByLabel('Anfangssaldo in €').fill(balance)
  await page.getByLabel('Stichtag').fill(date)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

export async function addBooking(page: Page, o: { type?: string; amount: string; category?: string; payee?: string; to?: string; date?: string }) {
  await page.getByRole('button', { name: 'Neue Buchung' }).click()
  if (o.type) await page.getByRole('button', { name: o.type, exact: true }).click()
  await page.getByLabel('Betrag in €').fill(o.amount)
  if (o.category) await page.getByRole('dialog').getByRole('button', { name: o.category, exact: true }).click()
  if (o.to) await page.getByLabel('Auf Konto').selectOption({ label: o.to })
  if (o.payee) await page.getByLabel(/optional/).first().fill(o.payee)
  if (o.date) await page.getByLabel('Datum').fill(o.date)
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
}

/** Kein seitliches Scrollen auf dem Handy */
export async function noOverflow(page: Page) {
  // Nicht innerWidth: Der wächst auf dem Handy mit zu breiten Inhalten mit.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
}
