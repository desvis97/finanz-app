import { formatDate } from '../lib/date'
import { centsToInput } from '../lib/money'
import { reportFacts, TITLE, type Report } from './report'

/** Texte, die mit =, +, - oder @ beginnen, würde Excel als Formel ausführen. */
export const csvCell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
const euro = (c: number) => centsToInput(c).replace(/(\d)(?=(\d{3})+,)/g, '$1.')

export function toCsv(r: Report): string {
  const f = reportFacts(r)
  const out: string[][] = [[csvCell(TITLE)], ['Exportiert am', csvCell(f.exported)]]
  if (r.rows) {
    out.push(['Zeitraum', csvCell(f.period)], ['Konto', csvCell(r.account)])
    if (r.income !== null) out.push(['Einnahmen in €', euro(r.income)])
    if (r.expense !== null) out.push(['Ausgaben in €', euro(-r.expense)])
    if (f.surplus !== null) out.push(['Überschuss in €', euro(f.surplus)])
    out.push([], ['BUCHUNGEN'], ['Datum', 'Art', 'Betrag in €', 'Kategorie', 'Konto', 'Empfänger', 'Notiz'])
    for (const x of r.rows) out.push([formatDate(x.date), x.type, euro(x.amount), ...[x.category, x.account, x.payee, x.note].map(csvCell)])
  }
  if (r.assets) {
    out.push([], [csvCell(`VERMÖGENSWERTE am ${formatDate(r.assets.date)}`)], ['Bereich', 'Bezeichnung', 'Wert in €', 'Details'])
    for (const g of r.assets.groups) for (const x of g.rows) out.push([csvCell(g.title), csvCell(x.name), euro(x.amount), csvCell(x.detail)])
    out.push(['Nettovermögen', '', euro(r.assets.total)])
  }
  return '\ufeff' + out.map((l) => l.join(';')).join('\r\n') + '\r\n'
}
