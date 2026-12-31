import { useState } from 'react'
import { Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useData } from '../data'
import { deleteAsset, saveSnapshots } from '../db/actions'
import { db, newId } from '../db/db'
import type { Asset, AssetType, Stairs } from '../db/types'
import { assetRows, assetTypes, classes, ending, interestTotals, isLiquid, netWorth, reserveNote, sameName, yearlyInterest, type AssetRow } from '../lib/assets'
import { formatDate, isValidDate, today } from '../lib/date'
import { centsToInput, formatEuro, formatEuroRound, formatRate, parseCents, parseRate } from '../lib/money'
import { MAX_YEARS, stairsBalance, stairsEnd } from '../lib/stairs'
import type { TermId } from '../lib/glossary'
import { Info } from '../ui/Info'
import { StairsTable } from '../ui/StairsTable'
import { AssetChart, WealthChart } from '../ui/lazyCharts'
import { TipBox } from '../ui/Tips'
import { DateInput, InstitutionInput, NumberInput, Select, TextInput } from '../ui/fields'
import { Badge, Button, Card, Check, Empty, Field, Form, Modal, PageHeader, Segmented, useToast } from '../ui/ui'

const classTerm: Partial<Record<string, TermId>> = { Krypto: 'krypto', Vorsorge: 'vorsorge', Kredite: 'restschuld' }
/** Erklärung zur gewählten Art im Formular */
const typeTerm: Partial<Record<AssetType, TermId>> = { tagesgeld: 'tagesgeld', festgeld: 'festgeld', wachstum: 'wachstumssparen', etf: 'etf', aktie: 'aktie', fonds: 'fonds', krypto: 'krypto', vorsorge: 'vorsorge', kredit: 'restschuld' }
const signed = (r: AssetRow) => (r.asset.type === 'kredit' ? -r.value : r.value)
const stand = (r: AssetRow) => (r.date ? `Stand ${formatDate(r.date)}` : 'Noch kein Stand')
/** Nur Konten dürfen im Minus sein. */
const badValue = (type: AssetType, v: number | null) => v === null || (v < 0 && type !== 'giro')
const dateError = (d: string) => !isValidDate(d) ? 'Bitte ein gültiges Datum eingeben' : d > today() && 'Das Datum liegt in der Zukunft'

export function Assets() {
  const d = useData()
  const [view, setView] = useState<'class' | 'institution'>('class')
  const [dialog, setDialog] = useState<{ type: 'new' | 'update' } | { type: 'detail' | 'edit'; id: string } | null>(null)
  const rows = assetRows(d, today())
  const net = netWorth(rows)
  const interest = interestTotals(rows)
  const soon = new Set(ending(rows, today()).map((r) => r.asset.id))
  const close = () => setDialog(null)
  const current = dialog && 'id' in dialog ? rows.find((r) => r.asset.id === dialog.id) : undefined

  const groups: [string, AssetRow[]][] = view === 'class'
    ? classes.map(([c, title]) => [title, rows.filter((r) => assetTypes[r.asset.type].cls === c)])
    : [...rows.reduce((m, r) => {
        const key = [...m.keys()].find((k) => sameName(k, r.asset.institution ?? '')) ?? r.asset.institution ?? ''
        return m.set(key, [...(m.get(key) ?? []), r])
      }, new Map<string, AssetRow[]>())].sort(([a], [b]) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b, 'de'))).map(([k, r]) => [k || 'Ohne Institut', r])
  return (
    <>
      <PageHeader title="Vermögen">
        {rows.length > 0 && <Button onClick={() => setDialog({ type: 'update' })}><RefreshCw size={18} aria-hidden /> Aktualisieren</Button>}
        <Button variant="primary" onClick={() => setDialog({ type: 'new' })}><Plus size={18} aria-hidden /> Hinzufügen</Button>
      </PageHeader>
      <TipBox page="/vermoegen" />
      {!rows.length ? (
        <Card><Empty title="Noch keine Vermögenswerte" action={<Button variant="primary" onClick={() => setDialog({ type: 'new' })}>Ersten Wert hinzufügen</Button>}>Trage Kontostände, Wertpapiere, Vorsorge und Kredite mit ihrem aktuellen Wert ein. Später aktualisierst du nur noch die Stände.</Empty></Card>
      ) : (
        <>
          <Card className="mb-4">
            <p className="flex items-center text-muted">Nettovermögen<Info term="nettovermoegen" /></p>
            <p className="num text-3xl font-semibold tracking-tight">{formatEuro(net.total)}</p>
            {(interest.earned > 0 || interest.paid > 0) && (
              <dl className="mt-3 border-t border-line pt-2">
                {interest.earned > 0 && <div className="flex items-center justify-between gap-3"><dt className="flex items-center text-muted">Zinsen im Jahr<Info term="zinssatz" /></dt><dd className="num font-medium">rund {formatEuroRound(interest.earned)}</dd></div>}
                {interest.paid > 0 && <div className="flex min-h-9 items-center justify-between gap-3"><dt className="text-muted">Kreditzinsen im Jahr</dt><dd className="num font-medium">rund {formatEuroRound(interest.paid)}</dd></div>}
              </dl>
            )}
            {net.debts > 0 && <p className="mt-1 text-sm text-muted">Vermögen {formatEuro(net.assets)}, Schulden {formatEuro(net.debts)}</p>}
          </Card>
          {d.snapshots.length > 0 && <div className="mb-4"><WealthChart /></div>}
          <div className="mb-4 max-w-md"><Segmented label="Ansicht" value={view} onChange={setView} options={[['class', 'Nach Art'], ['institution', 'Nach Institut']]} /></div>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {groups.filter(([, r]) => r.length).map(([title, list]) => (
              <Card key={title} title={title} info={view === 'class' && classTerm[title] && <Info term={classTerm[title]} />} action={<span className="num font-semibold">{formatEuro(list.reduce((s, r) => s + signed(r), 0))}</span>}>
                <ul className="divide-y divide-line">
                  {[...list].sort((a, b) => b.value - a.value).map((r) => (
                    <li key={r.asset.id}>
                      <button type="button" onClick={() => setDialog({ type: 'detail', id: r.asset.id })} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunken">
                        <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="truncate font-medium">{r.asset.name}</span>{r.asset.reserve && <Badge tone="accent">Notgroschen</Badge>}</span><span className="block truncate text-sm text-muted">{[assetTypes[r.asset.type].label, r.rate && formatRate(r.rate), view === 'class' && r.asset.institution].filter(Boolean).join(' · ')}</span></span>
                        <span className="text-right"><span className="num block font-medium">{formatEuro(signed(r))}</span><span className="num block text-sm text-muted">{stand(r)}</span>{soon.has(r.asset.id) && <Badge tone="warn">{r.asset.until! < today() ? 'Beendet' : 'Endet'} am {formatDate(r.asset.until!)}</Badge>}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </>
      )}
      {dialog?.type === 'new' && <AssetForm onClose={close} />}
      {dialog?.type === 'update' && <UpdateAll rows={rows} onClose={close} />}
      {dialog?.type === 'edit' && current && <AssetForm existing={current.asset} onClose={close} />}
      {dialog?.type === 'detail' && current && <Detail row={current} onClose={close} onEdit={() => setDialog({ type: 'edit', id: current.asset.id })} />}
    </>
  )
}

export function AssetForm({ existing, onClose }: { existing?: Asset; onClose: () => void }) {
  const toast = useToast()
  const [type, setType] = useState<AssetType>(existing?.type ?? 'giro')
  const [name, setName] = useState(existing?.name ?? '')
  const [institution, setInstitution] = useState(existing?.institution ?? '')
  const [rate, setRate] = useState(existing?.rate?.replace('.', ',') ?? '')
  const [until, setUntil] = useState(existing?.until ?? '')
  const [amount, setAmount] = useState(existing?.stairs ? centsToInput(existing.stairs.amount) : '')
  const [start, setStart] = useState(existing?.stairs?.start ?? today())
  const [rates, setRates] = useState(existing?.stairs?.rates.map((r) => r.replace('.', ',')) ?? ['', '', '', '', ''])
  const [interest, setInterest] = useState<'payout' | 'keep'>(existing?.stairs && !existing.stairs.payout ? 'keep' : 'payout')
  const [reserve, setReserve] = useState(!!existing?.reserve)
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today())
  const [tried, setTried] = useState(false)
  const t = assetTypes[type]
  const isStairs = type === 'wachstum'
  const amountCents = parseCents(amount)
  const badAmount = amountCents === null || amountCents <= 0
  const stairs: Stairs | undefined = isStairs && !badAmount && isValidDate(start) && rates.every((r) => parseRate(r) !== null)
    ? { amount: amountCents, start, rates: rates.map((r) => parseRate(r)!), payout: interest === 'payout' } : undefined
  /** Ohne eigene Eingabe gilt beim Wachstumssparen das berechnete Guthaben. */
  const computed = stairs && isValidDate(date) ? stairsBalance(stairs, date) : null
  const cents = isStairs && !value.trim() ? computed : parseCents(value)
  const badRate = !!t.rate && rate.trim() !== '' && parseRate(rate) === null
  const canMark = type !== 'kredit' && !isLiquid(type)
  const badUntil = !!t.until && until !== '' && !isValidDate(until)
  const save = async () => {
    setTried(true)
    if (!name.trim() || badRate || badUntil || (isStairs && !stairs) || (!existing && (badValue(type, cents) || dateError(date)))) return
    const id = existing?.id ?? newId()
    await db.transaction('rw', db.assets, db.snapshots, async () => {
      await db.assets.put({ id, name: name.trim(), type, institution: institution.trim() || undefined, ...(t.rate && rate.trim() && { rate: parseRate(rate)! }), ...(stairs ? { stairs, until: stairsEnd(stairs) } : t.until && until && { until }), ...(canMark && reserve && { reserve: true }) })
      if (!existing) await saveSnapshots(date, [{ assetId: id, value: cents! }])
    })
    onClose()
    toast('Gespeichert.')
  }
  const remove = async () => {
    const undo = await deleteAsset(existing!)
    onClose()
    toast(`„${existing!.name}“ gelöscht.`, undo)
  }
  return (
    <Modal title={existing ? `${existing.name} bearbeiten` : 'Vermögenswert hinzufügen'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        <div className="flex items-end gap-1"><div className="min-w-0 flex-1"><Field label="Art"><Select value={type} onChange={setType} options={Object.entries(assetTypes).map(([k, v]) => [k as AssetType, v.label])} /></Field></div>{typeTerm[type] && <div className="pb-2"><Info key={type} term={typeTerm[type]} /></div>}</div>
        <Field label="Bezeichnung" error={tried && !name.trim() && 'Bitte eine Bezeichnung eingeben'}><TextInput value={name} onChange={setName} placeholder={t.cls === 'securities' ? 'z. B. MSCI World ETF' : 'z. B. Girokonto'} /></Field>
        {type !== 'bargeld' && <Field label="Institut" hint="Bank, Broker oder Versicherung, bei der es liegt"><InstitutionInput value={institution} onChange={setInstitution} /></Field>}
        {t.rate && (
          <div className={t.until ? 'grid grid-cols-2 gap-3' : ''}>
            <Field label={t.rate} hint="Freiwillig" error={tried && badRate && 'Bitte 0 bis 100 eingeben'}><NumberInput value={rate} onChange={setRate} placeholder="z. B. 2,5" /></Field>
            {t.until && <Field label={t.until} hint="Freiwillig" error={tried && badUntil && 'Bitte ein gültiges Datum eingeben'}><DateInput value={until} onChange={setUntil} /></Field>}
          </div>
        )}
        {isStairs && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Anlagebetrag in €" error={tried && badAmount && 'Bitte einen Betrag eingeben'}><NumberInput value={amount} onChange={setAmount} /></Field>
              <Field label="Beginn" error={tried && !isValidDate(start) && 'Bitte ein gültiges Datum eingeben'}><DateInput value={start} onChange={setStart} /></Field>
            </div>
            <fieldset className="min-w-0">
              <legend className="mb-1 font-semibold">Zinssatz je Jahr in %</legend>
              <div className="grid grid-cols-3 gap-3">
                {rates.map((r, i) => <Field key={i} label={`${i + 1}. Jahr`} error={tried && parseRate(r) === null && '0 bis 100'}><NumberInput value={r} onChange={(v) => setRates(rates.map((x, k) => (k === i ? v : x)))} placeholder="z. B. 2,5" /></Field>)}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {rates.length < MAX_YEARS && <Button onClick={() => setRates([...rates, ''])}>Jahr hinzufügen</Button>}
                {rates.length > 1 && <Button onClick={() => setRates(rates.slice(0, -1))}>Letztes Jahr entfernen</Button>}
              </div>
            </fieldset>
            <div><p className="mb-1 text-sm font-medium">Was passiert mit den Zinsen?</p><Segmented label="Zinsen" value={interest} onChange={setInterest} options={[['payout', 'Auszahlen'], ['keep', 'Ansammeln']]} /></div>
          </>
        )}
        {canMark ? (
          <div>
            <div className="flex items-center gap-1"><Check label="Zählt als Notgroschen" checked={reserve} onChange={setReserve} /><Info term="notgroschen" /></div>
            {reserve && <p className="mt-1 rounded-lg bg-accent-soft p-3 text-sm">{reserveNote(type)}</p>}
          </div>
        ) : isLiquid(type) && <p className="text-sm text-muted">Zählt automatisch zum Notgroschen.</p>}
        {!existing && (
          <div className="grid grid-cols-2 gap-3">
            <Field label={`${t.value} in €`} hint={isStairs && 'Leer lassen, dann rechnet die App'} error={tried && badValue(type, cents) && (!isStairs || value.trim() !== '') && 'Bitte einen Betrag eingeben'}><NumberInput value={value} onChange={setValue} placeholder={computed === null ? undefined : centsToInput(computed)} /></Field>
            <Field label="Stand vom" error={tried && dateError(date)}><DateInput value={date} onChange={setDate} max={today()} /></Field>
          </div>
        )}
      </Form>
    </Modal>
  )
}

function Detail({ row, onClose, onEdit }: { row: AssetRow; onClose: () => void; onEdit: () => void }) {
  const { snapshots } = useData()
  const toast = useToast()
  const { asset } = row
  const t = assetTypes[asset.type]
  const [value, setValue] = useState('')
  const [date, setDate] = useState(today())
  const [tried, setTried] = useState(false)
  const cents = parseCents(value)
  const own = snapshots.filter((s) => s.assetId === asset.id)
  return (
    <Modal title={asset.name} onClose={onClose}>
      <p className="num text-3xl font-semibold">{formatEuro(signed(row))}</p>
      <p className="mt-1 flex items-center text-muted">{t.value} · {stand(row)}<Info term={t.value === 'Kurswert' ? 'kurswert' : t.cls === 'debts' ? 'restschuld' : 'stand'} /></p>
      <p className="text-muted">{[t.label, asset.institution].filter(Boolean).join(' bei ')}</p>
      {asset.reserve && <p className="mt-2"><Badge tone="accent">Notgroschen</Badge></p>}
      {asset.rate && (
        <div className="mt-4 rounded-lg bg-accent-soft p-3">
          <p className="flex items-center font-medium">{asset.type === 'kredit' ? 'Sollzins' : 'Zinssatz'} {formatRate(asset.rate)} p. a.<Info term="zinssatz" /></p>
          {yearlyInterest(row) > 0 && <p>{asset.type === 'kredit' ? `Das kostet dich rund ${formatEuroRound(yearlyInterest(row))} Zinsen im Jahr, mit sinkender Restschuld weniger.` : `Das bringt rund ${formatEuroRound(yearlyInterest(row))} Zinsen im Jahr, vor Steuern.`}</p>}
        </div>
      )}
      {asset.stairs && <StairsTable stairs={asset.stairs} today={today()} />}
      {asset.until && t.until && !asset.stairs && <p className="mt-2 text-muted">{t.until} {formatDate(asset.until)}</p>}
      {own.length > 1 && <section className="mt-5"><h3 className="mb-2 font-semibold">Entwicklung</h3><AssetChart snapshots={own} label={t.value} /></section>}
      <h3 className="mt-5 mb-2 font-semibold">Neuen Stand eintragen</h3>
      <Form submit="Stand speichern" extra={<Button onClick={onEdit}>Bearbeiten</Button>} onSubmit={async () => {
        setTried(true)
        if (badValue(asset.type, cents) || dateError(date)) return
        await saveSnapshots(date, [{ assetId: asset.id, value: cents! }])
        onClose()
        toast(`Stand vom ${formatDate(date)} gespeichert.`)
      }}>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${t.value} in €`} error={tried && badValue(asset.type, cents) && 'Bitte einen Betrag eingeben'}><NumberInput value={value} onChange={setValue} placeholder={centsToInput(row.value)} autoFocus /></Field>
          <Field label="Stand vom" error={tried && dateError(date)}><DateInput value={date} onChange={setDate} max={today()} /></Field>
        </div>
      </Form>
      {own.length > 0 && (
        <>
          <h3 className="mt-6 font-semibold">Bisherige Stände</h3>
          <ul className="divide-y divide-line">
            {own.map((s) => (
              <li key={s.id} className="flex items-center gap-3 py-1"><span className="num flex-1 text-muted">{formatDate(s.date)}</span><span className="num font-medium">{formatEuro(s.value)}</span>
                <button type="button" aria-label={`Stand vom ${formatDate(s.date)} löschen`} className="grid size-11 place-items-center rounded-lg text-muted hover:bg-sunken" onClick={async () => { await db.snapshots.delete(s.id); toast('Stand gelöscht.', () => db.snapshots.put(s)) }}><Trash2 size={17} /></button></li>
            ))}
          </ul>
        </>
      )}
    </Modal>
  )
}

/** Alle Stände in einem Rutsch; leere Felder bleiben unverändert. */
export function UpdateAll({ rows, onClose }: { rows: AssetRow[]; onClose: () => void }) {
  const toast = useToast()
  const [date, setDate] = useState(today())
  const [values, setValues] = useState<Record<string, string>>({})
  const [tried, setTried] = useState(false)
  const filled = rows.filter((r) => values[r.asset.id]?.trim())
  const save = async () => {
    setTried(true)
    if (!filled.length) return toast('Bitte mindestens einen neuen Wert eintragen.')
    if (dateError(date) || filled.some((r) => badValue(r.asset.type, parseCents(values[r.asset.id])))) return
    await saveSnapshots(date, filled.map((r) => ({ assetId: r.asset.id, value: parseCents(values[r.asset.id])! })))
    onClose()
    toast(filled.length === 1 ? '1 Stand aktualisiert.' : `${filled.length} Stände aktualisiert.`)
  }
  return (
    <Modal title="Stände aktualisieren" onClose={onClose}>
      <Form onSubmit={save} submit="Stände speichern">
        <Field label="Stand vom" error={tried && dateError(date)}><DateInput value={date} onChange={setDate} max={today()} /></Field>
        <p className="text-sm text-muted">Trage nur ein, was sich geändert hat. Leere Felder behalten ihren bisherigen Stand.</p>
        {classes.map(([c, title]) => {
          const list = rows.filter((r) => assetTypes[r.asset.type].cls === c)
          return list.length > 0 && (
            <fieldset key={c} className="min-w-0">
              <legend className="mb-1 font-semibold">{title}</legend>
              {list.map((r) => {
                const v = values[r.asset.id] ?? ''
                const bad = tried && v.trim() !== '' && badValue(r.asset.type, parseCents(v))
                return (
                  <label key={r.asset.id} className="flex items-center gap-3 py-1.5">
                    <span className="min-w-0 flex-1"><span className="block truncate">{r.asset.name}</span><span className={`block truncate text-sm ${bad ? 'text-loss' : 'text-muted'}`}>{bad ? 'Bitte einen gültigen Betrag eingeben' : [stand(r), r.asset.institution].filter(Boolean).join(' · ')}</span></span>
                    <span className="w-36 shrink-0"><NumberInput className="text-right" value={v} placeholder={centsToInput(r.value)} onChange={(x) => setValues({ ...values, [r.asset.id]: x })} /></span>
                  </label>
                )
              })}
            </fieldset>
          )
        })}
      </Form>
    </Modal>
  )
}
