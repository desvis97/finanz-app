import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Data } from '../src/data'
import { DATA_TABLES, FinanzDB } from '../src/db/db'
import { loadDemo } from '../src/db/demo'
import { toCsv } from '../src/export/csv'
import { buildReport, type ExportOptions } from '../src/export/report'
import { toXlsx } from '../src/export/xlsx'
import { sumFlows } from '../src/lib/balance'
import { netWorthAt } from '../src/lib/networth'

const NOW = '2026-08-20'
const AT = new Date(2026, 7, 20, 14, 5)
const all: ExportOptions = { from: '2026-07-01', to: '2026-07-31', accountId: '', income: true, expense: true, transfer: false, assets: true }
let data: Data
beforeAll(async () => {
  const d = new FinanzDB('export')
  await loadDemo(d, NOW)
  await d.transactions.add({ id: 'x', type: 'expense', amount: 123456, date: '2026-07-31', accountId: 'demo-giro', payee: '=HYPERLINK("x")', note: 'a;b <&>\u0001', createdAt: 9e15 })
  const o = Object.fromEntries(await Promise.all(DATA_TABLES.map(async (t) => [t, await d.table(t).toArray()])))
  data = { ...o, meta: new Map(), categoryById: new Map(o.categories.map((c: { id: string }) => [c.id, c])), accountById: new Map(o.accounts.map((a: { id: string }) => [a.id, a])) } as Data
})

describe('Export', () => {
  it('enthält Einnahmen, Ausgaben und Vermögen passend zur App', () => {
    const r = buildReport(data, all, NOW, AT)
    const f = sumFlows(data.transactions, all.from, all.to)
    expect(r).toMatchObject({ income: f.income, expense: f.expense })
    expect(r.rows!.reduce((s, x) => s + x.amount, 0)).toBe(f.surplus)
    expect(r.categories.map((c) => c.list.reduce((s, x) => s + x.amount, 0))).toEqual([f.expense, f.income])
    // Vermögen zum Ende des Zeitraums, Gruppen ergeben zusammen das Nettovermögen
    expect(r.assets!.date).toBe('2026-07-31')
    expect(r.assets!.total).toBe(netWorthAt(data, '2026-07-31').total)
    expect(r.assets!.groups.reduce((s, g) => s + g.total, 0)).toBe(r.assets!.total)
    expect(buildReport(data, { ...all, to: '2026-12-31' }, NOW).assets!.date).toBe(NOW)
  })
  it('beachtet Auswahl und Konto', () => {
    const r = buildReport(data, { ...all, income: false, assets: false, accountId: 'demo-bar' }, NOW, AT)
    expect(r).toMatchObject({ income: null, assets: null, account: 'Bargeld' })
    expect(r.rows!.every((x) => x.type === 'Ausgabe' && x.account === 'Bargeld')).toBe(true)
    expect(buildReport(data, { ...all, income: false, expense: false }, NOW).rows).toBeNull()
    expect(buildReport(data, { ...all, transfer: true }, NOW).rows!.map((x) => x.account)).toContain('Girokonto an Autokredit')
  })
  it('CSV hat Kopfbereich mit Exportdatum und entschärft Formeln', () => {
    const l = toCsv(buildReport(data, all, NOW, AT)).split('\r\n')
    expect(l[0]).toBe('\ufeff"Finanzübersicht"')
    expect(l[1]).toBe('Exportiert am;"20.08.2026, 14:05 Uhr"')
    expect(l[2]).toBe('Zeitraum;"01.07.2026 bis 31.07.2026"')
    expect(l.some((x) => x.startsWith('31.07.2026;Ausgabe;-1.234,56;"Ohne Kategorie";"Girokonto";"\'=HYPERLINK(""x"")";"a;b'))).toBe(true)
    expect(l.some((x) => x.startsWith('Nettovermögen;;'))).toBe(true)
  })
  it('Excel enthält drei Blätter mit echten Zahlen und gültigem XML', () => {
    const z = unzipSync(toXlsx(buildReport(data, all, NOW, AT)))
    const xml = (p: string) => strFromU8(z[p])
    expect([...xml('xl/workbook.xml').matchAll(/<sheet name="([^"]+)/g)].map((m) => m[1])).toEqual(['Übersicht', 'Buchungen', 'Vermögen'])
    expect(xml('xl/worksheets/sheet1.xml')).toContain('Exportiert am 20.08.2026, 14:05 Uhr')
    const b = xml('xl/worksheets/sheet2.xml')
    expect(b).toContain('<v>-1234.56</v>')
    expect(b).toContain('a;b &lt;&amp;&gt;</t>')
    expect(b).not.toContain('<f>')
  })
})
