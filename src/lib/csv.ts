import Papa from 'papaparse'
import type { CsvMapping } from '../db/types'
import { parseDate, type ISODate } from './date'
import { parseCents } from './money'

/** UTF-8, sonst Windows-1252 (übliche Kodierung deutscher Bankexporte) */
export function decodeCsv(buffer: ArrayBuffer): string {
  const b = new Uint8Array(buffer)
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder('utf-16le').decode(b)
  try { return new TextDecoder('utf-8', { fatal: true }).decode(b) } catch { return new TextDecoder('windows-1252').decode(b) }
}

const split = (text: string, delimiter: string) =>
  (Papa.parse<string[]>(text, { delimiter, skipEmptyLines: false }).data).map((r) => r.map((c) => c.trim()))

const DATE = /^(buchungstag|buchungsdatum|buchung|datum|wertstellung|valuta(datum)?|date|booking date)/i
const AMOUNT = /^(betrag|umsatz(?!art|typ)|haben|gutschrift|amount)/i
const DEBIT = /^(soll|lastschrift|belastung)\b(?!.*haben)/i
const PAYEE = /(name zahlungsbeteiligter|beg[üu]nstigt|empf[äa]nger|auftraggeber|zahlungspflichtig|gegenpartei|payee|^name)/i
const PURPOSE = /(verwendungszweck|zweck|beschreibung|buchungsdetails|^text|buchungstext|vorgang)/i
const SIGN = /^(s\/h|soll\/haben|kennzeichen|umsatz s\/h)/i
const CURRENCY = /^(w[äa]hrung|waehrung|currency)/i

export interface CsvTable { delimiter: string; headerRow: number; header: string[]; rows: string[][] }

/** Findet Trennzeichen und Kopfzeile, auch wenn davor noch Kontoinformationen stehen. */
export function readTable(text: string, force?: { delimiter: string; headerRow: number }): CsvTable {
  const build = (delimiter: string, headerRow: number, all = split(text, delimiter)): CsvTable => ({
    delimiter, headerRow, header: all[headerRow] ?? [], rows: all.slice(headerRow + 1).filter((r) => r.some(Boolean)),
  })
  if (force) return build(force.delimiter, force.headerRow)
  let best: { score: number; table: CsvTable } | null = null
  for (const d of [';', ',', '\t', '|']) {
    const all = split(text, d)
    all.slice(0, 40).forEach((row, i) => {
      if (row.length < 2) return
      const next = all.slice(i + 1, i + 6).filter((r) => r.length > 1)
      const dated = next.filter((r) => r.some((c) => parseDate(c))).length
      const hits = [DATE, AMOUNT, PAYEE, PURPOSE].filter((re) => row.some((c) => re.test(c))).length + (row.some((c) => DEBIT.test(c)) ? 1 : 0)
      const isData = row.some((c) => parseDate(c)) ? 6 : 0
      const score = hits * 3 + dated * 2 + Math.min(row.length, 20) / 20 - isData
      if (!best || score > best.score) best = { score, table: build(d, i, all) }
    })
  }
  if (!best) throw new Error('In der Datei wurde keine Tabelle gefunden.')
  return (best as { table: CsvTable }).table
}

const find = (h: string[], re: RegExp) => { const i = h.findIndex((c) => re.test(c)); return i < 0 ? undefined : i }

export function guessMapping(t: CsvTable): CsvMapping {
  const h = t.header
  const debit = find(h, DEBIT)
  const col = (test: (c: string) => boolean) => { const i = h.findIndex((_, c) => t.rows.slice(0, 5).some((r) => test(r[c] ?? ''))); return i < 0 ? 0 : i }
  return {
    headerRow: t.headerRow, delimiter: t.delimiter,
    date: find(h, /^buchungs(tag|datum)/i) ?? find(h, DATE) ?? col((c) => parseDate(c) !== null),
    amount: (debit !== undefined ? find(h, /^(haben|gutschrift)/i) : undefined) ?? find(h, AMOUNT) ?? col((c) => parseCents(c) !== null && !parseDate(c)),
    debit, sign: find(h, SIGN), payee: find(h, PAYEE), purpose: find(h, /verwendungszweck/i) ?? find(h, PURPOSE), currency: find(h, CURRENCY),
  }
}

export interface CsvRow {
  /** Zeilennummer innerhalb der Tabelle, ab 1 */
  line: number
  date: ISODate
  /** Mit Vorzeichen: negativ = Abgang */
  amount: number
  payee: string
  purpose: string
}
export interface CsvProblem { line: number; reason: string; text: string }

export function mapRows(t: CsvTable, m: CsvMapping): { rows: CsvRow[]; problems: CsvProblem[] } {
  const rows: CsvRow[] = []
  const problems: CsvProblem[] = []
  t.rows.forEach((r, i) => {
    const line = i + 1
    const fail = (reason: string) => problems.push({ line, reason, text: r.filter(Boolean).join(' · ') })
    const date = parseDate(r[m.date] ?? '')
    if (!date) return fail('Kein lesbares Datum')
    const currency = m.currency !== undefined ? (r[m.currency] ?? '').toUpperCase() : ''
    if (currency && currency !== 'EUR' && currency !== '€') return fail(`Fremdwährung ${currency}`)
    let amount: number | null
    const main = r[m.amount] ?? ''
    if (m.debit !== undefined) {
      const debit = r[m.debit] ?? ''
      const minus = debit ? parseCents(debit) : 0
      const plus = main ? parseCents(main) : 0
      amount = minus === null || plus === null || (!debit && !main) ? null : Math.abs(plus) - Math.abs(minus)
    } else {
      amount = parseCents(main)
      if (amount !== null && m.sign !== undefined) {
        const s = (r[m.sign] ?? '').trim().toUpperCase()
        if (/^(S|SOLL|D)$/.test(s)) amount = -Math.abs(amount)
        else if (/^(H|HABEN|C)$/.test(s)) amount = Math.abs(amount)
      }
    }
    if (amount === null) return fail('Kein lesbarer Betrag')
    if (amount === 0) return fail('Betrag ist 0')
    const clean = (c?: number) => (c === undefined ? '' : (r[c] ?? '').replace(/\s+/g, ' ').trim())
    rows.push({ line, date, amount, payee: clean(m.payee), purpose: clean(m.purpose) })
  })
  return { rows, problems }
}

/** Fester Fingerabdruck einer Bankzeile. Er bleibt an der Buchung, auch wenn du sie später bearbeitest. */
export const rowKey = (r: Pick<CsvRow, 'date' | 'amount' | 'payee' | 'purpose'>) =>
  [r.date, r.amount, `${r.payee}|${r.purpose}`.toLowerCase().replace(/\s+/g, '')].join('|')
