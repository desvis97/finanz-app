import type { Data } from '../data'
import type { TxType } from '../db/types'
import { addDays, type ISODate } from './date'
import { loanBalance, repaymentPlan } from './loan'
import { dueDates } from './schedule'

export interface Upcoming { key: string; name: string; date: ISODate; type: TxType; amount: number; accountId?: string; toAccountId?: string }

/** Anstehende Dauerbuchungen und Kreditraten der nächsten Tage */
export function upcoming(d: Pick<Data, 'recurring' | 'loans' | 'transactions'>, today: ISODate, days: number): Upcoming[] {
  const until = addDays(today, days)
  const out: Upcoming[] = []
  for (const r of d.recurring) {
    if (r.paused) continue
    for (const date of dueDates(r.startDate, r.rhythm, today, r.endDate && r.endDate < until ? r.endDate : until))
      out.push({ key: r.id + date, name: r.name, date, type: r.type, amount: r.amount, accountId: r.accountId, toAccountId: r.toAccountId })
  }
  for (const l of d.loans) {
    if (!l.autoBook) continue
    const dates = dueDates(l.nextPayment, 'monthly', today, until)
    const plan = repaymentPlan(loanBalance(l, d.transactions, today), l.interestRate, l.payment, today) ?? []
    dates.slice(0, plan.length).forEach((date, i) => out.push({ key: l.id + date, name: `Rate ${l.name}`, date, type: 'expense', amount: plan[i].total, accountId: l.accountId }))
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}
