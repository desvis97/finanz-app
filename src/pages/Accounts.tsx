import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { accountInUse } from '../db/actions'
import { db, newId } from '../db/db'
import type { Account, AccountType } from '../db/types'
import { balanceAt } from '../lib/balance'
import { formatDate, isValidDate, today } from '../lib/date'
import { centsToInput, decimalToInput, formatEuro, parseCents, parseNumber } from '../lib/money'
import { DateInput, NumberInput, Select, TextInput } from '../ui/fields'
import { Badge, Button, Card, Check, Empty, Field, Form, Modal, useToast } from '../ui/ui'

export const accountTypes: Record<AccountType, string> = { giro: 'Girokonto', tagesgeld: 'Tagesgeld', festgeld: 'Festgeld', bargeld: 'Bargeld' }

export function Accounts() {
  const { accounts, transactions } = useData()
  const [params, setParams] = useSearchParams()
  const [edit, setEdit] = useState<Account | 'new' | null>(params.get('neu') === 'konto' ? 'new' : null)
  const nav = useNavigate()
  const now = today()
  const sorted = [...accounts].sort((a, b) => Number(a.archived) - Number(b.archived))
  return (
    <Card title="Konten und Bargeld" action={<Button variant="ghost" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Konto</Button>}>
      {!accounts.length && <Empty title="Noch keine Konten" action={<Button variant="primary" onClick={() => setEdit('new')}>Konto anlegen</Button>}>Girokonto, Tagesgeld, Festgeld oder Bargeld: Trage jeweils den aktuellen Stand ein.</Empty>}
      <ul className="divide-y divide-line">
        {sorted.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{a.name} {a.archived && <Badge>Archiviert</Badge>}</p>
              <p className="text-sm text-muted">
                {accountTypes[a.type]}{a.interestRate && ` · ${decimalToInput(a.interestRate)} % p. a.`}{a.maturityDate && ` · bis ${formatDate(a.maturityDate)}`}
              </p>
            </div>
            <p className="num font-semibold">{formatEuro(balanceAt(a, transactions, now))}</p>
            <div className="-mr-2 flex max-md:w-full max-md:-ml-4">
              <Button variant="ghost" onClick={() => nav(`/buchungen?accountId=${a.id}`)}>Buchungen</Button>
              <Button variant="ghost" aria-label={`${a.name} bearbeiten`} onClick={() => setEdit(a)}>Bearbeiten</Button>
            </div>
          </li>
        ))}
      </ul>
      {edit && <AccountForm existing={edit === 'new' ? undefined : edit} onClose={() => { setEdit(null); if (params.has('neu')) setParams({}, { replace: true }) }} />}
    </Card>
  )
}

function AccountForm({ existing, onClose }: { existing?: Account; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(existing?.name ?? '')
  const [type, setType] = useState<AccountType>(existing?.type ?? 'giro')
  const [opening, setOpening] = useState(existing ? centsToInput(existing.openingBalance) : '')
  const [date, setDate] = useState(existing?.openingDate ?? today())
  const [rate, setRate] = useState(existing?.interestRate ? decimalToInput(existing.interestRate) : '')
  const [maturity, setMaturity] = useState(existing?.maturityDate ?? '')
  const [archived, setArchived] = useState(existing?.archived ?? false)
  const [tried, setTried] = useState(false)
  const cents = parseCents(opening || '0')
  const saving = type === 'tagesgeld' || type === 'festgeld'
  const r = rate ? parseNumber(rate, true) : null
  const errors = {
    name: !name.trim() && 'Bitte einen Namen eingeben',
    opening: cents === null && 'Bitte einen Betrag eingeben, z. B. 1.250,00',
    date: !isValidDate(date) && 'Bitte ein gültiges Datum wählen',
    rate: saving && !!rate && !r && 'Bitte eine Zahl eingeben, z. B. 2,5',
  }
  const save = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    await db.accounts.put({
      id: existing?.id ?? newId(), name: name.trim(), type, openingBalance: cents!, openingDate: date, archived,
      interestRate: saving && r ? r.toString() : undefined, maturityDate: type === 'festgeld' && maturity ? maturity : undefined,
    })
    onClose()
    toast(existing ? 'Konto geändert.' : 'Konto angelegt.')
  }
  const remove = async () => {
    if (await accountInUse(existing!.id)) return toast('Zu diesem Konto gibt es Buchungen. Archiviere es stattdessen.')
    await db.accounts.delete(existing!.id)
    onClose()
    toast('Konto gelöscht.', () => db.accounts.put(existing!))
  }
  return (
    <Modal title={existing ? 'Konto bearbeiten' : 'Neues Konto'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        <Field label="Name" error={tried && errors.name}><TextInput value={name} onChange={setName} autoFocus={!existing} placeholder="z. B. Girokonto" /></Field>
        <Field label="Art"><Select value={type} onChange={setType} options={Object.entries(accountTypes) as [AccountType, string][]} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Anfangssaldo in €" error={tried && errors.opening}><NumberInput value={opening} onChange={setOpening} /></Field>
          <Field label="Stichtag" error={tried && errors.date}><DateInput value={date} onChange={setDate} /></Field>
        </div>
        <p className="text-sm text-muted">Der Anfangssaldo ist der Stand am Morgen des Stichtags. Buchungen ab diesem Tag verändern ihn, ältere wirken nur auf den Verlauf davor.</p>
        {saving && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Zinssatz in % (optional)" error={tried && errors.rate}><NumberInput value={rate} onChange={setRate} placeholder="2,5" /></Field>
            {type === 'festgeld' && <Field label="Laufzeit bis (optional)"><DateInput value={maturity} onChange={setMaturity} /></Field>}
          </div>
        )}
        {existing && <Check label="Archiviert (nicht mehr zur Auswahl anbieten)" checked={archived} onChange={setArchived} />}
      </Form>
    </Modal>
  )
}
