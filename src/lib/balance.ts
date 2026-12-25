import type { Account, Transaction } from '../db/types'
import type { ISODate } from './date'

/** Wirkung einer Buchung auf ein Konto in Cent */
export function effectOn(t: Transaction, accountId: string): number {
  if (t.type === 'income') return t.accountId === accountId ? t.amount : 0
  if (t.type === 'expense') return t.accountId === accountId ? -t.amount : 0
  return (t.toAccountId === accountId ? t.amount : 0) - (t.accountId === accountId ? t.amount : 0)
}

/**
 * Kontostand am Ende von `date`.
 * Der Anfangssaldo gilt zu Beginn seines Stichtags. Ältere Buchungen (z. B. aus
 * einem Import) ändern den heutigen Stand deshalb nicht, sondern nur die Vergangenheit.
 */
export function balanceAt(account: Account, txs: Transaction[], date: ISODate): number {
  let sum = account.openingBalance
  const from = account.openingDate
  for (const t of txs) {
    if (t.date >= from && t.date <= date) sum += effectOn(t, account.id)
    else if (t.date < from && t.date > date) sum -= effectOn(t, account.id)
  }
  return sum
}

export function sumFlows(txs: Transaction[], from: ISODate, to: ISODate) {
  let income = 0
  let expense = 0
  for (const t of txs) {
    if (t.date < from || t.date > to) continue
    if (t.type === 'income') income += t.amount
    else if (t.type === 'expense') expense += t.amount
  }
  return { income, expense, surplus: income - expense, savingsRate: income > 0 ? (income - expense) / income : null }
}
