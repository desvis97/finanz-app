import type { Cents } from '../lib/money'
import type { ISODate } from '../lib/date'

export type AccountType = 'giro' | 'tagesgeld' | 'festgeld' | 'bargeld'
export interface Account {
  id: string
  name: string
  type: AccountType
  /** Kontostand zu Beginn von openingDate */
  openingBalance: Cents
  openingDate: ISODate
  archived: boolean
  /** Zinssatz in % p. a. als Dezimaltext */
  interestRate?: string
  maturityDate?: ISODate
}

export type Flow = 'income' | 'expense'
export interface Category {
  id: string
  name: string
  kind: Flow
  parentId?: string
  sort: number
}

export type TxType = Flow | 'transfer'
/**
 * Eine Buchung. Der Betrag ist immer positiv, die Richtung ergibt sich so:
 * Einnahme → auf accountId, Ausgabe → von accountId,
 * Umbuchung → von accountId nach toAccountId. Fehlt bei einer Umbuchung eine
 * Seite, ist die Gegenseite kein Konto, sondern ein Wertpapier oder Kredit.
 */
export interface Transaction {
  id: string
  type: TxType
  amount: Cents
  date: ISODate
  accountId?: string
  toAccountId?: string
  categoryId?: string
  payee?: string
  note?: string
  recurringId?: string
  importId?: string
  /** Fingerabdruck der Bankzeile zur Dublettenerkennung */
  importKey?: string
  securityId?: string
  tradeId?: string
  loanId?: string
  /** Buchungen, die fachlich zusammengehören (Kreditrate, Wertpapierkauf mit Gebühr) */
  groupId?: string
  createdAt: number
}

export type Rhythm = 'weekly' | 'monthly' | 'quarterly' | 'yearly'
export interface Recurring {
  id: string
  name: string
  type: TxType
  amount: Cents
  accountId: string
  toAccountId?: string
  categoryId?: string
  rhythm: Rhythm
  startDate: ISODate
  endDate?: ISODate
  /** Bis einschließlich diesem Tag wurden Fälligkeiten bereits gebucht. */
  postedThrough?: ISODate
  paused: boolean
}

export interface Rule {
  id: string
  pattern: string
  categoryId: string
}

export interface CsvMapping {
  headerRow: number
  delimiter: string
  date: number
  amount: number
  /** Getrennte Soll-Spalte; dann ist amount die Haben-Spalte. */
  debit?: number
  /** Spalte mit S/H-Kennzeichen */
  sign?: number
  payee?: number
  purpose?: number
  currency?: number
}
export interface ImportProfile {
  id: string
  name: string
  /** Kopfzeile zur Wiedererkennung */
  header: string[]
  mapping: CsvMapping
}
export interface ImportRun {
  id: string
  accountId: string
  fileName: string
  count: number
  createdAt: number
}

export type SecurityType = 'etf' | 'aktie' | 'fonds' | 'krypto' | 'sonstige'
export interface Security {
  id: string
  name: string
  symbol?: string
  type: SecurityType
}
export interface Trade {
  id: string
  securityId: string
  type: 'buy' | 'sell'
  date: ISODate
  /** Dezimaltext */
  quantity: string
  /** Kurs je Stück in EUR als Dezimaltext */
  price: string
  fees: Cents
  taxes: Cents
  accountId?: string
}

/** Kurs eines Wertpapiers oder Wert eines Vorsorgevertrags in EUR zu einem Tag */
export interface Valuation {
  id: string
  refId: string
  date: ISODate
  value: string
}

export interface Loan {
  id: string
  name: string
  /** Restschuld zu Beginn von openingDate */
  openingBalance: Cents
  openingDate: ISODate
  interestRate: string
  payment: Cents
  nextPayment: ISODate
  accountId?: string
  autoBook: boolean
  postedThrough?: ISODate
}

export type PensionType = 'riester' | 'leben' | 'renten' | 'bav' | 'sonstige'
export interface Pension {
  id: string
  name: string
  type: PensionType
  provider?: string
  contribution: Cents
  rhythm: Rhythm
  maturityDate?: ISODate
  expectedPayout?: Cents
  payoutKind: 'once' | 'monthly'
}

export interface Meta {
  key: string
  value: string | number
}
