import type { Data } from '../data'
import type { ItemKind } from '../db/types'
import { assetRows, assetTypes, classes, exemptionStatus, netWorth } from '../lib/assets'
import { formatDate, type ISODate } from '../lib/date'
import { goalBudget, goalRows } from '../lib/goals'
import { formatEuro, formatRate } from '../lib/money'
import { amountPer, plan, rhythms, type Plan } from '../lib/plan'

export const TITLE = 'Finanzübersicht'
export interface ExportOptions { plan: boolean; assets: boolean; exemptions: boolean; goals: boolean }
export interface PlanRow { kind: string; name: string; category: string; rhythm: string; amount: number; month: number; year: number }
export interface AssetGroup { title: string; total: number; rows: { name: string; type: string; institution: string; date: string; rate: string; until: string; amount: number }[] }
export interface GoalLine { name: string; target: number; saved: number; missing: number; ratio: number; due: string; monthly: number | null; note: string }
/** Inhalt eines Exports, unabhängig vom Dateiformat */
export interface Report {
  exported: string
  exportedDate: string
  plan: { month: Plan; year: Plan; sections: { title: string; month: number; year: number; rows: PlanRow[] }[] } | null
  assets: { groups: AssetGroup[]; total: number } | null
  /** null auch dann, wenn es keine Ziele gibt */
  goals: { rows: GoalLine[]; balance: { label: string; value: number }[]; verdict: string } | null
  exemptions: { limit: number; used: number; free: number; rows: { institution: string; amount: number }[] } | null
}

export function buildReport(d: Omit<Data, 'meta'>, o: ExportOptions, today: ISODate, at = new Date()): Report {
  const day = at.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
  const month = plan(d.items, d.categories, 'month')
  const year = plan(d.items, d.categories, 'year')
  const section = (title: string, kind: ItemKind, one: string) => ({
    title, month: month[kind], year: year[kind],
    rows: d.items.filter((i) => i.kind === kind).map((i): PlanRow => ({
      kind: one, name: i.extras?.length ? `${i.name} (zusätzlich ${i.extras.map((x) => `${x.name} ${formatEuro(x.amount)} ${rhythms[x.rhythm].per}`).join(', ')})` : i.name, rhythm: rhythms[i.rhythm].label, amount: i.amount, month: amountPer(i, 'month'), year: amountPer(i, 'year'),
      category: kind === 'income' ? '' : d.categories.find((c) => c.id === i.categoryId)?.name ?? 'Ohne Kategorie',
    })).sort((a, b) => b.year - a.year),
  })
  const rows = assetRows(d, today)
  const goals = goalRows(d.goals, rows, today)
  const b = goalBudget(goals, month)
  // Zahlen aus dem Monatsplan nur, wenn er selbst mit exportiert wird
  const compare = o.plan && b.known
  return {
    exported: `${day}, ${at.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`, exportedDate: day,
    plan: o.plan ? { month, year, sections: [section('Einnahmen', 'income', 'Einnahme'), section('Fixkosten', 'fixed', 'Fixkosten'), section('Budgets', 'budget', 'Budget')].filter((s) => s.rows.length) } : null,
    assets: o.assets ? {
      total: netWorth(rows).total,
      groups: classes.map(([c, title]): AssetGroup => {
        const own = rows.filter((r) => assetTypes[r.asset.type].cls === c).map((r) => ({ name: r.asset.name, type: assetTypes[r.asset.type].label, institution: r.asset.institution ?? '', date: r.date ? formatDate(r.date) : '', rate: r.rate ? formatRate(r.rate) : '', until: r.asset.until ? formatDate(r.asset.until) : '', amount: c === 'debts' ? -r.value : r.value }))
        return { title, rows: own, total: own.reduce((s, r) => s + r.amount, 0) }
      }).filter((g) => g.rows.length),
    } : null,
    goals: o.goals && goals.length ? {
      rows: goals.map((g) => ({ name: g.goal.name, target: g.goal.target, saved: g.saved, missing: g.missing, ratio: Math.floor(g.ratio * 100) / 100, due: g.goal.due ? formatDate(g.goal.due) : '', monthly: g.monthly, note: g.reached ? 'Erreicht' : g.overdue ? 'Datum vorbei' : '' })),
      balance: b.need === 0 ? [] : [
        ...(compare ? [{ label: 'Übrig im Monat', value: month.left }, { label: 'Schon geplant für Sparen & Investieren', value: b.saving }] : []),
        { label: 'Nötig für die Ziele im Monat', value: b.need },
      ],
      verdict: b.need === 0 || !compare ? '' : b.short > 0 ? `Dafür fehlen im Monat ${formatEuro(b.short)}.` : `Das reicht. Danach bleiben noch ${formatEuro(b.available - b.need)} im Monat.`,
    } : null,
    exemptions: o.exemptions ? { ...exemptionStatus(d, today), rows: d.exemptions.map(({ institution, amount }) => ({ institution, amount })) } : null,
  }
}
