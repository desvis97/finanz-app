import { useMemo, useRef, useState } from 'react'
import { FileUp } from 'lucide-react'
import { accountName, useData } from '../data'
import { db, newId } from '../db/db'
import { runImport, undoImport, type Target } from '../db/importing'
import type { CsvMapping, ImportProfile, ImportRun } from '../db/types'
import { decodeCsv, guessMapping, mapRows, readTable, type CsvRow, type CsvTable } from '../lib/csv'
import { formatDate } from '../lib/date'
import { findDuplicates } from '../lib/dedupe'
import { formatEuro } from '../lib/money'
import { matchRule, suggestPattern } from '../lib/rules'
import { AccountSelect, categoryOptions, Select, TextInput } from '../ui/fields'
import { RuleForm } from '../ui/RuleForm'
import { useTxText } from '../ui/TransactionRow'
import { Badge, Button, Card, cx, Empty, Field, PageHeader, plural, useConfirm, useToast } from '../ui/ui'

interface Loaded { fileName: string; text: string; table: CsvTable; mapping: CsvMapping; profile?: ImportProfile }
const sameHeader = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c === b[i])

export function Import() {
  const data = useData()
  const toast = useToast()
  const input = useRef<HTMLInputElement>(null)
  const [accountId, setAccount] = useState(data.accounts.find((a) => !a.archived)?.id ?? '')
  const [file, setFile] = useState<Loaded | null>(null)
  const [step, setStep] = useState<'map' | 'preview'>('map')

  const load = async (f: File) => {
    try {
      const text = decodeCsv(await f.arrayBuffer())
      let table = readTable(text)
      const profile = data.profiles.find((p) => sameHeader(p.header, table.header))
      if (profile && profile.mapping.delimiter !== table.delimiter) table = readTable(text, { ...profile.mapping, headerRow: table.headerRow })
      if (!table.rows.length) throw new Error('Die Datei enthält keine Umsätze.')
      setFile({ fileName: f.name, text, table, profile, mapping: profile ? { ...profile.mapping, headerRow: table.headerRow } : guessMapping(table) })
      setStep('map')
    } catch (e) { toast(e instanceof Error ? e.message : 'Die Datei konnte nicht gelesen werden.') }
  }

  return (
    <>
      <PageHeader title="CSV-Import">{file && <Button onClick={() => setFile(null)}>Abbrechen</Button>}</PageHeader>
      {!data.accounts.length ? (
        <Card><Empty title="Zuerst ein Konto anlegen">Umsätze werden immer in ein Konto importiert. Lege es unter „Vermögen“ an.</Empty></Card>
      ) : !file ? (
        <div className="max-w-3xl space-y-4">
          <Card title="1. Datei wählen">
            <div className="space-y-4">
              <Field label="In welches Konto?"><AccountSelect value={accountId} onChange={setAccount} /></Field>
              <input ref={input} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" tabIndex={-1} aria-label="CSV-Datei" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void load(f) }} />
              <Button variant="primary" disabled={!accountId} onClick={() => input.current?.click()}><FileUp size={18} aria-hidden /> CSV-Datei auswählen</Button>
              <p className="text-sm text-muted">Den Export findest du im Online-Banking meist bei den Umsätzen. Die Datei wird nur auf diesem Gerät gelesen.</p>
            </div>
          </Card>
          <History />
        </div>
      ) : step === 'map' ? (
        <MapStep file={file} onChange={(p) => setFile({ ...file, ...p })} onNext={() => setStep('preview')} />
      ) : (
        <Preview file={file} accountId={accountId} onBack={() => setStep('map')} onDone={() => setFile(null)} />
      )}
    </>
  )
}

function History() {
  const data = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const undo = async (r: ImportRun) => {
    if (!(await confirm({ title: 'Import rückgängig machen?', text: `Alle Buchungen aus „${r.fileName}“ werden entfernt, auch wenn du sie seitdem bearbeitet hast.`, action: 'Buchungen entfernen' }))) return
    const redo = await undoImport(r)
    toast('Import rückgängig gemacht.', redo)
  }
  return data.imports.length > 0 && (
    <Card title="Bisherige Importe">
      <ul className="divide-y divide-line">
        {data.imports.map((r) => (
          <li key={r.id} className="flex items-center gap-3 py-2">
            <div className="min-w-0 flex-1"><p className="truncate font-medium">{r.fileName}</p><p className="text-sm text-muted">{new Date(r.createdAt).toLocaleDateString('de-DE')} · {accountName(data, r.accountId)} · {plural(r.count, 'Buchung', 'Buchungen')}</p></div>
            <Button variant="ghost" onClick={() => undo(r)}>Rückgängig</Button>
          </li>
        ))}
      </ul>
    </Card>
  )
}

function MapStep({ file, onChange, onNext }: { file: Loaded; onChange: (p: Partial<Loaded>) => void; onNext: () => void }) {
  const { table, mapping: m } = file
  const [name, setName] = useState(file.profile?.name ?? '')
  const cols = table.header.map((h, i) => [String(i), h || `Spalte ${i + 1}`] as [string, string])
  const set = (p: Partial<CsvMapping>) => onChange({ mapping: { ...m, ...p } })
  const reread = (delimiter: string, headerRow: number) => { const t = readTable(file.text, { delimiter, headerRow }); onChange({ table: t, mapping: guessMapping(t) }) }
  const select = (label: string, key: 'date' | 'amount' | 'debit' | 'sign' | 'payee' | 'purpose' | 'currency', optional?: string) => (
    <Field label={label}><Select value={m[key] === undefined ? '' : String(m[key])} onChange={(v) => set({ [key]: v === '' ? undefined : +v })} options={optional ? [['', optional], ...cols] : cols} /></Field>
  )
  const result = useMemo(() => mapRows(table, m), [table, m])
  const next = async () => {
    if (name.trim()) await db.profiles.put({ id: file.profile?.id ?? newId(), name: name.trim(), header: table.header, mapping: m })
    onNext()
  }
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Card title="2. Spalten zuordnen">
        {file.profile && <p className="mb-4 rounded-lg bg-accent-soft p-3 text-accent">Format „{file.profile.name}“ erkannt.</p>}
        <div className="grid grid-cols-2 gap-3">
          {select('Datum', 'date')}
          {select(m.debit === undefined ? 'Betrag' : 'Haben', 'amount')}
          {select('Empfänger / Auftraggeber', 'payee', 'Nicht vorhanden')}
          {select('Verwendungszweck', 'purpose', 'Nicht vorhanden')}
        </div>
        <details className="mt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-medium text-accent">Weitere Einstellungen</summary>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {select('Eigene Soll-Spalte', 'debit', 'Nicht vorhanden')}
            {select('Soll/Haben-Kennzeichen', 'sign', 'Nicht vorhanden')}
            {select('Währung', 'currency', 'Nicht vorhanden')}
            <Field label="Trennzeichen"><Select value={table.delimiter} onChange={(d) => reread(d, table.headerRow)} options={[[';', 'Semikolon'], [',', 'Komma'], ['\t', 'Tabulator'], ['|', 'Senkrechter Strich']]} /></Field>
            <Field label="Kopfzeile in Zeile"><input type="number" min={1} className="input" value={table.headerRow + 1} onChange={(e) => +e.target.value > 0 && reread(table.delimiter, +e.target.value - 1)} /></Field>
          </div>
        </details>
        <div className="mt-4"><Field label="Als Bankprofil merken (optional)" hint="Beim nächsten Export dieser Bank ist dann alles voreingestellt."><TextInput value={name} onChange={setName} placeholder="z. B. Meine Bank" /></Field></div>
      </Card>
      <Card title="So wird gelesen">
        <ul className="divide-y divide-line">
          {result.rows.slice(0, 5).map((r) => (
            <li key={r.line} className="flex justify-between gap-3 py-2">
              <span className="min-w-0"><span className="block truncate font-medium">{r.payee || r.purpose || 'Ohne Text'}</span><span className="block truncate text-sm text-muted">{formatDate(r.date)}{r.payee && r.purpose && ` · ${r.purpose}`}</span></span>
              <Amount cents={r.amount} />
            </li>
          ))}
        </ul>
        <p className="mt-3 text-sm text-muted">{result.rows.length} Umsätze lesbar{result.problems.length > 0 && `, ${plural(result.problems.length, 'Zeile', 'Zeilen')} nicht`}.</p>
        {!result.rows.length && <p role="alert" className="mt-1 text-loss">Bitte prüfe, ob Datum und Betrag richtig zugeordnet sind.</p>}
        <Button variant="primary" className="mt-4 w-full" disabled={!result.rows.length} onClick={next}>Weiter zur Vorschau</Button>
      </Card>
    </div>
  )
}

const Amount = ({ cents }: { cents: number }) => <span className={cx('num font-medium', cents > 0 && 'text-gain')}>{cents > 0 ? '+' : '−'}{formatEuro(Math.abs(cents))}</span>

const PAGE = 100
function Preview({ file, accountId, onBack, onDone }: { file: Loaded; accountId: string; onBack: () => void; onDone: () => void }) {
  const data = useData()
  const describe = useTxText()
  const toast = useToast()
  const [{ rows, problems }] = useState(() => mapRows(file.table, file.mapping))
  const [dups] = useState(() => findDuplicates(rows, data.transactions, accountId, data.imports, (t) => describe(t).title))
  const [selected, setSelected] = useState(() => dups.map((d) => !d))
  const [manual, setManual] = useState<Record<number, Target>>({})
  const [offer, setOffer] = useState<number | null>(null)
  const [rule, setRule] = useState<{ pattern: string; categoryId: string } | null>(null)
  const [show, setShow] = useState<'all' | 'dup' | 'open'>('all')
  const [limit, setLimit] = useState(PAGE)
  const [busy, setBusy] = useState(false)

  const auto = useMemo(() => rows.map((r): Target => ({ categoryId: matchRule(`${r.payee} ${r.purpose}`, r.amount < 0 ? 'expense' : 'income', data.rules, data.categoryById) })), [rows, data.rules, data.categoryById])
  const target = (i: number) => manual[i] ?? auto[i]
  const isOpen = (i: number) => !target(i).categoryId && !target(i).transferAccountId
  const nDup = dups.filter(Boolean).length
  const nOpen = rows.filter((_, i) => isOpen(i)).length
  const visible = rows.map((_, i) => i).filter((i) => show === 'all' || (show === 'dup' ? dups[i] : isOpen(i) || i in manual))
  const count = selected.filter(Boolean).length

  const setTarget = (i: number, v: string) => {
    const t: Target = v.startsWith('acc:') ? { transferAccountId: v.slice(4) } : { categoryId: v || undefined }
    setManual({ ...manual, [i]: t })
    setOffer(t.categoryId && rows[i].payee ? i : null)
  }
  const run = async () => {
    setBusy(true)
    try {
      const imported = await runImport(accountId, file.fileName, rows.map((row, i) => ({ row, target: target(i) })).filter((_, i) => selected[i]))
      onDone()
      toast(`${imported.count} ${imported.count === 1 ? 'Buchung' : 'Buchungen'} importiert.`, () => undoImport(imported))
    } catch { setBusy(false); toast('Der Import ist fehlgeschlagen. Es wurde nichts gespeichert.') }
  }
  const tab = (v: typeof show, label: string) => <button type="button" aria-pressed={show === v} onClick={() => { setShow(v); setLimit(PAGE) }} className={cx('min-h-10 rounded-full border px-4 text-sm', show === v ? 'border-accent bg-accent-soft font-medium text-accent' : 'border-line')}>{label}</button>

  return (
    <>
      <Card title="3. Prüfen und importieren">
        <p className="text-muted">Ziel: {accountName(data, accountId)}. {nDup > 0 ? `${plural(nDup, 'mögliche Dublette ist', 'mögliche Dubletten sind')} abgewählt. Mit einem Haken importierst du sie trotzdem.` : 'Es wurden keine Dubletten gefunden.'}</p>
        <div className="mt-3 flex flex-wrap gap-2">{tab('all', `Alle (${rows.length})`)}{nDup > 0 && tab('dup', `Dubletten (${nDup})`)}{tab('open', `Ohne Kategorie (${nOpen})`)}</div>
        <ul className="mt-3 divide-y divide-line">
          {visible.slice(0, limit).map((i) => (
            <PreviewRow key={i} row={rows[i]} accountId={accountId} target={target(i)} checked={selected[i]} dup={dups[i]}
              onCheck={(v) => setSelected(selected.map((s, j) => (j === i ? v : s)))} onTarget={(v) => setTarget(i, v)}
              onRule={offer === i ? () => setRule({ pattern: suggestPattern(rows[i].payee), categoryId: target(i).categoryId! }) : undefined} />
          ))}
        </ul>
        {!visible.length && <p className="py-6 text-center text-muted">Hier ist nichts offen.</p>}
        {visible.length > limit && <div className="mt-3 text-center"><Button onClick={() => setLimit(limit + PAGE)}>Mehr anzeigen</Button></div>}
        {problems.length > 0 && (
          <details className="mt-4 rounded-lg bg-warn-soft px-4 text-warn">
            <summary className="min-h-11 cursor-pointer py-2.5">{plural(problems.length, 'Zeile wird', 'Zeilen werden')} nicht importiert</summary>
            <ul className="pb-3 text-sm">{problems.slice(0, 50).map((p) => <li key={p.line} className="truncate">Zeile {p.line}: {p.reason} – {p.text}</li>)}</ul>
          </details>
        )}
      </Card>
      <div className="sticky bottom-20 mt-4 flex justify-between gap-2 rounded-xl border border-line bg-surface p-3 md:bottom-4">
        <Button onClick={onBack}>Zurück</Button>
        <Button variant="primary" disabled={!count || busy} onClick={run}>{count} {count === 1 ? 'Buchung' : 'Buchungen'} importieren</Button>
      </div>
      {rule && <RuleForm preset={rule} onClose={() => { setRule(null); setOffer(null) }} />}
    </>
  )
}

function PreviewRow({ row, accountId, target, checked, dup, onCheck, onTarget, onRule }: {
  row: CsvRow; accountId: string; target: Target; checked: boolean; dup: ReturnType<typeof findDuplicates>[number]
  onCheck: (v: boolean) => void; onTarget: (v: string) => void; onRule?: () => void
}) {
  const { categories, accounts } = useData()
  const title = row.payee || row.purpose || 'Ohne Text'
  return (
    <li className={cx('grid grid-cols-[2.75rem_minmax(0,1fr)_auto] items-center gap-x-1 gap-y-2 py-2 md:grid-cols-[2.75rem_minmax(0,1fr)_16rem_7.5rem]', !checked && 'text-muted')}>
      <label className="grid size-11 place-items-center"><input type="checkbox" className="size-5 accent-(--accent)" aria-label={`${title} importieren`} checked={checked} onChange={(e) => onCheck(e.target.checked)} /></label>
      <div className="min-w-0">
        <p className="truncate font-medium">{title}</p>
        <p className="truncate text-sm text-muted">{formatDate(row.date)}{row.payee && row.purpose && ` · ${row.purpose}`}</p>
        {dup && <p className="mt-1 flex items-center gap-2 text-sm"><Badge tone="warn">{dup.kind === 'exact' ? 'Schon importiert' : 'Mögliche Dublette'}</Badge> <span className="truncate text-muted">{dup.label}, {formatDate(dup.date)}</span></p>}
      </div>
      <div className="md:order-last md:text-right"><Amount cents={row.amount} /></div>
      <div className="col-span-3 max-md:pl-12 md:col-span-1">
        <select className="input" aria-label={`Kategorie für ${title}`} value={target.transferAccountId ? 'acc:' + target.transferAccountId : target.categoryId ?? ''} onChange={(e) => onTarget(e.target.value)}>
          <option value="">Ohne Kategorie</option>
          <optgroup label="Kategorien">{categoryOptions(categories, row.amount < 0 ? 'expense' : 'income').map((c) => <option key={c.id} value={c.id}>{c.parentId ? '\u2003' : ''}{c.name}</option>)}</optgroup>
          <optgroup label={row.amount < 0 ? 'Umbuchung auf' : 'Umbuchung von'}>{accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={'acc:' + a.id}>{a.name}</option>)}</optgroup>
        </select>
        {onRule && <button type="button" onClick={onRule} className="min-h-10 text-sm font-medium text-accent underline">Als Regel merken</button>}
      </div>
    </li>
  )
}
