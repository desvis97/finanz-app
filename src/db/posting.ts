import { dueDates } from '../lib/schedule'
import { today, type ISODate } from '../lib/date'
import { db as defaultDb, type FinanzDB } from './db'
import { CAT } from './categories'
import { loanBalance, splitPayment } from '../lib/loan'
import type { Loan, Transaction } from './types'

/**
 * Holt fällige Dauerbuchungen nach. Mehrfaches Ausführen bucht nie doppelt:
 * Jede Fälligkeit hat eine feste ID, und postedThrough merkt sich den Stand.
 * Gelöschte Buchungen kommen deshalb auch nicht zurück.
 */
export async function postRecurring(until: ISODate = today(), d: FinanzDB = defaultDb): Promise<number> {
  return d.transaction('rw', d.recurring, d.transactions, async () => {
    let count = 0
    for (const r of await d.recurring.toArray()) {
      if (r.postedThrough && r.postedThrough >= until) continue
      if (!r.paused) {
        const end = r.endDate && r.endDate < until ? r.endDate : until
        const rows: Transaction[] = dueDates(r.startDate, r.rhythm, r.postedThrough, end).map((date) => ({
          id: `rec:${r.id}:${date}`, type: r.type, amount: r.amount, date, accountId: r.accountId,
          toAccountId: r.toAccountId, categoryId: r.categoryId, payee: r.name, recurringId: r.id, createdAt: Date.now(),
        }))
        await d.transactions.bulkPut(rows)
        count += rows.length
      }
      // Pausierte Reihen rücken mit vor, damit nach dem Fortsetzen nichts nachgebucht wird.
      await d.recurring.update(r.id, { postedThrough: until })
    }
    return count
  })
}

/** Bucht fällige Kreditraten, aufgeteilt in Zinsen (Ausgabe) und Tilgung (senkt die Restschuld). */
export async function postLoans(until: ISODate = today(), d: FinanzDB = defaultDb): Promise<number> {
  return d.transaction('rw', d.loans, d.transactions, async () => {
    let count = 0
    for (const l of await d.loans.toArray()) {
      if (l.postedThrough && l.postedThrough >= until) continue
      if (l.autoBook && l.accountId) {
        const own = await d.transactions.where('loanId').equals(l.id).toArray()
        for (const date of dueDates(l.nextPayment, 'monthly', l.postedThrough, until)) {
          const balance = loanBalance(l, own, date)
          if (balance <= 0) break
          const rows = loanPayment(l, date, splitPayment(balance, l.interestRate, l.payment), `loan:${l.id}:${date}`)
          await d.transactions.bulkPut(rows)
          own.push(...rows)
          count++
        }
      }
      await d.loans.update(l.id, { postedThrough: until })
    }
    return count
  })
}

/** Buchungen einer Rate. Beide Teile hängen über groupId zusammen. */
export function loanPayment(l: Loan, date: ISODate, p: { interest: number; principal: number }, groupId: string, accountId = l.accountId): Transaction[] {
  const base = { date, accountId, loanId: l.id, groupId, createdAt: Date.now() }
  const rows: Transaction[] = []
  if (p.interest > 0) rows.push({ ...base, id: groupId + ':zins', type: 'expense', amount: p.interest, categoryId: CAT.interest, payee: `Zinsen ${l.name}` })
  if (p.principal > 0) rows.push({ ...base, id: groupId + ':tilgung', type: 'transfer', amount: p.principal, payee: `Tilgung ${l.name}` })
  return rows
}

export const postDue = async () => (await postRecurring()) + (await postLoans())
