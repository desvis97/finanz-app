import { Link } from 'react-router-dom'
import { useData } from '../data'
import { balanceAt, sumFlows } from '../lib/balance'
import { formatMonth, monthEnd, monthOf, monthStart, today } from '../lib/date'
import { formatEuro } from '../lib/money'
import { Card, Empty, PageHeader } from '../ui/ui'

export function Dashboard() {
  const { accounts, transactions } = useData()
  const now = today()
  const month = monthOf(now)
  const f = sumFlows(transactions, monthStart(month), monthEnd(month))
  const total = accounts.reduce((s, a) => s + balanceAt(a, transactions, now), 0)
  return (
    <>
      <PageHeader title="Übersicht" />
      {!accounts.length ? (
        <Card><Empty title="Willkommen" action={<Link className="font-medium text-accent underline" to="/vermoegen">Erstes Konto anlegen</Link>}>Lege zuerst deine Konten mit dem aktuellen Stand an.</Empty></Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card title="Konten gesamt"><p className="num text-3xl font-semibold">{formatEuro(total)}</p></Card>
          <Card title={formatMonth(month)}><p className="num">Einnahmen {formatEuro(f.income)}</p><p className="num">Ausgaben {formatEuro(f.expense)}</p></Card>
        </div>
      )}
    </>
  )
}
