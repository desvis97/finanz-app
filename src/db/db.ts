import Dexie, { type EntityTable, type Table } from 'dexie'
import type * as T from './types'
import { defaultCategories } from './categories'
import { migrate, OLD_TABLES, type OldTables } from './migrate'

/** Stand des Datenmodells in Backups (unabhängig von der Dexie-Version) */
export const DB_VERSION = 3

export class FinanzDB extends Dexie {
  items!: EntityTable<T.PlanItem, 'id'>
  categories!: EntityTable<T.Category, 'id'>
  assets!: EntityTable<T.Asset, 'id'>
  snapshots!: EntityTable<T.Snapshot, 'id'>
  exemptions!: EntityTable<T.Exemption, 'id'>
  goals!: EntityTable<T.Goal, 'id'>
  settings!: EntityTable<T.Setting, 'id'>
  /** Nur für dieses Gerät, nicht im Backup */
  meta!: EntityTable<T.Meta, 'key'>

  constructor(name = 'finanz-app') {
    super(name)
    // Schemaänderungen immer als neue version(n) mit upgrade() ergänzen, nie hier ändern.
    // Danach DB_VERSION erhöhen und in backup.ts ältere Stände umwandeln.
    this.version(1).stores({
      accounts: 'id', categories: 'id, parentId',
      transactions: 'id, date, accountId, toAccountId, categoryId, importId, recurringId, groupId, tradeId, loanId, securityId',
      recurring: 'id', rules: 'id, categoryId', profiles: 'id', imports: 'id', securities: 'id', trades: 'id, securityId',
      valuations: 'id, refId', loans: 'id', pensions: 'id', meta: 'key',
    })
    this.version(2).stores({ items: 'id', assets: 'id', snapshots: 'id, assetId', exemptions: 'id', settings: 'id' }).upgrade(async (tx) => {
      const old = Object.fromEntries(await Promise.all(OLD_TABLES.map(async (t) => [t, await tx.table(t).toArray()]))) as unknown as OldTables
      const next = migrate(old)
      await tx.table('categories').clear()
      for (const t of V2_TABLES) await tx.table(t).bulkAdd(next[t])
    })
    this.version(3).stores({
      categories: 'id',
      ...Object.fromEntries(OLD_TABLES.filter((t) => t !== 'categories').map((t) => [t, null])),
    })
    this.version(4).stores({ goals: 'id' })
    this.on('populate', (tx) => tx.table('categories').bulkAdd(defaultCategories()))
  }
}

/** Tabellen in Backups mit Stand 2, vor den Sparzielen */
export const V2_TABLES = ['items', 'categories', 'assets', 'snapshots', 'exemptions', 'settings'] as const
/** Alle Tabellen, die zum Datenbestand gehören (alles außer meta). */
export const DATA_TABLES = [...V2_TABLES, 'goals'] as const
export type DataTable = (typeof DATA_TABLES)[number]

export const db = new FinanzDB()
export const dataTables = (d: FinanzDB = db): Table[] => DATA_TABLES.map((t) => d.table(t))
export const newId = () => crypto.randomUUID()
