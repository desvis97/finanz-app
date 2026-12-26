import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download, Search, SlidersHorizontal } from 'lucide-react'
import { useData } from '../data'
import { deleteTransaction } from '../db/actions'
import type { Transaction, TxType } from '../db/types'
import { formatDate, formatDay, monthEnd, monthOf, monthStart, shiftMonth, today } from '../lib/date'
import { emptyFilter, filterTransactions, type TxFilter } from '../lib/filter'
import { centsToInput, formatEuro } from '../lib/money'
import { AccountSelect, categoryOptions, DateInput, Select } from '../ui/fields'
import { suggestPattern } from '../lib/rules'
import { ExportDialog } from '../ui/ExportDialog'
import { RuleForm } from '../ui/RuleForm'
import { TransactionForm } from '../ui/TransactionForm'
import { TransactionRow, useTxText } from '../ui/TransactionRow'
import { Button, Card, Empty, Field, Modal, PageHeader, useToast } from '../ui/ui'

const PAGE = 100

export function Transactions() {
  const data = useData()
  const describe = useTxText()
  const [params, setParams] = useSearchParams()
  const filter: TxFilter = { ...emptyFilter, ...Object.fromEntries(params) }
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const [ruleFor, setRuleFor] = useState<Transaction | null>(null)
  const [exporting, setExporting] = useState(false)
  const [edit, setEdit] = useState<Transaction | null>(null)

  const set = (patch: Partial<TxFilter>) => {
    const next = Object.entries({ ...filter, ...patch }).filter(([, v]) => v)
    setParams(Object.fromEntries(next) as Record<string, string>, { replace: true })
    setLimit(PAGE)
  }
  const list = useMemo(
    () => filterTransactions(data.transactions, filter,
      (t) => { const x = describe(t); return [x.title, x.category, x.account, t.note, t.payee, centsToInput(t.amount), formatDate(t.date)].join(' ') },
      (id) => data.categoryById.get(id)?.parentId),
    [data, params], // eslint-disable-line
  )
  const sums = useMemo(() => list.reduce((s, t) => { if (t.type !== 'transfer') s[t.type] += t.amount; return s }, { income: 0, expense: 0 }), [list])
  const days = useMemo(() => {
    const m = new Map<string, Transaction[]>()
    for (const t of list.slice(0, limit)) (m.get(t.date) ?? m.set(t.date, []).get(t.date)!).push(t)
    return [...m]
  }, [list, limit])

  const active = [filter.from || filter.to, filter.accountId, filter.categoryId, filter.type].filter(Boolean).length
  const month = monthOf(today())
  const range = (from: string, to: string) => set({ from, to })
  const cats = (['expense', 'income'] as const).flatMap((k) => categoryOptions(data.categories, k)).map((c) => [c.id, (c.parentId ? '\u2003' : '') + c.name] as [string, string])

  return (
    <>
      <PageHeader title="Buchungen">{data.transactions.length > 0 && <Button onClick={() => setExporting(true)}><Download size={18} aria-hidden /> Exportieren</Button>}</PageHeader>
      <Card className="mb-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={18} aria-hidden className="absolute top-3 left-3 text-muted" />
            <input type="search" aria-label="Buchungen durchsuchen" placeholder="Suchen" className="input pl-10!" value={filter.text} onChange={(e) => set({ text: e.target.value })} />
          </div>
          <Button aria-expanded={open} onClick={() => setOpen(!open)}><SlidersHorizontal size={18} aria-hidden /> Filter{active ? ` (${active})` : ''}</Button>
        </div>
        {open && (
          <div className="mt-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => range(monthStart(month), monthEnd(month))}>Dieser Monat</Button>
              <Button onClick={() => { const m = shiftMonth(month, -1); range(monthStart(m), monthEnd(m)) }}>Letzter Monat</Button>
              <Button onClick={() => range(month.slice(0, 4) + '-01-01', month.slice(0, 4) + '-12-31')}>Dieses Jahr</Button>
              {active > 0 && <Button variant="ghost" onClick={() => set({ ...emptyFilter, text: filter.text })}>Filter zurücksetzen</Button>}
            </div>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Field label="Von"><DateInput value={filter.from} onChange={(from) => set({ from })} /></Field>
              <Field label="Bis"><DateInput value={filter.to} onChange={(to) => set({ to })} /></Field>
              <Field label="Art"><Select<TxType | ''> value={filter.type} onChange={(type) => set({ type })} options={[['', 'Alle'], ['expense', 'Ausgaben'], ['income', 'Einnahmen'], ['transfer', 'Umbuchungen']]} /></Field>
              <Field label="Konto"><AccountSelect value={filter.accountId} onChange={(accountId) => set({ accountId })} none="Alle" /></Field>
              <Field label="Kategorie"><Select value={filter.categoryId} onChange={(categoryId) => set({ categoryId })} options={[['', 'Alle'], ['none', 'Ohne Kategorie'], ...cats]} /></Field>
            </div>
          </div>
        )}
      </Card>
      {!list.length ? (
        <Card>
          {data.transactions.length
            ? <Empty title="Keine Treffer" action={<Button onClick={() => set(emptyFilter)}>Suche und Filter zurücksetzen</Button>}>Für diese Auswahl gibt es keine Buchungen.</Empty>
            : <Empty title="Noch keine Buchungen">Über „Neue Buchung“ erfasst du Einnahmen, Ausgaben und Umbuchungen.</Empty>}
        </Card>
      ) : (
        <Card>
          <p className="mb-2 flex flex-wrap gap-x-5 gap-y-1 border-b border-line px-2 pb-3 text-sm text-muted">
            <span>{list.length} {list.length === 1 ? 'Buchung' : 'Buchungen'}</span>
            <span className="num">Einnahmen +{formatEuro(sums.income)}</span>
            <span className="num">Ausgaben −{formatEuro(sums.expense)}</span>
          </p>
          {days.map(([day, txs]) => (
            <section key={day} className="mt-3">
              <h2 className="px-2 text-sm font-medium text-muted">{formatDay(day)}</h2>
              {txs.map((t) => <TransactionRow key={t.id} t={t} onClick={() => setEdit(t)} />)}
            </section>
          ))}
          {list.length > limit && <div className="mt-4 text-center"><Button onClick={() => setLimit(limit + PAGE)}>Weitere {Math.min(PAGE, list.length - limit)} anzeigen</Button></div>}
        </Card>
      )}
      {exporting && <ExportDialog preset={{ from: filter.from || undefined, to: filter.to || undefined, accountId: filter.accountId }} onClose={() => setExporting(false)} />}
      {edit && <TransactionEditor t={edit} onClose={() => setEdit(null)} onCategoryChanged={setRuleFor} />}
      {ruleFor && <RuleForm preset={{ pattern: suggestPattern(ruleFor.payee!), categoryId: ruleFor.categoryId! }} onClose={() => setRuleFor(null)} />}
    </>
  )
}

/** Normale Buchungen sind bearbeitbar; verknüpfte (Kredit, Wertpapier) werden nur angezeigt. */
export function TransactionEditor({ t, onClose, onCategoryChanged }: { t: Transaction; onClose: () => void; onCategoryChanged?: (t: Transaction) => void }) {
  const text = useTxText()(t)
  const toast = useToast()
  if (!t.tradeId && !t.loanId && !t.securityId) return <TransactionForm existing={t} onClose={onClose} onCategoryChanged={onCategoryChanged} />
  return (
    <Modal title={text.title} onClose={onClose}>
      <p className="num text-2xl font-semibold">{formatEuro(t.amount)}</p>
      <p className="mt-1 text-muted">{formatDate(t.date)} · {text.category} · {text.account}</p>
      <p className="mt-4">
        {t.tradeId ? 'Diese Buchung gehört zu einem Wertpapiergeschäft. Ändern oder löschen kannst du sie dort unter „Vermögen“.'
          : t.loanId ? 'Diese Buchung gehört zu einer Kreditrate. Beim Löschen werden Zinsen und Tilgung gemeinsam entfernt.'
          : 'Diese Buchung gehört zu einer Ausschüttung. Beim Löschen werden Ertrag und Steuern gemeinsam entfernt.'}
      </p>
      {!t.tradeId && <Button variant="danger" className="mt-4" onClick={async () => { const undo = await deleteTransaction(t); onClose(); toast('Buchung gelöscht.', undo) }}>Löschen</Button>}
    </Modal>
  )
}
