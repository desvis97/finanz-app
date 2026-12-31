import { useState } from 'react'
import { Bar, CartesianGrid, ComposedChart, Line, Rectangle, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { useData } from '../data'
import { classes, type AssetClass } from '../lib/assets'
import { formatDate, today, type ISODate } from '../lib/date'
import { formatEuro } from '../lib/money'
import { MAX_BARS, timeline, type Step, type TimelineRow } from '../lib/timeline'
import { Button, Card, Change, Segmented } from './ui'

const axisEuro = (max: number) => (c: number) => {
  const e = c / 100
  return (e !== 0 && max >= 1_000_000 ? `${(e / 1000).toLocaleString('de-DE', { maximumFractionDigits: 1 })}\u00a0Tsd.` : e.toLocaleString('de-DE', { maximumFractionDigits: 0 })).replace('-', '−')
}
const axis = { stroke: 'var(--line)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false } as const
const margin = { top: 8, right: 8, bottom: 0, left: 0 }
const NET = 'var(--text)'

interface Series { key: AssetClass; label: string; color: string }
/** Feste Farbe je Anlageklasse, wie in der Aufteilung auf der Übersicht */
const all = classes.map(([key, label], i): Series => ({ key, label, color: key === 'debts' ? 'var(--muted)' : `var(--series-${i + 1})` }))

interface ShapeProps { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: TimelineRow }
/** Balkenteil mit 2 px Abstand zum nächsten; nur das äußere Ende ist rund. */
function Segment({ x = 0, y = 0, width = 0, height = 0, fill, payload, id, series, picked }: ShapeProps & { id: AssetClass; series: Series[]; picked?: string }) {
  const v = payload?.[id] ?? 0
  if (!v || !height) return null
  const top = Math.min(y, y + height), h = Math.abs(height)
  const outer = series.filter((s) => (v > 0 ? payload![s.key] > 0 : payload![s.key] < 0)).at(-1)?.key === id
  const gap = outer ? 0 : Math.min(2, h / 2)
  const r = Math.min(4, h, width / 2)
  return <Rectangle x={x} width={width} y={v > 0 ? top + gap : top} height={h - gap} fill={fill} fillOpacity={picked && picked !== payload?.id ? 0.35 : 1} radius={outer ? (v > 0 ? [r, r, 0, 0] : [0, 0, r, r]) : 0} />
}

const box = 'rounded-lg border border-line bg-surface px-3 py-2 text-sm shadow-lg'
/** Entwicklung des Vermögens als gestapelte Balken, umschaltbar als Tabelle */
export function WealthChart() {
  const d = useData()
  const [step, setStep] = useState<Step>('date')
  const [table, setTable] = useState(false)
  /** Angetippter Balken; ohne Auswahl gilt der neueste */
  const [picked, setPicked] = useState<string>()
  const rows = timeline(d, today(), step)
  if (!rows.length) return null
  const series = all.filter((s) => rows.some((r) => r[s.key] !== 0))
  const debts = rows.some((r) => r.debts < 0)
  const [first, last] = [rows[0], rows.at(-1)!]
  const shown = rows.find((r) => r.id === picked) ?? last
  const pick = (e: { activeLabel?: string | number }) => { if (e.activeLabel !== undefined) setPicked(String(e.activeLabel)) }
  const max = Math.max(...rows.map((r) => Math.max(r.total - r.debts, -r.debts)))
  return (
    <Card title="Vermögensentwicklung" action={<Button variant="ghost" className="-mr-3 text-sm" aria-pressed={table} onClick={() => setTable(!table)}>{table ? 'Als Diagramm' : 'Als Tabelle'}</Button>}>
      <div className="mb-4 max-w-md"><Segmented label="Balken je" value={step} onChange={(s) => { setStep(s); setPicked(undefined) }} options={[['date', 'Nach Stand'], ['month', 'Monat'], ['year', 'Jahr']]} /></div>
      {rows.length > 1
        ? <p className="mb-3">Seit {first.label}: <Change cents={last.total - first.total} className="font-semibold" /></p>
        : <p className="mb-3 text-muted">{step === 'date' ? 'Sobald du an einem weiteren Tag Stände einträgst, siehst du hier die Entwicklung.' : 'Für einen Vergleich gibt es noch nicht genug Stände. „Nach Stand“ zeigt jeden Eintrag einzeln.'}</p>}
      {table ? (
        <div className="max-h-80 overflow-auto" tabIndex={0} role="region" aria-label="Vermögensentwicklung als Tabelle">
          <table className="num w-full text-right text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="py-2 pr-4 text-left font-medium">{{ date: 'Stand', month: 'Monat', year: 'Jahr' }[step]}</th><th className="pl-4 font-medium">Nettovermögen</th>{series.map((s) => <th key={s.key} className="pl-4 font-medium">{s.label}</th>)}</tr></thead>
            <tbody className="divide-y divide-line">{[...rows].reverse().map((r) => <tr key={r.id}><td className="py-2 pr-4 text-left">{r.label}</td><td className="pl-4 font-medium">{formatEuro(r.total)}</td>{series.map((s) => <td key={s.key} className="pl-4">{formatEuro(r[s.key])}</td>)}</tr>)}</tbody>
          </table>
        </div>
      ) : (
        <>
          <div className="h-64" role="img" aria-label={`Nettovermögen ${formatEuro(first.total)} (${first.label})${rows.length > 1 ? ` bis ${formatEuro(last.total)} (${last.label})` : ''}`}>
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={margin} stackOffset="sign" accessibilityLayer={false} onClick={pick} onMouseMove={pick} onMouseLeave={() => setPicked(undefined)}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="id" tickFormatter={(id: string) => rows.find((r) => r.id === id)?.short ?? id} minTickGap={12} {...axis} />
                <YAxis width={64} axisLine={false} tickFormatter={axisEuro(max)} {...axis} />
                {series.map((s) => <Bar key={s.key} dataKey={s.key} stackId="a" fill={s.color} maxBarSize={24} isAnimationActive={false} shape={(p: unknown) => <Segment {...(p as ShapeProps)} id={s.key} series={series} picked={picked} />} />)}
                {rows.some((r) => series.some((s) => r[s.key] < 0)) && <ReferenceLine y={0} stroke="var(--muted)" />}
                {debts && <Line dataKey="total" type="linear" stroke={NET} strokeWidth={2} isAnimationActive={false} dot={{ r: 4, fill: NET, stroke: 'var(--surface)', strokeWidth: 2 }} activeDot={{ r: 5, fill: NET, stroke: 'var(--surface)', strokeWidth: 2 }} />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {/* Legende und Werte in einem, damit am Handy nichts die Balken verdeckt */}
          <dl className="mt-3 border-t border-line pt-3" aria-live="polite">
            <div className="flex items-center gap-2 font-semibold">{debts && <span aria-hidden className="h-0.5 w-3" style={{ background: NET }} />}<dt className="flex-1">Nettovermögen <span className="block text-sm font-normal text-muted sm:inline sm:text-base">{step === 'date' ? 'am ' : ''}{shown.label}</span></dt><dd className="num">{formatEuro(shown.total)}</dd></div>
            <div className="mt-1 grid gap-x-10 sm:grid-cols-2">
              {series.map((s) => <div key={s.key} className="flex items-center gap-2 py-0.5 text-sm"><span aria-hidden className="size-3 rounded-sm" style={{ background: s.color }} /><dt className="flex-1 text-muted">{s.label}</dt><dd className="num">{formatEuro(shown[s.key])}</dd></div>)}
            </div>
          </dl>
        </>
      )}
      <p className="mt-3 text-sm text-muted">{!table && rows.length > 1 && 'Tippe auf einen Balken, um seine Werte zu sehen. '}Neu eingetragene Posten zählen erst ab ihrem ersten Stand.{rows.length === MAX_BARS && ` Zu sehen sind die letzten ${MAX_BARS} Balken.`}</p>
    </Card>
  )
}

/** Entwicklung eines einzelnen Postens aus seinen Ständen */
export function AssetChart({ snapshots, label }: { snapshots: { date: ISODate; value: number }[]; label: string }) {
  const rows = [...snapshots].sort((a, b) => (a.date < b.date ? -1 : 1)).slice(-MAX_BARS)
  const max = Math.max(...rows.map((r) => Math.abs(r.value)))
  return (
    <>
      <div className="h-44" role="img" aria-label={`${label} von ${formatEuro(rows[0].value)} am ${formatDate(rows[0].date)} bis ${formatEuro(rows.at(-1)!.value)} am ${formatDate(rows.at(-1)!.date)}`}>
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={rows} margin={margin} accessibilityLayer={false}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="date" tickFormatter={(x: string) => x.slice(8) + '.' + x.slice(5, 7) + '.' + x.slice(2, 4)} minTickGap={12} {...axis} />
            <YAxis width={64} axisLine={false} tickFormatter={axisEuro(max)} {...axis} />
            <Tooltip cursor={{ fill: 'var(--sunken)' }} isAnimationActive={false} content={({ active, payload }) => {
              const r = payload?.[0]?.payload as { date: ISODate; value: number } | undefined
              return active && r ? <div className={box}><p className="text-muted">{formatDate(r.date)}</p><p className="num font-semibold">{formatEuro(r.value)}</p></div> : null
            }} />
            {rows.some((r) => r.value < 0) && <ReferenceLine y={0} stroke="var(--muted)" />}
            <Bar dataKey="value" fill="var(--accent)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2">Seit {formatDate(rows[0].date)}: <strong className="num font-semibold">{rows.at(-1)!.value > rows[0].value ? '+' : ''}{formatEuro(rows.at(-1)!.value - rows[0].value)}</strong></p>
    </>
  )
}
