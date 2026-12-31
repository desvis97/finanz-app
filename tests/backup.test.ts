import { describe, expect, it } from 'vitest'
import { backupDue, createBackup, openBackup, restoreBackup } from '../src/db/backup'
import { encrypt } from '../src/lib/crypto'
import { DATA_TABLES, FinanzDB } from '../src/db/db'

/** Je Tabelle mindestens ein Datensatz mit Umlauten und optionalen Feldern */
async function filled(name: string) {
  const d = new FinanzDB(name)
  await d.items.bulkAdd([{ id: 'm', name: 'Miete "warm"; €', kind: 'fixed', amount: 90000, rhythm: 'monthly', categoryId: 'cat-wohnen', extras: [{ name: 'Service', amount: 1500, rhythm: 'quarterly' }] }, { id: 'g', name: 'Gehalt', kind: 'income', amount: 99_999_999_999, rhythm: 'yearly' }])
  await d.assets.bulkAdd([{ id: 'a', name: 'Girokonto Müller 🏦', type: 'tagesgeld', institution: 'Bank', rate: '2.75', until: '2026-12-31' }, { id: 'b', name: 'Bargeld', type: 'bargeld' }, { id: 'w', name: 'Zuwachs', type: 'wachstum', reserve: true, until: '2027-01-01', stairs: { amount: 500000, start: '2025-01-01', rates: ['1', '2.5'], payout: false } }])
  await d.snapshots.add({ id: 'a:2026-02-01', assetId: 'a', date: '2026-02-01', value: -12345 })
  await d.exemptions.add({ id: 'e', institution: 'Bank', amount: 80100 })
  await d.goals.add({ id: 'z', name: 'Urlaub', target: 200000, due: '2027-06-30', assetIds: ['a'] })
  await d.settings.add({ id: 'exemptionMode', value: 'joint' })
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
  it('öffnet Backups von vor den Sparzielen', async () => {
    const snap = { schema: 2, createdAt: 1, tables: { items: [], categories: [], assets: [{ id: 'a' }], snapshots: [], exemptions: [], settings: [] } }
    const s = await openBackup(JSON.stringify({ format: 'finanz-app-backup', version: 1, ...(await encrypt(JSON.stringify(snap), 'passwort123')) }), 'passwort123')
    expect([s.schema, s.tables.goals, s.tables.assets.length]).toEqual([3, [], 1])
  })
  it('verrät im Klartext nichts und nutzt jedes Mal neues Salt', async () => {
    const d = await filled('klartext')
    const [x, y] = [await createBackup('passwort123', d), await createBackup('passwort123', d)]
    expect(x).not.toMatch(/Müller|Miete|assets/)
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
    snap.tables.settings.push(snap.tables.settings[0]) // doppelte ID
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
