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
export const DateInput = ({ value, onChange, max }: InputProps & { max?: string }) => (
  <input type="date" className="input" value={value} max={max} onChange={(e) => onChange(e.target.value)} />
)

export function Select<T extends string>({ value, onChange, options, label, className = '' }: { value: T; onChange: (v: T) => void; options: [T, string][]; label?: string; className?: string }) {
  return (
    <select className={`input ${className}`} aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  )
}

/** Institut mit Vorschlägen aus bereits erfassten Namen */
export function InstitutionInput({ value, onChange, autoFocus }: InputProps) {
  const { assets, exemptions } = useData()
  const names = [...new Set([...assets.map((a) => a.institution), ...exemptions.map((e) => e.institution)].filter((n): n is string => !!n))].sort((a, b) => a.localeCompare(b, 'de'))
  return (
    <>
      <input className="input" list="institute" value={value} placeholder="z. B. Sparkasse" autoComplete="off" data-autofocus={autoFocus || undefined} onChange={(e) => onChange(e.target.value)} />
      <datalist id="institute">{names.map((n) => <option key={n} value={n} />)}</datalist>
    </>
  )
}
