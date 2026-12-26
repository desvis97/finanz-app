import { describe, expect, it } from 'vitest'
import { formatEuro, parseCents, parseNumber } from '../src/lib/money'
import { addMonths, diffDays, formatDate, isValidDate, monthEnd } from '../src/lib/date'

describe('Beträge', () => {
  it.each([
    ['12,50', 1250], ['1.234,56', 123456], ['1.234', 123400], ['12.50', 1250], ['1,234.56', 123456], ['-5', -500], ['5,00-', -500],
    ['1.234.567,89 €', 123456789], ['−3,1', -310], ['0,1', 10], ['+7 EUR', 700], ['1 234,50', 123450], ['0', 0],
  ])('liest %s', (s, c) => expect(parseCents(s)).toBe(c))
  it.each(['', 'abc', '1,234', '1.2.3', '12,5,0', '-', '1.23,456.7', '1e5'])('lehnt „%s“ ab', (s) => expect(parseCents(s)).toBeNull())
  it('liest Punkt auf Wunsch als Dezimalzeichen', () => expect(parseNumber('1.234', true)!.toString()).toBe('1.234'))
  it('hält 0.123 nicht für einen Tausenderpunkt', () => expect(parseNumber('0.123')!.toString()).toBe('0.123'))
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
    expect(diffDays('2026-03-28', '2026-03-30')).toBe(2)
    expect(monthEnd('2028-02')).toBe('2028-02-29')
    expect(formatDate('2026-02-03')).toBe('03.02.2026')
  })
  it('erkennt ungültige Tage', () => {
    expect(isValidDate('2028-02-29')).toBe(true)
    for (const s of ['2026-02-29', '2026-13-01', '', 'x']) expect(isValidDate(s)).toBe(false)
  })
})
