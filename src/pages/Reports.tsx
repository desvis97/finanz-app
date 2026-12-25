import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { accountName, categoryLabel, useData } from '../data'
import { sumFlows } from '../lib/balance'
import { formatMonth, monthEnd, monthOf, monthStart, shiftMonth, today } from '../lib/date'
import { formatEuro, formatPercent } from '../lib/money'
import { byCategory, monthlyFlows, toCsv } from '../lib/reports'
import { CategoryBars } from '../ui/bars'
import { FlowChart } from '../ui/charts'
import { Button, Card, Change, Empty, PageHeader, Segmented } from '../ui/ui'
import { download } from './Backup'

export function Reports() {
  const data = useData()
  const now = monthOf(today())
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const [month, setMonth] = useState(now)
  const year = month.slice(0, 4)
  const isMonth = mode === 'month'
  const from = isMonth ? monthStart(month) : `${year}-01-01`
  const to = isMonth ? monthEnd(month) : `${year}-12-31`
  const label = isMonth ? formatMonth(month) : year
  const step = (n: number) => setMonth(shiftMonth(month, isMonth ? n : n * 12))
  const v = useMemo(() => {
    const shift = isMonth ? -1 : -12
    const prevFrom = monthStart(shiftMonth(from.slice(0, 7), shift))
    const prevTo = monthEnd(shiftMonth(to.slice(0, 7), shift))
    return {
      sum: sumFlows(data.transactions, from, to), prev: sumFlows(data.transactions, prevFrom, prevTo),
      expense: byCategory(data.transactions, data.categoryById, 'expense', from, to), income: byCategory(data.transactions, data.categoryById, 'income', from, to),
      flows: monthlyFlows(data.transactions, isMonth ? month : `${year}-12`, 12),
    }
  }, [data, from, to, month, year, isMonth])
  const exportCsv = () => {
    const txs = data.transactions.filter((t) => t.date >= from && t.date <= to)
    const target = (id?: string) => (id ? accountName(data, id) : '')
    download(toCsv(txs, { account: target, category: (t) => (t.type === 'transfer' ? '' : categoryLabel(data, t.categoryId)) }), `buchungen-${isMonth ? month : year}.csv`, 'text/csv;charset=utf-8')
  }
  const tile = (title: string, value: string, diff?: number) => (
    <Card key={title}><p className="text-sm text-muted">{title}</p><p className="mt-1 text-xl font-semibold md:text-2xl">{value}</p>{diff !== undefined && <p className="text-sm text-muted">{diff === 0 ? 'Wie' : `${formatEuro(Math.abs(diff))} ${diff > 0 ? 'mehr' : 'weniger'} als`} {isMonth ? 'im Vormonat' : 'im Vorjahr'}</p>}</Card>
  )
  const any = v.sum.income + v.sum.expense > 0
  return (
    <>
      <PageHeader title="Auswertungen"><Button onClick={exportCsv} disabled={!data.transactions.some((t) => t.date >= from && t.date <= to)}><Download size={18} aria-hidden /> CSV-Export</Button></PageHeader>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="w-full sm:w-56"><Segmented label="Zeitraum" value={mode} onChange={setMode} options={[['month', 'Monat'], ['year', 'Jahr']]} /></div>
        <div className="flex w-full items-center justify-between gap-1 sm:w-auto">
          <Button variant="ghost" aria-label="Zurück" onClick={() => step(-1)}><ChevronLeft size={20} /></Button>
          <p aria-live="polite" className="min-w-36 text-center font-semibold">{label}</p>
          <Button variant="ghost" aria-label="Weiter" disabled={isMonth ? month >= now : year >= now.slice(0, 4)} onClick={() => step(1)}><ChevronRight size={20} /></Button>
        </div>
      </div>
      {!any ? <Card><Empty title={`Keine Einnahmen oder Ausgaben: ${label}`}>Wähle mit den Pfeilen einen anderen Zeitraum.</Empty></Card> : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {tile('Einnahmen', formatEuro(v.sum.income), v.sum.income - v.prev.income)}
            {tile('Ausgaben', formatEuro(v.sum.expense), v.sum.expense - v.prev.expense)}
            <Card><p className="text-sm text-muted">Überschuss</p><Change className="mt-1 block text-xl font-semibold md:text-2xl" cents={v.sum.surplus} /></Card>
            {tile('Sparquote', v.sum.savingsRate === null ? '–' : formatPercent(v.sum.savingsRate, 0))}
          </div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            <Card title="Ausgaben nach Kategorie">{v.expense.length ? <CategoryBars list={v.expense} from={from} to={to} /> : <p className="text-muted">Keine Ausgaben.</p>}</Card>
            <div className="space-y-4">
              <Card title="Einnahmen nach Kategorie">{v.income.length ? <CategoryBars list={v.income} from={from} to={to} /> : <p className="text-muted">Keine Einnahmen.</p>}</Card>
              <FlowChart rows={v.flows} title={isMonth ? '12 Monate im Vergleich' : `Monate ${year}`} />
            </div>
          </div>
        </>
      )}
    </>
  )
}
