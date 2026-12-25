import { beforeEach, describe, expect, it } from 'vitest'
import { FinanzDB } from '../src/db/db'
import { deleteAsset, deleteTrade, saveDividend, saveTrade } from '../src/db/assets'
import { postLoans } from '../src/db/posting'
import type { Loan, Trade } from '../src/db/types'
import { balanceAt, sumFlows } from '../src/lib/balance'
import { loanBalance, monthlyInterest, repaymentPlan, splitPayment } from '../src/lib/loan'
import { netWorthAt, netWorthHistory, type NetWorthData } from '../src/lib/networth'
import { position, priceAt } from '../src/lib/portfolio'

const trade = (p: Partial<Trade>): Trade => ({ id: Math.random().toString(), securityId: 's', type: 'buy', date: '2026-01-10', quantity: '10', price: '100', fees: 0, taxes: 0, ...p })
const loan = (p: Partial<Loan> = {}): Loan => ({ id: 'l', name: 'Auto', openingBalance: 1_000_000, openingDate: '2026-01-01', interestRate: '6', payment: 50_000, nextPayment: '2026-01-31', accountId: 'a', autoBook: true, ...p })

describe('Einstandspreis', () => {
  it('mittelt Käufe und lässt ihn bei Verkäufen unverändert', () => {
    const p = position([trade({}), trade({ price: '130', quantity: '20', date: '2026-02-01' }), trade({ type: 'sell', quantity: '15', price: '150', date: '2026-03-01' })])
    expect(p.quantity.toString()).toBe('15')
    expect(p.average!.toString()).toBe('120')
    expect(p.cost).toBe(180_000)
    expect(p.realized).toBe(45_000)
  })
  it('rechnet mit Bruchteilen exakt und schließt Bestände auf null', () => {
    const p = position([trade({ quantity: '0.1', price: '3' }), trade({ quantity: '0.2', price: '3' }), trade({ type: 'sell', quantity: '0.3', price: '3', date: '2026-02-01' })])
    expect(p.quantity.isZero()).toBe(true)
    expect(p).toMatchObject({ cost: 0, average: null, realized: 0 })
  })
  it('verhindert Verkäufe ohne Bestand, auch rückwirkend', () =>
    expect(() => position([trade({ date: '2026-05-01' }), trade({ type: 'sell', date: '2026-04-01' })])).toThrow('mehr Stücke'))
  it('nimmt den neuesten Kurs, bei Gleichstand den gepflegten', () => {
    const v = [{ id: '1', refId: 's', date: '2026-01-10', value: '99' }, { id: '2', refId: 's', date: '2026-03-01', value: '80' }]
    expect(priceAt('s', [trade({})], v, '2026-02-01')).toEqual({ price: '99', date: '2026-01-10' })
    expect(priceAt('s', [trade({})], v, '2026-03-01')?.price).toBe('80')
    expect(priceAt('s', [trade({})], v, '2026-01-01')).toBeNull()
  })
})

describe('Tilgung', () => {
  it('trennt Zinsen und Tilgung', () => {
    expect(monthlyInterest(1_000_000, '6')).toBe(5000)
    expect(splitPayment(1_000_000, '6', 50_000)).toEqual({ total: 50_000, interest: 5000, principal: 45_000 })
    expect(splitPayment(10_000, '6', 50_000)).toEqual({ total: 10_050, interest: 50, principal: 10_000 })
  })
  it('endet genau bei null', () => {
    const plan = repaymentPlan(1_000_000, '6', 50_000, '2026-01-31')!
    expect(plan.at(-1)!.balance).toBe(0)
    expect(plan.reduce((s, r) => s + r.principal, 0)).toBe(1_000_000)
    expect(plan.length).toBe(22)
    expect(plan[1].date).toBe('2026-02-28')
    expect(plan.every((r) => r.total === r.interest + r.principal)).toBe(true)
  })
  it('erkennt zu kleine Raten und zinslose Kredite', () => {
    expect(repaymentPlan(1_000_000, '6', 5000, '2026-01-31')).toBeNull()
    expect(repaymentPlan(100_000, '0', 50_000, '2026-01-31')).toHaveLength(2)
  })
})

let n = 0
let d: FinanzDB
beforeEach(async () => {
  d = new FinanzDB('assets' + n++)
  await d.accounts.add({ id: 'a', name: 'Giro', type: 'giro', openingBalance: 1_000_000, openingDate: '2026-01-01', archived: false })
  await d.securities.add({ id: 's', name: 'ETF', type: 'etf' })
})
const load = async (): Promise<NetWorthData> => ({
  accounts: await d.accounts.toArray(), transactions: await d.transactions.toArray(), securities: await d.securities.toArray(),
  trades: await d.trades.toArray(), valuations: await d.valuations.toArray(), loans: await d.loans.toArray(), pensions: await d.pensions.toArray(),
})

describe('Buchungen aus Vermögenswerten', () => {
  it('Wertpapierkauf ist Umschichtung, nur Gebühren sind Ausgabe', async () => {
    await saveTrade(trade({ id: 't', fees: 500, accountId: 'a' }), d)
    let x = await load()
    expect(sumFlows(x.transactions, '2026-01-01', '2026-12-31')).toMatchObject({ income: 0, expense: 500 })
    expect(netWorthAt(x, '2026-01-31')).toMatchObject({ accounts: 899_500, securities: 100_000, total: 999_500 })
    await saveTrade(trade({ id: 't', quantity: '5', accountId: 'a' }), d) // Ändern ersetzt alte Buchungen
    x = await load()
    expect(x.transactions).toHaveLength(1)
    expect(balanceAt(x.accounts[0], x.transactions, '2026-12-31')).toBe(950_000)
    await saveTrade(trade({ id: 'v', type: 'sell', quantity: '5', price: '120', date: '2026-02-01', taxes: 1000, accountId: 'a' }), d)
    x = await load()
    expect(netWorthAt(x, '2026-12-31')).toMatchObject({ accounts: 1_009_000, securities: 0 })
    await expect(deleteTrade(x.trades.find((t) => t.id === 't')!, d)).rejects.toThrow('späteren Verkauf')
    const undo = await deleteAsset('securities', 's', d)
    expect((await load()).transactions).toHaveLength(0)
    await undo()
    expect(await load()).toEqual(x)
  })
  it('Dividende ist Einnahme, Steuer Ausgabe', async () => {
    await saveDividend((await d.securities.get('s'))!, { date: '2026-02-01', gross: 1000, taxes: 250, accountId: 'a' }, d)
    expect(sumFlows((await load()).transactions, '2026-01-01', '2026-12-31')).toMatchObject({ income: 1000, expense: 250 })
  })
  it('bucht Kreditraten nach: nur Zinsen sind Ausgabe', async () => {
    await d.loans.add(loan())
    expect(await postLoans('2026-03-05', d)).toBe(2)
    expect(await postLoans('2026-03-05', d)).toBe(0)
    const x = await load()
    const l = x.loans[0]
    // Januar 5000 Zins + 45000 Tilgung, Februar 4775 + 45225
    expect(loanBalance(l, x.transactions, '2026-03-05')).toBe(1_000_000 - 45_000 - 45_225)
    expect(sumFlows(x.transactions, '2026-01-01', '2026-12-31').expense).toBe(9775)
    expect(balanceAt(x.accounts[0], x.transactions, '2026-03-05')).toBe(900_000)
    expect(netWorthAt(x, '2026-03-05').total).toBe(netWorthAt(x, '2026-01-02').total - 9775)
    expect(await postLoans('2040-01-01', d)).toBe(20)
    expect(loanBalance(l, (await load()).transactions, '2040-01-01')).toBe(0)
  })
  it('liefert den Verlauf zum Monatsende', async () => {
    await d.pensions.add({ id: 'p', name: 'R', type: 'riester', contribution: 0, rhythm: 'monthly', payoutKind: 'once' })
    await d.valuations.bulkAdd([{ id: '1', refId: 'p', date: '2026-02-10', value: '1234.56' }, { id: '2', refId: 'p', date: '2026-04-01', value: '2000' }])
    const h = netWorthHistory(await load(), '2026-04-15', 12)
    expect(h.map((x) => [x.month, x.total])).toEqual([['2026-01', 1_000_000], ['2026-02', 1_123_456], ['2026-03', 1_123_456], ['2026-04', 1_200_000]])
  })
})
