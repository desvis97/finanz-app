import type { Category, Flow } from '../db/types'
import { useData } from '../data'

type InputProps = { value: string; onChange: (v: string) => void; autoFocus?: boolean; placeholder?: string; className?: string }

/** Zahlenfeld mit deutscher Eingabe und passender Handytastatur */
export const NumberInput = ({ value, onChange, autoFocus, placeholder = '0,00', className = '' }: InputProps) => (
  <input className={`input num ${className}`} inputMode="decimal" autoComplete="off" placeholder={placeholder} value={value}
    data-autofocus={autoFocus || undefined} onChange={(e) => onChange(e.target.value)} />
)
export const TextInput = ({ value, onChange, autoFocus, placeholder, className = '' }: InputProps) => (
  <input className={`input ${className}`} value={value} placeholder={placeholder} autoComplete="off"
    data-autofocus={autoFocus || undefined} onChange={(e) => onChange(e.target.value)} />
)
export const DateInput = ({ value, onChange }: InputProps) => (
  <input type="date" className="input" value={value} onChange={(e) => onChange(e.target.value)} />
)

export function Select<T extends string>({ value, onChange, options, label, className = '' }: { value: T; onChange: (v: T) => void; options: [T, string][]; label?: string; className?: string }) {
  return (
    <select className={`input ${className}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

export function AccountSelect({ value, onChange, exclude, none, label }: { value: string; onChange: (v: string) => void; exclude?: string; none?: string; label?: string }) {
  const { accounts } = useData()
  const list = accounts.filter((a) => (!a.archived || a.id === value) && a.id !== exclude)
  return (
    <select className="input" aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      {(none || !list.some((a) => a.id === value)) && <option value="">{none ?? 'Bitte wählen'}</option>}
      {list.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
    </select>
  )
}

export function categoryOptions(categories: Category[], kind: Flow) {
  return categories
    .filter((c) => c.kind === kind && !c.parentId)
    .flatMap((p) => [p, ...categories.filter((c) => c.parentId === p.id)])
}

export function CategorySelect({ kind, value, onChange, none = 'Ohne Kategorie', label, className = '' }: { kind: Flow; value: string; onChange: (v: string) => void; none?: string; label?: string; className?: string }) {
  const { categories } = useData()
  return (
    <select className={`input ${className}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{none}</option>
      {categoryOptions(categories, kind).map((c) => <option key={c.id} value={c.id}>{c.parentId ? '\u2003' : ''}{c.name}</option>)}
    </select>
  )
}
