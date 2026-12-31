import type { Cents } from '../lib/money'
import type { ISODate } from '../lib/date'

/** Kategorie für Fixkosten und Budgets */
export interface Category { id: string; name: string; sort: number }

export type ItemKind = 'income' | 'fixed' | 'budget'
export type Rhythm = 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly'
/** Zusätzlicher Betrag eines Postens in eigenem Rhythmus, z. B. Servicegebühr im Fitnessstudio */
export interface Extra { name: string; amount: Cents; rhythm: Rhythm }
/** Ein Posten im Monatsplan. Der Betrag ist immer positiv und gilt je Rhythmus. */
export interface PlanItem {
  id: string
  name: string
  kind: ItemKind
  amount: Cents
  rhythm: Rhythm
  /** Nur bei Fixkosten und Budgets */
  categoryId?: string
  extras?: Extra[]
}

export type AssetType = 'giro' | 'tagesgeld' | 'festgeld' | 'wachstum' | 'bargeld' | 'etf' | 'aktie' | 'fonds' | 'krypto' | 'vorsorge' | 'sonstige' | 'kredit'
/** Anlage mit fester Laufzeit und eigenem Zinssatz für jedes Jahr */
export interface Stairs {
  /** Anlagebetrag zu Beginn */
  amount: Cents
  start: ISODate
  /** Ein Zinssatz je Sparjahr, in % p. a. als Dezimaltext */
  rates: string[]
  /** true: Zinsen werden jährlich ausgezahlt, sonst angesammelt */
  payout: boolean
}
export interface Asset {
  id: string
  name: string
  type: AssetType
  institution?: string
  /** Zinssatz in % p. a. als Dezimaltext, bei Krediten der Sollzins */
  rate?: string
  /** Laufzeitende (Festgeld) oder Ende der Zinsgarantie (Tagesgeld) */
  until?: ISODate
  /** Zählt zusätzlich zum Notgroschen; Girokonto, Tagesgeld und Bargeld zählen immer */
  reserve?: true
  /** Nur bei Wachstumssparen; `until` ist dann das daraus berechnete Laufzeitende */
  stairs?: Stairs
}

/** Wert eines Vermögenswerts zu einem Tag; bei Krediten die Restschuld (positiv). Je Tag höchstens einer. */
export interface Snapshot { id: string; assetId: string; date: ISODate; value: Cents }

export interface Exemption { id: string; institution: string; amount: Cents }
/** Sparziel. Der Fortschritt kommt aus verknüpften Vermögenswerten oder aus `saved`. */
export interface Goal { id: string; name: string; target: Cents; due?: ISODate; assetIds?: string[]; saved?: Cents }
export interface Setting { id: string; value: string }
export interface Meta { key: string; value: string | number }
