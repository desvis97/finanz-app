import { decrypt, encrypt, type Encrypted } from '../lib/crypto'
import { DATA_TABLES, dataTables, db as defaultDb, DB_VERSION, type DataTable, type FinanzDB } from './db'

const FORMAT = 'finanz-app-backup'
type Tables = Record<DataTable, { id: string }[]>
export interface Snapshot { schema: number; createdAt: number; tables: Tables }
export interface Summary { accounts: number; transactions: number; assets: number; lastBooking?: string }

async function readTables(d: FinanzDB): Promise<Tables> {
  return d.transaction('r', dataTables(d), async () => {
    const rows = await Promise.all(DATA_TABLES.map((t) => d.table(t).toArray()))
    return Object.fromEntries(DATA_TABLES.map((t, i) => [t, rows[i]])) as Tables
  })
}

export async function createBackup(password: string, d = defaultDb): Promise<string> {
  const snap: Snapshot = { schema: DB_VERSION, createdAt: Date.now(), tables: await readTables(d) }
  return JSON.stringify({ format: FORMAT, version: 1, ...(await encrypt(JSON.stringify(snap), password)) })
}

/** Entschlüsselt und prüft ein Backup, ohne etwas zu verändern. */
export async function openBackup(file: string, password: string): Promise<Snapshot> {
  let e: Encrypted & { format?: string; version?: number }
  try { e = JSON.parse(file) } catch { throw new Error('Das ist keine Backup-Datei dieser App.') }
  if (e?.format !== FORMAT || typeof e.data !== 'string' || typeof e.salt !== 'string' || typeof e.iv !== 'string') throw new Error('Das ist keine Backup-Datei dieser App.')
  if (e.version !== 1) throw new Error('Das Backup stammt aus einer neueren App-Version. Bitte aktualisiere die App zuerst.')
  if (!Number.isInteger(e.iterations) || e.iterations < 1 || e.iterations > 10_000_000) throw new Error('Die Backup-Datei ist beschädigt.')
  let text: string
  try { text = await decrypt(e, password) } catch { throw new Error('Das Passwort stimmt nicht oder die Datei ist beschädigt.') }
  const snap = JSON.parse(text) as Snapshot
  if (snap.schema > DB_VERSION) throw new Error('Das Backup stammt aus einer neueren App-Version. Bitte aktualisiere die App zuerst.')
  // Ältere Schemas hier umwandeln, sobald es DB_VERSION > 1 gibt.
  for (const t of DATA_TABLES) if (!Array.isArray(snap.tables?.[t]) || snap.tables[t].some((r) => typeof r?.id !== 'string')) throw new Error('Die Backup-Datei ist unvollständig.')
  return snap
}

/** Ersetzt den gesamten Bestand in einem Schritt. Bei einem Fehler bleibt alles beim Alten. */
export async function restoreBackup(snap: Snapshot, d = defaultDb) {
  await d.transaction('rw', dataTables(d), async () => {
    for (const t of DATA_TABLES) {
      await d.table(t).clear()
      await d.table(t).bulkAdd(snap.tables[t])
    }
  })
}

export function summarize(t: Pick<Tables, 'accounts' | 'transactions' | 'securities' | 'loans' | 'pensions'>): Summary {
  const dates = (t.transactions as unknown as { date: string }[]).map((x) => x.date).sort()
  return { accounts: t.accounts.length, transactions: t.transactions.length, assets: t.securities.length + t.loans.length + t.pensions.length, lastBooking: dates.at(-1) }
}

export const BACKUP_REMINDER_DAYS = 14
/** Tage seit dem letzten Backup; null, wenn keine Erinnerung nötig ist */
export function backupDue(lastBackupAt: number | undefined, firstUseAt: number | undefined, hasData: boolean, now = Date.now()) {
  if (!hasData) return null
  const since = lastBackupAt ?? firstUseAt
  if (since === undefined) return null
  const days = Math.floor((now - since) / 864e5)
  return days > BACKUP_REMINDER_DAYS ? { days, never: lastBackupAt === undefined } : null
}
