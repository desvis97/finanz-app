import type { Data } from '../data'
import { balanceAt } from './balance'
import { monthEnd, monthOf, shiftMonth, type ISODate } from './date'
import { loanBalance } from './loan'
import { roundCents } from './money'
import { holdings, priceAt } from './portfolio'
import Decimal from 'decimal.js'

export type NetWorthData = Pick<Data, 'accounts' | 'transactions' | 'securities' | 'trades' | 'valuations' | 'loans' | 'pensions'>
export interface NetWorth { accounts: number; cash: number; securities: number; crypto: number; pensions: number; assets: number; debts: number; total: number }

export const pensionValue = (id: string, d: Pick<NetWorthData, 'valuations'>, date: ISODate) => {
  const v = priceAt(id, [], d.valuations, date)
  return v ? { cents: roundCents(new Decimal(v.price).times(100)), date: v.date } : null
}

/** Konten + Bargeld + Wertpapiere + Krypto + Vorsorge − Restschulden */
export function netWorthAt(d: NetWorthData, date: ISODate): NetWorth {
  const sum = (n: number[]) => n.reduce((a, b) => a + b, 0)
  const cash = sum(d.accounts.filter((a) => a.type === 'bargeld').map((a) => balanceAt(a, d.transactions, date)))
  const accounts = sum(d.accounts.filter((a) => a.type !== 'bargeld').map((a) => balanceAt(a, d.transactions, date)))
  const h = holdings(d.securities, d.trades, d.valuations, date)
  const crypto = sum(h.filter((x) => x.security.type === 'krypto').map((x) => x.value))
  const securities = sum(h.filter((x) => x.security.type !== 'krypto').map((x) => x.value))
  const pensions = sum(d.pensions.map((p) => pensionValue(p.id, d, date)?.cents ?? 0))
  const debts = sum(d.loans.map((l) => loanBalance(l, d.transactions, date)))
  const assets = accounts + cash + securities + crypto + pensions
  return { accounts, cash, securities, crypto, pensions, assets, debts, total: assets - debts }
}

/** Monatsendstände bis heute, frühestens ab dem ersten erfassten Datum */
export function netWorthHistory(d: NetWorthData, today: ISODate, months: number): ({ date: ISODate; month: string } & NetWorth)[] {
  const dates = [...d.accounts.map((a) => a.openingDate), ...d.transactions.map((t) => t.date), ...d.trades.map((t) => t.date), ...d.valuations.map((v) => v.date), ...d.loans.map((l) => l.openingDate)]
  const first = dates.reduce((a, b) => (b < a ? b : a), today)
  const out = []
  for (let i = months - 1; i >= 0; i--) {
    const month = shiftMonth(monthOf(today), -i)
    if (monthEnd(month) < first) continue
    const date = i === 0 ? today : monthEnd(month)
    out.push({ date, month, ...netWorthAt(d, date) })
  }
  return out
}
