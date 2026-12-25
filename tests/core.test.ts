import { describe, expect, it } from 'vitest'
import { formatEuro, parseCents, parseNumber, valueCents } from '../src/lib/money'
import { addDays, addMonths, formatDate, isValidDate, monthEnd, parseDate } from '../src/lib/date'
import { balanceAt, effectOn, sumFlows } from '../src/lib/balance'
import type { Account, Transaction } from '../src/db/types'

export const tx = (p: Partial<Transaction>): Transaction => ({ id: Math.random().toString(), type: 'expense', amount: 100, date: '2026-01-15', accountId: 'a', createdAt: 0, ...p })
const acc = (p: Partial<Account> = {}): Account => ({ id: 'a', name: 'Giro', type: 'giro', openingBalance: 100_000, openingDate: '2026-01-01', archived: false, ...p })

describe('Beträge', () => {
  it.each([
    ['12,50', 1250], ['1.234,56', 123456], ['1.234', 123400], ['12.50', 1250], ['1,234.56', 123456], ['-5', -500], ['5,00-', -500],
    ['1.234.567,89 €', 123456789], ['−3,1', -310], ['0,1', 10], ['+7 EUR', 700], ['1 234,50', 123450], ['0', 0],
  ])('liest %s', (s, c) => expect(parseCents(s)).toBe(c))
  it.each(['', 'abc', '1,234', '1.2.3', '12,5,0', '-', '1.23,456.7', '1e5'])('lehnt „%s“ ab', (s) => expect(parseCents(s)).toBeNull())
  it('liest Punkt auf Wunsch als Dezimalzeichen', () => expect(parseNumber('1.234', true)!.toString()).toBe('1.234'))
  it('hält 0.123 nicht für einen Tausenderpunkt', () => expect(parseNumber('0.123')!.toString()).toBe('0.123'))
  it('rechnet Werte ohne Fließkommafehler', () => {
    expect(valueCents('0.1', '0.35')).toBe(4) // 3,5 Cent kaufmännisch gerundet
    expect(valueCents('0.12345678', '98765.43')).toBe(1219326)
  })
  it('formatiert deutsch', () => expect(formatEuro(123456).replace(/\s/g, ' ')).toBe('1.234,56 €'))
})

describe('Datum', () => {
  it('begrenzt auf das Monatsende', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-01-31', 2)).toBe('2026-03-31')
    expect(addMonths('2026-01-15', -1)).toBe('2025-12-15')
    expect(addMonths('2026-11-30', 14)).toBe('2028-01-30')
  })
  it('rechnet Tage und Monatsenden', () => {
    expect(addDays('2026-03-28', 2)).toBe('2026-03-30')
    expect(monthEnd('2028-02')).toBe('2028-02-29')
    expect(formatDate('2026-02-03')).toBe('03.02.2026')
  })
  it('liest gängige Formate', () => {
    for (const s of ['03.02.2026', '3.2.26', '2026-02-03', '03/02/2026', '03.02.2026 14:55']) expect(parseDate(s)).toBe('2026-02-03')
    for (const s of ['31.02.2026', 'x', '', '2026-13-01']) expect(parseDate(s)).toBeNull()
    expect(isValidDate('2026-02-29')).toBe(false)
  })
})

describe('Salden', () => {
  const txs = [
    tx({ type: 'income', amount: 50_000, date: '2026-01-01' }),
    tx({ amount: 2_000, date: '2026-01-10' }),
    tx({ type: 'transfer', amount: 30_000, toAccountId: 'b', date: '2026-01-20' }),
    tx({ amount: 999, date: '2025-12-31' }),
  ]
  it('ist Anfangssaldo plus Buchungen', () => {
    expect(balanceAt(acc(), txs, '2026-01-10')).toBe(148_000)
    expect(balanceAt(acc(), txs, '2026-01-31')).toBe(118_000)
    expect(balanceAt(acc({ id: 'b', openingBalance: 0 }), txs, '2026-01-31')).toBe(30_000)
  })
  it('rechnet vor dem Stichtag rückwärts, ohne den heutigen Stand zu ändern', () => {
    expect(balanceAt(acc(), txs, '2025-12-31')).toBe(100_000)
    expect(balanceAt(acc(), txs, '2025-12-30')).toBe(100_999)
  })
  it('zählt Umbuchungen nicht als Einnahme oder Ausgabe', () => {
    expect(sumFlows(txs, '2026-01-01', '2026-01-31')).toEqual({ income: 50_000, expense: 2_000, surplus: 48_000, savingsRate: 0.96 })
    expect(effectOn(txs[2], 'a') + effectOn(txs[2], 'b')).toBe(0)
  })
})
