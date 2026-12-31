import { strFromU8, unzipSync } from 'fflate'
import { beforeAll, describe, expect, it } from 'vitest'
import type { Data } from '../src/data'
import { saveSnapshots } from '../src/db/actions'
import { db, FinanzDB } from '../src/db/db'
import { isDemo, loadDemo, removeDemo } from '../src/db/demo'
import type { AssetType, Exemption, Goal, PlanItem, Stairs } from '../src/db/types'
import { toCsv } from '../src/export/csv'
import { buildReport } from '../src/export/report'
import { toXlsx } from '../src/export/xlsx'
import { assetRows, ending, exemptionStatus, interestTotals, netWorth } from '../src/lib/assets'
import { averageRate, currentStep, stairsBalance, stairsEnd, stairSteps, stairsTotal } from '../src/lib/stairs'
import { goalBudget, goalRows, monthsUntil } from '../src/lib/goals'
import { parseRate } from '../src/lib/money'
import { timeline, type Step } from '../src/lib/timeline'
import { overview } from '../src/lib/overview'
import { searchTerms, terms } from '../src/lib/glossary'
import { tips } from '../src/lib/tips'
import { amountPer, plan } from '../src/lib/plan'

const NOW = '2026-08-20'
const load = async (d: FinanzDB): Promise<Data> => ({ items: await d.items.toArray(), categories: await d.categories.toArray(), assets: await d.assets.toArray(), snapshots: await d.snapshots.toArray(), exemptions: await d.exemptions.toArray(), goals: await d.goals.toArray(), joint: false, meta: new Map() })
let data: Data
const demo = new FinanzDB('demo')
beforeAll(async () => { await loadDemo(demo, NOW); data = await load(demo) })
const item = (p: Partial<PlanItem>): PlanItem => ({ id: Math.random().toString(), name: 'x', kind: 'fixed', amount: 12_000, rhythm: 'monthly', ...p })

describe('Monatsplan', () => {
  it.each([['weekly', 52_000, 624_000], ['monthly', 12_000, 144_000], ['quarterly', 4_000, 48_000], ['halfyearly', 2_000, 24_000], ['yearly', 1_000, 12_000]] as const)('rechnet %s um', (rhythm, m, y) => {
    expect([amountPer(item({ rhythm }), 'month'), amountPer(item({ rhythm }), 'year')]).toEqual([m, y])
  })
  it('rechnet Zusatzkosten auf Monat und Jahr um', () => {
    const gym = item({ amount: 3_000, extras: [{ name: 'Service', amount: 1_500, rhythm: 'quarterly' }, { name: 'Pauschale', amount: 1_000, rhythm: 'yearly' }] })
    expect([amountPer(gym, 'month'), amountPer(gym, 'year')]).toEqual([3_583, 43_000])
    expect(plan([gym], [], 'year').fixed).toBe(43_000)
  })
  it('trennt Fixkosten und Budgets und gruppiert nach Kategorie', () => {
    const cats = [{ id: 'w', name: 'Wohnen', sort: 0 }, { id: 'l', name: 'Leben', sort: 1 }]
    const p = plan([item({ kind: 'income', amount: 100_000 }), item({ categoryId: 'w' }), item({ kind: 'budget', amount: 30_000, categoryId: 'l' }), item({ amount: 1_000, categoryId: 'l' }), item({ amount: 500, categoryId: 'gelöscht' })], cats, 'month')
    expect(p).toMatchObject({ income: 100_000, fixed: 13_500, budget: 30_000, expense: 43_500, left: 56_500 })
    expect(p.groups.map((g) => [g.name, g.fixed, g.budget])).toEqual([['Leben', 1_000, 30_000], ['Wohnen', 12_000, 0], ['Ohne Kategorie', 500, 0]])
  })
})

describe('Vermögen', () => {
  const assets = [{ id: 'g', name: 'Giro', type: 'giro' as const }, { id: 'e', name: 'ETF', type: 'etf' as const }, { id: 'k', name: 'Kredit', type: 'kredit' as const }]
  const s = (assetId: string, date: string, value: number) => ({ id: `${assetId}:${date}`, assetId, date, value })
  const snapshots = [s('g', '2026-06-10', 1_000), s('g', '2026-08-01', 1_500), s('e', '2026-07-31', 10_000), s('k', '2026-06-10', 4_000)]
  it('nutzt je Posten den letzten Stand und zieht Kredite ab', () => {
    expect(netWorth(assetRows({ assets, snapshots }, NOW))).toMatchObject({ assets: 11_500, debts: 4_000, total: 7_500 })
    const t = (step: Step, now = NOW) => timeline({ assets, snapshots }, now, step).map((r) => [r.id, r.total])
    expect(t('month')).toEqual([['2026-06', -3_000], ['2026-07', 7_000], ['2026-08', 7_500]])
    expect(t('date')).toEqual([['2026-06-10', -3_000], ['2026-07-31', 7_000], ['2026-08-01', 7_500]])
    expect(t('date', '2026-07-31')).toHaveLength(2)
    expect(t('year', '2028-02-01')).toEqual([['2026', 7_500], ['2027', 7_500], ['2028', 7_500]])
    expect(t('month', '2029-01-01')).toHaveLength(24)
    expect(t('month', '2026-06-01')).toEqual([])
    expect(timeline({ assets, snapshots }, NOW, 'date')[2]).toMatchObject({ accounts: 1_500, securities: 10_000, debts: -4_000, label: '01.08.2026', short: '01.08.26' })
  })
  it('ersetzt einen Stand vom selben Tag und behält ältere', async () => {
    await saveSnapshots('2026-08-01', [{ assetId: 'z', value: 1 }])
    await saveSnapshots('2026-08-01', [{ assetId: 'z', value: 2 }])
    await saveSnapshots('2026-08-02', [{ assetId: 'z', value: 3 }])
    expect((await db.snapshots.where('assetId').equals('z').sortBy('date')).map((x) => x.value)).toEqual([2, 3])
  })
})

describe('Zinsen und Laufzeiten', () => {
  const row = (type: 'tagesgeld' | 'kredit' | 'giro', value: number, rate?: string, until?: string) => ({ asset: { id: type, name: type, type, rate, until }, value, rate })
  it.each([['2,5', '2.5'], ['2.125', '2.125'], ['0', '0'], ['3 %', '3'], ['-1', null], ['101', null], ['1,2345', null], ['x', null]])('liest den Zinssatz %s', (s, v) => expect(parseRate(s)).toBe(v))
  it('schätzt Zinsen und trennt Kreditkosten', () => {
    expect(interestTotals([row('tagesgeld', 945_000, '2.5'), row('giro', -50_000, '3'), row('giro', 100_000), row('kredit', 878_000, '4.2')])).toEqual({ earned: 23_625, paid: 36_876 })
  })
  it('meldet ein Ende ab 30 Tagen vorher und danach weiter', () => {
    const ids = (until: string, value = 1) => ending([row('tagesgeld', value, '2', until)], NOW).length
    expect([ids('2026-09-20'), ids('2026-09-19'), ids('2026-08-01'), ids('2026-08-01', 0)]).toEqual([0, 1, 1, 0])
    const d = { ...data, assets: data.assets.map((a) => (a.type === 'tagesgeld' ? { ...a, until: '2026-09-01' } : a)) }
    expect(tips(d, overview(d, NOW), NOW)[0].text).toContain('Der garantierte Zins von „Tagesgeld“ endet am 01.09.2026')
  })
})

describe('Wachstumssparen', () => {
  const s: Stairs = { amount: 500_000, start: '2024-02-29', rates: ['1', '1.5', '2', '2.5', '3'], payout: true }
  const keep = { ...s, payout: false }
  it('rechnet die Zinstreppe mit und ohne Zinseszins', () => {
    expect(stairSteps(s).map((x) => x.interest)).toEqual([5_000, 7_500, 10_000, 12_500, 15_000])
    expect([stairsTotal(s), averageRate(s)]).toEqual([50_000, '2.00'])
    // 5000 → 5050 → 5125,75 → 5228,27 (102,515) → 5358,98 → 5519,75
    expect(stairSteps(keep).map((x) => x.interest)).toEqual([5_000, 7_575, 10_252, 13_071, 16_077])
    expect(averageRate(keep)).toBe('2.00')
    expect(averageRate({ rates: ['0', '10'], payout: false })).toBe('4.88')
  })
  it('wechselt den Zinssatz am Jahrestag und endet mit der Laufzeit', () => {
    const at = (d: string) => currentStep(s, d)?.rate
    expect(['2024-02-28', '2024-02-29', '2025-02-27', '2025-02-28', '2029-02-27', '2029-02-28'].map(at)).toEqual([undefined, '1', '1', '1.5', '3', undefined])
    expect(stairsEnd(s)).toBe('2029-02-28')
    expect(['2025-02-27', '2025-02-28', '2030-01-01'].map((d) => stairsBalance(keep, d))).toEqual([500_000, 505_000, 551_975])
    expect(stairsBalance(s, '2030-01-01')).toBe(500_000)
  })
  it('zählt das laufende Jahr zu den Zinsen und meldet alte Stände nur nach einer Gutschrift', () => {
    const data = (stairs: Stairs, date: string) => ({ items: [], categories: [], exemptions: [], goals: [], joint: false, assets: [{ id: 'w', name: 'W', type: 'wachstum' as const, stairs, until: stairsEnd(stairs) }], snapshots: [{ id: 'w', assetId: 'w', date, value: 500_000 }] })
    const o = (x: Stairs, date: string) => overview(data(x, date), NOW)
    expect(interestTotals(o(s, '2026-03-01').rows).earned).toBe(10_000)
    expect(o(keep, '2026-03-01').stale).toHaveLength(0)
    expect(o(keep, '2026-02-01').stale).toHaveLength(1)
    expect(o(s, '2024-03-01').stale).toHaveLength(0)
    expect(o(s, '2026-03-01').liquid).toBe(0)
  })
})

describe('Freistellungsaufträge', () => {
  const e = (institution: string, amount: number): Exemption => ({ id: institution, institution, amount })
  const assets = [{ id: '1', name: 'Tagesgeld', type: 'tagesgeld' as const, institution: 'Bank A' }, { id: '2', name: 'ETF', type: 'etf' as const, institution: ' bank b' }, { id: '3', name: 'Giro', type: 'giro' as const, institution: 'Bank C' }]
  const snapshots = assets.map((a) => ({ id: a.id, assetId: a.id, date: NOW, value: 100 }))
  it('prüft den Höchstbetrag und findet Institute ohne Auftrag', () => {
    const d = { exemptions: [e('Bank B', 80_000), e('X', 30_000)], assets, snapshots }
    expect(exemptionStatus({ ...d, joint: false }, NOW)).toMatchObject({ limit: 100_000, used: 110_000, free: -10_000, missing: ['Bank A'], short: [] })
    expect(exemptionStatus({ ...d, joint: true }, NOW).free).toBe(90_000)
  })
  it('gleicht erwartete Zinsen je Institut mit dem Auftrag ab', () => {
    const own = [{ ...assets[0], rate: '2' }, { ...assets[2], institution: 'bank a ', rate: '0.5' }, { ...assets[2], id: '4', rate: '1' }, { id: '5', name: 'Kredit', type: 'kredit' as const, institution: 'Bank A', rate: '9' }]
    const d = { items: [], categories: [], goals: [], joint: false, exemptions: [e('Bank A', 20_000)], assets: own, snapshots: own.map((a) => ({ id: a.id, assetId: a.id, date: NOW, value: 1_000_010 })) }
    const s = exemptionStatus(d, NOW)
    expect(s.expected('BANK A')).toBe(25_000) // 200,00 + 50,00
    expect(s.short).toEqual([{ institution: 'Bank A', interest: 25_000, missing: 5_000 }])
    expect(s.missing).toEqual(['Bank C']) // Girokonto mit Zinsen
    const text = (x: Exemption[]) => { const y = { ...d, exemptions: x }; return tips(y, overview(y, NOW), NOW).map((t) => t.text).join() }
    expect(text([e('Bank A', 20_000)])).toContain('kannst ihn erhöhen')
    expect(text([e('Bank A', 20_000), e('X', 80_000)])).toContain('schon verteilt')
    expect(exemptionStatus({ ...d, exemptions: [e('Bank A', 25_000)] }, NOW).short).toEqual([])
  })
})

describe('Sparziele', () => {
  const assets = [{ id: 't', name: 'Tagesgeld', type: 'tagesgeld' as const }, { id: 'g', name: 'Giro', type: 'giro' as const }]
  const rows = [{ asset: assets[0], value: 100_000 }, { asset: assets[1], value: -5_000 }]
  const g = (p: Partial<Goal>): Goal => ({ id: Math.random().toString(), name: 'Ziel', target: 200_000, ...p })
  const one = (p: Partial<Goal>) => goalRows([g(p)], rows, NOW)[0]
  it('zählt Monate bis zum Zieldatum', () => {
    expect(['2026-08-31', '2026-09-01', '2027-08-20'].map((d) => monthsUntil(NOW, d))).toEqual([1, 1, 12])
  })
  it('berechnet Fortschritt und Rate', () => {
    expect(one({ assetIds: ['t', 'g', 'gelöscht'], due: '2026-11-30' })).toMatchObject({ saved: 100_000, missing: 100_000, ratio: 0.5, monthly: 33_334 })
    expect(one({ saved: 50_000 })).toMatchObject({ saved: 50_000, monthly: null, overdue: false })
    expect(one({ saved: 250_000, due: '2026-01-01' })).toMatchObject({ reached: true, overdue: false, ratio: 1, monthly: null })
    expect(one({ saved: 0, due: '2026-08-19' })).toMatchObject({ overdue: true, monthly: null })
  })
  it('vergleicht den Bedarf mit Übrigem und geplantem Sparen', () => {
    const cats = [{ id: 'cat-sparen', name: 'Sparen', sort: 0 }]
    const p = plan([item({ kind: 'income', amount: 50_000 }), item({ amount: 20_000, categoryId: 'cat-sparen' }), item({ amount: 20_000 })], cats, 'month')
    const need = (target: number) => goalBudget(goalRows([g({ target, saved: 0, due: '2026-09-20' })], [], NOW), p)
    expect(need(30_000)).toMatchObject({ need: 30_000, saving: 20_000, available: 30_000, short: 0 })
    expect(need(30_100).short).toBe(100)
  })
})

describe('Übersicht und Export', () => {
  it('fasst die Beispieldaten schlüssig zusammen', () => {
    const o = overview(data, NOW)
    expect(o.plan.left).toBe(o.plan.income - o.plan.fixed - o.plan.budget)
    expect(o.plan.groups.reduce((s, g) => s + g.total, 0)).toBe(o.plan.expense)
    for (const step of ['date', 'month', 'year'] as const) expect(timeline(data, NOW, step).at(-1)!.total).toBe(o.net.total)
    expect(timeline(data, NOW, 'month')).toHaveLength(6)
    expect(o.warnings).toEqual([])
    expect(tips(data, o, NOW).map((t) => t.page)).toEqual(['/freistellung'])
    expect(tips(data, overview(data, '2026-12-10'), '2026-12-10').map((t) => t.text).join()).toContain('8 Stände sind älter')
  })
  it('exportiert passende Zahlen mit Exportdatum', () => {
    const r = buildReport({ ...data, items: [...data.items, item({ name: '=1+1', categoryId: 'cat-wohnen' })] }, { plan: true, assets: true, exemptions: true, goals: true }, NOW, new Date(2026, 7, 20, 14, 5))
    for (const s of r.plan!.sections) expect(s.rows.reduce((n, x) => n + x.month, 0)).toBe(s.month)
    expect(r.assets!.groups.reduce((n, g) => n + g.total, 0)).toBe(r.assets!.total)
    const csv = toCsv(r)
    expect(csv.split('\r\n').slice(0, 2)).toEqual(['\ufeff"Finanzübersicht"', 'Exportiert am;"20.08.2026, 14:05 Uhr"'])
    expect(csv).toContain(`Fixkosten;"'=1+1";"Wohnen";Monatlich;120,00;120,00;1.440,00`)
    const z = unzipSync(toXlsx(r))
    expect([...strFromU8(z['xl/workbook.xml']).matchAll(/<sheet name="([^"]+)/g)].map((m) => m[1])).toEqual(['Übersicht', 'Monatsplan', 'Vermögen', 'Sparziele', 'Freistellung'])
    for (const n of [1, 2, 3, 4, 5]) expect(strFromU8(z[`xl/worksheets/sheet${n}.xml`])).toContain('Exportiert am 20.08.2026, 14:05 Uhr')
  })
  it('exportiert Sparziele mit Abgleich, Planzahlen aber nur zusammen mit dem Plan', () => {
    const all = { plan: true, assets: true, exemptions: true, goals: true }
    const csv = (o: Partial<typeof all>, d = data) => toCsv(buildReport(d, { ...all, ...o }, NOW))
    expect(csv({})).toContain('"Urlaub";2.000,00;600,00;30;1.400,00;31.03.2027;200,00;')
    expect(csv({})).toContain('"Notgroschen";12.000,00;9.450,00;78;2.550,00;31.08.2027;212,50;')
    expect(csv({})).toContain('Nötig für die Ziele im Monat;412,50')
    expect(csv({})).toMatch(/"Das reicht\. Danach bleiben noch 580,79\s€ im Monat\."/)
    expect(csv({ plan: false })).not.toMatch(/Übrig im Monat|Das reicht/)
    expect(csv({ goals: false })).not.toContain('SPARZIELE')
    expect(buildReport({ ...data, goals: [] }, all, NOW).goals).toBeNull()
    const done = buildReport({ ...data, goals: [{ id: '1', name: 'A', target: 100, saved: 100 }, { id: '2', name: 'B', target: 100, saved: 0, due: '2026-01-01' }] }, all, NOW).goals!
    expect([done.rows.map((x) => x.note), done.balance, done.verdict]).toEqual([['Datum vorbei', 'Erreicht'], [], ''])
  })
  it('entfernt nur Beispiele', async () => {
    await demo.items.add(item({ id: 'eigen' }))
    await removeDemo(demo)
    const d = await load(demo)
    expect(isDemo(d)).toBe(false)
    expect([d.items.length, d.assets.length, d.snapshots.length, d.exemptions.length, d.goals.length]).toEqual([1, 0, 0, 0, 0])
  })
})

describe('Tipps und Wissen', () => {
  const base = { items: [] as PlanItem[], categories: [], assets: [], snapshots: [], exemptions: [] as Exemption[], goals: [], joint: false }
  const ids = (p: Partial<Omit<Data, 'meta'>>) => { const d = { ...base, ...p }; return tips(d, overview(d, NOW), NOW).map((t) => t.id) }
  const income = item({ kind: 'income', amount: 200_000 })
  const giro = { assets: [{ id: 'g', name: 'Giro', type: 'giro' as const }], snapshots: [{ id: 'g', assetId: 'g', date: NOW, value: 300_000 }] }
  it('gibt ohne Daten nur Starthilfen', () => {
    expect(ids({})).toEqual(['plan-start', 'vermoegen-start', 'freistellung-start'])
    expect(tips(base, overview(base, NOW), NOW).every((t) => t.local)).toBe(true)
  })
  it('richtet sich nach den eigenen Zahlen', () => {
    expect(ids({ items: [income, item({ amount: 100_000 })] })).toEqual(['sparrate', 'budgets', 'vermoegen-start', 'freistellung-start']) // genau 50 %
    expect(ids({ items: [income, item({ amount: 100_100 })] })[0]).toBe('fixkosten')
    expect(ids({ items: [income, item({ categoryId: 'cat-sparen' })] })).not.toContain('sparrate')
    expect(ids({ ...giro, items: [item({ amount: 100_100 })] })).toContain('notgroschen')
    expect(ids({ ...giro, items: [item({ amount: 100_000 })] })).not.toContain('notgroschen') // genau 3 Monate
  })
  it('zählt markierte Posten zusätzlich zum Notgroschen, Kredite nie', () => {
    const a = (id: string, type: AssetType, reserve?: true) => ({ id, name: id, type, ...(reserve && { reserve }) })
    const assets = [a('g', 'giro'), a('w', 'wachstum', true), a('e', 'etf'), a('k', 'kredit', true), a('t', 'tagesgeld', true)]
    const o = overview({ ...base, items: [item({ amount: 100_000 })], assets, snapshots: assets.map((x) => ({ id: x.id, assetId: x.id, date: NOW, value: 100_000 })) }, NOW)
    expect([o.cash, o.liquid, o.reserve, o.marked.map((r) => r.asset.id)]).toEqual([200_000, 300_000, 3, ['w']])
  })
  it('warnt bei Minus im Plan und zu hohen Aufträgen', () => {
    const d = { ...base, items: [income, item({ amount: 250_000 })], exemptions: [{ id: 'e', institution: 'B', amount: 100_100 }] }
    expect(overview(d, NOW).warnings.map((w) => w.to)).toEqual(['/plan', '/freistellung'])
  })
  it('findet Begriffe auch über verwandte Wörter', () => {
    expect(new Set(terms.map((t) => t.id)).size).toBe(terms.length)
    expect(searchTerms('etf')[0].name).toBe('ETF')
    expect(searchTerms('Rücklage').map((t) => t.id)).toContain('notgroschen')
    expect(searchTerms('')).toHaveLength(terms.length)
    expect(searchTerms('xyz')).toEqual([])
  })
})
