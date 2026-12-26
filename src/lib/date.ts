/** Kalendertage als ISO-Text (JJJJ-MM-TT), ohne Uhrzeit und Zeitzone. */
export type ISODate = string

const p2 = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number): ISODate => `${String(y).padStart(4, '0')}-${p2(m)}-${p2(d)}`
export const parts = (d: ISODate) => d.split('-').map(Number) as [number, number, number]
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate()

export const today = (): ISODate => {
  const n = new Date()
  return iso(n.getFullYear(), n.getMonth() + 1, n.getDate())
}

export function isValidDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, m, d] = parts(s)
  return y >= 1900 && y <= 2200 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m)
}

const utc = (d: ISODate) => {
  const [y, m, day] = parts(d)
  return Date.UTC(y, m - 1, day)
}
export const diffDays = (a: ISODate, b: ISODate) => Math.round((utc(b) - utc(a)) / 864e5)

/** Addiert Monate; der Tag wird auf das Monatsende begrenzt (31.01. + 1 → 28./29.02.). */
export function addMonths(d: ISODate, n: number): ISODate {
  const [y, m, day] = parts(d)
  const total = y * 12 + (m - 1) + n
  const ny = Math.floor(total / 12)
  const nm = (total % 12) + 1
  return iso(ny, nm, Math.min(day, daysInMonth(ny, nm)))
}

export const monthOf = (d: ISODate) => d.slice(0, 7)
export const monthStart = (month: string): ISODate => month + '-01'
export const monthEnd = (month: string): ISODate => {
  const [y, m] = month.split('-').map(Number)
  return iso(y, m, daysInMonth(y, m))
}
export const shiftMonth = (month: string, n: number) => addMonths(month + '-01', n).slice(0, 7)

export const formatDate = (d: ISODate) => d.split('-').reverse().join('.')
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('de-DE', { ...o, timeZone: 'UTC' })
const long = fmt({ month: 'long', year: 'numeric' })
const short = fmt({ month: 'short', year: '2-digit' })
export const formatMonth = (month: string) => long.format(utc(month + '-01'))
export const formatMonthShort = (month: string) => short.format(utc(month + '-01'))
