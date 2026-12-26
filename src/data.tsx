import { createContext, useContext, type ReactNode } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db/db'
import type * as T from './db/types'

export interface Data {
  items: T.PlanItem[]
  categories: T.Category[]
  assets: T.Asset[]
  /** Neueste zuerst */
  snapshots: T.Snapshot[]
  exemptions: T.Exemption[]
  goals: T.Goal[]
  /** Freistellungsaufträge gemeinsam als Ehepaar */
  joint: boolean
  meta: Map<string, string | number>
}

const Ctx = createContext<Data | null>(null)
const byName = <X extends { name: string }>(a: X[]) => a.sort((x, y) => x.name.localeCompare(y.name, 'de'))

export function DataProvider({ children }: { children: ReactNode }) {
  const data = useLiveQuery(async (): Promise<Data> => ({
    items: byName(await db.items.toArray()),
    categories: (await db.categories.toArray()).sort((a, b) => a.sort - b.sort),
    assets: byName(await db.assets.toArray()),
    snapshots: (await db.snapshots.toArray()).sort((a, b) => (a.date < b.date ? 1 : -1)),
    exemptions: (await db.exemptions.toArray()).sort((a, b) => a.institution.localeCompare(b.institution, 'de')),
    goals: await db.goals.toArray(),
    joint: (await db.settings.get('exemptionMode'))?.value === 'joint',
    meta: new Map((await db.meta.toArray()).map((m) => [m.key, m.value])),
  }))
  if (!data) return <p className="p-8 text-center text-muted">Daten werden geladen …</p>
  return <Ctx.Provider value={data}>{children}</Ctx.Provider>
}

export function useData() {
  const d = useContext(Ctx)
  if (!d) throw new Error('useData außerhalb von DataProvider')
  return d
}
