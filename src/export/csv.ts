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
  if (r.goals) {
    out.push([], ['SPARZIELE'], ['Bezeichnung', 'Zielbetrag in €', 'Gespart in €', 'Fortschritt in %', 'Fehlt in €', 'Bis', 'Nötig im Monat in €', 'Hinweis'])
    for (const x of r.goals.rows) out.push([csvCell(x.name), euro(x.target), euro(x.saved), String(Math.round(x.ratio * 100)), euro(x.missing), x.due, x.monthly === null ? '' : euro(x.monthly), x.note])
    for (const x of r.goals.balance) out.push([x.label, euro(x.value)])
    if (r.goals.verdict) out.push([csvCell(r.goals.verdict)])
  }
  if (r.exemptions) {
    out.push([], ['FREISTELLUNGSAUFTRÄGE'], ['Institut', 'Betrag in €'])
    for (const x of r.exemptions.rows) out.push([csvCell(x.institution), euro(x.amount)])
    out.push(['Verteilt', euro(r.exemptions.used)], ['Höchstbetrag', euro(r.exemptions.limit)], ['Noch frei', euro(r.exemptions.free)])
  }
  return '\ufeff' + out.map((l) => l.join(';')).join('\r\n') + '\r\n'
}
