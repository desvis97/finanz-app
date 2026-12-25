import Dexie, { type EntityTable, type Table } from 'dexie'
import type * as T from './types'
import { defaultCategories } from './categories'

export const DB_VERSION = 1

export class FinanzDB extends Dexie {
  accounts!: EntityTable<T.Account, 'id'>
  categories!: EntityTable<T.Category, 'id'>
  transactions!: EntityTable<T.Transaction, 'id'>
  recurring!: EntityTable<T.Recurring, 'id'>
  rules!: EntityTable<T.Rule, 'id'>
  profiles!: EntityTable<T.ImportProfile, 'id'>
  imports!: EntityTable<T.ImportRun, 'id'>
  securities!: EntityTable<T.Security, 'id'>
  trades!: EntityTable<T.Trade, 'id'>
  valuations!: EntityTable<T.Valuation, 'id'>
  loans!: EntityTable<T.Loan, 'id'>
  pensions!: EntityTable<T.Pension, 'id'>
  /** Nur für dieses Gerät, nicht im Backup */
  meta!: EntityTable<T.Meta, 'key'>

  constructor(name = 'finanz-app') {
    super(name)
    // Schemaänderungen immer als neue version(n) mit upgrade() ergänzen, nie hier ändern.
    // Danach DB_VERSION erhöhen und in backup.ts ältere Stände umwandeln.
    this.version(1).stores({
      accounts: 'id',
      categories: 'id, parentId',
      transactions: 'id, date, accountId, toAccountId, categoryId, importId, recurringId, groupId, tradeId, loanId, securityId',
      recurring: 'id',
      rules: 'id, categoryId',
      profiles: 'id',
      imports: 'id',
      securities: 'id',
      trades: 'id, securityId',
      valuations: 'id, refId',
      loans: 'id',
      pensions: 'id',
      meta: 'key',
    })
    this.on('populate', (tx) => tx.table('categories').bulkAdd(defaultCategories()))
  }
}

/** Alle Tabellen, die zum Datenbestand gehören (alles außer meta). */
export const DATA_TABLES = [
  'accounts', 'categories', 'transactions', 'recurring', 'rules', 'profiles',
  'imports', 'securities', 'trades', 'valuations', 'loans', 'pensions',
] as const
export type DataTable = (typeof DATA_TABLES)[number]

export const db = new FinanzDB()
export const dataTables = (d: FinanzDB = db): Table[] => DATA_TABLES.map((t) => d.table(t))
export const newId = () => crypto.randomUUID()
