import type { Category, PlanItem, Rhythm } from '../db/types'

export const rhythms: Record<Rhythm, { label: string; per: string; year: number }> = {
  weekly: { label: 'Wöchentlich', per: 'pro Woche', year: 52 },
  monthly: { label: 'Monatlich', per: 'pro Monat', year: 12 },
  quarterly: { label: 'Vierteljährlich', per: 'pro Quartal', year: 4 },
  halfyearly: { label: 'Halbjährlich', per: 'pro Halbjahr', year: 2 },
  yearly: { label: 'Jährlich', per: 'pro Jahr', year: 1 },
}
export type Unit = 'month' | 'year'
/** Betrag eines Postens samt Zusatzkosten, umgerechnet auf Monat oder Jahr */
export const amountPer = (i: Pick<PlanItem, 'amount' | 'rhythm' | 'extras'>, unit: Unit) => {
  const year = [i, ...(i.extras ?? [])].reduce((s, x) => s + x.amount * rhythms[x.rhythm].year, 0)
  return unit === 'year' ? year : Math.round(year / 12)
}

export interface CategoryGroup { id: string; name: string; fixed: number; budget: number; total: number; items: PlanItem[] }
export interface Plan { income: number; fixed: number; budget: number; expense: number; left: number; groups: CategoryGroup[] }

export function plan(items: PlanItem[], categories: Category[], unit: Unit): Plan {
  const sum = (kind: PlanItem['kind'], list = items) => list.reduce((s, i) => (i.kind === kind ? s + amountPer(i, unit) : s), 0)
  const spend = items.filter((i) => i.kind !== 'income')
  const known = new Set(categories.map((c) => c.id))
  const groups = [...categories, { id: '', name: 'Ohne Kategorie' }]
    .map((c): CategoryGroup => {
      const own = spend.filter((i) => (i.categoryId && known.has(i.categoryId) ? i.categoryId : '') === c.id).sort((a, b) => amountPer(b, unit) - amountPer(a, unit))
      const fixed = sum('fixed', own)
      const budget = sum('budget', own)
      return { id: c.id, name: c.name, fixed, budget, total: fixed + budget, items: own }
    })
    .filter((g) => g.items.length)
    .sort((a, b) => b.total - a.total)
  const [income, fixed, budget] = [sum('income'), sum('fixed'), sum('budget')]
  return { income, fixed, budget, expense: fixed + budget, left: income - fixed - budget, groups }
}
