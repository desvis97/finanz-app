import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { deleteAsset } from '../db/assets'
import { db, newId } from '../db/db'
import { loanPayment, postLoans } from '../db/posting'
import type { Loan } from '../db/types'
import { addDays, addMonths, formatDate, formatMonth, isValidDate, monthOf, today } from '../lib/date'
import { loanBalance, monthlyInterest, repaymentPlan } from '../lib/loan'
import { centsToInput, decimalToInput, formatEuro, parseCents, parseNumber } from '../lib/money'
import { dueDates } from '../lib/schedule'
import { AccountSelect, DateInput, NumberInput, TextInput } from '../ui/fields'
import { Badge, Button, Card, Check, Empty, Field, Form, Modal, useConfirm, useToast } from '../ui/ui'

/** Nächste noch nicht gebuchte Rate */
export function nextPayment(l: Loan) {
  const after = l.postedThrough ?? addDays(l.nextPayment, -1)
  return dueDates(l.nextPayment, 'monthly', after, addMonths(after > l.nextPayment ? after : l.nextPayment, 2))[0]
}

export function Loans() {
  const data = useData()
  const now = today()
  const [edit, setEdit] = useState<Loan | 'new' | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const selected = data.loans.find((l) => l.id === open)
  return (
    <Card title="Kredite" action={<Button variant="ghost" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Kredit</Button>}>
      {!data.loans.length && <Empty title="Keine Kredite erfasst">Mit Restschuld, Zinssatz und Rate berechnet die App den Tilgungsplan und das voraussichtliche Ende.</Empty>}
      <ul className="divide-y divide-line">
        {data.loans.map((l) => {
          const balance = loanBalance(l, data.transactions, now)
          const plan = repaymentPlan(balance, l.interestRate, l.payment, nextPayment(l))
          return (
            <li key={l.id}><button type="button" onClick={() => setOpen(l.id)} className="flex w-full items-center gap-3 rounded-lg px-1 py-3 text-left hover:bg-sunken">
              <span className="min-w-0 flex-1"><span className="block truncate font-medium">{l.name} {!balance && <Badge tone="accent">Abbezahlt</Badge>}</span>
                <span className="block text-sm text-muted">{decimalToInput(l.interestRate)} % · {formatEuro(l.payment)}/Monat{plan?.length ? ` · bis ${formatMonth(monthOf(plan.at(-1)!.date))}` : ''}</span></span>
              <span className="num font-semibold">{balance ? '−' : ''}{formatEuro(balance)}</span>
            </button></li>
          )
        })}
      </ul>
      {selected && <LoanDetail l={selected} onClose={() => setOpen(null)} onEdit={() => { setOpen(null); setEdit(selected) }} />}
      {edit && <LoanForm existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </Card>
  )
}

function LoanDetail({ l, onClose, onEdit }: { l: Loan; onClose: () => void; onEdit: () => void }) {
  const data = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const [paying, setPaying] = useState(false)
  const [all, setAll] = useState(false)
  const balance = loanBalance(l, data.transactions, today())
  const plan = repaymentPlan(balance, l.interestRate, l.payment, nextPayment(l))
  const interest = plan?.reduce((s, r) => s + r.interest, 0) ?? 0
  return (
    <Modal title={l.name} onClose={onClose} wide>
      <p className="text-sm text-muted">Restschuld</p>
      <p className="num text-3xl font-semibold">{formatEuro(balance)}</p>
      {plan === null && <p className="mt-3 rounded-lg bg-warn-soft p-3 text-warn">Die Rate deckt die Zinsen nicht oder kaum. So wird der Kredit nicht abbezahlt.</p>}
      {plan && plan.length > 0 && <p className="mt-1 text-muted">Voraussichtlich abbezahlt im {formatMonth(monthOf(plan.at(-1)!.date))}, nach {plan.length} weiteren Raten und {formatEuro(interest)} Zinsen.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" disabled={!balance} onClick={() => setPaying(true)}>Rate oder Sondertilgung buchen</Button>
        <Button onClick={onEdit}>Bearbeiten</Button>
        <Button variant="danger" onClick={async () => {
          if (!(await confirm({ title: `„${l.name}“ löschen?`, text: 'Alle gebuchten Raten dieses Kredits werden mitgelöscht. Kontostände ändern sich dadurch.', action: 'Kredit löschen' }))) return
          const undo = await deleteAsset('loans', l.id)
          onClose()
          toast('Kredit gelöscht.', undo)
        }}>Löschen</Button>
      </div>
      {plan && plan.length > 0 && (
        <>
          <h3 className="mt-6 mb-2 font-semibold">Tilgungsplan</h3>
          <table className="num w-full text-right text-sm">
            <thead className="border-b border-line text-muted"><tr><th className="py-2 text-left font-medium">Datum</th><th className="hidden font-medium sm:table-cell">Rate</th><th className="font-medium">Zinsen</th><th className="font-medium">Tilgung</th><th className="font-medium">Rest</th></tr></thead>
            <tbody className="divide-y divide-line">
              {plan.slice(0, all ? undefined : 12).map((r) => <tr key={r.date}><td className="py-2 text-left">{formatDate(r.date)}</td><td className="hidden sm:table-cell">{formatEuro(r.total)}</td><td>{formatEuro(r.interest)}</td><td>{formatEuro(r.principal)}</td><td>{formatEuro(r.balance)}</td></tr>)}
            </tbody>
          </table>
          {plan.length > 12 && !all && <Button className="mt-3" onClick={() => setAll(true)}>Alle {plan.length} Raten anzeigen</Button>}
        </>
      )}
      {paying && <PaymentForm l={l} balance={balance} onClose={() => setPaying(false)} />}
    </Modal>
  )
}

function PaymentForm({ l, balance, onClose }: { l: Loan; balance: number; onClose: () => void }) {
  const toast = useToast()
  const due = monthlyInterest(balance, l.interestRate)
  const [total, setTotal] = useState(centsToInput(Math.min(l.payment, balance + due)))
  const [interest, setInterest] = useState(centsToInput(due))
  const [date, setDate] = useState(today())
  const [accountId, setAccount] = useState(l.accountId ?? '')
  const [tried, setTried] = useState(false)
  const t = parseCents(total)
  const i = parseCents(interest || '0')
  const errors = {
    t: !(t && t > 0) ? 'Bitte einen Betrag über 0 eingeben' : i !== null && t - i > balance && 'Die Tilgung ist höher als die Restschuld',
    i: (i === null || i < 0 || (t !== null && i > t)) && 'Zinsen müssen zwischen 0 und dem Betrag liegen',
    d: (!isValidDate(date) || date < l.openingDate) && `Bitte ein Datum ab dem ${formatDate(l.openingDate)} wählen`,
    a: !accountId && 'Bitte ein Konto wählen',
  }
  return (
    <Modal title="Zahlung buchen" onClose={onClose}>
      <Form submit="Buchen" onSubmit={async () => {
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        await db.transactions.bulkAdd(loanPayment(l, date, { interest: i!, principal: t! - i! }, `loan:${l.id}:${newId()}`, accountId))
        onClose()
        toast('Zahlung gebucht.')
      }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Betrag in €" error={tried && errors.t}><NumberInput value={total} onChange={setTotal} autoFocus /></Field>
          <Field label="Davon Zinsen in €" error={tried && errors.i} hint="Bei einer Sondertilgung 0"><NumberInput value={interest} onChange={setInterest} /></Field>
          <Field label="Von Konto" error={tried && errors.a}><AccountSelect value={accountId} onChange={setAccount} /></Field>
          <Field label="Datum" error={tried && errors.d}><DateInput value={date} onChange={setDate} /></Field>
        </div>
        {t !== null && i !== null && t >= i && <p className="num rounded-lg bg-sunken p-3">Tilgung: <strong>{formatEuro(t - i)}</strong></p>}
      </Form>
    </Modal>
  )
}

function LoanForm({ existing, onClose }: { existing?: Loan; onClose: () => void }) {
  const toast = useToast()
  const [name, setName] = useState(existing?.name ?? '')
  const [opening, setOpening] = useState(existing ? centsToInput(existing.openingBalance) : '')
  const [openingDate, setOpeningDate] = useState(existing?.openingDate ?? today())
  const [rate, setRate] = useState(existing ? decimalToInput(existing.interestRate) : '')
  const [payment, setPayment] = useState(existing ? centsToInput(existing.payment) : '')
  const [next, setNext] = useState(existing?.nextPayment ?? addMonths(monthOf(today()) + '-01', 1))
  const [accountId, setAccount] = useState(existing?.accountId ?? '')
  const [auto, setAuto] = useState(existing?.autoBook ?? true)
  const [tried, setTried] = useState(false)
  const o = parseCents(opening)
  const p = parseCents(payment)
  const r = parseNumber(rate, true)
  const errors = {
    name: !name.trim() && 'Bitte einen Namen eingeben',
    o: !(o && o > 0) && 'Bitte einen Betrag über 0 eingeben',
    od: !isValidDate(openingDate) && 'Bitte ein gültiges Datum wählen',
    r: (!r || r.lt(0) || r.gt(100)) && 'Bitte einen Zinssatz eingeben, z. B. 3,9',
    p: !(p && p > 0) && 'Bitte einen Betrag über 0 eingeben',
    n: (!isValidDate(next) || next < openingDate) && 'Darf nicht vor dem Stichtag liegen',
    a: auto && !accountId && 'Für automatische Raten bitte ein Konto wählen',
  }
  return (
    <Modal title={existing ? 'Kredit bearbeiten' : 'Neuer Kredit'} onClose={onClose}>
      <Form onSubmit={async () => {
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        await db.loans.put({ id: existing?.id ?? newId(), name: name.trim(), openingBalance: o!, openingDate, interestRate: r!.toFixed(), payment: p!, nextPayment: next, accountId: accountId || undefined, autoBook: auto, postedThrough: existing?.postedThrough })
        const n = await postLoans()
        onClose()
        toast(n ? `Kredit gespeichert, ${n === 1 ? '1 fällige Rate' : `${n} fällige Raten`} gebucht.` : 'Kredit gespeichert.')
      }}>
        <Field label="Name" error={tried && errors.name}><TextInput value={name} onChange={setName} autoFocus={!existing} placeholder="z. B. Autokredit" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Restschuld in €" error={tried && errors.o}><NumberInput value={opening} onChange={setOpening} /></Field>
          <Field label="Stichtag" error={tried && errors.od}><DateInput value={openingDate} onChange={setOpeningDate} /></Field>
          <Field label="Sollzins in % p. a." error={tried && errors.r}><NumberInput value={rate} onChange={setRate} placeholder="3,9" /></Field>
          <Field label="Monatsrate in €" error={tried && errors.p}><NumberInput value={payment} onChange={setPayment} /></Field>
          <Field label="Erste Rate ab Stichtag" error={tried && errors.n}><DateInput value={next} onChange={setNext} /></Field>
          <Field label="Von Konto" error={tried && errors.a}><AccountSelect value={accountId} onChange={setAccount} none="Kein Konto" /></Field>
        </div>
        <Check label="Raten bei Fälligkeit automatisch buchen" checked={auto} onChange={setAuto} />
        <p className="text-sm text-muted">Die App trennt jede Rate in Zinsen (Ausgabe) und Tilgung (senkt die Restschuld). Lege sie deshalb nicht zusätzlich als Dauerbuchung an.</p>
      </Form>
    </Modal>
  )
}
