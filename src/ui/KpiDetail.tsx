import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { CircleCheck, Eye } from 'lucide-react'
import { formatDate, formatMonth, monthOf, today } from '../lib/date'
import { rate, type Kpis, type Tone } from '../lib/kpi'
import { formatEuro, formatPercent, formatSigned } from '../lib/money'
import { Allocation } from './bars'
import { Button, Change, Modal } from './ui'

export type KpiId = 'net' | 'surplus' | 'savings' | 'spending' | 'fixed' | 'reserve' | 'debt' | 'depot'
type RowT = [label: string, value: ReactNode, strong?: boolean]
export interface Kpi {
  label: string
  value: string
  sub: ReactNode
  tone?: Tone
  /** Was bedeutet die Zahl? */
  what: string
  /** Rechenweg mit den eigenen Werten */
  rows: RowT[]
  /** Einordnung und Faustregel */
  context: string
  extra?: ReactNode
  link: [to: string, label: string]
}

const months = (n: number) => `${n.toLocaleString('de-DE', { maximumFractionDigits: 1 })} ${n === 1 ? 'Monat' : 'Monate'}`
const NODATA = 'Noch zu wenig Daten'
const list = (items: { name: string; amount: number }[], max = 6): RowT[] => [
  ...items.slice(0, max).map((i): RowT => [i.name, formatEuro(i.amount)]),
  ...(items.length > max ? [[`${items.length - max} weitere`, formatEuro(items.slice(max).reduce((s, i) => s + i.amount, 0))] as RowT] : []),
]

export function buildKpis(k: Kpis): Record<KpiId, Kpi> {
  const now = today()
  const span = k.months.length ? (k.months.length === 1 ? formatMonth(k.months[0]) : `${formatMonth(k.months[0])} bis ${formatMonth(k.months.at(-1)!)}`) : ''
  const avgLabel = k.months.length === 1 ? 'im letzten Monat' : `Ø der letzten ${k.months.length} Monate`
  const history = (cell: (m: Kpis['trend'][number]) => ReactNode) => (
    <>
      <h3 className="mt-5 font-semibold">Die letzten 6 Monate</h3>
      <dl className="divide-y divide-line">{[...k.trend].reverse().map((m) => <div key={m.month} className="flex justify-between py-2"><dt className="text-muted">{formatMonth(m.month)}{m.month === monthOf(now) && ' (läuft)'}</dt><dd className="num">{cell(m)}</dd></div>)}</dl>
    </>
  )
  const s = k.average?.savingsRate ?? null
  const spendDiff = k.current.expense - k.previous.expense
  return {
    net: {
      label: 'Nettovermögen', value: formatEuro(k.net.total), sub: <><Change cents={k.netChange} /> seit Monatsbeginn</>,
      what: 'Dein Nettovermögen ist alles, was du besitzt, abzüglich deiner Schulden. Es zeigt am besten, wie du finanziell insgesamt dastehst.',
      rows: [['Konten und Bargeld', formatEuro(k.net.accounts + k.net.cash)], ['Wertpapiere und Krypto', formatEuro(k.net.securities + k.net.crypto)], ['Vorsorge', formatEuro(k.net.pensions)], ['− Schulden', formatEuro(-k.net.debts)], ['= Nettovermögen', formatEuro(k.net.total), true]],
      context: 'Wichtiger als der Stand an einem Tag ist die Richtung über mehrere Monate. Kursschwankungen können den Wert kurzfristig stark bewegen, ohne dass du etwas falsch gemacht hast.',
      extra: k.net.assets > 0 && <><h3 className="mt-5 mb-3 font-semibold">Woraus es besteht</h3><Allocation net={k.net} /></>,
      link: ['/vermoegen', 'Vermögen ansehen'],
    },
    surplus: {
      label: 'Überschuss im Monat', value: formatSigned(k.current.surplus), sub: `Einnahmen ${formatEuro(k.current.income)}`,
      what: 'Der Überschuss ist das, was von deinen Einnahmen im laufenden Monat bisher übrig ist. Umbuchungen zwischen eigenen Konten, Wertpapierkäufe und Kredittilgungen zählen nicht mit.',
      rows: [['Einnahmen bisher', formatEuro(k.current.income)], ['− Ausgaben bisher', formatEuro(-k.current.expense)], ['= Überschuss', formatEuro(k.current.surplus), true]],
      context: 'Kommt dein Gehalt erst am Monatsende, ist der Wert vorher normalerweise negativ. Aussagekräftig wird er, wenn der Monat vollständig ist.',
      extra: history((m) => <Change cents={m.surplus} />), link: ['/auswertungen', 'Zur Monatsauswertung'],
    },
    savings: {
      label: 'Sparquote', value: s === null ? '–' : formatPercent(s, 0), sub: s === null ? NODATA : avgLabel, tone: s === null ? undefined : rate.savings(s),
      what: 'Die Sparquote sagt, welchen Anteil deiner Einnahmen du nicht ausgibst. Sie ist der Hebel, mit dem dein Vermögen aus eigener Kraft wächst.',
      rows: k.average ? [['Einnahmen pro Monat', formatEuro(k.average.income)], ['− Ausgaben pro Monat', formatEuro(-k.average.expense)], ['÷ Einnahmen = Sparquote', s === null ? '–' : formatPercent(s), true]] : [],
      context: 'Als Faustregel gelten 10 bis 20 % als solide. Je nach Lebensphase kann auch weniger völlig in Ordnung sein, etwa mit kleinen Kindern oder in der Ausbildung.',
      extra: <>{span && <p className="mt-3 text-sm text-muted">Berechnet aus vollständigen Monaten: {span}.</p>}{history((m) => (m.savingsRate === null ? '–' : formatPercent(m.savingsRate, 0)))}</>, link: ['/auswertungen', 'Zu den Auswertungen'],
    },
    spending: {
      label: 'Ausgaben im Monat', value: formatEuro(k.current.expense),
      sub: k.previous.expense ? `${formatEuro(Math.abs(spendDiff))} ${spendDiff > 0 ? 'mehr' : 'weniger'} als im Vormonat` : 'Bisher in diesem Monat',
      what: 'So viel hast du in diesem Monat bisher ausgegeben. Der Vergleich nimmt den Vormonat nur bis zum gleichen Tag, damit er fair ist.',
      rows: [['Ausgaben bisher', formatEuro(k.current.expense)], ['Vormonat bis zum gleichen Tag', formatEuro(k.previous.expense)], ['Unterschied', formatSigned(spendDiff), true], ...(k.average ? [[`Zum Vergleich: ganzer Monat, ${avgLabel}`, formatEuro(k.average.expense)] as RowT] : [])],
      context: 'Einzelne große Posten wie Urlaub oder Versicherungen verzerren den Vergleich. Welche Kategorie dahintersteckt, siehst du in der Auswertung.',
      extra: history((m) => formatEuro(m.expense)), link: ['/auswertungen', 'Ausgaben nach Kategorie'],
    },
    fixed: {
      label: 'Fixkostenquote', value: k.fixedRatio === null ? '–' : formatPercent(k.fixedRatio, 0), sub: k.fixedTotal ? `${formatEuro(k.fixedTotal)} pro Monat` : 'Keine Dauerbuchungen', tone: k.fixedRatio === null || !k.fixedTotal ? undefined : rate.fixed(k.fixedRatio),
      what: 'Die Fixkostenquote zeigt, welcher Teil deiner Einnahmen schon verplant ist, bevor du überhaupt etwas entscheidest: Miete, Versicherungen, Abos und Kreditraten.',
      rows: [...list(k.fixed), ['= Fixkosten pro Monat', formatEuro(k.fixedTotal), true], ...(k.average ? [[`Einnahmen pro Monat (${avgLabel})`, formatEuro(k.average.income)] as RowT] : [])],
      context: 'Als grobe Orientierung gelten bis zu 50 %. Je niedriger die Quote, desto leichter fängst du Unerwartetes auf. Jährliche und vierteljährliche Beträge sind auf den Monat umgerechnet.',
      link: ['/dauerbuchungen', 'Dauerbuchungen ansehen'],
    },
    reserve: {
      label: 'Notgroschen reicht für', value: k.reserveMonths === null ? '–' : months(k.reserveMonths), sub: k.reserveMonths === null ? NODATA : `${formatEuro(k.liquid)} verfügbar`, tone: k.reserveMonths === null ? undefined : rate.reserve(k.reserveMonths),
      what: 'So lange könntest du von deinem sofort verfügbaren Geld leben, wenn ab heute keine Einnahmen mehr kämen und du weiter ausgibst wie bisher.',
      rows: [...list(k.liquidAccounts), ['= Sofort verfügbar', formatEuro(k.liquid), true], ...(k.need ? [[`Bedarf pro Monat (${avgLabel}, mit Kreditraten)`, formatEuro(k.need)] as RowT] : [])],
      context: 'Häufig werden mindestens 3 Monatsausgaben als Reserve empfohlen, bei schwankendem Einkommen eher 6. Festgeld und Wertpapiere zählen hier nicht, weil sie nicht sofort oder nur mit Kursrisiko verfügbar sind.',
      link: ['/vermoegen', 'Konten ansehen'],
    },
    debt: {
      label: 'Schuldenquote', value: k.debtRatio === null ? '–' : formatPercent(k.debtRatio, 0), sub: k.net.debts ? `${formatEuro(k.net.debts)} Restschuld` : 'Keine Schulden erfasst', tone: k.debtRatio === null ? undefined : rate.debt(k.debtRatio),
      what: 'Die Schuldenquote setzt deine Restschulden ins Verhältnis zu dem, was du besitzt. Bei 0 % bist du schuldenfrei, über 100 % schuldest du mehr, als du hast.',
      rows: [['Restschulden', formatEuro(k.net.debts)], ['÷ Vermögen', formatEuro(k.net.assets)], ['= Schuldenquote', k.debtRatio === null ? '–' : formatPercent(k.debtRatio), true]],
      context: 'Immobilien sind in dieser App noch nicht erfasst. Mit einem Baukredit wirkt die Quote deshalb höher, als sie tatsächlich ist.',
      link: ['/vermoegen', 'Kredite ansehen'],
    },
    depot: {
      label: 'Depotentwicklung', value: k.depotRatio === null ? '–' : `${k.depotRatio > 0 ? '+' : ''}${formatPercent(k.depotRatio)}`, sub: k.held.length ? <Change cents={k.depotGain} /> : 'Keine Wertpapiere erfasst',
      what: 'So viel sind deine aktuellen Wertpapiere und Kryptowerte heute mehr oder weniger wert, als du dafür bezahlt hast.',
      rows: [...[...k.held].sort((a, b) => b.value - a.value).slice(0, 6).map((h): RowT => [h.security.name, <Change key={h.security.id} cents={h.gain} ratio={h.gainRatio} />]), ['Einstandswert gesamt', formatEuro(k.depotCost)], ['Aktueller Wert gesamt', formatEuro(k.depotValue), true]],
      context: `Der Gewinn steht nur auf dem Papier, solange du nicht verkaufst. Dividenden, Gebühren und Steuern sind nicht enthalten.${k.held.length ? ` Der älteste verwendete Kurs ist vom ${formatDate(k.held.map((h) => h.price?.date ?? now).sort()[0])}.` : ''}`,
      link: ['/vermoegen', 'Wertpapiere ansehen'],
    },
  }
}

export const ToneLabel = ({ tone }: { tone?: Tone }) =>
  !tone || tone === 'neutral' ? null : tone === 'good'
    ? <span className="inline-flex items-center gap-1 text-sm text-gain"><CircleCheck size={15} aria-hidden /> Solide</span>
    : <span className="inline-flex items-center gap-1 text-sm text-warn"><Eye size={15} aria-hidden /> Im Blick behalten</span>

export function KpiDetail({ kpi, onClose }: { kpi: Kpi; onClose: () => void }) {
  const nav = useNavigate()
  return (
    <Modal title={kpi.label} onClose={onClose}>
      <p className="text-3xl font-semibold">{kpi.value}</p>
      <p className="mt-1 flex flex-wrap items-center gap-x-3 text-muted"><span>{kpi.sub}</span><ToneLabel tone={kpi.tone} /></p>
      <h3 className="mt-5 font-semibold">Was bedeutet das?</h3>
      <p className="mt-1">{kpi.what}</p>
      {kpi.rows.length > 0 && (
        <>
          <h3 className="mt-5 font-semibold">So wird gerechnet</h3>
          <dl className="divide-y divide-line">{kpi.rows.map(([l, v, strong]) => <div key={l} className={`flex justify-between gap-4 py-2 ${strong ? 'font-semibold' : ''}`}><dt className={strong ? '' : 'text-muted'}>{l}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
        </>
      )}
      <h3 className="mt-5 font-semibold">Einordnung</h3>
      <p className="mt-1">{kpi.context}</p>
      {kpi.extra}
      <Button variant="primary" className="mt-6 w-full" onClick={() => { onClose(); nav(kpi.link[0]) }}>{kpi.link[1]}</Button>
    </Modal>
  )
}
