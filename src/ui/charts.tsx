import { useState, type ReactNode } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { formatMonth, formatMonthShort } from '../lib/date'
import { formatEuro } from '../lib/money'
import { Button, Card } from './ui'

type Row = { month: string }
interface Series<T> { key: keyof T & string; label: string; color: string }

const axisEuro = (max: number) => (c: number) => {
  const e = c / 100
  return e !== 0 && max >= 1_000_000 ? `${(e / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })} Tsd.` : e.toLocaleString('de-DE', { maximumFractionDigits: 0 })
}

function Tip<T extends Row>({ active, payload, series }: { active?: boolean; payload?: readonly { payload: T }[]; series: Series<T>[] }) {
  const row = payload?.[0]?.payload
  if (!active || !row) return null
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg">
      <p className="text-muted">{formatMonth(row.month)}</p>
      {series.map((s) => (
        <p key={s.key} className="flex items-center gap-2"><span aria-hidden className="h-0.5 w-3" style={{ background: s.color }} /><strong className="num">{formatEuro(row[s.key] as number)}</strong><span className="text-muted">{s.label}</span></p>
      ))}
    </div>
  )
}

/** Diagramm mit umschaltbarer Tabelle, damit jeder Wert auch ohne Zeigen erreichbar ist */
function ChartCard<T extends Row>({ title, rows, series, children, summary }: { title: string; rows: T[]; series: Series<T>[]; children: ReactNode; summary: string }) {
  const [table, setTable] = useState(false)
  return (
    <Card title={title} action={<Button variant="ghost" className="-mr-3 text-sm" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</Button>}>
      {table ? (
        <div className="max-h-72 overflow-y-auto">
          <table className="num w-full text-right text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="py-2 text-left font-medium">Monat</th>{series.map((s) => <th key={s.key} className="font-medium">{s.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{[...rows].reverse().map((r) => <tr key={r.month}><td className="py-2 text-left">{formatMonth(r.month)}</td>{series.map((s) => <td key={s.key}>{formatEuro(r[s.key] as number)}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          {series.length > 1 && <ul className="mb-2 flex gap-4 text-sm text-muted">{series.map((s) => <li key={s.key} className="flex items-center gap-2"><span aria-hidden className="size-3 rounded-sm" style={{ background: s.color }} />{s.label}</li>)}</ul>}
          <div className="h-64" role="img" aria-label={summary}>{children}</div>
        </>
      )}
    </Card>
  )
}

const axis = { stroke: 'var(--line)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const
const margin = { top: 8, right: 8, bottom: 0, left: 0 }

export function NetWorthChart({ rows }: { rows: { month: string; total: number }[] }) {
  const series: Series<{ month: string; total: number }>[] = [{ key: 'total', label: 'Nettovermögen', color: 'var(--accent)' }]
  const max = Math.max(...rows.map((r) => Math.abs(r.total)))
  return (
    <ChartCard title="Vermögensverlauf" rows={rows} series={series} summary={`Nettovermögen von ${formatEuro(rows[0].total)} im ${formatMonth(rows[0].month)} bis ${formatEuro(rows.at(-1)!.total)} heute`}>
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={margin}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="month" tickFormatter={formatMonthShort} minTickGap={28} {...axis} />
          <YAxis width={64} axisLine={false} tickFormatter={axisEuro(max)} {...axis} />
          <Tooltip content={(p) => <Tip {...(p as object)} series={series} />} cursor={{ stroke: 'var(--muted)' }} />
          {rows.some((r) => r.total < 0) && <ReferenceLine y={0} stroke="var(--muted)" />}
          <Area type="linear" dataKey="total" stroke="var(--accent)" strokeWidth={2} fill="var(--accent)" fillOpacity={0.1} isAnimationActive={false} dot={rows.length < 3} activeDot={{ r: 5, stroke: 'var(--surface)', strokeWidth: 2 }} />
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function FlowChart({ rows, title = 'Einnahmen und Ausgaben' }: { rows: { month: string; income: number; expense: number }[]; title?: string }) {
  const series: Series<{ month: string; income: number; expense: number }>[] = [{ key: 'income', label: 'Einnahmen', color: 'var(--series-1)' }, { key: 'expense', label: 'Ausgaben', color: 'var(--series-2)' }]
  const max = Math.max(...rows.flatMap((r) => [r.income, r.expense]))
  return (
    <ChartCard title={title} rows={rows} series={series} summary={`Einnahmen und Ausgaben für ${rows.length} Monate, Werte in der Tabellenansicht`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={margin} barGap={2} barCategoryGap="25%">
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="month" tickFormatter={formatMonthShort} minTickGap={8} {...axis} />
          <YAxis width={64} axisLine={false} tickFormatter={axisEuro(max)} {...axis} />
          <Tooltip content={(p) => <Tip {...(p as object)} series={series} />} cursor={{ fill: 'var(--sunken)', opacity: 0.6 }} />
          {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} maxBarSize={20} radius={[4, 4, 0, 0]} isAnimationActive={false} />)}
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}
