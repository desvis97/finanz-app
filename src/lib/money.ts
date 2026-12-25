import Decimal from 'decimal.js'

/** Geldbeträge sind überall ganze Cent. */
export type Cents = number

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const eurRound = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })

export const formatEuro = (c: Cents) => eur.format((c === 0 ? 0 : c) / 100)
export const formatEuroShort = (c: Cents) => eurRound.format(Math.round(c / 100) || 0)
export const formatSigned = (c: Cents) => (c > 0 ? '+' : '') + formatEuro(c)
export const formatPercent = (ratio: number, digits = 1) =>
  new Intl.NumberFormat('de-DE', { style: 'percent', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(ratio)
export const formatDecimal = (d: Decimal.Value, digits = 8) =>
  new Intl.NumberFormat('de-DE', { maximumFractionDigits: digits }).format(new Decimal(d).toString() as unknown as number)

/** Cent als Eingabetext, z. B. 123456 → "1234,56" */
export const centsToInput = (c: Cents) => new Decimal(c).div(100).toFixed(2).replace('.', ',')
export const decimalToInput = (d: string) => d.replace('.', ',')

/**
 * Liest eine Zahl in deutscher oder englischer Schreibweise.
 * Stehen beide Trennzeichen im Text, ist das letzte das Dezimalzeichen.
 * Ein einzelner Punkt vor genau drei Ziffern gilt als Tausenderpunkt.
 */
export function parseNumber(input: string, dotIsDecimal = false): Decimal | null {
  let s = input.trim().replace(/[\s\u00a0\u202f']/g, '').replace(/€|EUR/gi, '').replace(/[−–]/g, '-')
  if (/^[^-]+-$/.test(s)) s = '-' + s.slice(0, -1)
  const m = /^([+-]?)([\d.,]+)$/.exec(s)
  if (!m || !/\d/.test(m[2])) return null
  let n = m[2]
  const comma = n.lastIndexOf(',')
  const dot = n.lastIndexOf('.')
  if (comma >= 0 && dot >= 0) {
    const [dec, thou] = comma > dot ? [',', '.'] : ['.', ',']
    const [int, frac, ...rest] = n.split(dec)
    if (rest.length || frac.includes(thou) || !grouped(int, thou)) return null
    n = int.split(thou).join('') + '.' + frac
  } else if (comma >= 0) {
    if (n.indexOf(',') !== comma) return null
    n = n.replace(',', '.')
  } else if (dot >= 0 && !dotIsDecimal && grouped(n, '.')) {
    n = n.split('.').join('')
  } else if (n.indexOf('.') !== dot) {
    return null
  }
  if (n.startsWith('.')) n = '0' + n
  if (n.endsWith('.')) n = n.slice(0, -1)
  return new Decimal((m[1] === '-' ? '-' : '') + n)
}

const grouped = (s: string, sep: string) => {
  const parts = s.split(sep)
  return parts.length > 1 && /^[1-9]\d{0,2}$/.test(parts[0]) && parts.slice(1).every((p) => /^\d{3}$/.test(p))
}

/** Liest einen Betrag in Cent. Mehr als zwei Nachkommastellen sind ungültig. */
export function parseCents(input: string): Cents | null {
  const d = parseNumber(input)
  if (!d) return null
  const c = d.times(100)
  if (!c.isInteger() || c.abs().gt(1e14)) return null
  return c.toNumber() || 0
}

export const roundCents = (d: Decimal) => d.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber() || 0
/** Stückzahl × Kurs (EUR) in Cent */
export const valueCents = (qty: Decimal.Value, price: Decimal.Value) => roundCents(new Decimal(qty).times(price).times(100))
