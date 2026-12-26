import { monthEnd, monthOf, shiftMonth, today } from '../lib/date'
import { db as defaultDb, type FinanzDB } from './db'
import type { AssetType, ItemKind, Rhythm } from './types'

const PRE = 'demo-'
export const isDemo = (d: { items: { id: string }[]; assets: { id: string }[] }) => [...d.items, ...d.assets].some((x) => x.id.startsWith(PRE))

const items: [ItemKind, string, number, string?, Rhythm?][] = [
  ['income', 'Gehalt', 2980],
  ['income', 'Nebenjob', 240],
  ['fixed', 'Miete', 890, 'wohnen'],
  ['fixed', 'Strom', 78, 'wohnen'],
  ['fixed', 'Internet', 39.99, 'wohnen'],
  ['fixed', 'Kfz-Versicherung', 165, 'versicherung', 'quarterly'],
  ['fixed', 'Haftpflicht', 58, 'versicherung', 'yearly'],
  ['fixed', 'Streaming', 13.99, 'abos'],
  ['fixed', 'Rate Autokredit', 245, 'finanzen'],
  ['fixed', 'ETF-Sparplan', 200, 'sparen'],
  ['budget', 'Einkauf', 400, 'lebensmittel'],
  ['budget', 'Tanken', 130, 'mobilitaet'],
  ['budget', 'Restaurant & Ausgehen', 150, 'freizeit'],
  ['budget', 'Urlaub', 1500, 'freizeit', 'yearly'],
  ['budget', 'Kleidung', 60, 'einkaeufe'],
]
// Name, Art, Institut, Stände vor 5 Monaten bis heute
const assets: [string, AssetType, string | undefined, number[]][] = [
  ['Girokonto', 'giro', 'Musterbank', [2350, 2510, 2280, 2690, 2410, 2745]],
  ['Tagesgeld', 'tagesgeld', 'Direktbank Nord', [7800, 8000, 8250, 8500, 8900, 9450]],
  ['Bargeld', 'bargeld', undefined, [120, 120, 150, 90, 140, 110]],
  ['Welt-ETF', 'etf', 'Depotbank Süd', [5200, 5480, 5390, 5810, 6120, 6385]],
  ['Muster AG', 'aktie', 'Depotbank Süd', [1540, 1490, 1610, 1580, 1450, 1427.25]],
  ['Bitcoin', 'krypto', 'Kryptobörse', [780, 830, 900, 810, 850, 868.28]],
  ['Riester-Rente', 'vorsorge', 'Musterversicherung', [9100, 9180, 9260, 9340, 9420, 9540]],
  ['Autokredit', 'kredit', 'Musterbank', [9830, 9620, 9410, 9200, 8990, 8780]],
]

/** Erfundene Daten zum Ausprobieren, nur auf einem leeren Bestand */
export async function loadDemo(d: FinanzDB = defaultDb, now = today()) {
  await d.transaction('rw', d.items, d.assets, d.snapshots, d.exemptions, async () => {
    if ((await d.items.count()) + (await d.assets.count()) + (await d.exemptions.count())) throw new Error('Es sind schon eigene Daten vorhanden.')
    await d.items.bulkAdd(items.map(([kind, name, euro, c, rhythm = 'monthly'], i) => ({ id: PRE + 'i' + i, kind, name, amount: Math.round(euro * 100), rhythm, ...(c && { categoryId: 'cat-' + c }) })))
    for (const [i, [name, type, institution, values]] of assets.entries()) {
      const id = PRE + 'a' + i
      await d.assets.add({ id, name, type, institution, ...(type === 'tagesgeld' && { rate: '2.5', until: monthEnd(shiftMonth(monthOf(now), 4)) }), ...(type === 'kredit' && { rate: '4.2' }) })
      await d.snapshots.bulkAdd(values.map((v, j) => {
        const back = values.length - 1 - j
        const date = back ? monthEnd(shiftMonth(monthOf(now), -back)) : now
        return { id: `${id}:${date}`, assetId: id, date, value: Math.round(v * 100) }
      }))
    }
    await d.exemptions.bulkAdd([{ id: PRE + 'f0', institution: 'Depotbank Süd', amount: 60_000 }, { id: PRE + 'f1', institution: 'Musterbank', amount: 15_000 }])
  })
}

export async function removeDemo(d: FinanzDB = defaultDb) {
  await d.transaction('rw', d.items, d.assets, d.snapshots, d.exemptions, async () => {
    for (const t of [d.items, d.assets, d.snapshots, d.exemptions]) await t.where('id').startsWith(PRE).delete()
  })
}
