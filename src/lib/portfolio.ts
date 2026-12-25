import Decimal from 'decimal.js'
import type { Security, Trade, Valuation } from '../db/types'
import type { ISODate } from './date'
import { roundCents, valueCents } from './money'

export interface Position {
  quantity: Decimal
  /** Einstandswert des Bestands in Cent, ohne Gebühren */
  cost: number
  /** Durchschnittlicher Einstandspreis je Stück in EUR */
  average: Decimal | null
  /** Gewinn aus Verkäufen in Cent, ohne Gebühren und Steuern */
  realized: number
}

/** Käufe vor Verkäufen am selben Tag */
export const chronological = (t: Trade[]) => [...t].sort((a, b) => (a.date !== b.date ? (a.date < b.date ? -1 : 1) : a.type === b.type ? 0 : a.type === 'buy' ? -1 : 1))

/** Bestand nach der Durchschnittsmethode. Wirft, wenn mehr verkauft wird als vorhanden ist. */
export function position(trades: Trade[], until: ISODate = '9999-12-31', strict = true): Position {
  let quantity = new Decimal(0)
  let cost = new Decimal(0) // in EUR, ungerundet
  let realized = new Decimal(0)
  for (const t of chronological(trades)) {
    if (t.date > until) break
    let q = new Decimal(t.quantity)
    // Anzeige: lieber begrenzen als abstürzen
    if (!strict && t.type === 'sell') q = Decimal.min(q, quantity)
    if (q.isZero()) continue
    const value = q.times(t.price)
    if (t.type === 'buy') {
      quantity = quantity.plus(q)
      cost = cost.plus(value)
    } else {
      if (q.gt(quantity)) throw new Error('Es würden mehr Stücke verkauft, als zu diesem Zeitpunkt vorhanden sind.')
      const share = q.eq(quantity) ? cost : cost.times(q).div(quantity)
      realized = realized.plus(value.minus(share))
      cost = cost.minus(share)
      quantity = quantity.minus(q)
    }
  }
  return { quantity, cost: roundCents(cost.times(100)), average: quantity.gt(0) ? cost.div(quantity) : null, realized: roundCents(realized.times(100)) }
}

/** Letzter bekannter Kurs bis `date`: gepflegter Kurs oder Kurs eines Geschäfts */
export function priceAt(refId: string, trades: Trade[], valuations: Valuation[], date: ISODate): { price: string; date: ISODate } | null {
  let best: { price: string; date: ISODate } | null = null
  for (const t of trades) if (t.securityId === refId && t.date <= date && (!best || t.date >= best.date)) best = { price: t.price, date: t.date }
  for (const v of valuations) if (v.refId === refId && v.date <= date && (!best || v.date >= best.date)) best = { price: v.value, date: v.date }
  return best
}

export interface Holding extends Position {
  security: Security
  price: { price: string; date: ISODate } | null
  value: number
  gain: number
  gainRatio: number | null
}
export function holdings(securities: Security[], trades: Trade[], valuations: Valuation[], date: ISODate): Holding[] {
  return securities.map((security) => {
    const own = trades.filter((t) => t.securityId === security.id)
    const p = position(own, date, false)
    const price = priceAt(security.id, own, valuations, date)
    const value = price ? valueCents(p.quantity, price.price) : 0
    const gain = value - p.cost
    return { ...p, security, price, value, gain, gainRatio: p.cost > 0 ? gain / p.cost : null }
  })
}
