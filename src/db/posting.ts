import { dueDates } from '../lib/schedule'
import { today, type ISODate } from '../lib/date'
import { db as defaultDb, type FinanzDB } from './db'
import type { Transaction } from './types'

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
