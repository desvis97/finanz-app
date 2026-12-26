import { lazy, Suspense, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Download } from 'lucide-react'
import { useData } from '../data'
import { today } from '../lib/date'
import { overview } from '../lib/overview'
import { Allocation, CategoryBars, ExemptionBar, GoalBar, PlanSplit } from '../ui/bars'
import { ExportDialog } from '../ui/ExportDialog'
import { buildKpis, KpiDetail, type KpiId } from '../ui/KpiDetail'
import { Checklist, Welcome } from '../ui/Onboarding'
import { TipBox, Warnings } from '../ui/Tips'
import { Info } from '../ui/Info'
import { Button, Card, PageHeader } from '../ui/ui'

const NetWorthChart = lazy(() => import('../ui/charts').then((m) => ({ default: m.NetWorthChart })))
const more = (to: string, label: string) => <Link to={to} className="py-2 text-sm font-medium whitespace-nowrap text-accent hover:underline">{label}</Link>

export function Dashboard() {
  const data = useData()
  const now = today()
  const [open, setOpen] = useState<KpiId | null>(null)
  const [exporting, setExporting] = useState(false)
  const o = useMemo(() => overview(data, now), [data, now])
  const k = buildKpis(o)
  if (!data.items.length && !data.assets.length && !data.exemptions.length && !data.goals.length) return <Welcome />

  const hero = (id: KpiId) => (
    <button type="button" onClick={() => setOpen(id)} className="block w-full rounded-xl border border-line bg-surface p-5 text-left hover:border-accent">
      <span className="flex items-center justify-between text-muted">{k[id].label} <ChevronRight size={20} aria-hidden /></span>
      <span className="mt-1 block text-3xl font-semibold tracking-tight md:text-4xl">{k[id].value}</span>
      <span className="mt-1 block text-muted">{k[id].sub}</span>
    </button>
  )
  return (
    <>
      <PageHeader title="Übersicht"><Button onClick={() => setExporting(true)}><Download size={18} aria-hidden /> Exportieren</Button></PageHeader>
      <Checklist />
      <Warnings list={o.warnings} />
      <TipBox />
      <div className="mb-3 grid gap-3 md:grid-cols-2">{hero('left')}{hero('net')}</div>
      <ul className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {(['fixed', 'budget', 'reserve', 'tax'] as const).map((id) => (
          <li key={id}>
            <button type="button" onClick={() => setOpen(id)} className="flex h-full w-full flex-col rounded-xl border border-line bg-surface p-4 text-left hover:border-accent">
              <span className="flex w-full items-start justify-between gap-1 text-sm text-muted">{k[id].label}<ChevronRight size={16} aria-hidden className="mt-0.5 shrink-0" /></span>
              <span className="mt-1 text-xl font-semibold tracking-tight md:text-2xl">{k[id].value}</span>
              <span className="mt-1 text-sm text-muted">{k[id].sub}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Einnahmen und Ausgaben im Monat" action={more('/plan', 'Ansehen')}><PlanSplit plan={o.plan} /></Card>
        <Card title="Ausgaben nach Kategorie" action={more('/plan', 'Ansehen')}>
          {o.plan.groups.length ? <CategoryBars groups={o.plan.groups} total={o.plan.expense} /> : <p className="py-4 text-muted">Trage Fixkosten und Budgets ein, dann siehst du hier die Aufteilung.</p>}
        </Card>
        <Card title="Vermögen" info={<Info term="nettovermoegen" />} action={more('/vermoegen', 'Ansehen')}>
          {data.assets.length ? <Allocation net={o.net} /> : <p className="py-4 text-muted">Trage Konten, Wertpapiere und Kredite mit ihrem aktuellen Stand ein.</p>}
        </Card>
        <Card title="Freistellungsaufträge" info={<Info term="freistellungsauftrag" />} action={more('/freistellung', 'Ansehen')}><ExemptionBar status={o.tax} /></Card>
        <Card title="Sparziele" className="lg:col-span-2" info={<Info term="sparziel" />} action={more('/ziele', data.goals.length ? 'Ansehen' : 'Ziel anlegen')}>
          {o.goals.length ? <ul className="grid gap-x-10 gap-y-5 lg:grid-cols-2">{o.goals.slice(0, 4).map((r) => <li key={r.goal.id}><GoalBar row={r} /></li>)}</ul> : <p className="py-4 text-muted">Wofür sparst du? Lege ein Ziel an, dann siehst du den Fortschritt und die nötige Rate im Monat.</p>}
        </Card>
        {o.history.length > 1 && data.assets.length > 0 && <div className="lg:col-span-2"><Suspense fallback={<Card><div className="h-72" /></Card>}><NetWorthChart rows={o.history} /></Suspense></div>}
      </div>
      {open && <KpiDetail kpi={k[open]} onClose={() => setOpen(null)} />}
      {exporting && <ExportDialog onClose={() => setExporting(false)} />}
    </>
  )
}
