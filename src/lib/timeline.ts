import type { Asset, Snapshot } from '../db/types'
import { assetRows, netWorth, type AssetClass } from './assets'
import { formatDate, formatMonth, formatMonthShort, monthEnd, monthOf, shiftMonth, type ISODate } from './date'

export type Step = 'date' | 'month' | 'year'
/** Mehr Balken lassen sich am Handy nicht mehr unterscheiden. */
export const MAX_BARS = 24
/** Vermögen an einem Tag. Kredite sind negativ, damit sie unter der Nulllinie stehen. */
export type TimelineRow = Record<AssetClass, number> & { id: string; label: string; short: string; total: number }

/** Zeitpunkte für die Balken, der älteste zuerst; es zählt je Posten der letzte Stand bis dahin. */
export function timeline(d: { assets: Asset[]; snapshots: Snapshot[] }, today: ISODate, step: Step): TimelineRow[] {
  const known = new Set(d.assets.map((a) => a.id))
  const dates = [...new Set(d.snapshots.filter((s) => s.date <= today && known.has(s.assetId)).map((s) => s.date))].sort()
  if (!dates.length) return []
  const at = (date: ISODate, id: string, label: string, short: string): TimelineRow => {
    const n = netWorth(assetRows(d, date))
    return { ...n.by, debts: -n.debts, id, label, short, total: n.total }
  }
  const upToToday = (date: ISODate) => (date < today ? date : today)
  if (step === 'date') return dates.slice(-MAX_BARS).map((x) => at(x, x, formatDate(x), x.slice(8) + '.' + x.slice(5, 7) + '.' + x.slice(2, 4)))
  if (step === 'year') {
    const first = Number(dates[0].slice(0, 4)), last = Number(today.slice(0, 4))
    return Array.from({ length: last - first + 1 }, (_, i) => String(first + i)).slice(-MAX_BARS).map((y) => at(upToToday(`${y}-12-31`), y, y, y))
  }
  const months: string[] = []
  for (let m = monthOf(today); m >= monthOf(dates[0]) && months.length < MAX_BARS; m = shiftMonth(m, -1)) months.unshift(m)
  return months.map((m) => at(upToToday(monthEnd(m)), m, formatMonth(m), formatMonthShort(m)))
}
