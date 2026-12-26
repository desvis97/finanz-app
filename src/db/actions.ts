import { type ISODate } from '../lib/date'
import type { Cents } from '../lib/money'
import { db } from './db'
import type { Asset, PlanItem } from './types'

/** Speichert Stände. Ein vorhandener Stand vom selben Tag wird ersetzt. */
export const saveSnapshots = (date: ISODate, values: { assetId: string; value: Cents }[]) =>
  db.snapshots.bulkPut(values.map((v) => ({ id: `${v.assetId}:${date}`, date, ...v })))

/** Löscht einen Vermögenswert samt Ständen; gibt das Rückgängigmachen zurück. */
export const deleteAsset = (a: Asset): Promise<() => Promise<unknown>> =>
  db.transaction('rw', db.assets, db.snapshots, async () => {
    const own = await db.snapshots.where('assetId').equals(a.id).toArray()
    await db.snapshots.bulkDelete(own.map((s) => s.id))
    await db.assets.delete(a.id)
    return () => db.transaction('rw', db.assets, db.snapshots, async () => { await db.assets.put(a); await db.snapshots.bulkPut(own) })
  })

/** Löscht eine Kategorie; betroffene Posten bleiben „Ohne Kategorie“ erhalten. */
export const deleteCategory = (id: string) =>
  db.transaction('rw', db.categories, db.items, async () => {
    await db.items.filter((i: PlanItem) => i.categoryId === id).modify((i) => { delete i.categoryId })
    await db.categories.delete(id)
  })
