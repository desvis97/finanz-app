import Decimal from 'decimal.js'
import type { Asset, AssetType, Exemption, Snapshot } from '../db/types'
import { diffDays, monthEnd, monthOf, shiftMonth, type ISODate } from './date'
import { roundCents } from './money'
import { currentStep } from './stairs'

export type AssetClass = 'accounts' | 'securities' | 'crypto' | 'pensions' | 'other' | 'debts'
export const classes: [AssetClass, string][] = [
  ['accounts', 'Konten und Bargeld'], ['securities', 'Wertpapiere'], ['crypto', 'Krypto'], ['pensions', 'Vorsorge'], ['other', 'Sonstiges Vermögen'], ['debts', 'Kredite'],
]
/** `taxed`: Zinsen oder Erträge, für die ein Freistellungsauftrag sinnvoll ist */
export const assetTypes: Record<AssetType, { label: string; cls: AssetClass; value: string; taxed?: boolean; /** Feld für den Zinssatz */ rate?: string; /** Feld für das Enddatum */ until?: string }> = {
  giro: { label: 'Girokonto', cls: 'accounts', value: 'Kontostand', rate: 'Zinssatz in % p. a.' },
  tagesgeld: { label: 'Tagesgeld', cls: 'accounts', value: 'Kontostand', taxed: true, rate: 'Zinssatz in % p. a.', until: 'Zins garantiert bis' },
  festgeld: { label: 'Festgeld', cls: 'accounts', value: 'Kontostand', taxed: true, rate: 'Zinssatz in % p. a.', until: 'Laufzeit bis' },
  wachstum: { label: 'Wachstumssparen', cls: 'accounts', value: 'Guthaben', taxed: true, until: 'Laufzeit bis' },
  bargeld: { label: 'Bargeld', cls: 'accounts', value: 'Betrag' },
  etf: { label: 'ETF', cls: 'securities', value: 'Kurswert', taxed: true },
  aktie: { label: 'Aktie', cls: 'securities', value: 'Kurswert', taxed: true },
  fonds: { label: 'Fonds', cls: 'securities', value: 'Kurswert', taxed: true },
  krypto: { label: 'Krypto', cls: 'crypto', value: 'Kurswert' },
  vorsorge: { label: 'Vorsorge', cls: 'pensions', value: 'Aktueller Wert' },
  sonstige: { label: 'Sonstiges', cls: 'other', value: 'Aktueller Wert' },
  kredit: { label: 'Kredit', cls: 'debts', value: 'Restschuld', rate: 'Sollzins in % p. a.' },
}

/** Schnell verfügbar und deshalb immer Teil des Notgroschens */
export const isLiquid = (type: AssetType) => type === 'giro' || type === 'tagesgeld' || type === 'bargeld'
/** Was beim Zählen als Notgroschen zu bedenken ist */
export function reserveNote(type: AssetType) {
  if (assetTypes[type].cls === 'securities' || type === 'krypto') return 'Der Wert kann schwanken. Gerade wenn du das Geld brauchst, kann er niedriger sein.'
  if (type === 'vorsorge') return 'Vorsorge ist meist bis zum Ruhestand gebunden. Prüfe, ob du vorher an das Geld kommst.'
  if (type === 'festgeld' || type === 'wachstum') return 'Prüfe im Vertrag, ob und mit welcher Frist du vorzeitig an das Geld kommst.'
  return 'Prüfe, wie schnell du daraus Geld machen kannst.'
}

/** Letzter Stand bis einschließlich `date` */
export function latest(assetId: string, snapshots: Snapshot[], date: ISODate): Snapshot | undefined {
  let best: Snapshot | undefined
  for (const s of snapshots) if (s.assetId === assetId && s.date <= date && (!best || s.date > best.date)) best = s
  return best
}

export interface AssetRow { asset: Asset; value: number; date?: ISODate; /** Zinssatz am betrachteten Tag */ rate?: string; /** Zinsen des laufenden Sparjahrs aus der Zinstreppe */ interest?: number }
export const assetRows = (d: { assets: Asset[]; snapshots: Snapshot[] }, date: ISODate): AssetRow[] =>
  d.assets.map((asset) => { const s = latest(asset.id, d.snapshots, date); const step = asset.stairs && currentStep(asset.stairs, date); return { asset, value: s?.value ?? 0, date: s?.date, rate: asset.stairs ? step?.rate : asset.rate, interest: step?.interest } })

/** Geschätzte Zinsen eines Jahres in Cent, vor Steuern; bei Krediten die Zinskosten */
export const yearlyInterest = (r: AssetRow) => (r.rate && r.value > 0 ? r.interest ?? roundCents(new Decimal(r.value).times(r.rate).div(100)) : 0)
export function interestTotals(rows: AssetRow[]) {
  const sum = (debt: boolean) => rows.filter((r) => (r.asset.type === 'kredit') === debt).reduce((s, r) => s + yearlyInterest(r), 0)
  return { earned: sum(false), paid: sum(true) }
}

export const ENDING_DAYS = 30
/** Posten, deren Zins oder Laufzeit bald endet oder schon geendet hat, der früheste zuerst */
export const ending = (rows: AssetRow[], today: ISODate) =>
  rows.filter((r) => r.asset.until && r.value > 0 && diffDays(today, r.asset.until) <= ENDING_DAYS).sort((a, b) => (a.asset.until! < b.asset.until! ? -1 : 1))

export interface NetWorth { by: Record<AssetClass, number>; assets: number; debts: number; total: number }
export function netWorth(rows: AssetRow[]): NetWorth {
  const by: NetWorth['by'] = { accounts: 0, securities: 0, crypto: 0, pensions: 0, other: 0, debts: 0 }
  for (const r of rows) by[assetTypes[r.asset.type].cls] += r.value
  const assets = by.accounts + by.securities + by.crypto + by.pensions + by.other
  return { by, assets, debts: by.debts, total: assets - by.debts }
}

/** Nettovermögen je Monatsende, ab dem ersten erfassten Stand */
export function history(d: { assets: Asset[]; snapshots: Snapshot[] }, today: ISODate, months = 24) {
  const first = d.snapshots.reduce((a, s) => (s.date < a ? s.date : a), today)
  const out: { month: string; total: number }[] = []
  for (let i = months - 1; i >= 0; i--) {
    const month = shiftMonth(monthOf(today), -i)
    if (monthEnd(month) >= first) out.push({ month, total: netWorth(assetRows(d, i ? monthEnd(month) : today)).total })
  }
  return out
}

/** Vergleich von Institutsnamen ohne Rücksicht auf Groß- und Kleinschreibung */
export const sameName = (a: string, b: string) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de')

/** Sparerpauschbetrag nach § 20 Abs. 9 EStG, seit 2023 */
export const exemptionLimit = (joint: boolean) => (joint ? 200_000 : 100_000)
export function exemptionStatus(d: { exemptions: Exemption[]; assets: Asset[]; snapshots: Snapshot[]; joint: boolean }, today: ISODate) {
  const limit = exemptionLimit(d.joint)
  const used = d.exemptions.reduce((s, e) => s + e.amount, 0)
  const missing: string[] = []
  /** Erwartete Zinsen je Institut, soweit Zinssätze eingetragen sind */
  const interest: { institution: string; amount: number }[] = []
  for (const row of assetRows(d, today)) {
    const { asset, value } = row
    const name = asset.institution
    const earned = asset.type === 'kredit' ? 0 : yearlyInterest(row)
    if (name && earned > 0) {
      const known = interest.find((x) => sameName(x.institution, name))
      if (known) known.amount += earned
      else interest.push({ institution: name, amount: earned })
    }
    if (name && value > 0 && (assetTypes[asset.type].taxed || earned > 0) && ![...d.exemptions.map((e) => e.institution), ...missing].some((x) => sameName(x, name))) missing.push(name)
  }
  const expected = (institution: string) => interest.find((x) => sameName(x.institution, institution))?.amount ?? 0
  /** Aufträge, die für die erwarteten Zinsen nicht reichen; Fehlbetrag in vollen Euro aufgerundet */
  const short = d.exemptions.map((e) => ({ institution: e.institution, interest: expected(e.institution), missing: Math.ceil((expected(e.institution) - e.amount) / 100) * 100 })).filter((x) => x.missing > 0)
  return { limit, used, free: limit - used, missing, expected, short }
}
