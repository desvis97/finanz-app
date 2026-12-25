import type { Data } from '../data'
import { balanceAt } from './balance'
import { addDays, diffDays, formatDate, monthEnd, monthStart, type ISODate } from './date'
import { formatEuro } from './money'
import { pensionValue } from './networth'
import { holdings } from './portfolio'
import { byCategory, fullMonths } from './reports'
import { upcoming } from './upcoming'

export interface Insight { tone: 'warn' | 'info'; text: string; action: string; to: string }

/** Hinweise, die jetzt Aufmerksamkeit verdienen; das Dringendste zuerst */
export function insights(d: Data, today: ISODate): Insight[] {
  const out: Insight[] = []

  // Reicht das Guthaben für die Zahlungen der nächsten 30 Tage?
  const due = upcoming(d, today, 30)
  for (const a of d.accounts) {
    if (a.archived) continue
    const start = balanceAt(a, d.transactions, today)
    let b = start
    for (const u of due) {
      if (u.accountId === a.id) b += u.type === 'income' ? u.amount : -u.amount
      if (u.toAccountId === a.id) b += u.amount
      if (b < 0 && start >= 0) {
        out.push({ tone: 'warn', text: `„${a.name}“ rutscht durch anstehende Zahlungen am ${formatDate(u.date)} voraussichtlich auf ${formatEuro(b)}.`, action: 'Zahlungen ansehen', to: '/dauerbuchungen' })
        break
      }
    }
    if (start < 0) out.push({ tone: 'warn', text: `„${a.name}“ ist mit ${formatEuro(-start)} im Minus.`, action: 'Buchungen ansehen', to: `/buchungen?accountId=${a.id}` })
  }

  for (const a of d.accounts) {
    if (a.archived || !a.maturityDate) continue
    const days = diffDays(today, a.maturityDate)
    if (days <= 30) out.push({ tone: 'warn', text: days < 0 ? `Die Laufzeit von „${a.name}“ ist seit ${formatDate(a.maturityDate)} abgelaufen.` : `„${a.name}“ läuft am ${formatDate(a.maturityDate)} aus. Prüfe, wie es weitergeht.`, action: 'Konto ansehen', to: '/vermoegen' })
  }

  // Auffällige Kategorie im letzten vollen Monat gegenüber den drei Monaten davor
  // (ohne Dauerbuchungen: Quartals- und Jahresbeiträge sind keine Überraschung)
  const months = fullMonths(d.transactions, today, 4)
  const free = d.transactions.filter((t) => !t.recurringId && !t.loanId)
  if (months.length === 4) {
    const last = months[3]
    const before = byCategory(free, d.categoryById, 'expense', monthStart(months[0]), monthEnd(months[2]))
    const top = byCategory(free, d.categoryById, 'expense', monthStart(last), monthEnd(last))
      .map((c) => ({ ...c, avg: (before.find((b) => b.id === c.id)?.amount ?? 0) / 3 }))
      .filter((c) => c.id !== 'none' && c.avg > 0 && c.amount > c.avg * 1.3 && c.amount - c.avg >= 5000)
      .sort((a, b) => b.amount - b.avg - (a.amount - a.avg))[0]
    if (top) out.push({ tone: 'info', text: `${top.name}: Im letzten Monat hast du ${formatEuro(Math.round(top.amount - top.avg))} mehr ausgegeben als im Schnitt der drei Monate davor.`, action: 'Buchungen ansehen', to: `/buchungen?categoryId=${top.id}&from=${monthStart(last)}&to=${monthEnd(last)}` })
  }

  const open = d.transactions.filter((t) => t.type !== 'transfer' && !t.categoryId && t.date >= addDays(today, -90)).length
  if (open) out.push({ tone: 'info', text: `${open} ${open === 1 ? 'Buchung hat' : 'Buchungen haben'} noch keine Kategorie. Auswertungen werden damit genauer.`, action: 'Zuordnen', to: `/buchungen?categoryId=none&from=${addDays(today, -90)}` })

  const stale = holdings(d.securities, d.trades, d.valuations, today).filter((h) => h.quantity.gt(0) && h.price && diffDays(h.price.date, today) > 30)
  if (stale.length) out.push({ tone: 'info', text: `${stale.length === 1 ? `Der Kurs von „${stale[0].security.name}“ ist` : `${stale.length} Kurse sind`} älter als 30 Tage.`, action: 'Kurse pflegen', to: '/vermoegen' })

  const old = d.pensions.filter((p) => { const v = pensionValue(p.id, d, today); return v && diffDays(v.date, today) > 365 })
  if (old.length) out.push({ tone: 'info', text: `Der Wert von „${old[0].name}“${old.length > 1 ? ` und ${old.length - 1} weiteren Verträgen` : ''} ist über ein Jahr alt.`, action: 'Aktualisieren', to: '/vermoegen' })
  return out
}
