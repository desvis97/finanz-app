import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { db, newId } from '../db/db'
import type { ItemKind, PlanItem, Rhythm } from '../db/types'
import { centsToInput, formatEuro, formatPercent, parseCents } from '../lib/money'
import { amountPer, plan, rhythms, type Unit } from '../lib/plan'
import { PlanSplit, SplitBar } from '../ui/bars'
import { Info } from '../ui/Info'
import { TipBox } from '../ui/Tips'
import type { TermId } from '../lib/glossary'
import { NumberInput, Select, TextInput } from '../ui/fields'
import { Badge, Button, Card, Empty, Field, Form, Modal, PageHeader, Segmented, useToast } from '../ui/ui'

const kinds: Record<ItemKind, { title: string; term: TermId; add: string; hint: string; example: string }> = {
  income: { title: 'Einnahmen', term: 'einnahmen', add: 'Einnahme', hint: 'Was regelmäßig reinkommt, zum Beispiel Gehalt oder Kindergeld.', example: 'z. B. Gehalt' },
  fixed: { title: 'Fixkosten', term: 'fixkosten', add: 'Fixkosten', hint: 'Feste, wiederkehrende Kosten, zum Beispiel Miete, Versicherungen oder Abos.', example: 'z. B. Miete' },
  budget: { title: 'Budgets', term: 'budget', add: 'Budget', hint: 'Was du für einen Bereich höchstens ausgeben möchtest, zum Beispiel für Lebensmittel oder Freizeit.', example: 'z. B. Einkauf' },
}

export function PlanPage() {
  const { items, categories } = useData()
  const [unit, setUnit] = useState<Unit>('month')
  const [view, setView] = useState<'kind' | 'category'>('kind')
  const [form, setForm] = useState<{ kind: ItemKind; item?: PlanItem } | null>(null)
  const p = plan(items, categories, unit)
  const catName = (id?: string) => categories.find((c) => c.id === id)?.name ?? 'Ohne Kategorie'

  const row = (i: PlanItem, sub: string, badge = false) => (
    <li key={i.id}>
      <button type="button" onClick={() => setForm({ kind: i.kind, item: i })} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunken">
        <span className="min-w-0 flex-1"><span className="block truncate font-medium">{i.name}</span><span className="block truncate text-sm text-muted">{sub}</span></span>
        {badge && <Badge>{i.kind === 'fixed' ? 'Fixkosten' : 'Budget'}</Badge>}
        <span className="text-right"><span className="num block font-medium">{formatEuro(amountPer(i, unit))}</span>
          {i.rhythm !== (unit === 'month' ? 'monthly' : 'yearly') && <span className="num block text-sm text-muted">{formatEuro(i.amount)} {rhythms[i.rhythm].per}</span>}</span>
      </button>
    </li>
  )
  const section = (kind: ItemKind, total: number) => {
    const list = items.filter((i) => i.kind === kind).sort((a, b) => amountPer(b, unit) - amountPer(a, unit))
    return (
      <Card title={kinds[kind].title} info={<Info term={kinds[kind].term} />} action={<span className="num text-lg font-semibold">{formatEuro(total)}</span>}>
        {list.length ? <ul className="divide-y divide-line">{list.map((i) => row(i, kind === 'income' ? rhythms[i.rhythm].label : catName(i.categoryId)))}</ul> : <p className="pb-2 text-muted">{kinds[kind].hint}</p>}
        <Button variant="ghost" className="mt-2 -ml-3" onClick={() => setForm({ kind })}><Plus size={18} aria-hidden /> {kinds[kind].add} hinzufügen</Button>
      </Card>
    )
  }
  return (
    <>
      <PageHeader title="Monatsplan"><div className="w-44"><Segmented label="Zeitraum" value={unit} onChange={setUnit} options={[['month', 'Monat'], ['year', 'Jahr']]} /></div></PageHeader>
      <TipBox page="/plan" />
      <Card className="mb-4"><PlanSplit plan={p} /></Card>
      <div className="mb-4 max-w-md"><Segmented label="Ansicht" value={view} onChange={setView} options={[['kind', 'Nach Art'], ['category', 'Nach Kategorie']]} /></div>
      {view === 'kind' ? (
        <div className="grid items-start gap-4 lg:grid-cols-3">{section('income', p.income)}{section('fixed', p.fixed)}{section('budget', p.budget)}</div>
      ) : p.groups.length ? (
        <div className="grid items-start gap-4 md:grid-cols-2">
          {p.groups.map((g) => (
            <Card key={g.id} title={g.name} action={<span className="text-right"><span className="num font-semibold">{formatEuro(g.total)}</span><span className="num ml-2 text-sm text-muted">{formatPercent(g.total / (p.expense || 1), 0)}</span></span>}>
              <SplitBar fixed={g.fixed} budget={g.budget} max={p.groups[0].total} />
              <ul className="mt-2 divide-y divide-line">{g.items.map((i) => row(i, rhythms[i.rhythm].label, true))}</ul>
            </Card>
          ))}
        </div>
      ) : <Card><Empty title="Noch keine Ausgaben geplant" action={<><Button onClick={() => setForm({ kind: 'fixed' })}>Fixkosten hinzufügen</Button><Button onClick={() => setForm({ kind: 'budget' })}>Budget hinzufügen</Button></>}>Trage Fixkosten und Budgets ein, dann siehst du hier, in welche Bereiche dein Geld geht.</Empty></Card>}
      {form && <ItemForm {...form} onClose={() => setForm(null)} />}
    </>
  )
}

export function ItemForm({ kind: initial, item, onClose }: { kind: ItemKind; item?: PlanItem; onClose: () => void }) {
  const { categories } = useData()
  const toast = useToast()
  const [kind, setKind] = useState(initial)
  const [name, setName] = useState(item?.name ?? '')
  const [amount, setAmount] = useState(item ? centsToInput(item.amount) : '')
  const [rhythm, setRhythm] = useState<Rhythm>(item?.rhythm ?? 'monthly')
  const [categoryId, setCategory] = useState(categories.some((c) => c.id === item?.categoryId) ? item!.categoryId! : '')
  const [tried, setTried] = useState(false)
  const cents = parseCents(amount)
  const bad = cents === null || cents <= 0
  const spend = kind !== 'income'
  const save = async () => {
    setTried(true)
    if (!name.trim() || bad || (spend && !categoryId)) return
    await db.items.put({ id: item?.id ?? newId(), name: name.trim(), kind, amount: cents!, rhythm, ...(spend && { categoryId }) })
    onClose()
    toast('Gespeichert.')
  }
  const remove = async () => {
    await db.items.delete(item!.id)
    onClose()
    toast(`„${item!.name}“ gelöscht.`, () => db.items.put(item!))
  }
  return (
    <Modal title={item ? `${item.name} bearbeiten` : `${kinds[kind].add} hinzufügen`} onClose={onClose}>
      <Form onSubmit={save} extra={item && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        {spend && <Segmented label="Art" value={kind} onChange={setKind} options={[['fixed', 'Fixkosten'], ['budget', 'Budget']]} />}
        <div className="flex items-start gap-1"><p className="flex-1 text-sm text-muted">{kinds[kind].hint}</p><Info key={kind} term={kinds[kind].term} /></div>
        <Field label="Bezeichnung" error={tried && !name.trim() && 'Bitte eine Bezeichnung eingeben'}><TextInput value={name} onChange={setName} placeholder={kinds[kind].example} autoFocus={!item} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Betrag in €" error={tried && bad && 'Bitte einen Betrag eingeben'}><NumberInput value={amount} onChange={setAmount} /></Field>
          <Field label="Rhythmus"><Select value={rhythm} onChange={setRhythm} options={Object.entries(rhythms).map(([k, v]) => [k as Rhythm, v.label])} /></Field>
        </div>
        {!bad && rhythm !== 'monthly' && <p className="text-sm text-muted">Das sind {formatEuro(amountPer({ amount: cents!, rhythm }, 'month'))} im Monat.</p>}
        {spend && <Field label="Kategorie" error={tried && !categoryId && 'Bitte eine Kategorie wählen'}><Select value={categoryId} onChange={setCategory} options={[['', 'Bitte wählen'], ...categories.map((c): [string, string] => [c.id, c.name])]} /></Field>}
      </Form>
    </Modal>
  )
}
