import { useState } from 'react'
import { Plus } from 'lucide-react'
import { accountName, categoryLabel, useData } from '../data'
import { db, newId } from '../db/db'
import { postRecurring } from '../db/posting'
import type { Recurring, Rhythm, TxType } from '../db/types'
import { addDays, formatDate, isValidDate, today } from '../lib/date'
import { centsToInput, formatEuro, parseCents } from '../lib/money'
import { dueDates, nextDue, perMonth, perYear, rhythmLabel } from '../lib/schedule'
import { AccountSelect, CategorySelect, DateInput, NumberInput, Select, TextInput } from '../ui/fields'
import { Badge, Button, Card, Check, Empty, Field, Form, Modal, PageHeader, Segmented, useToast } from '../ui/ui'

const groups: [TxType, string][] = [['expense', 'Ausgaben'], ['income', 'Einnahmen'], ['transfer', 'Umbuchungen']]

export function RecurringPage() {
  const data = useData()
  const [edit, setEdit] = useState<Recurring | 'new' | null>(null)
  const now = today()
  const running = (r: Recurring) => !r.paused && nextDue(r, now) !== null
  const total = (type: TxType) => data.recurring.filter((r) => r.type === type && running(r)).reduce((s, r) => ({ m: s.m + perYear(r.amount, r.rhythm) / 12, y: s.y + perYear(r.amount, r.rhythm) }), { m: 0, y: 0 })
  const exp = total('expense')
  const inc = total('income')
  const box = (label: string, v: { m: number; y: number }) => (
    <Card><p className="text-sm text-muted">{label}</p><p className="num mt-1 text-2xl font-semibold">{formatEuro(Math.round(v.m))}</p><p className="num text-sm text-muted">pro Monat · {formatEuro(v.y)} pro Jahr</p></Card>
  )
  return (
    <>
      <PageHeader title="Dauerbuchungen"><Button variant="primary" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Dauerbuchung</Button></PageHeader>
      {!data.recurring.length ? (
        <Card><Empty title="Noch keine Dauerbuchungen">Lege Gehalt, Miete, Abos und andere regelmäßige Zahlungen einmal an. Die App bucht sie bei Fälligkeit automatisch.</Empty></Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">{box('Fixkosten', exp)}{box('Regelmäßige Einnahmen', inc)}</div>
          {groups.map(([type, label]) => {
            const list = data.recurring.filter((r) => r.type === type)
            return list.length > 0 && (
              <Card key={type} title={label}>
                <ul className="divide-y divide-line">
                  {list.map((r) => {
                    const next = nextDue(r, now)
                    return (
                      <li key={r.id}>
                        <button type="button" onClick={() => setEdit(r)} className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left hover:bg-sunken">
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium">{r.name} {r.paused ? <Badge tone="warn">Pausiert</Badge> : !next && <Badge>Beendet</Badge>}</span>
                            <span className="block text-sm text-muted">{r.type === 'transfer' ? `${accountName(data, r.accountId)} → ${accountName(data, r.toAccountId)}` : categoryLabel(data, r.categoryId)}{next && !r.paused && ` · nächste am ${formatDate(next)}`}</span>
                          </span>
                          <span className="text-right">
                            <span className="num block font-medium">{formatEuro(r.amount)}</span>
                            <span className="num block text-sm text-muted">{rhythmLabel[r.rhythm]}{r.rhythm !== 'monthly' && ` · ${formatEuro(perMonth(r.amount, r.rhythm))}/Monat`}</span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            )
          })}
        </div>
      )}
      {edit && <RecurringForm existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function RecurringForm({ existing, onClose }: { existing?: Recurring; onClose: () => void }) {
  const { accounts } = useData()
  const toast = useToast()
  const [type, setType] = useState<TxType>(existing?.type ?? 'expense')
  const [name, setName] = useState(existing?.name ?? '')
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '')
  const [accountId, setAccount] = useState(existing?.accountId ?? accounts.find((a) => !a.archived)?.id ?? '')
  const [toAccountId, setTo] = useState(existing?.toAccountId ?? '')
  const [categoryId, setCategory] = useState(existing?.categoryId ?? '')
  const [rhythm, setRhythm] = useState<Rhythm>(existing?.rhythm ?? 'monthly')
  const [startDate, setStart] = useState(existing?.startDate ?? today())
  const [endDate, setEnd] = useState(existing?.endDate ?? '')
  const [paused, setPaused] = useState(existing?.paused ?? false)
  const [tried, setTried] = useState(false)
  const cents = parseCents(amount)
  const errors = {
    name: !name.trim() && 'Bitte eine Bezeichnung eingeben',
    amount: (cents === null || cents <= 0) && 'Bitte einen Betrag über 0 eingeben',
    account: !accountId && 'Bitte ein Konto wählen. Konten legst du unter „Vermögen“ an.',
    to: type === 'transfer' && (!toAccountId || toAccountId === accountId) && 'Bitte ein anderes Zielkonto wählen',
    start: !isValidDate(startDate) && 'Bitte ein gültiges Datum wählen',
    end: !!endDate && endDate < startDate && 'Das Ende liegt vor dem Start',
  }
  const now = today()
  const backlog = !errors.start && !paused ? dueDates(startDate, rhythm, existing?.postedThrough, endDate && endDate < now ? endDate : now).length : 0
  const save = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    await db.recurring.put({
      id: existing?.id ?? newId(), name: name.trim(), type, amount: cents!, accountId, rhythm, startDate, paused,
      toAccountId: type === 'transfer' ? toAccountId : undefined, categoryId: type === 'transfer' ? undefined : categoryId || undefined,
      endDate: endDate || undefined,
      // Beim Pausieren ab heute, damit die Pause sofort gilt
      postedThrough: existing?.postedThrough ?? (paused ? now : undefined),
    })
    const n = await postRecurring()
    onClose()
    toast(n ? `Gespeichert, ${n} ${n === 1 ? 'fällige Buchung' : 'fällige Buchungen'} eingetragen.` : 'Dauerbuchung gespeichert.')
  }
  const remove = async () => {
    await db.recurring.delete(existing!.id)
    onClose()
    toast('Dauerbuchung gelöscht. Bereits gebuchte Umsätze bleiben.', () => db.recurring.put(existing!))
  }
  return (
    <Modal title={existing ? 'Dauerbuchung bearbeiten' : 'Neue Dauerbuchung'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        <Segmented label="Art" value={type} onChange={(v) => { setType(v); setCategory('') }} options={[['expense', 'Ausgabe'], ['income', 'Einnahme'], ['transfer', 'Umbuchung']]} />
        <Field label="Bezeichnung" error={tried && errors.name}><TextInput value={name} onChange={setName} autoFocus={!existing} placeholder="z. B. Miete" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Betrag in €" error={tried && errors.amount}><NumberInput value={amount} onChange={setAmount} /></Field>
          <Field label="Rhythmus"><Select value={rhythm} onChange={setRhythm} options={Object.entries(rhythmLabel) as [Rhythm, string][]} /></Field>
          <Field label={type === 'transfer' ? 'Von Konto' : 'Konto'} error={tried && errors.account}><AccountSelect value={accountId} onChange={setAccount} /></Field>
          {type === 'transfer'
            ? <Field label="Auf Konto" error={tried && errors.to}><AccountSelect value={toAccountId} onChange={setTo} exclude={accountId} /></Field>
            : <Field label="Kategorie"><CategorySelect kind={type} value={categoryId} onChange={setCategory} /></Field>}
          <Field label="Erste Fälligkeit" error={tried && errors.start}><DateInput value={startDate} onChange={setStart} /></Field>
          <Field label="Ende (optional)" error={tried && errors.end}><DateInput value={endDate} onChange={setEnd} /></Field>
        </div>
        {backlog > 0 && <p className="rounded-lg bg-sunken p-3 text-sm">Beim Speichern {backlog === 1 ? 'wird 1 fällige Buchung' : `werden ${backlog} fällige Buchungen`} eingetragen. Wenn sie schon erfasst sind, wähle ein späteres Datum.</p>}
        {existing && <p className="text-sm text-muted">Änderungen gelten nur für künftige Buchungen.</p>}
        {existing && <Check label="Pausiert (es wird nichts gebucht)" checked={paused} onChange={setPaused} />}
      </Form>
    </Modal>
  )
}

/** Dient der Vorschau auf anstehende Zahlungen, etwa im Dashboard. */
export function upcoming(list: Recurring[], days: number) {
  const now = today()
  return list
    .filter((r) => !r.paused)
    .flatMap((r) => { const d = nextDue(r, now); return d && d <= addDays(now, days) ? [{ r, date: d }] : [] })
    .sort((a, b) => (a.date < b.date ? -1 : 1))
}
