import type { Category, Flow, Transaction } from '../db/types'
import { sumFlows } from './balance'
import { formatDate, monthEnd, monthOf, monthStart, shiftMonth, type ISODate } from './date'
import { centsToInput } from './money'

export interface MonthFlow { month: string; income: number; expense: number; surplus: number; savingsRate: number | null }
export function monthlyFlows(txs: Transaction[], last: string, count: number): MonthFlow[] {
  const m = new Map<string, { income: number; expense: number }>()
  for (const t of txs) {
    if (t.type === 'transfer') continue
    const k = monthOf(t.date)
    const e = m.get(k) ?? { income: 0, expense: 0 }
    e[t.type] += t.amount
    m.set(k, e)
  }
  return Array.from({ length: count }, (_, i) => {
    const month = shiftMonth(last, i - count + 1)
    const { income, expense } = m.get(month) ?? { income: 0, expense: 0 }
    return { month, income, expense, surplus: income - expense, savingsRate: income ? (income - expense) / income : null }
  })
}

export interface CategorySum { id: string; name: string; amount: number; children: { id: string; name: string; amount: number }[] }
/** Summen je Hauptkategorie, größte zuerst; Unterkategorien stecken in children. */
export function byCategory(txs: Transaction[], cats: Map<string, Category>, kind: Flow, from: ISODate, to: ISODate): CategorySum[] {
  const roots = new Map<string, CategorySum>()
  for (const t of txs) {
    if (t.type !== kind || t.date < from || t.date > to) continue
    const c = t.categoryId ? cats.get(t.categoryId) : undefined
    const root = c?.parentId ? cats.get(c.parentId) ?? c : c
    const id = root?.id ?? 'none'
    let r = roots.get(id)
    if (!r) roots.set(id, (r = { id, name: root?.name ?? 'Ohne Kategorie', amount: 0, children: [] }))
    r.amount += t.amount
    if (c && root && c !== root) {
      const child = r.children.find((x) => x.id === c.id)
      if (child) child.amount += t.amount
      else r.children.push({ id: c.id, name: c.name, amount: t.amount })
    }
  }
  const sort = <T extends { amount: number }>(l: T[]) => l.sort((a, b) => b.amount - a.amount)
  roots.forEach((r) => sort(r.children))
  return sort([...roots.values()])
}

/** Vollständige Monate mit Buchungen vor dem laufenden Monat, höchstens `max`, älteste zuerst */
export function fullMonths(txs: Transaction[], today: ISODate, max: number): string[] {
  const flows = txs.filter((t) => t.type !== 'transfer' && monthOf(t.date) < monthOf(today))
  if (!flows.length) return []
  const first = flows.reduce((a, t) => (t.date < a ? t.date : a), today)
  const out: string[] = []
  for (let i = 1; i <= max; i++) {
    const m = shiftMonth(monthOf(today), -i)
    if (m < monthOf(first)) break
    out.unshift(m)
  }
  return out
}
export function monthlyAverage(txs: Transaction[], months: string[]) {
  if (!months.length) return null
  const f = sumFlows(txs, monthStart(months[0]), monthEnd(months.at(-1)!))
  return { income: Math.round(f.income / months.length), expense: Math.round(f.expense / months.length), savingsRate: f.savingsRate }
}

/** Texte, die mit =, +, - oder @ beginnen, würde Excel als Formel ausführen. */
const cell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
export function toCsv(txs: Transaction[], d: { account: (id?: string) => string; category: (t: Transaction) => string }) {
  const type = { income: 'Einnahme', expense: 'Ausgabe', transfer: 'Umbuchung' }
  const rows = txs.map((t) => [formatDate(t.date), type[t.type], (t.type === 'expense' ? '-' : '') + centsToInput(t.amount), cell(d.category(t)), cell(d.account(t.accountId)), cell(d.account(t.toAccountId)), cell(t.payee ?? ''), cell(t.note ?? '')].join(';'))
  return '\ufeff' + ['Datum;Art;Betrag;Kategorie;Konto;Zielkonto;Empfänger;Notiz', ...rows].join('\r\n') + '\r\n'
}
