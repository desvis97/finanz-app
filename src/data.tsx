import { createContext, useContext, useMemo, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/db'
import type * as T from './db/types'

export interface Data {
  accounts: T.Account[]
  categories: T.Category[]
  /** Neueste zuerst */
  transactions: T.Transaction[]
  recurring: T.Recurring[]
  rules: T.Rule[]
  profiles: T.ImportProfile[]
  imports: T.ImportRun[]
  securities: T.Security[]
  trades: T.Trade[]
  valuations: T.Valuation[]
  loans: T.Loan[]
  pensions: T.Pension[]
  meta: Map<string, string | number>
  categoryById: Map<string, T.Category>
  accountById: Map<string, T.Account>
}

const Ctx = createContext<Data | null>(null)
const byName = <X extends { name: string }>(a: X[]) => a.sort((x, y) => x.name.localeCompare(y.name, 'de'))

export function DataProvider({ children }: { children: ReactNode }) {
  const accounts = useLiveQuery(() => db.accounts.toArray().then(byName))
  const categories = useLiveQuery(() => db.categories.toArray().then((c) => c.sort((a, b) => a.sort - b.sort)))
  const transactions = useLiveQuery(() =>
    db.transactions.toArray().then((t) => t.sort((a, b) => (a.date === b.date ? b.createdAt - a.createdAt : a.date < b.date ? 1 : -1))),
  )
  const rest = useLiveQuery(async () => ({
    recurring: byName(await db.recurring.toArray()),
    rules: (await db.rules.toArray()).sort((a, b) => a.pattern.localeCompare(b.pattern, 'de')),
    profiles: byName(await db.profiles.toArray()),
    imports: (await db.imports.toArray()).sort((a, b) => b.createdAt - a.createdAt),
    securities: byName(await db.securities.toArray()),
    trades: (await db.trades.toArray()).sort((a, b) => (a.date < b.date ? 1 : -1)),
    valuations: await db.valuations.toArray(),
    loans: byName(await db.loans.toArray()),
    pensions: byName(await db.pensions.toArray()),
    meta: new Map((await db.meta.toArray()).map((m) => [m.key, m.value])),
  }))
  const data = useMemo<Data | null>(() => {
    if (!accounts || !categories || !transactions || !rest) return null
    return {
      accounts, categories, transactions, ...rest,
      categoryById: new Map(categories.map((c) => [c.id, c])),
      accountById: new Map(accounts.map((a) => [a.id, a])),
    }
  }, [accounts, categories, transactions, rest])
  if (!data) return <p className="p-8 text-center text-muted">Daten werden geladen …</p>
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>
}

export function useData() {
  const d = useContext(Ctx)
  if (!d) throw new Error('useData außerhalb von DataProvider')
  return d
}

export function categoryLabel(d: Data, id?: string) {
  const c = id ? d.categoryById.get(id) : undefined
  if (!c) return 'Ohne Kategorie'
  const p = c.parentId ? d.categoryById.get(c.parentId) : undefined
  return p ? `${p.name} › ${c.name}` : c.name
}
export const accountName = (d: Data, id?: string) => (id ? d.accountById.get(id)?.name : undefined) ?? '–'
