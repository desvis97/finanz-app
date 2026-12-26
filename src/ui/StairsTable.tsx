import type { Stairs } from '../db/types'
import { formatDate, type ISODate } from '../lib/date'
import { formatEuro, formatRate } from '../lib/money'
import { averageRate, currentStep, stairsEnd, stairSteps, stairsTotal } from '../lib/stairs'
import { Info } from './Info'
import { Badge } from './ui'

/** Zinstreppe: Zinssatz und geschätzte Zinsen je Sparjahr */
export function StairsTable({ stairs: s, today }: { stairs: Stairs; today: ISODate }) {
  const now = currentStep(s, today)?.year
  const total = stairsTotal(s)
  const line = 'flex justify-between gap-3 py-1'
  return (
    <section className="mt-5">
      <h3 className="flex items-center font-semibold">Zinstreppe<Info term="wachstumssparen" /></h3>
      <p className="text-sm text-muted">{formatEuro(s.amount)} angelegt, Laufzeit {formatDate(s.start)} bis {formatDate(stairsEnd(s))}</p>
      <table className="mt-2 w-full">
        <thead><tr className="border-b border-line text-sm text-muted"><th className="py-1.5 pl-2 text-left font-medium">Jahr</th><th className="text-right font-medium">Zinssatz</th><th className="pr-2 text-right font-medium">Zinsen</th></tr></thead>
        <tbody className="num">
          {stairSteps(s).map((x) => (
            <tr key={x.year} aria-current={x.year === now || undefined} className={x.year === now ? 'bg-accent-soft font-medium' : 'border-b border-line'}>
              <td className="py-2 pl-2">{x.year}. <span className="text-sm text-muted">ab {formatDate(x.from)}</span>{x.year === now && <span className="block"><Badge tone="accent">Läuft gerade</Badge></span>}</td>
              <td className="text-right">{formatRate(x.rate)}</td>
              <td className="pr-2 text-right">{formatEuro(x.interest)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-2 px-2">
        <div className={line}><dt>Zinsen insgesamt</dt><dd className="num font-semibold">{formatEuro(total)}</dd></div>
        <div className={line}><dt>Durchschnitt pro Jahr</dt><dd className="num font-semibold">{formatRate(averageRate(s))}</dd></div>
        {!s.payout && <div className={line}><dt>Guthaben am Ende</dt><dd className="num font-semibold">{formatEuro(s.amount + total)}</dd></div>}
      </dl>
      <p className="mt-1 px-2 text-sm text-muted">Geschätzt, vor Steuern. {s.payout ? 'Die Zinsen werden jedes Jahr ausgezahlt.' : 'Die Zinsen bleiben in der Anlage und werden mitverzinst.'}</p>
    </section>
  )
}
