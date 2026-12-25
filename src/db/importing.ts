import { rowKey, type CsvRow } from '../lib/csv'
import { matchRule } from '../lib/rules'
import { db as defaultDb, newId, type FinanzDB } from './db'
import type { ImportRun, Transaction } from './types'

/** Ziel einer Zeile: Kategorie, Gegenkonto einer Umbuchung oder nichts von beidem */
export type Target = { categoryId?: string; transferAccountId?: string }
export interface ImportItem { row: CsvRow; target: Target }

export async function runImport(accountId: string, fileName: string, items: ImportItem[], d: FinanzDB = defaultDb): Promise<ImportRun> {
  const run: ImportRun = { id: newId(), accountId, fileName, count: items.length, createdAt: Date.now() }
  const txs = items.map(({ row, target }, i): Transaction => {
    const out = row.amount < 0
    const other = target.transferAccountId
    return {
      id: newId(), date: row.date, amount: Math.abs(row.amount), payee: row.payee || undefined, note: row.purpose || undefined,
      importId: run.id, importKey: rowKey(row), createdAt: run.createdAt - i,
      ...(other
        ? { type: 'transfer', accountId: out ? accountId : other, toAccountId: out ? other : accountId }
        : { type: out ? 'expense' : 'income', accountId, categoryId: target.categoryId }),
    }
  })
  await d.transaction('rw', d.transactions, d.imports, async () => {
    await d.imports.add(run)
    await d.transactions.bulkAdd(txs)
  })
  return run
}

/** Entfernt alle Buchungen eines Imports; die Rückgabe stellt sie wieder her. */
export async function undoImport(run: ImportRun, d: FinanzDB = defaultDb): Promise<() => Promise<void>> {
  return d.transaction('rw', d.transactions, d.imports, async () => {
    const txs = await d.transactions.where('importId').equals(run.id).toArray()
    await d.transactions.bulkDelete(txs.map((t) => t.id))
    await d.imports.delete(run.id)
    return () => d.transaction('rw', d.transactions, d.imports, async () => {
      await d.imports.put(run)
      await d.transactions.bulkPut(txs)
    })
  })
}

/** Wendet alle Regeln auf Buchungen ohne Kategorie an. */
export async function applyRules(d: FinanzDB = defaultDb): Promise<number> {
  return d.transaction('rw', d.transactions, d.rules, d.categories, async () => {
    const rules = await d.rules.toArray()
    const cats = new Map((await d.categories.toArray()).map((c) => [c.id, c]))
    const changed: Transaction[] = []
    await d.transactions.each((t) => {
      if (t.type === 'transfer' || t.categoryId) return
      const categoryId = matchRule(`${t.payee ?? ''} ${t.note ?? ''}`, t.type, rules, cats)
      if (categoryId) changed.push({ ...t, categoryId })
    })
    await d.transactions.bulkPut(changed)
    return changed.length
  })
}
