import type { Transaction, TxType } from '../db/types'
import type { ISODate } from './date'

export interface TxFilter {
  text: string
  from: ISODate | ''
  to: ISODate | ''
  accountId: string
  /** Kategorie-ID, '' für alle, 'none' für ohne Kategorie */
  categoryId: string
  type: TxType | ''
}
export const emptyFilter: TxFilter = { text: '', from: '', to: '', accountId: '', categoryId: '', type: '' }

/** `describe` liefert den durchsuchbaren Text einer Buchung, `parentOf` die Oberkategorie. */
export function filterTransactions(txs: Transaction[], f: TxFilter, describe: (t: Transaction) => string, parentOf: (id: string) => string | undefined) {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean)
  return txs.filter((t) => {
    if (f.from && t.date < f.from) return false
    if (f.to && t.date > f.to) return false
    if (f.type && t.type !== f.type) return false
    if (f.accountId && t.accountId !== f.accountId && t.toAccountId !== f.accountId) return false
    if (f.categoryId === 'none') { if (t.type === 'transfer' || t.categoryId) return false }
    else if (f.categoryId && t.categoryId !== f.categoryId && (!t.categoryId || parentOf(t.categoryId) !== f.categoryId)) return false
    if (words.length) {
      const hay = describe(t).toLowerCase()
      if (!words.every((w) => hay.includes(w))) return false
    }
    return true
  })
}
