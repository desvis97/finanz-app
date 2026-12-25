import type { Table } from 'dexie'
import { position } from '../lib/portfolio'
import { valueCents } from '../lib/money'
import { CAT } from './categories'
import { db as defaultDb, newId, type FinanzDB } from './db'
import type { Security, Trade, Transaction, Valuation } from './types'

/** Kontobuchungen eines Geschäfts: Umschichtung plus Gebühren und Steuern als Ausgaben */
export function tradeTransactions(t: Trade, name: string): Transaction[] {
  if (!t.accountId) return []
  const base = { date: t.date, tradeId: t.id, securityId: t.securityId, groupId: 'trade:' + t.id, createdAt: Date.now() }
  const id = (s: string) => `trade:${t.id}:${s}`
  const amount = valueCents(t.quantity, t.price)
  const rows: Transaction[] = []
  if (amount > 0) rows.push({ ...base, id: id('wert'), type: 'transfer', amount, payee: `${t.type === 'buy' ? 'Kauf' : 'Verkauf'} ${name}`, ...(t.type === 'buy' ? { accountId: t.accountId } : { toAccountId: t.accountId }) })
  if (t.fees > 0) rows.push({ ...base, id: id('gebuehr'), type: 'expense', amount: t.fees, accountId: t.accountId, categoryId: CAT.fees, payee: `Gebühren ${name}` })
  if (t.taxes > 0) rows.push({ ...base, id: id('steuer'), type: 'expense', amount: t.taxes, accountId: t.accountId, categoryId: CAT.taxes, payee: `Steuern ${name}` })
  return rows
}

export async function saveTrade(t: Trade, d: FinanzDB = defaultDb) {
  await d.transaction('rw', d.trades, d.transactions, d.securities, async () => {
    const sec = await d.securities.get(t.securityId)
    if (!sec) throw new Error('Das Wertpapier gibt es nicht mehr.')
    const others = (await d.trades.where('securityId').equals(t.securityId).toArray()).filter((x) => x.id !== t.id)
    position([...others, t]) // wirft bei Überverkauf
    await d.trades.put(t)
    await d.transactions.where('tradeId').equals(t.id).delete()
    await d.transactions.bulkAdd(tradeTransactions(t, sec.name))
  })
}

export async function deleteTrade(t: Trade, d: FinanzDB = defaultDb): Promise<() => Promise<void>> {
  await d.transaction('rw', d.trades, d.transactions, async () => {
    const rest = (await d.trades.where('securityId').equals(t.securityId).toArray()).filter((x) => x.id !== t.id)
    try { position(rest) } catch { throw new Error('Dieser Kauf wird für einen späteren Verkauf gebraucht. Lösche zuerst den Verkauf.') }
    await d.trades.delete(t.id)
    await d.transactions.where('tradeId').equals(t.id).delete()
  })
  return () => saveTrade(t, d)
}

export async function saveDividend(sec: Security, x: { date: string; gross: number; taxes: number; accountId: string }, d: FinanzDB = defaultDb) {
  const groupId = 'div:' + newId()
  const base = { date: x.date, accountId: x.accountId, securityId: sec.id, groupId, createdAt: Date.now() }
  const rows: Transaction[] = [{ ...base, id: newId(), type: 'income', amount: x.gross, categoryId: CAT.dividend, payee: `Ausschüttung ${sec.name}` }]
  if (x.taxes > 0) rows.push({ ...base, id: newId(), type: 'expense', amount: x.taxes, categoryId: CAT.taxes, payee: `Steuern ${sec.name}` })
  await d.transactions.bulkAdd(rows)
}

/** Ein Wert je Tag; ein neuer Eintrag am selben Tag ersetzt den alten. */
export const valuation = (refId: string, date: string, value: string): Valuation => ({ id: `${refId}:${date}`, refId, date, value })

/** Löscht Wertpapier, Kredit oder Vertrag samt allem, was daran hängt, und liefert ein Rückgängig. */
export async function deleteAsset(kind: 'securities' | 'loans' | 'pensions', id: string, d: FinanzDB = defaultDb): Promise<() => Promise<void>> {
  const tables = [d.table(kind), d.trades, d.valuations, d.transactions] as Table[]
  return d.transaction('rw', tables, async () => {
    const saved: [Table, { id: string }[]][] = [
      [d.table(kind), [await d.table(kind).get(id)]],
      [d.trades as Table, await d.trades.where('securityId').equals(id).toArray()],
      [d.valuations as Table, await d.valuations.where('refId').equals(id).toArray()],
      [d.transactions as Table, await d.transactions.where(kind === 'loans' ? 'loanId' : 'securityId').equals(id).toArray()],
    ]
    for (const [t, rows] of saved) await t.bulkDelete(rows.map((r) => r.id))
    return () => d.transaction('rw', tables, async () => { for (const [t, rows] of saved) await t.bulkPut(rows) })
  })
}
