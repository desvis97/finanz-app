import Decimal from 'decimal.js'
import type { Stairs } from '../db/types'
import { addMonths, type ISODate } from './date'
import { roundCents, type Cents } from './money'

export const MAX_YEARS = 20
/** Tag, an dem die Laufzeit endet */
export const stairsEnd = (s: Pick<Stairs, 'start' | 'rates'>): ISODate => addMonths(s.start, s.rates.length * 12)

export interface Step { year: number; from: ISODate; rate: string; interest: Cents }
/** Zinsen je Sparjahr. Angesammelte Zinsen werden in den Folgejahren mitverzinst. */
export function stairSteps(s: Stairs): Step[] {
  let balance = s.amount
  return s.rates.map((rate, i) => {
    const interest = roundCents(new Decimal(balance).times(rate).div(100))
    if (!s.payout) balance += interest
    return { year: i + 1, from: addMonths(s.start, i * 12), rate, interest }
  })
}
export const stairsTotal = (s: Stairs): Cents => stairSteps(s).reduce((sum, x) => sum + x.interest, 0)

/** Durchschnittlicher Zins pro Jahr in %; mit Zinseszins, wenn die Zinsen angesammelt werden */
export function averageRate(s: Pick<Stairs, 'rates' | 'payout'>): string {
  const n = s.rates.length
  const avg = s.payout
    ? s.rates.reduce((a, r) => a.plus(r), new Decimal(0)).div(n)
    : s.rates.reduce((a, r) => a.times(new Decimal(r).div(100).plus(1)), new Decimal(1)).pow(new Decimal(1).div(n)).minus(1).times(100)
  return avg.toFixed(2)
}

/** Laufendes Sparjahr; vor dem Beginn und ab dem Laufzeitende keines */
export const currentStep = (s: Stairs, today: ISODate): Step | undefined =>
  today < stairsEnd(s) ? stairSteps(s).filter((x) => x.from <= today).at(-1) : undefined

/** Guthaben an einem Tag: Anlagebetrag und bis dahin gutgeschriebene Zinsen */
export const stairsBalance = (s: Stairs, date: ISODate): Cents =>
  s.amount + (s.payout ? 0 : stairSteps(s).filter((x) => addMonths(s.start, x.year * 12) <= date).reduce((sum, x) => sum + x.interest, 0))
