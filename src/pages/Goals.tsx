import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { db, newId } from '../db/db'
import type { Goal } from '../db/types'
import { assetRows } from '../lib/assets'
import { formatDate, isValidDate, today } from '../lib/date'
import { monthsUntil } from '../lib/goals'
import { centsToInput, formatEuro, parseCents } from '../lib/money'
import { overview } from '../lib/overview'
import { GoalBar } from '../ui/bars'
import { DateInput, NumberInput, TextInput } from '../ui/fields'
import { Info } from '../ui/Info'
import { Button, Card, Check, Empty, Field, Form, Modal, PageHeader, Segmented, plural, useToast } from '../ui/ui'

export function Goals() {
  const d = useData()
  const [form, setForm] = useState<{ item?: Goal; preset?: { name: string; target: number } } | null>(null)
  const o = overview(d, today())
  const b = o.goalBudget
  // Drei Monatsausgaben, auf volle 100 € aufgerundet
  const reserve = Math.ceil((o.plan.expense * 3) / 10_000) * 10_000
  const line = 'flex justify-between gap-3 py-1.5'
  return (
    <>
      <PageHeader title="Sparziele"><Button variant="primary" onClick={() => setForm({})}><Plus size={18} aria-hidden /> Hinzufügen</Button></PageHeader>
      {!d.goals.length ? (
        <Card><Empty title="Noch keine Sparziele" action={<>
          <Button variant="primary" onClick={() => setForm({})}>Erstes Ziel anlegen</Button>
          {reserve > 0 && <Button onClick={() => setForm({ preset: { name: 'Notgroschen', target: reserve } })}>Notgroschen von {formatEuro(reserve)} anlegen</Button>}
        </>}>Lege fest, wofür du sparst und bis wann. Die App zeigt dir den Fortschritt und wie viel du im Monat zurücklegen musst.{reserve > 0 && ' Ein guter Anfang ist ein Notgroschen von drei Monatsausgaben.'}</Empty></Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card title="Deine Ziele" info={<Info term="sparziel" />}>
            <ul className="divide-y divide-line">
              {o.goals.map((r) => (
                <li key={r.goal.id}><button type="button" onClick={() => setForm({ item: r.goal })} className="-mx-2 block w-[calc(100%+1rem)] rounded-lg px-2 py-3 text-left hover:bg-sunken"><GoalBar row={r} detail /></button></li>
              ))}
            </ul>
          </Card>
          {b.need > 0 && (
            <Card title="Passt das in deinen Monatsplan?">
              {b.known ? (
                <>
                  <dl className="divide-y divide-line">
                    <div className={line}><dt className="text-muted">Übrig im Monat</dt><dd className="num">{formatEuro(o.plan.left)}</dd></div>
                    <div className={line}><dt className="text-muted">Schon geplant für Sparen & Investieren</dt><dd className="num">{formatEuro(b.saving)}</dd></div>
                    <div className={line}><dt className="text-muted">Nötig für deine Ziele</dt><dd className="num font-semibold">{formatEuro(b.need)}</dd></div>
                  </dl>
                  {b.short > 0
                    ? <p className="mt-3 rounded-lg bg-warn-soft p-3 text-warn">Dafür fehlen im Monat {formatEuro(b.short)}. Verschiebe ein Zieldatum, verringere einen Zielbetrag oder schaffe Platz im Monatsplan.</p>
                    : <p className="mt-3 rounded-lg bg-accent-soft p-3">Das reicht. Danach bleiben noch {formatEuro(b.available - b.need)} im Monat.</p>}
                </>
              ) : <p className="text-muted">Du brauchst für deine Ziele {formatEuro(b.need)} im Monat. Trage im Monatsplan deine Einnahmen ein, dann siehst du, ob das passt.</p>}
              <p className="mt-3 text-sm text-muted">Gerechnet ohne Zinsen und Kursgewinne. Dein Monatsplan wird nicht verändert.</p>
            </Card>
          )}
        </div>
      )}
      {form && <GoalForm {...form} onClose={() => setForm(null)} />}
    </>
  )
}

export function GoalForm({ item, preset, onClose }: { item?: Goal; preset?: { name: string; target: number }; onClose: () => void }) {
  const d = useData()
  const toast = useToast()
  const rows = assetRows(d, today()).filter((r) => r.asset.type !== 'kredit')
  /** Ein Konto zählt nur für ein Ziel, sonst wäre dasselbe Geld doppelt verplant. */
  const taken = (id: string) => d.goals.find((g) => g.id !== item?.id && g.assetIds?.includes(id))
  const [name, setName] = useState(item?.name ?? preset?.name ?? '')
  const [target, setTarget] = useState(item || preset ? centsToInput((item ?? preset)!.target) : '')
  const [due, setDue] = useState(item?.due ?? '')
  const [mode, setMode] = useState<'assets' | 'own'>(item ? (item.assetIds ? 'assets' : 'own') : rows.some((r) => !taken(r.asset.id)) ? 'assets' : 'own')
  const [ids, setIds] = useState(() => (item?.assetIds ?? []).filter((id) => rows.some((r) => r.asset.id === id)))
  const [saved, setSaved] = useState(item?.saved ? centsToInput(item.saved) : '')
  const [tried, setTried] = useState(false)
  const cents = parseCents(target)
  const own = saved.trim() ? parseCents(saved) : 0
  const badTarget = cents === null || cents <= 0
  const badOwn = mode === 'own' && (own === null || own < 0)
  const badIds = mode === 'assets' && !ids.length
  // Ein bereits gespeichertes Datum darf vergangen sein, damit sich alte Ziele noch bearbeiten lassen.
  const badDue = due !== '' && (!isValidDate(due) ? 'Bitte ein gültiges Datum eingeben' : due <= today() && due !== item?.due && 'Das Datum muss in der Zukunft liegen')
  const have = mode === 'own' ? own ?? 0 : rows.filter((r) => ids.includes(r.asset.id)).reduce((s, r) => s + Math.max(0, r.value), 0)
  const rest = badTarget ? 0 : cents - have
  return (
    <Modal title={item ? `${item.name} bearbeiten` : 'Sparziel hinzufügen'} onClose={onClose}>
      <Form extra={item && <Button variant="danger" onClick={async () => { await db.goals.delete(item.id); onClose(); toast(`„${item.name}“ gelöscht.`, () => db.goals.put(item)) }}>Löschen</Button>} onSubmit={async () => {
        setTried(true)
        if (!name.trim() || badTarget || badDue || badOwn || badIds) return
        await db.goals.put({ id: item?.id ?? newId(), name: name.trim(), target: cents, ...(due && { due }), ...(mode === 'assets' ? { assetIds: ids } : { saved: own! }) })
        onClose()
        toast('Gespeichert.')
      }}>
        <Field label="Bezeichnung" error={tried && !name.trim() && 'Bitte eine Bezeichnung eingeben'}><TextInput value={name} onChange={setName} placeholder="z. B. Urlaub" autoFocus={!item && !preset} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Zielbetrag in €" error={tried && badTarget && 'Bitte einen Betrag eingeben'}><NumberInput value={target} onChange={setTarget} /></Field>
          <Field label="Bis wann?" hint="Freiwillig" error={tried && badDue}><DateInput value={due} onChange={setDue} /></Field>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium">Wie viel hast du schon?</p>
          <Segmented label="Fortschritt" value={mode} onChange={setMode} options={[['assets', 'Aus Vermögen'], ['own', 'Selbst eintragen']]} />
        </div>
        {mode === 'own' ? <Field label="Schon gespart in €" error={tried && badOwn && 'Bitte einen gültigen Betrag eingeben'}><NumberInput value={saved} onChange={setSaved} /></Field> : (
          <fieldset className="min-w-0">
            <legend className="text-sm text-muted">Der Fortschritt folgt dem Stand der gewählten Posten.</legend>
            {rows.map((r) => {
              const other = taken(r.asset.id)
              return other
                ? <p key={r.asset.id} className="flex min-h-11 items-center justify-between gap-3 text-muted"><span className="truncate">{r.asset.name}</span><span className="truncate text-sm">gehört zu „{other.name}“</span></p>
                : <Check key={r.asset.id} checked={ids.includes(r.asset.id)} onChange={(on) => setIds(on ? [...ids, r.asset.id] : ids.filter((x) => x !== r.asset.id))} label={<>{r.asset.name} <span className="num text-sm text-muted">{formatEuro(r.value)}</span></>} />
            })}
            {!rows.length && <p className="py-2">Du hast noch kein Vermögen eingetragen. Wähle „Selbst eintragen“ oder lege zuerst ein Konto an.</p>}
            {tried && badIds && <p role="alert" className="text-sm text-loss">Bitte mindestens einen Posten wählen</p>}
          </fieldset>
        )}
        {rest > 0 && due && !badDue && due > today() && <p className="rounded-lg bg-accent-soft p-3">Dafür brauchst du bis {formatDate(due)} noch {formatEuro(rest)}, also rund <strong>{formatEuro(Math.ceil(rest / monthsUntil(today(), due)))} im Monat</strong> ({plural(monthsUntil(today(), due), 'Monat', 'Monate')}).</p>}
      </Form>
    </Modal>
  )
}
