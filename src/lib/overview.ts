import type { Data } from '../data'
import { assetRows, exemptionStatus, history, netWorth } from './assets'
import { diffDays, type ISODate } from './date'
import { formatEuro } from './money'
import { plan } from './plan'

export const STALE_DAYS = 60
export interface Hint { tone: 'warn' | 'info'; text: string; to: string; action: string }

export function overview(d: Omit<Data, 'meta'>, today: ISODate) {
  const p = plan(d.items, d.categories, 'month')
  const rows = assetRows(d, today)
  const net = netWorth(rows)
  const tax = exemptionStatus(d, today)
  const liquid = rows.filter((r) => ['giro', 'tagesgeld', 'bargeld'].includes(r.asset.type)).reduce((s, r) => s + r.value, 0)
  const stale = rows.filter((r) => !r.date || diffDays(r.date, today) > STALE_DAYS)

  const hints: Hint[] = []
  if (p.income > 0 && p.left < 0) hints.push({ tone: 'warn', text: `Du planst monatlich ${formatEuro(-p.left)} mehr Ausgaben als Einnahmen.`, to: '/plan', action: 'Plan prüfen' })
  if (tax.free < 0) hints.push({ tone: 'warn', text: `Deine Freistellungsaufträge liegen ${formatEuro(-tax.free)} über dem Höchstbetrag.`, to: '/freistellung', action: 'Anpassen' })
  if (tax.missing.length && tax.free > 0) hints.push({ tone: 'info', text: `Noch kein Freistellungsauftrag eingetragen bei: ${tax.missing.join(', ')}. Frei sind ${formatEuro(tax.free)}.`, to: '/freistellung', action: 'Eintragen' })
  if (stale.length) hints.push({ tone: 'info', text: stale.length === 1 ? `Der Stand von „${stale[0].asset.name}“ ist älter als ${STALE_DAYS} Tage.` : `${stale.length} Stände sind älter als ${STALE_DAYS} Tage.`, to: '/vermoegen', action: 'Aktualisieren' })
  return {
    plan: p, rows, net, tax, liquid, hints, history: history(d, today),
    fixedRatio: p.income > 0 ? p.fixed / p.income : null,
    reserve: p.expense > 0 ? liquid / p.expense : null,
  }
}
export type Overview = ReturnType<typeof overview>
