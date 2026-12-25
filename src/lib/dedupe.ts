import type { ImportRun, Transaction } from '../db/types'
import { effectOn } from './balance'
import { rowKey, type CsvRow } from './csv'
import { diffDays, type ISODate } from './date'

export interface Duplicate { kind: 'exact' | 'likely'; label: string; date: ISODate }
/** Banken buchen später als geplant (Wochenende, Feiertage). */
export const TOLERANCE_DAYS = 4

/**
 * Sucht zu jeder Importzeile eine bereits vorhandene Buchung.
 * Jede vorhandene Buchung deckt höchstens eine Zeile ab: Von zwei gleichen
 * Käufen am selben Tag gilt also nur so viele als Dublette, wie schon erfasst sind.
 */
export function findDuplicates(rows: CsvRow[], txs: Transaction[], accountId: string, imports: ImportRun[], label: (t: Transaction) => string): (Duplicate | null)[] {
  const result: (Duplicate | null)[] = rows.map(() => null)
  const importAccount = new Map(imports.map((i) => [i.id, i.accountId]))

  // 1. Dieselbe Bankzeile wurde für dieses Konto schon importiert.
  const known = new Map<string, Transaction[]>()
  const loose = new Map<string, { date: ISODate; effect: number; label: string }>()
  for (const t of txs) {
    if (t.importKey && importAccount.get(t.importId ?? '') === accountId) {
      const list = known.get(t.importKey)
      if (list) list.push(t)
      else known.set(t.importKey, [t])
      continue
    }
    // 2. Von Hand, automatisch oder über ein anderes Konto erfasst.
    // Zusammengehörige Teile (Zins + Tilgung) stehen bei der Bank als eine Summe.
    const effect = effectOn(t, accountId)
    if (!effect) continue
    const id = t.groupId ?? t.id
    const unit = loose.get(id)
    if (unit) unit.effect += effect
    else loose.set(id, { date: t.date, effect, label: label(t) })
  }
  rows.forEach((r, i) => {
    const t = known.get(rowKey(r))?.pop()
    if (t) result[i] = { kind: 'exact', label: label(t), date: t.date }
  })

  const byAmount = new Map<number, { date: ISODate; label: string; used: boolean }[]>()
  for (const u of loose.values()) {
    const e = { ...u, used: false }
    const list = byAmount.get(u.effect)
    if (list) list.push(e)
    else byAmount.set(u.effect, [e])
  }
  const pairs = rows.flatMap((r, i) => result[i] ? [] : (byAmount.get(r.amount) ?? [])
    .map((u) => ({ i, u, dist: Math.abs(diffDays(r.date, u.date)) })).filter((p) => p.dist <= TOLERANCE_DAYS))
  for (const { i, u } of pairs.sort((a, b) => a.dist - b.dist)) {
    if (result[i] || u.used) continue
    u.used = true
    result[i] = { kind: 'likely', label: u.label, date: u.date }
  }
  return result
}
