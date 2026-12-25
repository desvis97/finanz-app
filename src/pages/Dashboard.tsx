import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Info, TriangleAlert } from 'lucide-react'
import { useData } from '../data'
import type { Transaction } from '../db/types'
import { formatDate, formatMonth, monthEnd, monthOf, monthStart, today } from '../lib/date'
import { insights } from '../lib/insights'
import { kpis } from '../lib/kpi'
import { formatEuro } from '../lib/money'
import { netWorthHistory } from '../lib/networth'
import { byCategory, monthlyFlows } from '../lib/reports'
import { upcoming } from '../lib/upcoming'
import { CategoryBars } from '../ui/bars'
import { buildKpis, KpiDetail, ToneLabel, type KpiId } from '../ui/KpiDetail'
import { Checklist, Welcome } from '../ui/Onboarding'
import { TransactionRow } from '../ui/TransactionRow'
import { Card, cx, PageHeader } from '../ui/ui'
import { TransactionEditor } from './Transactions'

const NetWorthChart = lazy(() => import('../ui/charts').then((m) => ({ default: m.NetWorthChart })))
const FlowChart = lazy(() => import('../ui/charts').then((m) => ({ default: m.FlowChart })))
const tiles: KpiId[] = ['surplus', 'spending', 'savings', 'fixed', 'reserve', 'debt', 'depot']
const more = (to: string, label: string) => <Link to={to} className="py-2 text-sm font-medium whitespace-nowrap text-accent hover:underline">{label}</Link>

export function Dashboard() {
  const data = useData()
  const now = today()
  const month = monthOf(now)
  const [open, setOpen] = useState<KpiId | null>(null)
  const [edit, setEdit] = useState<Transaction | null>(null)
  const v = useMemo(() => ({
    k: buildKpis(kpis(data, now)),
    hints: insights(data, now),
    history: netWorthHistory(data, now, 12),
    flows: monthlyFlows(data.transactions, month, 12),
    cats: byCategory(data.transactions, data.categoryById, 'expense', monthStart(month), now),
    next: upcoming(data, now, 30),
  }), [data, now, month])
  if (!data.accounts.length && !data.transactions.length) return <Welcome />

  const shown = tiles.filter((id) => (id !== 'depot' || data.securities.length > 0) && (id !== 'debt' || data.loans.length > 0))
  const firstFlow = v.flows.findIndex((f) => f.income || f.expense)
  const loading = <Card><div className="h-72" /></Card>
  return (
    <>
      <PageHeader title="Übersicht" />
      <Checklist />
      <button type="button" onClick={() => setOpen('net')} className="mb-4 block w-full rounded-xl border border-line bg-surface p-5 text-left hover:border-accent">
        <span className="flex items-center justify-between text-muted">Nettovermögen <ChevronRight size={20} aria-hidden /></span>
        <span className="mt-1 block text-4xl font-semibold tracking-tight md:text-5xl">{v.k.net.value}</span>
        <span className="mt-2 block text-muted">{v.k.net.sub}</span>
      </button>

      {v.hints.length > 0 && (
        <Card title="Das Wichtigste" className="mb-4">
          <ul className="divide-y divide-line">
            {v.hints.slice(0, 4).map((h) => (
              <li key={h.text} className="flex gap-3 py-2.5">
                {h.tone === 'warn' ? <TriangleAlert size={20} aria-label="Wichtig" className="mt-0.5 shrink-0 text-warn" /> : <Info size={20} aria-label="Hinweis" className="mt-0.5 shrink-0 text-muted" />}
                <div className="min-w-0 flex-1 md:flex md:justify-between md:gap-4"><p>{h.text}</p><Link to={h.to} className="inline-block shrink-0 py-1 font-medium text-accent hover:underline md:py-0">{h.action}</Link></div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <h2 className="sr-only">Kennzahlen</h2>
      <ul className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {shown.map((id, i) => {
          const k = v.k[id]
          return (
            <li key={id} className={cx(i === shown.length - 1 && shown.length % 2 === 1 && 'max-lg:col-span-2')}>
              <button type="button" onClick={() => setOpen(id)} className="flex h-full w-full flex-col rounded-xl border border-line bg-surface p-4 text-left hover:border-accent">
                <span className="flex w-full items-start justify-between gap-1 text-sm text-muted">{k.label}<ChevronRight size={16} aria-hidden className="mt-0.5 shrink-0" /></span>
                <span className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">{k.value}</span>
                <span className="mt-1 text-sm text-muted">{k.sub}</span>
                <span className="mt-auto pt-1"><ToneLabel tone={k.tone} /></span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="grid gap-4 lg:grid-cols-2">
        <Suspense fallback={loading}><NetWorthChart rows={v.history} /></Suspense>
        {firstFlow >= 0 && <Suspense fallback={loading}><FlowChart rows={v.flows.slice(firstFlow)} /></Suspense>}
        <Card title={`Ausgaben im ${formatMonth(month)}`} action={more('/auswertungen', 'Alle ansehen')}>
          {v.cats.length ? <CategoryBars list={v.cats} limit={5} from={monthStart(month)} to={monthEnd(month)} /> : <p className="py-4 text-muted">In diesem Monat gibt es noch keine Ausgaben.</p>}
        </Card>
        <Card title="Nächste Zahlungen" action={more('/dauerbuchungen', 'Dauerbuchungen')}>
          {v.next.length ? (
            <ul className="divide-y divide-line">
              {v.next.slice(0, 6).map((u) => (
                <li key={u.key} className="flex items-center gap-3 py-2.5"><span className="num w-22 text-sm text-muted">{formatDate(u.date)}</span><span className="min-w-0 flex-1 truncate">{u.name}</span><span className={cx('num font-medium', u.type === 'income' && 'text-gain')}>{u.type === 'income' ? '+' : u.type === 'expense' ? '−' : ''}{formatEuro(u.amount)}</span></li>
              ))}
            </ul>
          ) : <p className="py-4 text-muted">In den nächsten 30 Tagen steht nichts an. Lege Gehalt, Miete und Abos als Dauerbuchung an, dann siehst du sie hier vorab.</p>}
        </Card>
        {data.transactions.length > 0 && (
          <Card title="Letzte Buchungen" action={more('/buchungen', 'Alle ansehen')} className="lg:col-span-2">
            {data.transactions.slice(0, 5).map((t) => <TransactionRow key={t.id} t={t} showDate onClick={() => setEdit(t)} />)}
          </Card>
        )}
      </div>
      {open && <KpiDetail kpi={v.k[open]} onClose={() => setOpen(null)} />}
      {edit && <TransactionEditor t={edit} onClose={() => setEdit(null)} />}
    </>
  )
}
