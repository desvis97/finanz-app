import { db, newId } from './db'
import type { Transaction } from './types'

export type NewTransaction = Omit<Transaction, 'id' | 'createdAt'>

export async function saveTransaction(data: NewTransaction, existing?: Transaction): Promise<Transaction> {
  const t: Transaction = { ...data, id: existing?.id ?? newId(), createdAt: existing?.createdAt ?? Date.now() }
  await db.transactions.put(t)
  return t
}

/**
 * Löscht eine Buchung samt zusammengehöriger Buchungen (Kreditrate).
 * Gibt eine Funktion zurück, die alles wiederherstellt.
 */
export async function deleteTransaction(t: Transaction): Promise<() => Promise<unknown>> {
  return db.transaction('rw', db.transactions, async () => {
    const all = t.groupId ? await db.transactions.where('groupId').equals(t.groupId).toArray() : [t]
    await db.transactions.bulkDelete(all.map((x) => x.id))
    return () => db.transactions.bulkPut(all)
  })
}

export async function accountInUse(id: string): Promise<boolean> {
  const tx = await db.transactions.where('accountId').equals(id).or('toAccountId').equals(id).count()
  if (tx) return true
  const uses = (x: { accountId?: string; toAccountId?: string }) => x.accountId === id || x.toAccountId === id
  return (await db.recurring.filter(uses).count()) + (await db.trades.filter(uses).count()) + (await db.loans.filter(uses).count()) > 0
}

/** Löscht eine Kategorie mit Unterkategorien; betroffene Buchungen werden „Ohne Kategorie“. */
export async function deleteCategory(id: string) {
  await db.transaction('rw', db.categories, db.transactions, db.rules, db.recurring, async () => {
    const ids = [id, ...(await db.categories.where('parentId').equals(id).primaryKeys())]
    await db.transactions.where('categoryId').anyOf(ids).modify((t) => { delete t.categoryId })
    await db.rules.where('categoryId').anyOf(ids).delete()
    await db.recurring.filter((r) => !!r.categoryId && ids.includes(r.categoryId)).modify((r) => { delete r.categoryId })
    await db.categories.bulkDelete(ids)
  })
}
