import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronDown } from 'lucide-react'
import type { Transaction } from '../db/types'
import { sumFlows } from '../lib/balance'
import { formatMonth, monthOf, monthStart, type ISODate } from '../lib/date'
import { formatEuro, formatPercent } from '../lib/money'
import type { NetWorth } from '../lib/networth'
import type { CategorySum } from '../lib/reports'
import { Card, Change, cx, Segmented } from './ui'

/** Einnahmen und Ausgaben eines Zeitraums als zwei Balken mit gemeinsamem Maßstab */
export function FlowSplit({ txs, today }: { txs: Transaction[]; today: ISODate }) {
  const [mode, setMode] = useState<'month' | 'year'>('month')
  const month = monthOf(today)
  const from = mode === 'month' ? monthStart(month) : `${today.slice(0, 4)}-01-01`
  const f = sumFlows(txs, from, today)
  const max = Math.max(1, f.income, f.expense)
  const bar = (label: string, type: 'income' | 'expense', color: string) => (
    <Link to={`/buchungen?type=${type}&from=${from}&to=${today}`} className="group block rounded-lg py-2">
      <span className="flex items-baseline justify-between gap-3"><span className="group-hover:underline">{label}</span><span className="num text-lg font-semibold">{formatEuro(f[type])}</span></span>
      <span aria-hidden className="mt-2 block h-5 rounded-r-sm bg-sunken"><span className="block h-full rounded-r-sm" style={{ width: `${(f[type] / max) * 100}%`, background: color }} /></span>
    </Link>
  )
  return (
    <Card title="Einnahmen und Ausgaben" action={<div className="w-40 shrink-0"><Segmented label="Zeitraum" value={mode} onChange={setMode} options={[['month', 'Monat'], ['year', 'Jahr']]} /></div>}>
      <p className="mb-2 text-sm text-muted">{mode === 'month' ? formatMonth(month) : `Jahr ${today.slice(0, 4)}`}, bisher</p>
      {bar('Einnahmen', 'income', 'var(--series-1)')}
      {bar('Ausgaben', 'expense', 'var(--series-2)')}
      <p className="mt-3 flex items-baseline justify-between border-t border-line pt-4 font-semibold"><span>{f.surplus < 0 ? 'Mehr ausgegeben als eingenommen' : 'Übrig'}</span><Change className="text-lg" cents={f.surplus} /></p>
    </Card>
  )
}

/** Aufteilung des Vermögens. Jede Anlageklasse behält ihre feste Farbe. */
export function Allocation({ net }: { net: NetWorth }) {
  const parts = ([['Konten', net.accounts, 1], ['Wertpapiere', net.securities, 2], ['Krypto', net.crypto, 3], ['Vorsorge', net.pensions, 4], ['Bargeld', net.cash, 5]] as [string, number, number][]).filter(([, v]) => v !== 0)
  const sum = parts.reduce((s, [, v]) => s + Math.max(0, v), 0)
  return (
    <>
      <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
        {parts.filter(([, v]) => v > 0).map(([n, v, c]) => <span key={n} style={{ width: `${(v / sum) * 100}%`, background: `var(--series-${c})` }} />)}
      </div>
      <dl className="mt-3 divide-y divide-line">
        {parts.map(([n, v, c]) => (
          <div key={n} className="flex items-center gap-3 py-2">
            <span aria-hidden className="size-3 rounded-sm" style={{ background: `var(--series-${c})` }} />
            <dt className="flex-1">{n}</dt>
            <dd className="num text-right font-medium">{formatEuro(v)}</dd>
            <dd className="num w-14 text-right text-sm text-muted">{v > 0 ? formatPercent(v / sum, 0) : ''}</dd>
          </div>
        ))}
        {net.debts > 0 && <div className="flex items-center gap-3 py-2"><span className="size-3" aria-hidden /><dt className="flex-1">Schulden</dt><dd className="num font-medium">−{formatEuro(net.debts)}</dd><dd className="w-14" /></div>}
      </dl>
    </>
  )
}

/** Kategorien als Balken; Hauptkategorien lassen sich aufklappen, der Betrag führt zu den Buchungen. */
export function CategoryBars({ list, limit, from, to }: { list: CategorySum[]; limit?: number; from: string; to: string }) {
  const [open, setOpen] = useState<string | null>(null)
  const max = Math.max(1, ...list.map((c) => c.amount))
  const total = list.reduce((s, c) => s + c.amount, 0)
  const link = (id: string) => `/buchungen?categoryId=${id}&from=${from}&to=${to}`
  return (
    <ul className="space-y-1">
      {list.slice(0, limit).map((c) => (
        <li key={c.id}>
          <div className="flex items-center gap-2">
            <button type="button" disabled={!c.children.length} aria-expanded={c.children.length ? open === c.id : undefined} onClick={() => setOpen(open === c.id ? null : c.id)} className="flex min-h-11 min-w-0 flex-1 items-center gap-1 text-left disabled:cursor-default">
              <span className="truncate">{c.name}</span>{c.children.length > 0 && <ChevronDown size={16} aria-hidden className={cx('shrink-0 text-muted', open === c.id && 'rotate-180')} />}
            </button>
            <Link to={link(c.id)} className="num rounded-md px-1 py-2 text-right hover:underline"><span className="font-medium">{formatEuro(c.amount)}</span><span className="ml-2 inline-block w-10 text-sm text-muted">{formatPercent(c.amount / total, 0)}</span></Link>
          </div>
          <div aria-hidden className="h-2 rounded-r-sm" style={{ width: `${Math.max(1, (c.amount / max) * 100)}%`, background: 'var(--accent)' }} />
          {open === c.id && (
            <ul className="mt-2 mb-3 border-l border-line pl-3 text-sm">
              {c.children.map((x) => <li key={x.id}><Link to={link(x.id)} className="flex justify-between gap-3 py-2 hover:underline"><span className="truncate">{x.name}</span><span className="num">{formatEuro(x.amount)}</span></Link></li>)}
            </ul>
          )}
        </li>
      ))}
    </ul>
  )
}
