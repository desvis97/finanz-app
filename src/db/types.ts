import type { Cents } from '../lib/money'
import type { ISODate } from '../lib/date'

/** Kategorie für Fixkosten und Budgets */
export interface Category { id: string; name: string; sort: number }

export type ItemKind = 'income' | 'fixed' | 'budget'
export type Rhythm = 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly'
/** Ein Posten im Monatsplan. Der Betrag ist immer positiv und gilt je Rhythmus. */
export interface PlanItem {
  id: string
  name: string
  kind: ItemKind
  amount: Cents
  rhythm: Rhythm
  /** Nur bei Fixkosten und Budgets */
  categoryId?: string
}

export type AssetType = 'giro' | 'tagesgeld' | 'festgeld' | 'bargeld' | 'etf' | 'aktie' | 'fonds' | 'krypto' | 'vorsorge' | 'sonstige' | 'kredit'
export interface Asset {
  id: string
  name: string
  type: AssetType
  institution?: string
  /** Zinssatz in % p. a. als Dezimaltext, bei Krediten der Sollzins */
  rate?: string
  /** Laufzeitende (Festgeld) oder Ende der Zinsgarantie (Tagesgeld) */
  until?: ISODate
}

/** Wert eines Vermögenswerts zu einem Tag; bei Krediten die Restschuld (positiv). Je Tag höchstens einer. */
export interface Snapshot { id: string; assetId: string; date: ISODate; value: Cents }

export interface Exemption { id: string; institution: string; amount: Cents }
export interface Setting { id: string; value: string }
export interface Meta { key: string; value: string | number }
