import Decimal from 'decimal.js'
import { today, type ISODate } from '../lib/date'
import { roundCents } from '../lib/money'
import { SAVING } from './categories'
import type { Asset, AssetType, Category, PlanItem, Rhythm, Snapshot } from './types'

/* Umwandlung des ersten Datenmodells (Einzelbuchungen) in das heutige (Plan und Stände). */
export const OLD_TABLES = ['accounts', 'categories', 'transactions', 'recurring', 'rules', 'profiles', 'imports', 'securities', 'trades', 'valuations', 'loans', 'pensions'] as const

interface OldTx { type: string; amount: number; date: ISODate; accountId?: string; toAccountId?: string; loanId?: string }
export interface OldTables {
  accounts: { id: string; name: string; type: AssetType; openingBalance: number; openingDate: ISODate; archived: boolean; interestRate?: string; maturityDate?: ISODate }[]
  categories: { id: string; name: string; kind: string; parentId?: string; sort: number }[]
  transactions: OldTx[]
  recurring: { id: string; name: string; type: string; amount: number; categoryId?: string; rhythm: Rhythm; endDate?: ISODate; paused: boolean }[]
  securities: { id: string; name: string; type: AssetType }[]
  trades: { securityId: string; type: string; date: ISODate; quantity: string; price: string }[]
  valuations: { refId: string; date: ISODate; value: string }[]
  loans: { id: string; name: string; openingBalance: number; openingDate: ISODate; payment: number; interestRate?: string }[]
  pensions: { id: string; name: string; provider?: string }[]
}
export interface Migrated { categories: Category[]; items: PlanItem[]; assets: Asset[]; snapshots: Snapshot[]; exemptions: never[]; settings: never[] }

export function migrate(o: OldTables, now = today()): Migrated {
  const assets: Asset[] = []
  const snapshots: Snapshot[] = []
  const snap = (assetId: string, date: ISODate, value: number) => snapshots.push({ id: `${assetId}:${date}`, assetId, date, value })

  for (const a of o.accounts) {
    let v = a.openingBalance
    for (const t of o.transactions) {
      if (t.date < a.openingDate || t.date > now) continue
      if (t.type === 'income' ? t.accountId === a.id : t.toAccountId === a.id) v += t.amount
      if (t.type !== 'income' && t.accountId === a.id) v -= t.amount
    }
    if (a.archived && v === 0) continue
    assets.push({ id: a.id, name: a.name, type: a.type, ...(a.interestRate && a.type !== 'bargeld' && { rate: a.interestRate }), ...(a.maturityDate && a.type === 'festgeld' && { until: a.maturityDate }) })
    snap(a.id, now, v)
  }
  for (const s of o.securities) {
    const trades = o.trades.filter((t) => t.securityId === s.id && t.date <= now)
    const quantity = trades.reduce((q, t) => (t.type === 'buy' ? q.plus(t.quantity) : q.minus(t.quantity)), new Decimal(0))
    const prices = [...trades.map((t) => ({ date: t.date, value: t.price })), ...o.valuations.filter((v) => v.refId === s.id && v.date <= now)].sort((a, b) => (a.date < b.date ? -1 : 1))
    const last = prices.at(-1)
    assets.push({ id: s.id, name: s.name, type: s.type })
    if (last) snap(s.id, last.date, roundCents(quantity.times(last.value).times(100)))
  }
  for (const p of o.pensions) {
    assets.push({ id: p.id, name: p.name, type: 'vorsorge', institution: p.provider || undefined })
    for (const v of o.valuations) if (v.refId === p.id) snap(p.id, v.date, roundCents(new Decimal(v.value).times(100)))
  }
  const items: PlanItem[] = []
  for (const l of o.loans) {
    const paid = o.transactions.filter((t) => t.loanId === l.id && t.type === 'transfer' && t.date >= l.openingDate && t.date <= now).reduce((s, t) => s + t.amount, 0)
    const rest = Math.max(0, l.openingBalance - paid)
    assets.push({ id: l.id, name: l.name, type: 'kredit', ...(l.interestRate && { rate: l.interestRate }) })
    snap(l.id, now, rest)
    if (rest > 0 && l.payment > 0) items.push({ id: `${l.id}-rate`, name: `Rate ${l.name}`, kind: 'fixed', amount: l.payment, rhythm: 'monthly', categoryId: 'cat-finanzen' })
  }

  const old = new Map(o.categories.map((c) => [c.id, c]))
  const categories: Category[] = o.categories.filter((c) => c.kind === 'expense' && !c.parentId).map(({ id, name, sort }) => ({ id, name, sort }))
  if (!categories.some((c) => c.id === SAVING[0])) categories.push({ id: SAVING[0], name: SAVING[1], sort: categories.length })
  // Umbuchungen zwischen eigenen Konten sind weder Einnahme noch Ausgabe und gehören nicht in den Plan.
  for (const r of o.recurring) {
    if (r.type === 'transfer' || r.paused || (r.endDate && r.endDate < now)) continue
    const c = r.categoryId ? old.get(r.categoryId) : undefined
    items.push({ id: r.id, name: r.name, kind: r.type === 'income' ? 'income' : 'fixed', amount: r.amount, rhythm: r.rhythm, ...(r.type === 'expense' && c && { categoryId: c.parentId ?? c.id }) })
  }
  for (const i of items) if (i.categoryId && !categories.some((c) => c.id === i.categoryId)) delete i.categoryId
  return { categories, items, assets, snapshots, exemptions: [], settings: [] }
}
