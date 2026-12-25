import type { Recurring, Rhythm } from '../db/types'
import { addDays, addMonths, diffDays, parts, type ISODate } from './date'

export const rhythmLabel: Record<Rhythm, string> = { weekly: 'Wöchentlich', monthly: 'Monatlich', quarterly: 'Vierteljährlich', yearly: 'Jährlich' }
const MONTHS: Record<Exclude<Rhythm, 'weekly'>, number> = { monthly: 1, quarterly: 3, yearly: 12 }

/** n-te Fälligkeit, immer vom Startdatum aus gerechnet: 31.01. → 28.02. → 31.03. */
export const occurrence = (start: ISODate, rhythm: Rhythm, n: number): ISODate =>
  rhythm === 'weekly' ? addDays(start, 7 * n) : addMonths(start, MONTHS[rhythm] * n)

/** Alle Fälligkeiten nach `after` bis einschließlich `until` */
export function dueDates(start: ISODate, rhythm: Rhythm, after: ISODate | undefined, until: ISODate): ISODate[] {
  const out: ISODate[] = []
  // Nahe an den gesuchten Zeitraum springen, statt jahrelange Reihen durchzugehen
  let n = 0
  if (after && after > start) {
    const [y1, m1] = parts(start)
    const [y2, m2] = parts(after)
    n = rhythm === 'weekly' ? Math.floor(diffDays(start, after) / 7) : Math.floor(((y2 - y1) * 12 + m2 - m1) / MONTHS[rhythm])
    n = Math.max(0, n - 1)
  }
  for (; ; n++) {
    const d = occurrence(start, rhythm, n)
    if (d > until) return out
    if (!after || d > after) out.push(d)
  }
}

/** Nächste Fälligkeit nach `after`, begrenzt durch das Enddatum */
export function nextDue(r: Pick<Recurring, 'startDate' | 'rhythm' | 'endDate'>, after: ISODate): ISODate | null {
  const horizon = addDays(after > r.startDate ? after : r.startDate, 370)
  const d = dueDates(r.startDate, r.rhythm, after, horizon)[0]
  return d && (!r.endDate || d <= r.endDate) ? d : null
}

/** Betrag umgerechnet auf ein Jahr */
export const perYear = (amount: number, rhythm: Rhythm) => amount * { weekly: 52, monthly: 12, quarterly: 4, yearly: 1 }[rhythm]
export const perMonth = (amount: number, rhythm: Rhythm) => Math.round(perYear(amount, rhythm) / 12)
