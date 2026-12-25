import { useMemo, useState } from 'react'
import { categoryLabel, useData } from '../data'
import { deleteTransaction, saveTransaction, type NewTransaction } from '../db/actions'
import type { Transaction, TxType } from '../db/types'
import { isValidDate, today } from '../lib/date'
import { centsToInput, parseCents } from '../lib/money'
import { AccountSelect, CategorySelect, DateInput, NumberInput, TextInput } from './fields'
import { Button, cx, Field, Form, Modal, Segmented, useToast } from './ui'

export function TransactionForm({ existing, onClose, onCategoryChanged }: {
  existing?: Transaction
  onClose: () => void
  onCategoryChanged?: (t: Transaction) => void
}) {
  const data = useData()
  const toast = useToast()
  const active = data.accounts.filter((a) => !a.archived)
  const last = localStorage.getItem('lastAccount') ?? ''
  const [type, setType] = useState<TxType>(existing?.type ?? 'expense')
  const [amount, setAmount] = useState(existing ? centsToInput(existing.amount) : '')
  const [accountId, setAccount] = useState(existing?.accountId ?? (active.find((a) => a.id === last) ?? active[0])?.id ?? '')
  const [toAccountId, setTo] = useState(existing?.toAccountId ?? '')
  const [categoryId, setCategory] = useState(existing?.categoryId ?? '')
  const [date, setDate] = useState(existing?.date ?? today())
  const [payee, setPayee] = useState(existing?.payee ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [tried, setTried] = useState(false)

  // Häufig genutzte Kategorien als Schnellauswahl
  const frequent = useMemo(() => {
    if (type === 'transfer') return []
    const n = new Map<string, number>()
    for (const t of data.transactions.slice(0, 500)) if (t.type === type && t.categoryId && data.categoryById.has(t.categoryId)) n.set(t.categoryId, (n.get(t.categoryId) ?? 0) + 1)
    const top = [...n].sort((a, b) => b[1] - a[1]).map(([id]) => id)
    const defaults = data.categories.filter((c) => c.kind === type && !c.parentId).map((c) => c.id)
    return [...new Set([...top, ...defaults])].slice(0, 6)
  }, [type, data])

  const cents = parseCents(amount)
  const errors = {
    amount: (cents === null || cents <= 0) && 'Bitte einen Betrag über 0 eingeben, z. B. 12,50',
    account: !accountId && 'Bitte ein Konto wählen',
    to: type === 'transfer' && (!toAccountId || toAccountId === accountId) && 'Bitte ein anderes Zielkonto wählen',
    date: !isValidDate(date) && 'Bitte ein gültiges Datum wählen',
  }

  const save = async () => {
    setTried(true)
    if (Object.values(errors).some(Boolean)) return
    const values: NewTransaction = {
      ...existing, type, amount: cents!, date, accountId,
      toAccountId: type === 'transfer' ? toAccountId : undefined,
      categoryId: type === 'transfer' ? undefined : categoryId || undefined,
      payee: payee.trim() || undefined,
      note: note.trim() || undefined,
    }
    const saved = await saveTransaction(values, existing)
    localStorage.setItem('lastAccount', accountId)
    onClose()
    toast(existing ? 'Buchung geändert.' : 'Buchung gespeichert.')
    if (existing?.payee && saved.categoryId && saved.categoryId !== existing.categoryId) onCategoryChanged?.(saved)
  }

  if (!active.length && !existing)
    return (
      <Modal title="Neue Buchung" onClose={onClose}>
        <p className="text-muted">Lege zuerst ein Konto an, zum Beispiel dein Girokonto oder dein Portemonnaie.</p>
        <Button variant="primary" className="mt-4" onClick={() => { onClose(); location.hash = '#/vermoegen' }}>Zu den Konten</Button>
      </Modal>
    )

  return (
    <Modal title={existing ? 'Buchung bearbeiten' : 'Neue Buchung'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && (
        <Button variant="danger" onClick={async () => { const undo = await deleteTransaction(existing); onClose(); toast('Buchung gelöscht.', undo) }}>Löschen</Button>
      )}>
        <Segmented label="Art" value={type} onChange={(v) => { setType(v); setCategory('') }} options={[['expense', 'Ausgabe'], ['income', 'Einnahme'], ['transfer', 'Umbuchung']]} />
        <Field label="Betrag in €" error={tried && errors.amount}>
          <NumberInput value={amount} onChange={setAmount} autoFocus={!existing} className="h-14! text-2xl! font-semibold" />
        </Field>
        {type !== 'transfer' && (
          <div>
            <Field label="Kategorie"><CategorySelect kind={type} value={categoryId} onChange={setCategory} /></Field>
            <div className="mt-2 flex flex-wrap gap-2">
              {frequent.map((id) => (
                <button key={id} type="button" aria-pressed={id === categoryId} title={categoryLabel(data, id)} onClick={() => setCategory(id)}
                  className={cx('min-h-9 rounded-full border px-3 text-sm', id === categoryId ? 'border-accent bg-accent-soft text-accent' : 'border-line hover:bg-sunken')}>
                  {data.categoryById.get(id)?.name}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label={type === 'transfer' ? 'Von Konto' : 'Konto'} error={tried && errors.account}><AccountSelect value={accountId} onChange={setAccount} /></Field>
          {type === 'transfer' && <Field label="Auf Konto" error={tried && errors.to}><AccountSelect value={toAccountId} onChange={setTo} exclude={accountId} /></Field>}
          <Field label="Datum" error={tried && errors.date}><DateInput value={date} onChange={setDate} /></Field>
        </div>
        {type !== 'transfer' && <Field label={type === 'income' ? 'Von (optional)' : 'Empfänger (optional)'}><TextInput value={payee} onChange={setPayee} /></Field>}
        <Field label="Notiz (optional)"><TextInput value={note} onChange={setNote} /></Field>
      </Form>
    </Modal>
  )
}
