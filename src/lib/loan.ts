import Decimal from 'decimal.js'
import type { Loan, Transaction } from '../db/types'
import { addMonths, type ISODate } from './date'
import { roundCents } from './money'

/** Restschuld am Ende von `date`. Vor dem Stichtag des Kredits ist sie 0. */
export function loanBalance(loan: Loan, txs: Transaction[], date: ISODate): number {
  if (date < loan.openingDate) return 0
  let b = loan.openingBalance
  for (const t of txs) if (t.loanId === loan.id && t.type === 'transfer' && t.date >= loan.openingDate && t.date <= date) b -= t.amount
  return Math.max(0, b)
}

/** Zinsen eines Monats (ein Zwölftel des Jahreszinses) */
export const monthlyInterest = (balance: number, rate: string) => roundCents(new Decimal(balance).times(rate).div(1200))

/** Teilt eine Rate in Zinsen und Tilgung. Die letzte Rate ist entsprechend kleiner. */
export function splitPayment(balance: number, rate: string, payment: number) {
  const interest = monthlyInterest(balance, rate)
  const total = Math.min(payment, balance + interest)
  return { total, interest: Math.min(interest, total), principal: Math.max(0, total - interest) }
}

export interface PlanRow { date: ISODate; total: number; interest: number; principal: number; balance: number }
/** Tilgungsplan ab `first`; null, wenn die Rate die Zinsen nicht übersteigt. */
export function repaymentPlan(balance: number, rate: string, payment: number, first: ISODate): PlanRow[] | null {
  const rows: PlanRow[] = []
  for (let n = 0; balance > 0; n++) {
    const p = splitPayment(balance, rate, payment)
    if (p.principal <= 0 || n >= 1200) return null
    balance -= p.principal
    rows.push({ date: addMonths(first, n), ...p, balance })
  }
  return rows
}
