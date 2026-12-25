import type { Data } from '../data'
import { balanceAt, sumFlows } from './balance'
import { addDays, addMonths, monthOf, monthStart, type ISODate } from './date'
import { loanBalance } from './loan'
import { netWorthAt } from './networth'
import { holdings } from './portfolio'
import { fullMonths, monthlyAverage, monthlyFlows } from './reports'
import { nextDue, perYear } from './schedule'

export type Tone = 'good' | 'watch' | 'neutral'

/** Alle Kennzahlen des Dashboards. Beträge in Cent, Anteile als Verhältnis; null = zu wenig Daten */
export function kpis(d: Data, today: ISODate) {
  const month = monthOf(today)
  const net = netWorthAt(d, today)
  const netBefore = netWorthAt(d, addDays(monthStart(month), -1))
  const current = sumFlows(d.transactions, monthStart(month), today)
  // Fairer Vergleich: Vormonat nur bis zum gleichen Tag
  const lastSameDay = addMonths(today, -1)
  const previous = sumFlows(d.transactions, monthStart(monthOf(lastSameDay)), lastSameDay)

  const months = fullMonths(d.transactions, today, 3)
  const average = monthlyAverage(d.transactions, months)

  const fixed = [
    ...d.recurring.filter((r) => r.type === 'expense' && !r.paused && nextDue(r, today)).map((r) => ({ name: r.name, amount: Math.round(perYear(r.amount, r.rhythm) / 12) })),
    ...d.loans.filter((l) => loanBalance(l, d.transactions, today) > 0).map((l) => ({ name: `Rate ${l.name}`, amount: l.payment })),
  ].sort((a, b) => b.amount - a.amount)
  const fixedTotal = fixed.reduce((s, f) => s + f.amount, 0)

  const liquidAccounts = d.accounts.filter((a) => a.type !== 'festgeld').map((a) => ({ name: a.name, amount: balanceAt(a, d.transactions, today) }))
  const liquid = liquidAccounts.reduce((s, a) => s + a.amount, 0)
  // Tilgungen sind keine Ausgabe, müssen im Notfall aber weiter bezahlt werden.
  const loanRates = d.loans.filter((l) => loanBalance(l, d.transactions, today) > 0).reduce((s, l) => s + l.payment, 0)
  const loanInterest = months.length ? Math.round(d.transactions.filter((t) => t.loanId && t.type === 'expense' && months.includes(monthOf(t.date))).reduce((s, t) => s + t.amount, 0) / months.length) : 0
  const need = average ? average.expense - loanInterest + loanRates : null

  const held = holdings(d.securities, d.trades, d.valuations, today).filter((h) => h.quantity.gt(0))
  const depotValue = held.reduce((s, h) => s + h.value, 0)
  const depotCost = held.reduce((s, h) => s + h.cost, 0)

  return {
    net, netBefore, netChange: net.total - netBefore.total,
    current, previous, months, average,
    fixed, fixedTotal, fixedRatio: average && average.income > 0 ? fixedTotal / average.income : null,
    liquid, liquidAccounts, need, reserveMonths: need && need > 0 ? Math.max(0, liquid) / need : null,
    debtRatio: net.assets > 0 ? net.debts / net.assets : null,
    held, depotValue, depotCost, depotGain: depotValue - depotCost, depotRatio: depotCost > 0 ? (depotValue - depotCost) / depotCost : null,
    trend: monthlyFlows(d.transactions, month, 6),
  }
}
export type Kpis = ReturnType<typeof kpis>

/* Faustregeln zur groben Orientierung, bewusst keine Bewertung mit Rot */
export const rate = {
  savings: (r: number): Tone => (r >= 0.1 ? 'good' : 'watch'),
  fixed: (r: number): Tone => (r <= 0.5 ? 'good' : 'watch'),
  reserve: (m: number): Tone => (m >= 3 ? 'good' : 'watch'),
  debt: (r: number): Tone => (r <= 0.5 ? 'good' : 'watch'),
}
