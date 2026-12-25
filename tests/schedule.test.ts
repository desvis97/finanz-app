import { describe, expect, it } from 'vitest'
import { FinanzDB } from '../src/db/db'
import { postRecurring } from '../src/db/posting'
import type { Recurring } from '../src/db/types'
import { dueDates, nextDue, perMonth, perYear } from '../src/lib/schedule'

const rec = (p: Partial<Recurring> = {}): Recurring => ({ id: 'r', name: 'Miete', type: 'expense', amount: 90000, accountId: 'a', rhythm: 'monthly', startDate: '2026-01-31', paused: false, ...p })
let n = 0
const fresh = async (...r: Recurring[]) => { const d = new FinanzDB('sched' + n++); await d.recurring.bulkAdd(r); return d }
const dates = async (d: FinanzDB) => (await d.transactions.toArray()).map((t) => t.date).sort()

describe('Fälligkeiten', () => {
  it('springt nach dem Februar wieder auf den 31.', () =>
    expect(dueDates('2026-01-31', 'monthly', undefined, '2026-05-31')).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31']))
  it('kennt alle Rhythmen', () => {
    expect(dueDates('2026-01-01', 'weekly', '2026-01-08', '2026-01-22')).toEqual(['2026-01-15', '2026-01-22'])
    expect(dueDates('2025-11-30', 'quarterly', undefined, '2026-06-01')).toEqual(['2025-11-30', '2026-02-28', '2026-05-30'])
    expect(dueDates('2024-02-29', 'yearly', undefined, '2028-03-01')).toEqual(['2024-02-29', '2025-02-28', '2026-02-28', '2027-02-28', '2028-02-29'])
  })
  it('liefert ab jedem Zwischenstand denselben Rest', () => {
    for (const r of ['weekly', 'monthly', 'quarterly', 'yearly'] as const) {
      const all = dueDates('2023-08-31', r, undefined, '2027-12-31')
      for (const after of ['2023-08-30', '2023-08-31', '2024-02-28', '2024-02-29', '2025-12-31', '2027-12-31'])
        expect(dueDates('2023-08-31', r, after, '2027-12-31')).toEqual(all.filter((d) => d > after))
    }
  })
  it('nennt die nächste Fälligkeit', () => {
    expect(nextDue(rec(), '2026-02-28')).toBe('2026-03-31')
    expect(nextDue(rec({ endDate: '2026-03-30' }), '2026-02-28')).toBeNull()
    expect(nextDue(rec({ startDate: '2027-05-01' }), '2026-01-01')).toBe('2027-05-01')
    expect(nextDue(rec({ rhythm: 'yearly' }), '2026-01-31')).toBe('2027-01-31')
  })
  it('rechnet Fixkosten um', () => {
    expect(perYear(1000, 'weekly')).toBe(52000)
    expect(perMonth(12000, 'yearly')).toBe(1000)
    expect(perMonth(3000, 'quarterly')).toBe(1000)
  })
})

describe('Nachbuchen', () => {
  it('holt nach langer Pause alles nach, aber nie doppelt', async () => {
    const d = await fresh(rec())
    expect(await postRecurring('2026-02-10', d)).toBe(1)
    expect(await postRecurring('2026-02-10', d)).toBe(0)
    const [a, b] = await Promise.all([postRecurring('2026-06-15', d), postRecurring('2026-06-15', d)])
    expect(a + b).toBe(4)
    expect(await dates(d)).toEqual(['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30', '2026-05-31'])
  })
  it('legt gelöschte Buchungen nicht neu an', async () => {
    const d = await fresh(rec())
    await postRecurring('2026-03-01', d)
    await d.transactions.delete('rec:r:2026-02-28')
    await postRecurring('2026-04-01', d)
    expect(await dates(d)).toEqual(['2026-01-31', '2026-03-31'])
  })
  it('beachtet Ende und Pause', async () => {
    const d = await fresh(rec({ endDate: '2026-02-28' }), rec({ id: 'p', paused: true }))
    expect(await postRecurring('2026-05-01', d)).toBe(2)
    await d.recurring.update('p', { paused: false })
    expect(await postRecurring('2026-05-31', d)).toBe(1)
  })
})
