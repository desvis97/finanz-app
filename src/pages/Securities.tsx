import Decimal from 'decimal.js'
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { accountName, useData } from '../data'
import { deleteAsset, deleteTrade, saveDividend, saveTrade, valuation } from '../db/assets'
import { db, newId } from '../db/db'
import type { Security, SecurityType, Trade } from '../db/types'
import { formatDate, isValidDate, today } from '../lib/date'
import { centsToInput, decimalToInput, formatDecimal, formatEuro, parseCents, parseNumber, valueCents } from '../lib/money'
import { chronological, holdings, type Holding } from '../lib/portfolio'
import { AccountSelect, DateInput, NumberInput, Select, TextInput } from '../ui/fields'
import { Button, Card, Change, Empty, Field, Form, Modal, Segmented, useConfirm, useToast } from '../ui/ui'

export const securityTypes: Record<SecurityType, string> = { etf: 'ETF', aktie: 'Aktie', fonds: 'Fonds', krypto: 'Krypto', sonstige: 'Sonstiges' }
const price = (p: Decimal.Value) => `${formatDecimal(new Decimal(p).toSignificantDigits(8), 6)} €`

export function Securities() {
  const data = useData()
  const now = today()
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [quotes, setQuotes] = useState(false)
  const list = holdings(data.securities, data.trades, data.valuations, now).sort((a, b) => b.value - a.value)
  const held = list.filter((h) => h.quantity.gt(0))
  const value = held.reduce((s, h) => s + h.value, 0)
  const cost = held.reduce((s, h) => s + h.cost, 0)
  const selected = list.find((h) => h.security.id === open)
  return (
    <Card title="Wertpapiere und Krypto" action={<div className="flex max-sm:-mr-2">
      {held.length > 0 && <Button variant="ghost" className="whitespace-nowrap max-sm:px-2" onClick={() => setQuotes(true)}>Kurse pflegen</Button>}
      <Button variant="ghost" onClick={() => setAdding(true)}><Plus size={18} aria-hidden /> <span className="max-sm:sr-only">Wertpapier</span></Button>
    </div>}>
      {!list.length ? <Empty title="Noch keine Wertpapiere" action={<Button variant="primary" onClick={() => setAdding(true)}>Wertpapier anlegen</Button>}>Erfasse ETFs, Aktien, Fonds oder Kryptowährungen mit deinen Käufen. Kurse pflegst du selbst.</Empty> : (
        <>
          <p className="mb-2 flex flex-wrap items-baseline gap-x-4"><span className="num text-xl font-semibold">{formatEuro(value)}</span><Change cents={value - cost} ratio={cost ? (value - cost) / cost : null} /></p>
          <div className="hidden grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_minmax(0,1.2fr)] gap-4 border-b border-line px-1 pb-2 text-sm text-muted md:grid"><span>Name</span><span className="text-right">Bestand</span><span className="text-right">Ø Einstand</span><span className="text-right">Kurs</span><span className="text-right">Wert</span></div>
          <ul className="divide-y divide-line">
            {list.map((h) => (
              <li key={h.security.id}>
                <button type="button" onClick={() => setOpen(h.security.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-x-4 rounded-lg px-1 py-3 text-left hover:bg-sunken md:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_minmax(0,1.2fr)] md:items-center">
                  <span className="min-w-0"><span className="block truncate font-medium">{h.security.name}</span><span className="block truncate text-sm text-muted">{securityTypes[h.security.type]}{h.security.symbol && ` · ${h.security.symbol}`}<span className="md:hidden"> · {formatDecimal(h.quantity)} Stück</span></span></span>
                  <span className="num hidden text-right md:block">{formatDecimal(h.quantity)}</span>
                  <span className="num hidden text-right md:block">{h.average ? price(h.average) : '–'}</span>
                  <span className="num hidden text-right md:block">{h.price ? price(h.price.price) : '–'}<span className="block text-sm text-muted">{h.price && formatDate(h.price.date)}</span></span>
                  <span className="text-right"><span className="num block font-semibold">{formatEuro(h.value)}</span>{h.quantity.gt(0) ? <Change className="text-sm" cents={h.gain} ratio={h.gainRatio} /> : <span className="text-sm text-muted">Kein Bestand</span>}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {adding && <SecurityForm onClose={() => setAdding(false)} onSaved={setOpen} />}
      {quotes && <QuotesForm held={held} onClose={() => setQuotes(false)} />}
      {selected && <SecurityDetail h={selected} onClose={() => setOpen(null)} />}
    </Card>
  )
}

function SecurityForm({ existing, onClose, onSaved }: { existing?: Security; onClose: () => void; onSaved?: (id: string) => void }) {
  const [name, setName] = useState(existing?.name ?? '')
  const [symbol, setSymbol] = useState(existing?.symbol ?? '')
  const [type, setType] = useState<SecurityType>(existing?.type ?? 'etf')
  const [tried, setTried] = useState(false)
  return (
    <Modal title={existing ? 'Wertpapier bearbeiten' : 'Neues Wertpapier'} onClose={onClose}>
      <Form submit={existing ? 'Speichern' : 'Weiter'} onSubmit={async () => {
        setTried(true)
        if (!name.trim()) return
        const id = existing?.id ?? newId()
        await db.securities.put({ id, name: name.trim(), symbol: symbol.trim() || undefined, type })
        onClose()
        onSaved?.(id)
      }}>
        <Field label="Name" error={tried && !name.trim() && 'Bitte einen Namen eingeben'}><TextInput value={name} onChange={setName} autoFocus placeholder="z. B. Welt-ETF oder Bitcoin" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Art"><Select value={type} onChange={setType} options={Object.entries(securityTypes) as [SecurityType, string][]} /></Field>
          <Field label="ISIN / Kürzel (optional)"><TextInput value={symbol} onChange={setSymbol} /></Field>
        </div>
      </Form>
    </Modal>
  )
}

function SecurityDetail({ h, onClose }: { h: Holding; onClose: () => void }) {
  const data = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const [dialog, setDialog] = useState<'edit' | 'dividend' | 'buy' | 'sell' | Trade | null>(null)
  const s = h.security
  const trades = chronological(data.trades.filter((t) => t.securityId === s.id)).reverse()
  const dividends = data.transactions.filter((t) => t.securityId === s.id && t.type === 'income').reduce((a, t) => a + t.amount, 0)
  const facts: [string, React.ReactNode][] = [
    ['Bestand', `${formatDecimal(h.quantity)} Stück`],
    ['Ø Einstandspreis', h.average ? price(h.average) : '–'],
    ['Einstandswert', formatEuro(h.cost)],
    ['Letzter Kurs', h.price ? `${price(h.price.price)} (${formatDate(h.price.date)})` : '–'],
    ['Gewinn/Verlust', <Change key="g" cents={h.gain} ratio={h.gainRatio} />],
    ['Aus Verkäufen realisiert', <Change key="r" cents={h.realized} />],
    ['Ausschüttungen', formatEuro(dividends)],
  ]
  return (
    <Modal title={s.name} onClose={onClose}>
      <p className="num text-3xl font-semibold">{formatEuro(h.value)}</p>
      <dl className="mt-3 divide-y divide-line">{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-4 py-2"><dt className="text-muted">{k}</dt><dd className="num text-right">{v}</dd></div>)}</dl>
      <p className="mt-1 text-sm text-muted">Alle Angaben ohne Gebühren und Steuern. Diese stehen als Ausgaben in deinen Buchungen.</p>
      <div className="mt-4 grid grid-cols-3 gap-2">
        <Button variant="primary" onClick={() => setDialog('buy')}>Kauf</Button>
        <Button disabled={h.quantity.lte(0)} onClick={() => setDialog('sell')}>Verkauf</Button>
        <Button onClick={() => setDialog('dividend')}>Dividende</Button>
      </div>
      {trades.length > 0 && <h3 className="mt-6 font-semibold">Käufe und Verkäufe</h3>}
      <ul className="divide-y divide-line">
        {trades.map((t) => (
          <li key={t.id}><button type="button" onClick={() => setDialog(t)} className="flex w-full justify-between gap-3 rounded-lg px-1 py-2 text-left hover:bg-sunken">
            <span>{t.type === 'buy' ? 'Kauf' : 'Verkauf'}<span className="block text-sm text-muted">{formatDate(t.date)}{t.accountId && ` · ${accountName(data, t.accountId)}`}</span></span>
            <span className="num text-right">{formatEuro(valueCents(t.quantity, t.price))}<span className="block text-sm text-muted">{formatDecimal(t.quantity)} × {price(t.price)}</span></span>
          </button></li>
        ))}
      </ul>
      <div className="mt-6 flex justify-between">
        <Button variant="danger" onClick={async () => {
          if (!(await confirm({ title: `„${s.name}“ löschen?`, text: 'Alle Käufe, Verkäufe, Kurse und die zugehörigen Kontobuchungen werden mitgelöscht. Kontostände ändern sich dadurch.', action: 'Wertpapier löschen' }))) return
          const undo = await deleteAsset('securities', s.id)
          onClose()
          toast('Wertpapier gelöscht.', undo)
        }}>Löschen</Button>
        <Button onClick={() => setDialog('edit')}>Bearbeiten</Button>
      </div>
      {dialog === 'edit' && <SecurityForm existing={s} onClose={() => setDialog(null)} />}
      {dialog === 'dividend' && <DividendForm s={s} onClose={() => setDialog(null)} />}
      {(dialog === 'buy' || dialog === 'sell') && <TradeForm h={h} type={dialog} onClose={() => setDialog(null)} />}
      {dialog && typeof dialog === 'object' && <TradeForm h={h} type={dialog.type} existing={dialog} onClose={() => setDialog(null)} />}
    </Modal>
  )
}

function TradeForm({ h, existing, type: initial, onClose }: { h: Holding; existing?: Trade; type: Trade['type']; onClose: () => void }) {
  const toast = useToast()
  const [type, setType] = useState(initial)
  const [quantity, setQuantity] = useState(existing ? decimalToInput(existing.quantity) : '')
  const [unit, setUnit] = useState(existing ? decimalToInput(existing.price) : '')
  const [date, setDate] = useState(existing?.date ?? today())
  const [accountId, setAccount] = useState(existing?.accountId ?? '')
  const [fees, setFees] = useState(existing?.fees ? centsToInput(existing.fees) : '')
  const [taxes, setTaxes] = useState(existing?.taxes ? centsToInput(existing.taxes) : '')
  const [tried, setTried] = useState(false)
  const q = parseNumber(quantity)
  const p = parseNumber(unit)
  const f = parseCents(fees || '0')
  const x = parseCents(taxes || '0')
  const errors = {
    q: !q?.gt(0) && 'Bitte eine Stückzahl über 0 eingeben',
    p: !p?.gt(0) && 'Bitte einen Kurs über 0 eingeben',
    d: (!isValidDate(date) || date > today()) && 'Bitte ein Datum bis heute wählen',
    f: (f === null || f < 0) && 'Bitte einen Betrag eingeben',
    x: (x === null || x < 0) && 'Bitte einen Betrag eingeben',
  }
  const value = q && p ? valueCents(q, p) : null
  return (
    <Modal title={existing ? 'Geschäft bearbeiten' : type === 'buy' ? 'Kauf erfassen' : 'Verkauf erfassen'} onClose={onClose}>
      <Form onSubmit={async () => {
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        await saveTrade({ id: existing?.id ?? newId(), securityId: h.security.id, type, date, quantity: q!.toFixed(), price: p!.toFixed(), fees: accountId ? f! : 0, taxes: accountId ? x! : 0, accountId: accountId || undefined })
        onClose()
        toast(type === 'buy' ? 'Kauf gespeichert.' : 'Verkauf gespeichert.')
      }} extra={existing && <Button variant="danger" onClick={async () => {
        try { const undo = await deleteTrade(existing); onClose(); toast('Geschäft gelöscht.', undo) } catch (e) { toast((e as Error).message) }
      }}>Löschen</Button>}>
        {existing && <Segmented label="Art" value={type} onChange={setType} options={[['buy', 'Kauf'], ['sell', 'Verkauf']]} />}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Stückzahl" error={tried && errors.q} hint={type === 'sell' && !existing ? `Bestand: ${formatDecimal(h.quantity)}` : undefined}><NumberInput value={quantity} onChange={setQuantity} autoFocus={!existing} placeholder="10" /></Field>
          <Field label="Kurs je Stück in €" error={tried && errors.p}><NumberInput value={unit} onChange={setUnit} /></Field>
        </div>
        {value !== null && <p className="num rounded-lg bg-sunken p-3">Wert: <strong>{formatEuro(value)}</strong></p>}
        <Field label="Datum" error={tried && errors.d}><DateInput value={date} onChange={setDate} /></Field>
        <Field label="Verrechnungskonto" hint={accountId ? 'Der Betrag wird von diesem Konto umgebucht.' : 'Ohne Konto wird nur der Bestand erfasst. Richtig für Käufe, die in deinem Kontostand schon enthalten sind.'}><AccountSelect value={accountId} onChange={setAccount} none="Kein Konto (nur Bestand erfassen)" /></Field>
        {accountId && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Gebühren in €" error={tried && errors.f}><NumberInput value={fees} onChange={setFees} /></Field>
            <Field label="Steuern in €" error={tried && errors.x}><NumberInput value={taxes} onChange={setTaxes} /></Field>
          </div>
        )}
      </Form>
    </Modal>
  )
}

function DividendForm({ s, onClose }: { s: Security; onClose: () => void }) {
  const toast = useToast()
  const [gross, setGross] = useState('')
  const [taxes, setTaxes] = useState('')
  const [date, setDate] = useState(today())
  const [accountId, setAccount] = useState('')
  const [tried, setTried] = useState(false)
  const g = parseCents(gross)
  const x = parseCents(taxes || '0')
  const errors = { g: !(g && g > 0) && 'Bitte einen Betrag über 0 eingeben', x: (x === null || x < 0) && 'Bitte einen Betrag eingeben', a: !accountId && 'Bitte ein Konto wählen', d: !isValidDate(date) && 'Bitte ein gültiges Datum wählen' }
  return (
    <Modal title="Dividende erfassen" onClose={onClose}>
      <Form onSubmit={async () => {
        setTried(true)
        if (Object.values(errors).some(Boolean)) return
        await saveDividend(s, { date, gross: g!, taxes: x!, accountId })
        onClose()
        toast('Dividende gespeichert.')
      }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Brutto in €" error={tried && errors.g}><NumberInput value={gross} onChange={setGross} autoFocus /></Field>
          <Field label="Steuern in €" error={tried && errors.x}><NumberInput value={taxes} onChange={setTaxes} /></Field>
          <Field label="Konto" error={tried && errors.a}><AccountSelect value={accountId} onChange={setAccount} /></Field>
          <Field label="Datum" error={tried && errors.d}><DateInput value={date} onChange={setDate} /></Field>
        </div>
      </Form>
    </Modal>
  )
}

function QuotesForm({ held, onClose }: { held: Holding[]; onClose: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState(today())
  const [values, setValues] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const bad = (id: string) => !!values[id]?.trim() && !parseNumber(values[id])?.gt(0)
  const badDate = !isValidDate(date) || date > today()
  return (
    <Modal title="Kurse pflegen" onClose={onClose}>
      <Form onSubmit={async () => {
        setTried(true)
        const rows = held.filter((h) => values[h.security.id]?.trim())
        if (badDate || rows.some((h) => bad(h.security.id))) return
        await db.valuations.bulkPut(rows.map((h) => valuation(h.security.id, date, parseNumber(values[h.security.id])!.toFixed())))
        onClose()
        toast(rows.length === 1 ? '1 Kurs gespeichert.' : `${rows.length} Kurse gespeichert.`)
      }}>
        <Field label="Stand vom" error={tried && badDate && 'Bitte ein Datum bis heute wählen'}><DateInput value={date} onChange={setDate} /></Field>
        {held.map((h, i) => (
          <Field key={h.security.id} label={`${h.security.name} in €`} error={tried && bad(h.security.id) && 'Bitte einen Kurs eingeben, z. B. 101,25'} hint={h.price && `Zuletzt ${price(h.price.price)} am ${formatDate(h.price.date)}`}>
            <NumberInput value={values[h.security.id] ?? ''} onChange={(v) => setValues({ ...values, [h.security.id]: v })} autoFocus={i === 0} placeholder="Unverändert" />
          </Field>
        ))}
      </Form>
    </Modal>
  )
}
