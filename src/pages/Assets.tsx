import { useState } from 'react'
import { Download } from 'lucide-react'
import { useData } from '../data'
import { today } from '../lib/date'
import { formatEuro } from '../lib/money'
import { netWorthAt } from '../lib/networth'
import { ExportDialog } from '../ui/ExportDialog'
import { Button, Card, PageHeader } from '../ui/ui'
import { Accounts } from './Accounts'
import { Loans } from './Loans'
import { Pensions } from './Pensions'
import { Securities } from './Securities'

export function Assets() {
  const data = useData()
  const [exporting, setExporting] = useState(false)
  const n = netWorthAt(data, today())
  return (
    <>
      <PageHeader title="Vermögen">{(n.assets !== 0 || n.debts !== 0) && <Button onClick={() => setExporting(true)}><Download size={18} aria-hidden /> Exportieren</Button>}</PageHeader>
      <div className="space-y-4">
        {(n.assets !== 0 || n.debts !== 0) && (
          <Card>
            <p className="text-sm text-muted">Nettovermögen</p>
            <p className="num text-3xl font-semibold">{formatEuro(n.total)}</p>
            <p className="num mt-1 flex flex-wrap gap-x-4 text-sm text-muted"><span>Vermögen {formatEuro(n.assets)}</span><span>Schulden {n.debts ? '−' : ''}{formatEuro(n.debts)}</span></p>
          </Card>
        )}
        <Accounts />
        <Securities />
        <Loans />
        <Pensions />
      </div>
      {exporting && <ExportDialog preset={{ only: 'assets' }} onClose={() => setExporting(false)} />}
    </>
  )
}
