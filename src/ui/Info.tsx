import { useState } from 'react'
import { Info as InfoIcon } from 'lucide-react'
import { termById, type Term, type TermId } from '../lib/glossary'
import { Modal } from './ui'

export function TermModal({ term: t, onClose }: { term: Term; onClose: () => void }) {
  const h = 'mt-5 font-semibold'
  return (
    <Modal title={t.name} onClose={onClose}>
      <h3 className="font-semibold">Was ist das?</h3>
      <p className="mt-1">{t.what}</p>
      <h3 className={h}>{t.id === 'krypto' ? 'Was ist wichtig?' : 'Warum ist das wichtig?'}</h3>
      <p className="mt-1">{t.why}</p>
      {t.example && <><h3 className={h}>Beispiel</h3><p className="mt-1 rounded-lg bg-accent-soft p-3">{t.example}</p></>}
    </Modal>
  )
}

/** Kleines Symbol neben einem Begriff, öffnet die Erklärung */
export function Info({ term }: { term: TermId }) {
  const [open, setOpen] = useState(false)
  const t = termById(term)
  return (
    <>
      <button type="button" aria-label={`Was bedeutet ${t.name}?`} onClick={() => setOpen(true)} className="-my-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:bg-sunken hover:text-accent"><InfoIcon size={18} aria-hidden /></button>
      {open && <TermModal term={t} onClose={() => setOpen(false)} />}
    </>
  )
}
