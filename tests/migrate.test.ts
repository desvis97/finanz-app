import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { openBackup } from '../src/db/backup'
import { FinanzDB } from '../src/db/db'
import { OLD_TABLES } from '../src/db/migrate'
import { encrypt } from '../src/lib/crypto'
import { latest } from '../src/lib/assets'
import { today } from '../src/lib/date'

const old = {
  accounts: [
    { id: 'a', name: 'Giro', type: 'giro', openingBalance: 100_000, openingDate: '2026-01-01', archived: false },
    { id: 'b', name: 'Tagesgeld', type: 'tagesgeld', interestRate: '2.75', openingBalance: 0, openingDate: '2026-01-01', archived: false },
    { id: 'c', name: 'Alt', type: 'giro', openingBalance: 0, openingDate: '2026-01-01', archived: true },
  ],
  categories: [
    { id: 'cat-wohnen', name: 'Wohnen', kind: 'expense', sort: 0 }, { id: 'cat-wohnen-miete', name: 'Miete', kind: 'expense', parentId: 'cat-wohnen', sort: 0 },
    { id: 'eigene', name: 'Garten', kind: 'expense', sort: 1 }, { id: 'cat-gehalt', name: 'Gehalt', kind: 'income', sort: 0 },
  ],
  transactions: [
    { id: '1', type: 'income', amount: 50_000, date: '2026-01-02', accountId: 'a', createdAt: 1 },
    { id: '2', type: 'expense', amount: 2_000, date: '2026-01-03', accountId: 'a', createdAt: 1 },
    { id: '3', type: 'transfer', amount: 30_000, date: '2026-01-04', accountId: 'a', toAccountId: 'b', createdAt: 1 },
    { id: '4', type: 'expense', amount: 999, date: '2025-12-31', accountId: 'a', createdAt: 1 },
    { id: '5', type: 'expense', amount: 7_777, date: '2199-01-01', accountId: 'a', createdAt: 1 },
    { id: '6', type: 'transfer', amount: 20_000, date: '2026-01-05', accountId: 'a', loanId: 'l', createdAt: 1 },
  ],
  recurring: [
    { id: 'r1', name: 'Miete', type: 'expense', amount: 90_000, accountId: 'a', categoryId: 'cat-wohnen-miete', rhythm: 'monthly', startDate: '2026-01-01', paused: false },
    { id: 'r2', name: 'Gehalt', type: 'income', amount: 300_000, accountId: 'a', categoryId: 'cat-gehalt', rhythm: 'monthly', startDate: '2026-01-01', paused: false },
    { id: 'r3', name: 'Sparen', type: 'transfer', amount: 1, accountId: 'a', toAccountId: 'b', rhythm: 'monthly', startDate: '2026-01-01', paused: false },
    { id: 'r4', name: 'Pausiert', type: 'expense', amount: 1, accountId: 'a', rhythm: 'monthly', startDate: '2026-01-01', paused: true },
  ],
  rules: [], profiles: [], imports: [],
  securities: [{ id: 's', name: 'ETF', type: 'etf' }],
  trades: [
    { id: 't1', securityId: 's', type: 'buy', date: '2026-01-05', quantity: '10.5', price: '100', fees: 0, taxes: 0 },
    { id: 't2', securityId: 's', type: 'sell', date: '2026-01-06', quantity: '0.5', price: '101', fees: 0, taxes: 0 },
  ],
  valuations: [{ id: 's:x', refId: 's', date: '2026-02-01', value: '110.55' }, { id: 'p:x', refId: 'p', date: '2026-02-01', value: '9540' }],
  loans: [{ id: 'l', name: 'Auto', openingBalance: 1_000_000, openingDate: '2026-01-01', interestRate: '4', payment: 25_000, nextPayment: '2026-02-01', autoBook: true }],
  pensions: [{ id: 'p', name: 'Riester', type: 'riester', provider: 'Union', contribution: 0, rhythm: 'monthly', payoutKind: 'monthly' }],
} as unknown as Record<string, { id: string }[]>

describe('Umwandlung des alten Datenmodells', () => {
  it('übernimmt Stände, Dauerbuchungen und Kategorien beim Update der Datenbank', async () => {
    const v1 = new Dexie('alt')
    v1.version(1).stores({ ...Object.fromEntries(OLD_TABLES.map((t) => [t, 'id'])), categories: 'id, parentId', meta: 'key' })
    for (const t of OLD_TABLES) await v1.table(t).bulkAdd(old[t])
    await v1.table('meta').add({ key: 'lastBackupAt', value: 5 })
    v1.close()

    const d = new FinanzDB('alt')
    const snaps = await d.snapshots.toArray()
    const value = (id: string) => latest(id, snaps, today())!.value
    expect(value('a')).toBe(98_000)
    expect(value('b')).toBe(30_000)
    expect(value('s')).toBe(110_550)
    expect(latest('s', snaps, today())!.date).toBe('2026-02-01')
    expect(value('p')).toBe(954_000)
    expect(value('l')).toBe(980_000)
    expect((await d.assets.toArray()).map((a) => a.id).sort()).toEqual(['a', 'b', 'l', 'p', 's'])
    expect((await d.assets.get('b'))!.rate).toBe('2.75')
    expect((await d.assets.get('l'))!.rate).toBe('4')
    expect((await d.assets.get('p'))!.institution).toBe('Union')
    expect((await d.items.toArray()).map((i) => [i.id, i.kind, i.amount, i.categoryId])).toEqual([
      ['l-rate', 'fixed', 25_000, undefined], ['r1', 'fixed', 90_000, 'cat-wohnen'], ['r2', 'income', 300_000, undefined],
    ])
    expect((await d.categories.toArray()).map((c) => c.id).sort()).toEqual(['cat-sparen', 'cat-wohnen', 'eigene'])
    expect((await d.meta.get('lastBackupAt'))!.value).toBe(5)
    expect(d.tables.map((t) => t.name)).not.toContain('transactions')
  })
  it('öffnet Backups aus der alten Version', async () => {
    const file = JSON.stringify({ format: 'finanz-app-backup', version: 1, ...(await encrypt(JSON.stringify({ schema: 1, createdAt: 1, tables: old }), 'passwort123')) })
    const s = await openBackup(file, 'passwort123')
    expect(s.schema).toBe(3)
    expect(s.tables.goals).toEqual([])
    expect(s.tables.assets).toHaveLength(5)
  })
})
