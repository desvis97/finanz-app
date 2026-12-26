import { useMemo, useState } from 'react'
import { useData } from '../data'
import { buildReport, selectTransactions, type ExportOptions } from '../export/report'
import { isValidDate, monthEnd, monthOf, monthStart, shiftMonth, today, type ISODate } from '../lib/date'
import { download } from '../pages/Backup'
import { AccountSelect, DateInput, Select } from './fields'
import { Check, Field, Form, Modal, plural, Segmented, useToast } from './ui'

type Format = 'pdf' | 'xlsx' | 'csv'
type Period = 'month' | 'last' | 'year' | 'lastYear' | 'all' | 'custom'
export interface ExportPreset { from?: ISODate; to?: ISODate; accountId?: string; only?: 'assets' }

const formatHint: Record<Format, string> = {
  pdf: 'Zum Lesen, Drucken und Weitergeben.',
  xlsx: 'Gestaltete Tabellen zum Filtern und Weiterrechnen.',
  csv: 'Einfacher Text für andere Programme, ohne Farben und Formatierung.',
}

export function ExportDialog({ preset = {}, onClose }: { preset?: ExportPreset; onClose: () => void }) {
  const data = useData()
  const toast = useToast()
  const now = today()
  const month = monthOf(now)
  const custom = !!(preset.from || preset.to)
  const [format, setFormat] = useState<Format>('pdf')
  const [period, setPeriod] = useState<Period>(custom ? 'custom' : 'month')
  const [from, setFrom] = useState(preset.from ?? monthStart(month))
  const [to, setTo] = useState(preset.to ?? now)
  const [accountId, setAccount] = useState(preset.accountId ?? '')
  const all = preset.only !== 'assets'
  const [income, setIncome] = useState(all)
  const [expense, setExpense] = useState(all)
  const [transfer, setTransfer] = useState(false)
  const [assets, setAssets] = useState(true)

  const range = useMemo((): [ISODate, ISODate] => {
    const y = +now.slice(0, 4)
    const last = shiftMonth(month, -1)
    switch (period) {
      case 'month': return [monthStart(month), monthEnd(month)]
      case 'last': return [monthStart(last), monthEnd(last)]
      case 'year': return [`${y}-01-01`, `${y}-12-31`]
      case 'lastYear': return [`${y - 1}-01-01`, `${y - 1}-12-31`]
      case 'all': return [data.transactions.at(-1)?.date ?? now, data.transactions[0]?.date > now ? data.transactions[0].date : now]
      default: return [from, to]
    }
  }, [period, from, to, now, month, data.transactions])

  const o: ExportOptions = { from: range[0], to: range[1], accountId, income, expense, transfer, assets }
  const flows = income || expense || transfer
  const badRange = !isValidDate(o.from) || !isValidDate(o.to) || o.from > o.to
  const count = badRange || !flows ? 0 : selectTransactions(data, o).length
  const problem = badRange ? 'Bitte einen gültigen Zeitraum wählen.' : !flows && !assets ? 'Bitte mindestens einen Inhalt auswählen.' : !count && !assets ? 'In diesem Zeitraum gibt es keine passenden Buchungen.' : ''

  const run = async () => {
    if (problem) return toast(problem)
    const report = buildReport(data, o, now)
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
          <div className="grid grid-cols-2 gap-x-3">
            <Check label="Einnahmen" checked={income} onChange={setIncome} />
            <Check label="Ausgaben" checked={expense} onChange={setExpense} />
            <Check label="Vermögenswerte" checked={assets} onChange={setAssets} />
            <Check label="Umbuchungen" checked={transfer} onChange={setTransfer} />
          </div>
        </fieldset>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Zeitraum"><Select value={period} onChange={setPeriod} options={[['month', 'Dieser Monat'], ['last', 'Letzter Monat'], ['year', 'Dieses Jahr'], ['lastYear', 'Letztes Jahr'], ['all', 'Alles'], ['custom', 'Eigener Zeitraum']]} /></Field>
          {flows && <Field label="Konto"><AccountSelect value={accountId} onChange={setAccount} none="Alle Konten" /></Field>}
          {period === 'custom' && <><Field label="Von"><DateInput value={from} onChange={setFrom} /></Field><Field label="Bis"><DateInput value={to} onChange={setTo} /></Field></>}
        </div>
        <p role="status" className={problem ? 'text-warn' : 'text-muted'}>{problem || [flows && plural(count, 'Buchung', 'Buchungen'), assets && 'Vermögenswerte'].filter(Boolean).join(' und ') + (assets && accountId ? ' (aller Konten)' : '') + ' im Export.'}</p>
        <p className="text-sm text-muted">Die Datei ist nicht verschlüsselt. Achte darauf, wo du sie speicherst und wem du sie schickst.</p>
      </Form>
    </Modal>
  )
}
