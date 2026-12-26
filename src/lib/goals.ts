import type { Goal } from '../db/types'
import { SAVING } from '../db/categories'
import type { AssetRow } from './assets'
import type { ISODate } from './date'
import type { Plan } from './plan'

export interface GoalRow { goal: Goal; saved: number; missing: number; /** höchstens 1 */ ratio: number; reached: boolean; overdue: boolean; /** nötiger Betrag je Monat, nur mit Zieldatum in der Zukunft */ monthly: number | null }

/** Monatliche Raten bis zum Zieldatum, mindestens eine */
export function monthsUntil(today: ISODate, due: ISODate) {
  const n = (d: ISODate) => Number(d.slice(0, 4)) * 12 + Number(d.slice(5, 7))
  return Math.max(1, n(due) - n(today))
}

export function goalRows(goals: Goal[], assets: AssetRow[], today: ISODate): GoalRow[] {
  return goals.map((goal): GoalRow => {
    const saved = goal.assetIds
      ? assets.filter((r) => goal.assetIds!.includes(r.asset.id) && r.asset.type !== 'kredit').reduce((s, r) => s + Math.max(0, r.value), 0)
      : goal.saved ?? 0
    const missing = Math.max(0, goal.target - saved)
    const reached = missing === 0
    const overdue = !reached && !!goal.due && goal.due < today
    return { goal, saved, missing, reached, overdue, ratio: Math.min(1, saved / goal.target), monthly: !reached && goal.due && !overdue ? Math.ceil(missing / monthsUntil(today, goal.due)) : null }
  }).sort((a, b) => Number(a.reached) - Number(b.reached) || (a.goal.due ?? '9999').localeCompare(b.goal.due ?? '9999') || a.goal.name.localeCompare(b.goal.name, 'de'))
}

/** Bedarf aller Ziele gegen das, was der Monatsplan hergibt: Übriges plus schon geplantes Sparen */
export function goalBudget(rows: GoalRow[], p: Plan) {
  const need = rows.reduce((s, r) => s + (r.monthly ?? 0), 0)
  const saving = p.groups.find((g) => g.id === SAVING[0])?.total ?? 0
  const available = Math.max(0, p.left + saving)
  return { need, saving, available, short: Math.max(0, need - available), known: p.income > 0 }
}
