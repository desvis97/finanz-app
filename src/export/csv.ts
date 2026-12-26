import { centsToInput } from '../lib/money'
import { TITLE, type Report } from './report'

/** Texte, die mit =, +, - oder @ beginnen, würde Excel als Formel ausführen. */
export const csvCell = (s: string) => `"${(/^[=+\-@\t\r]/.test(s) ? "'" : '') + s.replace(/"/g, '""')}"`
const euro = (c: number) => centsToInput(c).replace(/(\d)(?=(\d{3})+,)/g, '$1.')

export function toCsv(r: Report): string {
  const out: string[][] = [[csvCell(TITLE)], ['Exportiert am', csvCell(r.exported)]]
  if (r.plan) {
    out.push([], ['MONATSPLAN'], ['', 'Pro Monat in €', 'Pro Jahr in €'])
    for (const [label, k] of [['Einnahmen', 'income'], ['Fixkosten', 'fixed'], ['Budgets', 'budget'], ['Übrig', 'left']] as const) out.push([label, euro(r.plan.month[k]), euro(r.plan.year[k])])
    out.push([], ['Art', 'Bezeichnung', 'Kategorie', 'Rhythmus', 'Betrag in €', 'Pro Monat in €', 'Pro Jahr in €'])
    for (const x of r.plan.sections.flatMap((s) => s.rows)) out.push([x.kind, csvCell(x.name), csvCell(x.category), x.rhythm, euro(x.amount), euro(x.month), euro(x.year)])
  }
  if (r.assets) {
    out.push([], ['VERMÖGEN'], ['Bereich', 'Bezeichnung', 'Art', 'Institut', 'Zinssatz', 'Zins oder Laufzeit bis', 'Stand', 'Wert in €'])
    for (const g of r.assets.groups) for (const x of g.rows) out.push([g.title, csvCell(x.name), x.type, csvCell(x.institution), x.rate, x.until, x.date, euro(x.amount)])
    out.push(['Nettovermögen', '', '', '', '', '', '', euro(r.assets.total)])
  }
  if (r.exemptions) {
    out.push([], ['FREISTELLUNGSAUFTRÄGE'], ['Institut', 'Betrag in €'])
    for (const x of r.exemptions.rows) out.push([csvCell(x.institution), euro(x.amount)])
    out.push(['Verteilt', euro(r.exemptions.used)], ['Höchstbetrag', euro(r.exemptions.limit)], ['Noch frei', euro(r.exemptions.free)])
  }
  return '\ufeff' + out.map((l) => l.join(';')).join('\r\n') + '\r\n'
}
