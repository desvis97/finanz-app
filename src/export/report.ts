import type { Data } from '../data'
import { accountName, categoryLabel } from '../data'
import { balanceAt } from '../lib/balance'
import { formatDate, type ISODate } from '../lib/date'
import { loanBalance } from '../lib/loan'
import { decimalToInput, formatDecimal, formatEuro } from '../lib/money'
import { netWorthAt, pensionValue } from '../lib/networth'
import { holdings } from '../lib/portfolio'
import { byCategory, type CategorySum } from '../lib/reports'

export interface ExportOptions {
  from: ISODate
  to: ISODate
  accountId: string
  income: boolean
  expense: boolean
  transfer: boolean
  assets: boolean
}
export interface ReportRow { date: ISODate; type: string; /** Ausgaben negativ */ amount: number; category: string; account: string; payee: string; note: string }
export interface AssetGroup { title: string; rows: { name: string; detail: string; amount: number }[]; total: number }
/** Inhalt eines Exports, unabhängig vom Dateiformat */
export interface Report {
  createdAt: Date
  from: ISODate
  to: ISODate
  account: string
  /** null, wenn keine Buchungen gewünscht sind */
  rows: ReportRow[] | null
  /** Einträge null, wenn diese Art nicht exportiert wird */
  income: number | null
  expense: number | null
  categories: { title: string; list: CategorySum[] }[]
  assets: { date: ISODate; groups: AssetGroup[]; total: number } | null
}

const accountTypes = { giro: 'Girokonto', tagesgeld: 'Tagesgeld', festgeld: 'Festgeld', bargeld: 'Bargeld' }
const securityTypes = { etf: 'ETF', aktie: 'Aktie', fonds: 'Fonds', krypto: 'Krypto', sonstige: 'Sonstiges' }

export function selectTransactions(d: Pick<Data, 'transactions'>, o: ExportOptions) {
  return d.transactions.filter((t) => o[t.type] && t.date >= o.from && t.date <= o.to && (!o.accountId || t.accountId === o.accountId || t.toAccountId === o.accountId))
}

export function buildReport(d: Data, o: ExportOptions, today: ISODate, createdAt = new Date()): Report {
  const txs = selectTransactions(d, o)
  const sum = (type: string) => txs.reduce((s, t) => (t.type === type ? s + t.amount : s), 0)
  const counterpart = (id?: string, loan?: string, sec?: string) =>
    id ? accountName(d, id) : d.loans.find((l) => l.id === loan)?.name ?? d.securities.find((s) => s.id === sec)?.name ?? '–'
  const rows = txs.map((t): ReportRow => ({
    date: t.date,
    type: { income: 'Einnahme', expense: 'Ausgabe', transfer: 'Umbuchung' }[t.type],
    amount: t.type === 'expense' ? -t.amount : t.amount,
    category: t.type === 'transfer' ? '' : categoryLabel(d, t.categoryId),
    account: t.type === 'transfer' ? `${counterpart(t.accountId, t.loanId, t.securityId)} an ${counterpart(t.toAccountId, t.loanId, t.securityId)}` : accountName(d, t.accountId),
    payee: t.payee ?? '',
    note: t.note ?? '',
  }))
  const categories = (['expense', 'income'] as const).filter((k) => o[k])
    .map((k) => ({ title: k === 'expense' ? 'Ausgaben nach Kategorie' : 'Einnahmen nach Kategorie', list: byCategory(txs, d.categoryById, k, o.from, o.to) }))
    .filter((c) => c.list.length)
  return {
    createdAt, from: o.from, to: o.to, account: o.accountId ? accountName(d, o.accountId) : 'Alle Konten',
    rows: o.income || o.expense || o.transfer ? rows : null,
    income: o.income ? sum('income') : null, expense: o.expense ? sum('expense') : null,
    categories, assets: o.assets ? assetsAt(d, o.to < today ? o.to : today) : null,
  }
}

function assetsAt(d: Data, date: ISODate): NonNullable<Report['assets']> {
  const groups: AssetGroup[] = [
    { title: 'Konten und Bargeld', rows: d.accounts.map((a) => ({ name: a.name, detail: accountTypes[a.type] + (a.interestRate ? `, ${decimalToInput(a.interestRate)} % p. a.` : ''), amount: balanceAt(a, d.transactions, date), hide: a.archived })) .filter((r) => r.amount || !r.hide).map(({ name, detail, amount }) => ({ name, detail, amount })) },
    { title: 'Wertpapiere und Krypto', rows: holdings(d.securities, d.trades, d.valuations, date).filter((h) => h.quantity.gt(0)).map((h) => ({
      name: h.security.name, amount: h.value,
      detail: `${securityTypes[h.security.type]}, ${formatDecimal(h.quantity)} Stück${h.price ? `, Kurs vom ${formatDate(h.price.date)}` : ''}, ${h.gain < 0 ? 'Verlust' : 'Gewinn'} ${formatEuro(Math.abs(h.gain))}`,
    })) },
    { title: 'Vorsorge', rows: d.pensions.flatMap((p) => { const v = pensionValue(p.id, d, date); return v ? [{ name: p.name, detail: `Stand vom ${formatDate(v.date)}`, amount: v.cents }] : [] }) },
    { title: 'Kredite', rows: d.loans.map((l) => ({ name: l.name, detail: `Restschuld, ${decimalToInput(l.interestRate)} % p. a., Rate ${formatEuro(l.payment)}`, amount: -loanBalance(l, d.transactions, date) })).filter((r) => r.amount) },
  ].map((g) => ({ ...g, total: g.rows.reduce((s, r) => s + r.amount, 0) })).filter((g) => g.rows.length)
  return { date, groups, total: netWorthAt(d, date).total }
}

export const reportFacts = (r: Report) => {
  const time = r.createdAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return {
    exported: `${r.createdAt.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}, ${time} Uhr`,
    period: `${formatDate(r.from)} bis ${formatDate(r.to)}`,
    surplus: r.income !== null && r.expense !== null ? r.income - r.expense : null,
  }
}
export const TITLE = 'Finanzübersicht'
