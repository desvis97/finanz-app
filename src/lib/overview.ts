import { stairsBalance } from './stairs'
import { goalBudget, goalRows } from './goals'
import type { Data } from '../data'
import { assetRows, ending, exemptionStatus, history, netWorth } from './assets'
import { diffDays, type ISODate } from './date'
import { formatEuro } from './money'
import { plan } from './plan'

export const STALE_DAYS = 60
export interface Warning { text: string; to: string; action: string }

export function overview(d: Omit<Data, 'meta'>, today: ISODate) {
  const p = plan(d.items, d.categories, 'month')
  const rows = assetRows(d, today)
  const net = netWorth(rows)
  const tax = exemptionStatus(d, today)
  const liquid = rows.filter((r) => ['giro', 'tagesgeld', 'bargeld'].includes(r.asset.type)).reduce((s, r) => s + r.value, 0)
  // Beim Wachstumssparen ändert sich das Guthaben nur, wenn Zinsen gutgeschrieben werden.
  const stale = rows.filter((r) => !r.date || (diffDays(r.date, today) > STALE_DAYS && !(r.asset.stairs && stairsBalance(r.asset.stairs, r.date) === stairsBalance(r.asset.stairs, today))))

  const goals = goalRows(d.goals, rows, today)
  const warnings: Warning[] = []
  if (p.income > 0 && p.left < 0) warnings.push({ text: `Du planst monatlich ${formatEuro(-p.left)} mehr Ausgaben als Einnahmen.`, to: '/plan', action: 'Plan prüfen' })
  if (tax.free < 0) warnings.push({ text: `Deine Freistellungsaufträge liegen ${formatEuro(-tax.free)} über dem Höchstbetrag.`, to: '/freistellung', action: 'Anpassen' })
  return {
    plan: p, goals, goalBudget: goalBudget(goals, p), rows, net, tax, liquid, stale, ending: ending(rows, today), warnings, history: history(d, today),
    fixedRatio: p.income > 0 ? p.fixed / p.income : null,
    reserve: p.expense > 0 ? liquid / p.expense : null,
  }
}
export type Overview = ReturnType<typeof overview>
