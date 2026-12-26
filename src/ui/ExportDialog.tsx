import { useState } from 'react'
import { useData } from '../data'
import { buildReport } from '../export/report'
import { today } from '../lib/date'
import { download } from '../pages/Backup'
import { Check, Form, Modal, Segmented, useToast } from './ui'

type Format = 'pdf' | 'xlsx' | 'csv'
const formatHint: Record<Format, string> = {
  pdf: 'Zum Lesen, Drucken und Weitergeben.',
  xlsx: 'Gestaltete Tabellen zum Filtern und Weiterrechnen.',
  csv: 'Einfacher Text für andere Programme, ohne Farben und Formatierung.',
}

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const data = useData()
  const toast = useToast()
  const [format, setFormat] = useState<Format>('pdf')
  const [plan, setPlan] = useState(true)
  const [assets, setAssets] = useState(true)
  const [goals, setGoals] = useState(data.goals.length > 0)
  const [exemptions, setExemptions] = useState(true)
  const run = async () => {
    if (!plan && !assets && !goals && !exemptions) return toast('Bitte mindestens einen Inhalt auswählen.')
    const now = today()
    const report = buildReport(data, { plan, assets, goals, exemptions }, now)
    const name = `finanzen-export-${now}.${format}`
    if (format === 'csv') download((await import('../export/csv')).toCsv(report), name, 'text/csv;charset=utf-8')
    else if (format === 'xlsx') download((await import('../export/xlsx')).toXlsx(report), name, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    else download(await (await import('../export/pdf')).toPdf(report), name, 'application/pdf')
    onClose()
    toast('Export erstellt.')
  }
  return (
    <Modal title="Exportieren" onClose={onClose}>
      <Form onSubmit={run} submit={`Als ${{ pdf: 'PDF', xlsx: 'Excel', csv: 'CSV' }[format]} speichern`}>
        <div>
          <Segmented label="Dateiformat" value={format} onChange={setFormat} options={[['pdf', 'PDF'], ['xlsx', 'Excel'], ['csv', 'CSV']]} />
          <p className="mt-2 text-sm text-muted">{formatHint[format]}</p>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">Inhalt</legend>
          <Check label="Einnahmen, Fixkosten und Budgets" checked={plan} onChange={setPlan} />
          <Check label="Vermögen" checked={assets} onChange={setAssets} />
          {data.goals.length > 0 && <Check label="Sparziele" checked={goals} onChange={setGoals} />}
          <Check label="Freistellungsaufträge" checked={exemptions} onChange={setExemptions} />
        </fieldset>
        <p className="text-sm text-muted">Die Datei ist nicht verschlüsselt. Achte darauf, wo du sie speicherst und wem du sie schickst.</p>
      </Form>
    </Modal>
  )
}
