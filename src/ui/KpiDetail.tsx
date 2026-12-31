import type { ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { formatEuro, formatPercent } from '../lib/money'
import type { Overview } from '../lib/overview'
import { classes } from '../lib/assets'
import { Button, Modal } from './ui'

export type KpiId = 'net' | 'left' | 'fixed' | 'budget' | 'reserve' | 'tax'
type RowT = [label: string, value: ReactNode, strong?: boolean]
export interface Kpi { label: string; value: string; sub: string; what: string; rows: RowT[]; context: string; link: [to: string, label: string] }

export function buildKpis(o: Overview): Record<KpiId, Kpi> {
  const p = o.plan
  const of = (v: number) => (p.income > 0 ? `${formatPercent(v / p.income, 0)} der Einnahmen` : 'Noch keine Einnahmen')
  const byCat = (key: 'fixed' | 'budget'): RowT[] => p.groups.filter((g) => g[key] > 0).sort((a, b) => b[key] - a[key]).map((g) => [g.name, formatEuro(g[key])])
  const months = o.reserve?.toLocaleString('de-DE', { maximumFractionDigits: 1 })
  return {
    net: {
      label: 'Nettovermögen', value: formatEuro(o.net.total), sub: o.net.debts > 0 ? `${formatEuro(o.net.assets)} abzüglich ${formatEuro(o.net.debts)} Schulden` : 'Alle Werte zusammen',
      what: 'Alles, was du besitzt, abzüglich deiner Kredite. Die wichtigste Zahl, um deine langfristige Entwicklung zu verfolgen.',
      rows: [...classes.filter(([c]) => o.net.by[c] !== 0).map(([c, l]): RowT => [l, formatEuro(c === 'debts' ? -o.net.by[c] : o.net.by[c])]), ['Nettovermögen', formatEuro(o.net.total), true]],
      context: 'Verwendet wird je Posten der letzte eingetragene Stand. Die Entwicklung über Monate sagt mehr aus als ein einzelner Wert, denn Kurse schwanken.',
      link: ['/vermoegen', 'Vermögen ansehen'],
    },
    left: {
      label: p.left < 0 ? 'Es fehlen im Monat' : 'Übrig im Monat', value: formatEuro(Math.abs(p.left)), sub: p.left < 0 ? 'Plan geht nicht auf' : of(p.left),
      what: 'So viel bleibt im Monat nach allen Fixkosten und Budgets übrig. Dieses Geld kannst du zusätzlich sparen oder frei verwenden.',
      rows: [['Einnahmen', formatEuro(p.income)], ['Fixkosten', formatEuro(-p.fixed)], ['Budgets', formatEuro(-p.budget)], [p.left < 0 ? 'Es fehlen' : 'Übrig', formatEuro(p.left), true]],
      context: 'Vierteljährliche, halbjährliche und jährliche Beträge sind auf den Monat umgerechnet. Lege dieses Geld zurück, damit es bei der Abbuchung da ist.',
      link: ['/plan', 'Monatsplan ansehen'],
    },
    fixed: {
      label: 'Fixkosten', value: formatEuro(p.fixed), sub: of(p.fixed),
      what: 'Kosten, die jeden Monat feststehen, zum Beispiel Miete, Versicherungen und Abos.',
      rows: [...byCat('fixed'), ['Zusammen', formatEuro(p.fixed), true]],
      context: 'Je niedriger die Fixkosten im Verhältnis zu den Einnahmen sind, desto flexibler bist du. Als grobe Faustregel gelten höchstens 50 %.',
      link: ['/plan', 'Monatsplan ansehen'],
    },
    budget: {
      label: 'Budgets', value: formatEuro(p.budget), sub: of(p.budget),
      what: 'Was du für veränderliche Ausgaben eingeplant hast, zum Beispiel Lebensmittel und Freizeit.',
      rows: [...byCat('budget'), ['Zusammen', formatEuro(p.budget), true]],
      context: 'Budgets sind geplante Beträge. Vergleiche sie ab und zu mit deinem Konto und passe sie an, wenn sie nicht zur Wirklichkeit passen.',
      link: ['/plan', 'Monatsplan ansehen'],
    },
    reserve: {
      label: 'Notgroschen', value: months ? `${months} Monate` : '–', sub: months ? 'Ausgaben gedeckt' : 'Noch keine Ausgaben geplant',
      what: 'So lange könntest du deine geplanten Ausgaben allein aus deinem Notgroschen bezahlen.',
      rows: [['Girokonten, Tagesgeld, Bargeld', formatEuro(o.cash)], ...(o.marked.length ? [[`Von dir markiert: ${o.marked.map((r) => r.asset.name).join(', ')}`, formatEuro(o.liquid - o.cash)] as RowT] : []), ['Geplante Ausgaben im Monat', formatEuro(p.expense)], ['Reicht für', months ? `${months} Monate` : '–', true]],
      context: 'Eine verbreitete Faustregel sind drei bis sechs Monatsausgaben. Bei schwankendem Einkommen oder mit Familie eher mehr. Unter „Vermögen“ kannst du weitere Posten als Notgroschen markieren.',
      link: ['/vermoegen', 'Vermögen ansehen'],
    },
    tax: {
      label: 'Freistellung frei', value: formatEuro(Math.max(0, o.tax.free)), sub: o.tax.free < 0 ? `${formatEuro(-o.tax.free)} zu viel verteilt` : `${formatEuro(o.tax.used)} von ${formatEuro(o.tax.limit)} verteilt`,
      what: 'Der Teil deines Sparerpauschbetrags, den du noch auf Banken verteilen kannst.',
      rows: [['Sparerpauschbetrag', formatEuro(o.tax.limit)], ['Bereits verteilt', formatEuro(-o.tax.used)], [o.tax.free < 0 ? 'Zu viel verteilt' : 'Noch frei', formatEuro(Math.abs(o.tax.free)), true]],
      context: 'Ohne ausreichenden Freistellungsauftrag führt die Bank Steuern auf Zinsen und Gewinne ab. Zu viel gezahlte Steuern bekommst du über die Steuererklärung zurück.',
      link: ['/freistellung', 'Aufträge ansehen'],
    },
  }
}

export function KpiDetail({ kpi, onClose }: { kpi: Kpi; onClose: () => void }) {
  const nav = useNavigate()
  return (
    <Modal title={kpi.label} onClose={onClose}>
      <p className="text-3xl font-semibold">{kpi.value}</p>
      <p className="mt-1 text-muted">{kpi.sub}</p>
      <h3 className="mt-5 font-semibold">Was bedeutet das?</h3>
      <p className="mt-1">{kpi.what}</p>
      <h3 className="mt-5 font-semibold">So wird gerechnet</h3>
      <dl className="divide-y divide-line">{kpi.rows.map(([l, v, strong]) => <div key={l} className={`flex justify-between gap-4 py-2 ${strong ? 'font-semibold' : ''}`}><dt className={strong ? '' : 'text-muted'}>{l}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
      <h3 className="mt-5 font-semibold">Einordnung</h3>
      <p className="mt-1">{kpi.context}</p>
      <Button variant="primary" className="mt-6 w-full" onClick={() => { onClose(); nav(kpi.link[0]) }}>{kpi.link[1]}</Button>
    </Modal>
  )
}
