import { useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { groups, searchTerms, TAX_STATUS, type Term } from '../lib/glossary'
import { TextInput } from '../ui/fields'
import { TermModal } from '../ui/Info'
import { Card, Field, PageHeader } from '../ui/ui'

export function Knowledge() {
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState<Term | null>(null)
  const found = searchTerms(query)
  const list = (items: Term[]) => (
    <ul className="divide-y divide-line">
      {items.map((t) => (
        <li key={t.id}><button type="button" onClick={() => setOpen(t)} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-sunken">
          <span className="min-w-0 flex-1"><span className="block font-medium">{t.name}</span><span className="line-clamp-1 text-sm text-muted">{t.what}</span></span>
          <ChevronRight size={18} aria-hidden className="shrink-0 text-muted" />
        </button></li>
      ))}
    </ul>
  )
  return (
    <>
      <PageHeader title="Wissen" />
      <div className="mb-4 max-w-md"><Field label="Begriff suchen"><TextInput value={query} onChange={setQuery} placeholder="z. B. ETF oder Steuer" /></Field></div>
      {query.trim() ? (
        <Card title={found.length ? 'Treffer' : 'Kein Treffer'}>{found.length ? list(found) : <p className="text-muted">Versuche es mit einem anderen Wort.</p>}</Card>
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-2">{groups.map((g) => <Card key={g} title={g}>{list(found.filter((t) => t.group === g))}</Card>)}</div>
      )}
      <p className="mt-4 max-w-3xl px-1 text-sm text-muted">Erklärungen und Faustregeln dienen der Orientierung und sind keine Anlage-, Steuer- oder Rechtsberatung. Steuerliche Angaben: Stand {TAX_STATUS}, Sparerpauschbetrag nach § 20 Abs. 9 EStG.</p>
      {open && <TermModal term={open} onClose={() => setOpen(null)} />}
    </>
  )
}
