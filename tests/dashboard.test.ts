import { beforeAll, describe, expect, it } from 'vitest'
import type { Data } from '../src/data'
import { DATA_TABLES, FinanzDB } from '../src/db/db'
import { isDemo, loadDemo, removeDemo } from '../src/db/demo'
import type { Transaction } from '../src/db/types'
import { insights } from '../src/lib/insights'
import { kpis } from '../src/lib/kpi'
import { netWorthAt } from '../src/lib/networth'
import { byCategory, fullMonths, monthlyFlows, toCsv } from '../src/lib/reports'
import { upcoming } from '../src/lib/upcoming'

const NOW = '2026-08-20'
async function load(d: FinanzDB): Promise<Data> {
  const o = Object.fromEntries(await Promise.all(DATA_TABLES.map(async (t) => [t, await d.table(t).toArray()])))
  return { ...o, meta: new Map(), categoryById: new Map(o.categories.map((c: { id: string }) => [c.id, c])), accountById: new Map(o.accounts.map((a: { id: string }) => [a.id, a])) } as Data
}
let d: FinanzDB
let data: Data
beforeAll(async () => { d = new FinanzDB('demo'); await loadDemo(d, NOW); data = await load(d) })

describe('Beispieldaten', () => {
  it('verweisen nur auf vorhandene Kategorien und Konten', () => {
    for (const t of data.transactions) {
      if (t.categoryId) expect(data.categoryById.has(t.categoryId), t.categoryId).toBe(true)
      expect(data.accountById.has((t.accountId ?? t.toAccountId)!)).toBe(true)
      expect(t.date <= NOW).toBe(true)
    }
    for (const r of data.recurring) if (r.categoryId) expect(data.categoryById.has(r.categoryId), r.categoryId).toBe(true)
  })
  it('lassen sich vollständig entfernen, eigene Daten bleiben', async () => {
    const x = new FinanzDB('demo2')
    await loadDemo(x, NOW)
    await expect(loadDemo(x, NOW)).rejects.toThrow('leere App')
    await x.accounts.add({ id: 'mein', name: 'Mein', type: 'giro', openingBalance: 5, openingDate: NOW, archived: false })
    await removeDemo(x)
    const rest = await load(x)
    expect(isDemo(rest.accounts)).toBe(false)
    expect(rest.accounts.map((a) => a.id)).toEqual(['mein'])
    for (const t of DATA_TABLES) if (t !== 'accounts' && t !== 'categories') expect(rest[t], t).toHaveLength(0)
  })
})

describe('Kennzahlen', () => {
  it('passen rechnerisch zusammen', () => {
    const k = kpis(data, NOW)
    expect(k.net.total).toBe(k.net.assets - k.net.debts)
    expect(k.netChange).toBe(k.net.total - netWorthAt(data, '2026-07-31').total)
    expect(k.months).toEqual(['2026-05', '2026-06', '2026-07'])
    expect(k.current.surplus).toBe(k.current.income - k.current.expense)
    expect(k.fixedTotal).toBe(k.fixed.reduce((s, f) => s + f.amount, 0))
    expect(k.fixed.find((f) => f.name === 'Kfz-Versicherung')?.amount).toBe(5500)
    expect(k.reserveMonths).toBeCloseTo(k.liquid / k.need!, 6)
    expect(k.depotGain).toBe(k.depotValue - k.depotCost)
  })
  it('kommen mit leeren Daten zurecht', async () => {
    const k = kpis(await load(new FinanzDB('leer')), NOW)
    expect(k).toMatchObject({ average: null, fixedRatio: null, reserveMonths: null, debtRatio: null, depotRatio: null, netChange: 0 })
  })
})

const tx = (p: Partial<Transaction>): Transaction => ({ id: Math.random().toString(), type: 'expense', amount: 1000, date: '2026-07-10', accountId: 'demo-giro', createdAt: 0, ...p })
describe('Hinweise und Auswertungen', () => {
  it('warnt vor Unterdeckung und Buchungen ohne Kategorie', () => {
    expect(insights(data, NOW).some((i) => i.text.includes('ohne') || i.text.includes('keine Kategorie'))).toBe(true)
    const poor = { ...data, transactions: [...data.transactions, tx({ date: NOW, amount: kpis(data, NOW).liquidAccounts.find((a) => a.name === 'Girokonto')!.amount - 100 })] }
    const giroFirst = insights(poor, '2026-08-31')
    expect(giroFirst.some((i) => i.tone === 'warn' && i.text.includes('Girokonto'))).toBe(true)
  })
  it('listet anstehende Zahlungen nach Datum', () => {
    const u = upcoming(data, NOW, 30)
    expect(u.map((x) => x.name)).toEqual(expect.arrayContaining(['Gehalt', 'Miete', 'Rate Autokredit']))
    expect(u.map((x) => x.date)).toEqual(u.map((x) => x.date).sort())
    expect(u.every((x) => x.date > NOW && x.date <= '2026-09-19')).toBe(true)
  })
  it('summiert Unterkategorien in die Hauptkategorie', () => {
    const r = byCategory([tx({ categoryId: 'cat-wohnen-miete' }), tx({ categoryId: 'cat-wohnen' }), tx({}), tx({ type: 'transfer' })], data.categoryById, 'expense', '2026-07-01', '2026-07-31')
    expect(r[0]).toMatchObject({ name: 'Wohnen', amount: 2000, children: [{ name: 'Miete', amount: 1000 }] })
    expect(r[1]).toMatchObject({ id: 'none', amount: 1000 })
  })
  it('bildet Monatsreihen ohne Umbuchungen', () => {
    const f = monthlyFlows([tx({}), tx({ type: 'income', amount: 4000 }), tx({ type: 'transfer', amount: 9 })], '2026-08', 3)
    expect(f.map((m) => m.month)).toEqual(['2026-06', '2026-07', '2026-08'])
    expect(f[1]).toMatchObject({ surplus: 3000, savingsRate: 0.75 })
    expect(f[2].savingsRate).toBeNull()
    expect(fullMonths([tx({})], NOW, 3)).toEqual(['2026-07'])
  })
  it('exportiert CSV und entschärft Formeln', () => {
    const csv = toCsv([tx({ amount: 123456, payee: '=HYPERLINK("x")', note: 'a;b' })], { account: (id) => (id ? 'Giro' : ''), category: () => 'Wohnen' })
    expect(csv.split('\r\n')[1]).toBe(`10.07.2026;Ausgabe;-1234,56;"Wohnen";"Giro";"";"'=HYPERLINK(""x"")";"a;b"`)
  })
})
