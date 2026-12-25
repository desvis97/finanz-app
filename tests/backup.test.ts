import { describe, expect, it } from 'vitest'
import { backupDue, createBackup, openBackup, restoreBackup } from '../src/db/backup'
import { DATA_TABLES, FinanzDB } from '../src/db/db'

/** Je Tabelle mindestens ein Datensatz mit Umlauten, optionalen Feldern und Dezimaltexten */
async function filled(name: string) {
  const d = new FinanzDB(name)
  await d.accounts.bulkAdd([{ id: 'a', name: 'Girokonto Müller 🏦', type: 'giro', openingBalance: -12345, openingDate: '2026-01-01', archived: false }, { id: 'b', name: 'Fest', type: 'festgeld', openingBalance: 1, openingDate: '2026-01-01', archived: true, interestRate: '2.75', maturityDate: '2028-02-29' }])
  await d.transactions.bulkAdd([
    { id: 't1', type: 'expense', amount: 1, date: '2026-02-01', accountId: 'a', categoryId: 'cat-wohnen', note: 'Zeile 1\nZeile "2"; €', createdAt: 1 },
    { id: 't2', type: 'transfer', amount: 99_999_999_999, date: '2026-02-02', accountId: 'a', toAccountId: 'b', createdAt: 2 },
  ])
  await d.recurring.add({ id: 'r', name: 'Miete', type: 'expense', amount: 90000, accountId: 'a', rhythm: 'monthly', startDate: '2026-01-31', postedThrough: '2026-02-28', paused: false })
  await d.rules.add({ id: 'ru', pattern: 'rewe', categoryId: 'cat-lebensmittel' })
  await d.profiles.add({ id: 'p', name: 'Bank', header: ['Datum', 'Betrag'], mapping: { headerRow: 3, delimiter: ';', date: 0, amount: 1 } })
  await d.imports.add({ id: 'i', accountId: 'a', fileName: 'umsätze.csv', count: 2, createdAt: 3 })
  await d.securities.add({ id: 's', name: 'Welt-ETF', type: 'etf' })
  await d.trades.add({ id: 'tr', securityId: 's', type: 'buy', date: '2026-01-05', quantity: '0.123456789012', price: '101.2345', fees: 100, taxes: 0 })
  await d.valuations.add({ id: 's:2026-02-01', refId: 's', date: '2026-02-01', value: '99.99' })
  await d.loans.add({ id: 'l', name: 'Auto', openingBalance: 1_000_000, openingDate: '2026-01-01', interestRate: '3.9', payment: 25000, nextPayment: '2026-01-15', autoBook: true })
  await d.pensions.add({ id: 'pe', name: 'Riester', type: 'riester', contribution: 5000, rhythm: 'monthly', payoutKind: 'monthly' })
  return d
}
const dump = async (d: FinanzDB) => Object.fromEntries(await Promise.all(DATA_TABLES.map(async (t) => [t, await d.table(t).toArray()])))

describe('Backup', () => {
  it('stellt alle Daten auf einem leeren Gerät exakt wieder her', async () => {
    const a = await filled('quelle')
    const b = new FinanzDB('ziel')
    const before = await dump(a)
    for (const t of DATA_TABLES) expect(before[t].length, t).toBeGreaterThan(0)
    await restoreBackup(await openBackup(await createBackup('ein gutes Passwort', a), 'ein gutes Passwort'), b)
    expect(await dump(b)).toEqual(before)
  })
  it('verrät im Klartext nichts und nutzt jedes Mal neues Salt', async () => {
    const d = await filled('klartext')
    const [x, y] = [await createBackup('passwort123', d), await createBackup('passwort123', d)]
    expect(x).not.toMatch(/Müller|Miete|Riester|accounts/)
    expect(JSON.parse(x).salt).not.toBe(JSON.parse(y).salt)
    expect(JSON.parse(x).iterations).toBeGreaterThanOrEqual(600_000)
  })
  it('lehnt falsches Passwort, veränderte und fremde Dateien ab', async () => {
    const f = await createBackup('passwort123', await filled('fehler'))
    await expect(openBackup(f, 'passwort124')).rejects.toThrow('Passwort')
    const e = JSON.parse(f)
    e.data = (e.data[0] === 'A' ? 'B' : 'A') + e.data.slice(1)
    await expect(openBackup(JSON.stringify(e), 'passwort123')).rejects.toThrow('Passwort')
    await expect(openBackup('{"a":1}', 'x')).rejects.toThrow('keine Backup-Datei')
    await expect(openBackup('Datum;Betrag', 'x')).rejects.toThrow('keine Backup-Datei')
  })
  it('lässt den Bestand unverändert, wenn das Einspielen scheitert', async () => {
    const d = await filled('abbruch')
    const before = await dump(d)
    const snap = await openBackup(await createBackup('passwort123', d), 'passwort123')
    snap.tables.pensions.push(snap.tables.pensions[0]) // doppelte ID
    await expect(restoreBackup(snap, d)).rejects.toThrow()
    expect(await dump(d)).toEqual(before)
  })
  it('erinnert nach mehr als 14 Tagen', () => {
    const day = 864e5
    expect(backupDue(0, 0, true, 14 * day)).toBeNull()
    expect(backupDue(0, 0, true, 15 * day)).toEqual({ days: 15, never: false })
    expect(backupDue(undefined, 0, true, 20 * day)?.never).toBe(true)
    expect(backupDue(undefined, 0, false, 20 * day)).toBeNull()
  })
})
