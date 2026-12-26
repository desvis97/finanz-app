import { expect, type Page } from '@playwright/test'

const save = async (page: Page) => { await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0) }

export async function addItem(page: Page, button: string, name: string, amount: string, category?: string, rhythm?: string) {
  await page.goto('./#/plan')
  await page.getByRole('button', { name: `${button} hinzufügen` }).click()
  await page.getByLabel('Bezeichnung').fill(name)
  await page.getByLabel('Betrag in €').fill(amount)
  if (rhythm) await page.getByLabel('Rhythmus').selectOption(rhythm)
  if (category) await page.getByLabel('Kategorie').selectOption(category)
  await save(page)
}
export async function addAsset(page: Page, type: string, name: string, institution: string, value: string, date: string) {
  await page.goto('./#/vermoegen')
  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  await page.getByRole('dialog').getByLabel(/^Art/).selectOption(type)
  await page.getByLabel('Bezeichnung').fill(name)
  await page.getByLabel('Institut').fill(institution)
  await page.getByLabel(/ in €$/).fill(value)
  await page.getByLabel('Stand vom').fill(date)
  await save(page)
}

/** Kein seitliches Scrollen auf dem Handy */
export async function noOverflow(page: Page) {
  // Nicht innerWidth: Der wächst auf dem Handy mit zu breiten Inhalten mit.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  // Dialoge scrollen für sich, deshalb eigens prüfen
  expect(await page.evaluate(() => [...document.querySelectorAll('dialog[open] *')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'auto').length)).toBe(0)
}
