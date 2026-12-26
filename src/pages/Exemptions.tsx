import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { db, newId } from '../db/db'
import type { Exemption } from '../db/types'
import { exemptionStatus, sameName } from '../lib/assets'
import { today } from '../lib/date'
import { formatEuro, formatEuroRound, parseCents } from '../lib/money'
import { InstitutionInput, NumberInput } from '../ui/fields'
import { Badge, Button, Card, Empty, Field, Form, Modal, PageHeader, Segmented, useToast } from '../ui/ui'
import { Info } from '../ui/Info'
import { TipBox } from '../ui/Tips'
import { ExemptionBar } from '../ui/bars'

export function Exemptions() {
  const d = useData()
  const [edit, setEdit] = useState<{ item?: Exemption; institution?: string } | null>(null)
  const s = exemptionStatus(d, today())
  const lack = (e: Exemption) => s.short.find((x) => x.institution === e.institution)
  return (
    <>
      <PageHeader title="Freistellungsaufträge"><Button variant="primary" onClick={() => setEdit({})}><Plus size={18} aria-hidden /> Hinzufügen</Button></PageHeader>
      {/* Fehlende Aufträge stehen unten mit Knopf je Bank, deshalb hier kein doppelter Tipp */}
      {!s.missing.length && <TipBox page="/freistellung" />}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Sparerpauschbetrag" info={<Info term="sparerpauschbetrag" />}>
          <Segmented label="Veranlagung" value={d.joint ? 'joint' : 'single'} onChange={(v) => db.settings.put({ id: 'exemptionMode', value: v })} options={[['single', 'Einzeln (1.000 €)'], ['joint', 'Ehepaar (2.000 €)']]} />
          <div className="mt-5"><ExemptionBar status={s} /></div>
          {s.free < 0 && <p className="mt-4 rounded-lg bg-warn-soft p-3 text-warn">Du hast {formatEuro(-s.free)} zu viel verteilt. Zusammen dürfen alle Aufträge höchstens {formatEuro(s.limit)} betragen. Verringere einen Auftrag bei der Bank und hier.</p>}
          {s.missing.length > 0 && (
            <div className="mt-4 rounded-lg bg-accent-soft p-3">
              <p>Hier liegt Vermögen, aber es ist kein Freistellungsauftrag eingetragen:</p>
              <ul>{s.missing.map((m) => <li key={m} className="flex items-center justify-between gap-3"><span className="min-w-0"><span className="block truncate font-medium">{m}</span>{s.expected(m) > 0 && <span className="block text-sm text-muted">rund {formatEuroRound(s.expected(m))} Zinsen im Jahr</span>}</span><Button variant="ghost" className="-mr-2" aria-label={`Auftrag für ${m} eintragen`} onClick={() => setEdit({ institution: m })}>Eintragen</Button></li>)}</ul>
            </div>
          )}
          <p className="mt-4 text-sm text-muted">Bis zum Pauschbetrag bleiben Zinsen, Dividenden und Kursgewinne im Jahr steuerfrei. Die App erteilt keine Aufträge, das machst du bei deiner Bank. Die erwarteten Zinsen sind aus deinen Zinssätzen geschätzt. Dividenden und Kursgewinne sind darin nicht enthalten.</p>
        </Card>
        <Card title="Nach Institut" info={<Info term="freistellungsauftrag" />} action={d.exemptions.length > 0 && <span className="num font-semibold">{formatEuro(s.used)}</span>}>
          {d.exemptions.length ? (
            <ul className="divide-y divide-line">
              {[...d.exemptions].sort((a, b) => b.amount - a.amount).map((e) => (
                <li key={e.id}><button type="button" onClick={() => setEdit({ item: e })} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-lg px-2 text-left hover:bg-sunken"><span className="min-w-0 py-2"><span className="block truncate font-medium">{e.institution}</span>{s.expected(e.institution) > 0 && <span className="block text-sm text-muted">rund {formatEuroRound(s.expected(e.institution))} Zinsen im Jahr erwartet</span>}{lack(e) && <Badge tone="warn">{formatEuroRound(lack(e)!.missing)} nicht abgedeckt</Badge>}</span><span className="num font-medium">{formatEuro(e.amount)}</span></button></li>
              ))}
            </ul>
          ) : <Empty title="Noch keine Aufträge" action={<Button onClick={() => setEdit({})}>Auftrag eintragen</Button>}>Trage ein, bei welcher Bank du welchen Betrag freigestellt hast.</Empty>}
        </Card>
      </div>
      {edit && <ExemptionForm {...edit} free={s.free + (edit.item?.amount ?? 0)} onClose={() => setEdit(null)} />}
    </>
  )
}

export function ExemptionForm({ item, institution: preset = '', free, onClose }: { item?: Exemption; institution?: string; free: number; onClose: () => void }) {
  const d = useData()
  const { exemptions } = d
  const toast = useToast()
  const [institution, setInstitution] = useState(item?.institution ?? preset)
  const [amount, setAmount] = useState(item ? String(item.amount / 100) : '')
  const [tried, setTried] = useState(false)
  const cents = parseCents(amount)
  const expected = exemptionStatus(d, today()).expected(institution)
  const badName = !institution.trim() ? 'Bitte ein Institut eingeben' : exemptions.some((e) => e.id !== item?.id && sameName(e.institution, institution)) && 'Für dieses Institut gibt es schon einen Eintrag'
  const badAmount = cents === null || cents <= 0 ? 'Bitte einen Betrag eingeben' : cents % 100 !== 0 && 'Freistellungsaufträge gibt es nur in vollen Euro'
  return (
    <Modal title={item ? 'Freistellungsauftrag bearbeiten' : 'Freistellungsauftrag eintragen'} onClose={onClose}>
      <Form extra={item && <Button variant="danger" onClick={async () => { await db.exemptions.delete(item.id); onClose(); toast('Auftrag gelöscht.', () => db.exemptions.put(item)) }}>Löschen</Button>} onSubmit={async () => {
        setTried(true)
        if (badName || badAmount) return
        await db.exemptions.put({ id: item?.id ?? newId(), institution: institution.trim(), amount: cents! })
        onClose()
        toast('Gespeichert.')
      }}>
        <Field label="Institut" error={tried && badName}><InstitutionInput value={institution} onChange={setInstitution} autoFocus={!item && !preset} /></Field>
        <Field label="Betrag in €" error={tried && badAmount} hint={free > 0 ? `Noch frei: ${formatEuro(free)}` : 'Es ist nichts mehr frei.'}><NumberInput value={amount} onChange={setAmount} placeholder="0" autoFocus={!!preset} /></Field>
        {expected > 0 && <p className="rounded-lg bg-accent-soft p-3">Hier erwartest du rund {formatEuroRound(expected)} Zinsen im Jahr. {cents !== null && cents >= expected ? 'Der Betrag deckt das ab.' : `Dafür brauchst du mindestens ${formatEuroRound(Math.ceil(expected / 100) * 100)}.`}</p>}
        {cents !== null && cents > free && <p className="rounded-lg bg-warn-soft p-3 text-warn">Damit liegst du {formatEuro(cents - Math.max(0, free))} über dem Höchstbetrag.</p>}
      </Form>
    </Modal>
  )
}
