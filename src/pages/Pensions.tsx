import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { deleteAsset, valuation } from '../db/assets'
import { db, newId } from '../db/db'
import type { Pension, PensionType, Rhythm } from '../db/types'
import { formatDate, isValidDate, today } from '../lib/date'
import { centsToInput, formatEuro, parseCents } from '../lib/money'
import { pensionValue } from '../lib/networth'
import { rhythmLabel } from '../lib/schedule'
import { DateInput, NumberInput, Select, TextInput } from '../ui/fields'
import { Button, Card, Empty, Field, Form, Modal, useConfirm, useToast } from '../ui/ui'

export const pensionTypes: Record<PensionType, string> = { riester: 'Riester', leben: 'Lebensversicherung', renten: 'Rentenversicherung', bav: 'Betriebliche Vorsorge', sonstige: 'Sonstige Vorsorge' }

export function Pensions() {
  const data = useData()
  const now = today()
  const [edit, setEdit] = useState<Pension | 'new' | null>(null)
  return (
    <Card title="Vorsorge" action={<Button variant="ghost" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Vertrag</Button>}>
      {!data.pensions.length && <Empty title="Keine Verträge erfasst">Trage bei Riester-, Lebens- und Rentenversicherungen den aktuellen Wert aus der letzten Standmitteilung ein.</Empty>}
      <ul className="divide-y divide-line">
        {data.pensions.map((p) => {
          const v = pensionValue(p.id, data, now)
          return (
            <li key={p.id}><button type="button" onClick={() => setEdit(p)} className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left hover:bg-sunken">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{p.name}</span>
                <span className="block text-sm text-muted">{pensionTypes[p.type]}{p.contribution > 0 && ` · ${formatEuro(p.contribution)} ${rhythmLabel[p.rhythm].toLowerCase()}`}{p.maturityDate && ` · Ablauf ${formatDate(p.maturityDate)}`}</span>
                {p.expectedPayout && <span className="block text-sm text-muted">Erwartet: {formatEuro(p.expectedPayout)} {p.payoutKind === 'monthly' ? 'pro Monat' : 'einmalig'}</span>}</span>
              <span className="text-right"><span className="num block font-semibold">{formatEuro(v?.cents ?? 0)}</span><span className="block text-sm text-muted">{v && `Stand ${formatDate(v.date)}`}</span></span>
            </button></li>
          )
        })}
      </ul>
      {edit && <PensionForm existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </Card>
  )
}

function PensionForm({ existing, onClose }: { existing?: Pension; onClose: () => void }) {
  const data = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const current = existing && pensionValue(existing.id, data, today())
  const [name, setName] = useState(existing?.name ?? '')
  const [provider, setProvider] = useState(existing?.provider ?? '')
  const [type, setType] = useState<PensionType>(existing?.type ?? 'riester')
  const [value, setValue] = useState(current ? centsToInput(current.cents) : '')
  const [date, setDate] = useState(current?.date ?? today())
  const [contribution, setContribution] = useState(existing?.contribution ? centsToInput(existing.contribution) : '')
  const [rhythm, setRhythm] = useState<Rhythm>(existing?.rhythm ?? 'monthly')
  const [maturity, setMaturity] = useState(existing?.maturityDate ?? '')
  const [payout, setPayout] = useState(existing?.expectedPayout ? centsToInput(existing.expectedPayout) : '')
  const [kind, setKind] = useState<Pension['payoutKind']>(existing?.payoutKind ?? 'monthly')
  const [tried, setTried] = useState(false)
  const v = parseCents(value)
  const c = parseCents(contribution || '0')
  const o = parseCents(payout || '0')
  const money = 'Bitte einen Betrag eingeben'
  const errors = { name: !name.trim() && 'Bitte einen Namen eingeben', v: (v === null || v < 0) && money, d: (!isValidDate(date) || date > today()) && 'Bitte ein Datum bis heute wählen', c: (c === null || c < 0) && money, o: (o === null || o < 0) && money }
  return (
    <Modal title={existing ? 'Vertrag bearbeiten' : 'Neuer Vertrag'} onClose={onClose}>
      <Form onSubmit={async () => {
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        const id = existing?.id ?? newId()
        await db.transaction('rw', db.pensions, db.valuations, async () => {
          await db.pensions.put({ id, name: name.trim(), type, provider: provider.trim() || undefined, contribution: c!, rhythm, maturityDate: maturity || undefined, expectedPayout: o || undefined, payoutKind: kind })
          await db.valuations.put(valuation(id, date, (v! / 100).toFixed(2)))
        })
        onClose()
        toast('Vertrag gespeichert.')
      }} extra={existing && <Button variant="danger" onClick={async () => {
        if (!(await confirm({ title: `„${existing.name}“ löschen?`, text: 'Der Vertrag und sein Wertverlauf werden entfernt.', action: 'Vertrag löschen' }))) return
        const undo = await deleteAsset('pensions', existing.id)
        onClose()
        toast('Vertrag gelöscht.', undo)
      }}>Löschen</Button>}>
        <Field label="Name" error={tried && errors.name}><TextInput value={name} onChange={setName} autoFocus={!existing} placeholder="z. B. Riester-Rente" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Art"><Select value={type} onChange={setType} options={Object.entries(pensionTypes) as [PensionType, string][]} /></Field>
          <Field label="Anbieter (optional)"><TextInput value={provider} onChange={setProvider} /></Field>
          <Field label="Aktueller Wert in €" error={tried && errors.v}><NumberInput value={value} onChange={setValue} /></Field>
          <Field label="Stand vom" error={tried && errors.d} hint={existing ? 'Neues Datum = neuer Punkt im Verlauf' : undefined}><DateInput value={date} onChange={setDate} /></Field>
          <Field label="Beitrag in €" error={tried && errors.c}><NumberInput value={contribution} onChange={setContribution} /></Field>
          <Field label="Zahlweise"><Select value={rhythm} onChange={setRhythm} options={Object.entries(rhythmLabel) as [Rhythm, string][]} /></Field>
          <Field label="Erwartete Leistung in €" error={tried && errors.o}><NumberInput value={payout} onChange={setPayout} /></Field>
          <Field label="Auszahlung"><Select value={kind} onChange={setKind} options={[['monthly', 'Monatliche Rente'], ['once', 'Einmalig']]} /></Field>
          <Field label="Ablaufdatum (optional)"><DateInput value={maturity} onChange={setMaturity} /></Field>
        </div>
        <p className="text-sm text-muted">Zum Vermögen zählt nur der aktuelle Wert. Der Beitrag dient der Information. Soll er automatisch vom Konto abgehen, lege ihn als Dauerbuchung an.</p>
      </Form>
    </Modal>
  )
}
