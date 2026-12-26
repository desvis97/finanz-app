import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type FormEvent, type ReactNode } from 'react'
import { X } from 'lucide-react'
import { formatEuro, formatPercent } from '../lib/money'

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

const variants = {
  primary: 'bg-accent text-on-accent hover:opacity-90',
  secondary: 'bg-surface border border-line hover:bg-sunken',
  ghost: 'text-accent hover:bg-accent-soft',
  danger: 'text-loss border border-line bg-surface hover:bg-sunken',
}
export function Button({ variant = 'secondary', className, type = 'button', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof variants }) {
  return <button type={type} {...p} className={cx('inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 font-medium disabled:opacity-50', variants[variant], className)} />
}

export function Card({ title, info, action, children, className }: { title?: ReactNode; /** Symbol neben dem Titel */ info?: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx('min-w-0 rounded-xl border border-line bg-surface p-4 md:p-5', className)}>
      {(title || action) && (
        <div className="mb-3 flex min-h-8 items-center justify-between gap-3">
          <div className="flex min-w-0 items-center">{title && <h2 className="font-semibold">{title}</h2>}{info}</div>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <div className="flex flex-wrap gap-2">{children}</div>
    </header>
  )
}

export function Field({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | false; children: ReactNode }) {
  return (
    <label className="block min-w-0 cursor-default">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1 block text-sm text-loss">{error}</span> : hint && <span className="mt-1 block text-sm text-muted">{hint}</span>}
    </label>
  )
}

export function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-11 items-center gap-3">
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-(--accent)" />
      <span>{label}</span>
    </label>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 rounded-lg bg-sunken p-1">
      {options.map(([v, l]) => (
        <button key={v} type="button" aria-pressed={v === value} onClick={() => onChange(v)}
          className={cx('min-h-10 flex-1 rounded-md px-3 text-sm font-medium', v === value ? 'bg-surface shadow-sm dark:bg-line' : 'text-muted hover:text-text')}>
          {l}
        </button>
      ))}
    </div>
  )
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="px-2 py-8 text-center">
      <p className="font-medium">{title}</p>
      {children && <p className="mx-auto mt-1 max-w-md text-muted">{children}</p>}
      {action && <div className="mt-4 flex flex-wrap justify-center gap-2">{action}</div>}
    </div>
  )
}

export function Badge({ children, tone }: { children: ReactNode; tone?: 'warn' | 'accent' }) {
  return <span className={cx('inline-block rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap', tone === 'warn' ? 'bg-warn-soft text-warn' : tone === 'accent' ? 'bg-accent-soft text-accent' : 'bg-sunken text-muted')}>{children}</span>
}

/** Gewinn/Verlust mit Pfeil und Vorzeichen, nicht nur über Farbe */
export function Change({ cents, ratio, className }: { cents: number; ratio?: number | null; className?: string }) {
  const s = cents > 0 ? '▲ +' : cents < 0 ? '▼ ' : ''
  return (
    <span className={cx('num', cents > 0 ? 'text-gain' : cents < 0 ? 'text-loss' : 'text-muted', className)}>
      {s}{formatEuro(cents)}{ratio != null && ` (${ratio > 0 ? '+' : ''}${formatPercent(ratio)})`}
    </span>
  )
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    d?.querySelector<HTMLElement>('[data-autofocus]')?.focus()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby={id} onCancel={(e) => { if (e.target === ref.current) { e.preventDefault(); onClose() } }}
      className={cx('m-0 mt-auto max-h-[94dvh] w-full max-w-none flex-col overflow-hidden rounded-t-2xl bg-surface open:flex md:m-auto md:rounded-2xl', wide ? 'md:max-w-3xl' : 'md:max-w-lg')}>
      <div className="flex items-center justify-between border-b border-line py-2 pr-2 pl-5">
        <h2 id={id} className="text-lg font-semibold">{title}</h2>
        <button type="button" onClick={onClose} aria-label="Schließen" className="grid size-11 place-items-center rounded-lg hover:bg-sunken"><X size={20} /></button>
      </div>
      <div className="overflow-y-auto p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">{children}</div>
    </dialog>
  )
}

/** Formular mit einheitlicher Fußzeile; verhindert doppeltes Absenden */
export function Form({ onSubmit, submit = 'Speichern', children, extra }: { onSubmit: () => unknown; submit?: string; children: ReactNode; extra?: ReactNode }) {
  const busy = useRef(false)
  const toast = useToast()
  const handle = async (e: FormEvent) => {
    e.preventDefault()
    if (busy.current) return
    busy.current = true
    try { await onSubmit() } catch (err) { toast(err instanceof Error ? err.message : 'Speichern fehlgeschlagen.') } finally { busy.current = false }
  }
  return (
    <form onSubmit={handle} noValidate className="space-y-4">
      {children}
      <div className="flex flex-wrap justify-between gap-2 pt-2">
        <div className="flex gap-2">{extra}</div>
        <Button type="submit" variant="primary" className="ml-auto min-w-32">{submit}</Button>
      </div>
    </form>
  )
}

/* ---------- Meldungen und Rückfragen ---------- */
type ToastFn = (text: string, undo?: () => unknown) => void
type ConfirmFn = (o: { title: string; text: ReactNode; action: string }) => Promise<boolean>
const FeedbackCtx = createContext<{ toast: ToastFn; confirm: ConfirmFn } | null>(null)
export const useToast = () => useContext(FeedbackCtx)!.toast
export const useConfirm = () => useContext(FeedbackCtx)!.confirm

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ id: number; text: string; undo?: () => unknown } | null>(null)
  const [c, setC] = useState<{ title: string; text: ReactNode; action: string; done: (v: boolean) => void } | null>(null)
  const pop = useRef<HTMLDivElement>(null)
  const toast = useCallback<ToastFn>((text, undo) => setT({ id: Date.now(), text, undo }), [])
  const confirm = useCallback<ConfirmFn>((o) => new Promise((done) => setC({ ...o, done })), [])
  useEffect(() => {
    if (!t) return
    // Popover liegt auch über geöffneten Dialogen
    const el = pop.current
    try { el?.hidePopover(); el?.showPopover() } catch { /* ältere Browser: normale Anzeige */ }
    const h = setTimeout(() => setT(null), t.undo ? 8000 : 4500)
    return () => clearTimeout(h)
  }, [t])
  const close = (v: boolean) => { c?.done(v); setC(null) }
  const [ctx] = useState({ toast, confirm })
  return (
    <FeedbackCtx.Provider value={ctx}>
      {children}
      {c && (
        <Modal title={c.title} onClose={() => close(false)}>
          <div className="text-muted">{c.text}</div>
          <div className="mt-5 flex justify-end gap-2">
            <Button onClick={() => close(false)}>Abbrechen</Button>
            <Button variant="primary" onClick={() => close(true)}>{c.action}</Button>
          </div>
        </Modal>
      )}
      <div aria-live="polite">
        {t && (
          <div ref={pop} popover="manual" className="fixed inset-x-4 top-[max(0.75rem,env(safe-area-inset-top))] bottom-auto z-50 mx-auto my-0 flex w-auto max-w-md items-center justify-between gap-3 rounded-xl bg-text px-4 py-2 text-bg shadow-lg md:top-auto md:bottom-6">
            <button type="button" aria-label={`${t.text} Meldung schließen`} className="py-1.5 text-left" onClick={() => setT(null)}>{t.text}</button>
            {t.undo && <button type="button" className="min-h-10 shrink-0 px-2 font-semibold underline" onClick={async () => { await t.undo!(); setT(null) }}>Rückgängig</button>}
          </div>
        )}
      </div>
    </FeedbackCtx.Provider>
  )
}
