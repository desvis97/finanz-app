import type { NetWorth, exemptionStatus } from '../lib/assets'
import { classes } from '../lib/assets'
import { formatEuro, formatPercent } from '../lib/money'
import type { CategoryGroup, Plan } from '../lib/plan'
import { formatDate } from '../lib/date'
import type { GoalRow } from '../lib/goals'
import { Badge, Change } from './ui'

const FIXED = 'var(--series-1)'
const BUDGET = 'var(--series-2)'

/** Balken aus Fixkosten und Budgets im Verhältnis zu `max` */
export function SplitBar({ fixed, budget, max, className = 'h-2' }: { fixed: number; budget: number; max: number; className?: string }) {
  const w = (v: number) => ({ width: `${(v / Math.max(1, max)) * 100}%` })
  return (
    <span aria-hidden className={`flex gap-0.5 overflow-hidden rounded-sm bg-sunken ${className}`}>
      {fixed > 0 && <span style={{ ...w(fixed), background: FIXED }} />}
      {budget > 0 && <span style={{ ...w(budget), background: BUDGET }} />}
    </span>
  )
}
const Key = ({ color, label, value }: { color: string; label: string; value?: number }) => (
  <span className="inline-flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm" style={{ background: color }} />{label}{value !== undefined && <span className="num">{formatEuro(value)}</span>}</span>
)

/** Einnahmen gegen Fixkosten und Budgets auf gemeinsamem Maßstab */
export function PlanSplit({ plan: p }: { plan: Plan }) {
  const max = Math.max(p.income, p.expense)
  const head = (label: string, v: number) => <p className="mb-2 flex items-baseline justify-between gap-3"><span>{label}</span><span className="num text-lg font-semibold">{formatEuro(v)}</span></p>
  return (
    <>
      {head('Einnahmen', p.income)}
      <span aria-hidden className="block h-5 overflow-hidden rounded-sm bg-sunken"><span className="block h-full" style={{ width: `${(p.income / Math.max(1, max)) * 100}%`, background: 'var(--series-3)' }} /></span>
      <div className="mt-4">{head('Ausgaben', p.expense)}</div>
      <SplitBar fixed={p.fixed} budget={p.budget} max={max} className="h-5" />
      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted"><Key color={FIXED} label="Fixkosten" value={p.fixed} /><Key color={BUDGET} label="Budgets" value={p.budget} /></p>
      <p className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-4 font-semibold"><span>{p.left < 0 ? 'Es fehlen' : 'Übrig'}</span><Change className="text-lg" cents={p.left} /></p>
    </>
  )
}

export function CategoryBars({ groups, total }: { groups: CategoryGroup[]; total: number }) {
  return (
    <>
      <p className="mb-2 flex gap-5 text-sm text-muted"><Key color={FIXED} label="Fixkosten" /><Key color={BUDGET} label="Budgets" /></p>
      <ul className="space-y-3">
        {groups.map((g) => (
          <li key={g.id}>
            <p className="mb-1 flex items-baseline justify-between gap-3"><span className="truncate">{g.name}</span><span className="num"><span className="font-medium">{formatEuro(g.total)}</span><span className="ml-2 inline-block w-10 text-right text-sm text-muted">{formatPercent(g.total / Math.max(1, total), 0)}</span></span></p>
            <SplitBar fixed={g.fixed} budget={g.budget} max={groups[0].total} />
          </li>
        ))}
      </ul>
    </>
  )
}

/** Aufteilung des Vermögens. Jede Anlageklasse behält ihre feste Farbe. */
export function Allocation({ net }: { net: NetWorth }) {
  const parts = classes.map(([c, label], i) => ({ c, label, v: net.by[c], color: `var(--series-${i + 1})` })).filter((p) => p.c !== 'debts' && p.v !== 0)
  const sum = parts.reduce((s, p) => s + Math.max(0, p.v), 0)
  return (
    <>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-sm" aria-hidden>
        {parts.filter((p) => p.v > 0).map((p) => <span key={p.c} style={{ width: `${(p.v / sum) * 100}%`, background: p.color }} />)}
      </div>
      <dl className="mt-3 divide-y divide-line">
        {parts.map((p) => (
          <div key={p.c} className="flex items-center gap-3 py-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: p.color }} />
            <dt className="flex-1">{p.label}</dt>
            <dd className="num text-right font-medium">{formatEuro(p.v)}</dd>
            <dd className="num w-12 text-right text-sm text-muted">{p.v > 0 ? formatPercent(p.v / sum, 0) : ''}</dd>
          </div>
        ))}
        {net.debts > 0 && <div className="flex items-center gap-3 py-2"><span className="size-3" aria-hidden /><dt className="flex-1">Kredite</dt><dd className="num font-medium">{formatEuro(-net.debts)}</dd><dd className="w-12" /></div>}
      </dl>
    </>
  )
}

export function ExemptionBar({ status: s }: { status: ReturnType<typeof exemptionStatus> }) {
  return (
    <>
      <p className="flex items-baseline justify-between gap-3"><span className="text-muted">Verteilt</span><span><span className="num text-lg font-semibold">{formatEuro(s.used)}</span><span className="num text-muted"> von {formatEuro(s.limit)}</span></span></p>
      <span aria-hidden className="mt-2 block h-3 overflow-hidden rounded-sm bg-sunken"><span className="block h-full" style={{ width: `${Math.min(100, (s.used / s.limit) * 100)}%`, background: s.free < 0 ? 'var(--loss)' : 'var(--accent)' }} /></span>
      <p className="mt-2 flex items-baseline justify-between gap-3"><span className="text-muted">{s.free < 0 ? 'Zu viel verteilt' : 'Noch frei'}</span><span className={`num text-lg font-semibold ${s.free < 0 ? 'text-loss' : ''}`}>{formatEuro(Math.abs(s.free))}</span></p>
    </>
  )
}

/** Fortschritt eines Sparziels */
export function GoalBar({ row: r, detail }: { row: GoalRow; detail?: boolean }) {
  return (
    <span className="block">
      <span className="flex items-center justify-between gap-3"><span className="min-w-0 truncate font-medium">{r.goal.name}</span>{r.reached ? <Badge tone="accent">Erreicht</Badge> : <span className="num text-sm text-muted">{formatPercent(Math.floor(r.ratio * 100) / 100, 0)}</span>}</span>
      <span aria-hidden className="mt-1.5 block h-2.5 overflow-hidden rounded-sm bg-sunken"><span className="block h-full bg-accent" style={{ width: `${r.ratio * 100}%` }} /></span>
      <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-sm text-muted"><span className="num">{formatEuro(r.saved)} von {formatEuro(r.goal.target)}</span>{r.goal.due && !r.reached && <span className="num">bis {formatDate(r.goal.due)}</span>}</span>
      {detail && !r.reached && <span className={`mt-1 block ${r.overdue ? 'text-warn' : ''}`}>{r.overdue ? `Das Zieldatum ist vorbei, es fehlen noch ${formatEuro(r.missing)}.` : r.monthly !== null ? <>Noch {formatEuro(r.missing)}, das sind <strong className="font-semibold whitespace-nowrap">{formatEuro(r.monthly)} im Monat</strong></> : `Noch ${formatEuro(r.missing)}`}</span>}
    </span>
  )
}
