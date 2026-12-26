import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Lightbulb, TriangleAlert, X } from 'lucide-react'
import { useData } from '../data'
import { db } from '../db/db'
import { today } from '../lib/date'
import { termById } from '../lib/glossary'
import { overview } from '../lib/overview'
import { tips, type TipPage } from '../lib/tips'
import { TermModal } from './Info'
import { useToast } from './ui'

export const TIPS_OFF = 'tipsOff'
export const HIDDEN = 'tipHidden:'

/** Wichtigster Tipp: auf der eigenen Seite oder, ohne `page`, für die Übersicht */
export function TipBox({ page }: { page?: TipPage }) {
  const data = useData()
  const toast = useToast()
  const now = today()
  const [explain, setExplain] = useState(false)
  const all = useMemo(() => tips(data, overview(data, now), now), [data, now])
  if (data.meta.get(TIPS_OFF)) return null
  const tip = all.find((t) => (page ? t.page === page : !t.local) && !data.meta.has(HIDDEN + t.id))
  if (!tip) return null
  const key = HIDDEN + tip.id
  const link = 'min-h-11 font-medium text-accent hover:underline inline-flex items-center'
  return (
    <aside aria-label="Tipp" className="mb-4 flex gap-3 rounded-xl bg-accent-soft py-1 pr-1 pl-4">
      <Lightbulb size={20} aria-hidden className="mt-3 shrink-0 text-accent" />
      <div className="min-w-0 flex-1 pt-2.5">
        <p><strong className="font-semibold">Tipp:</strong> {tip.text}</p>
        <p className="flex flex-wrap gap-x-5">
          {!page && <Link to={tip.page} className={link}>Ansehen</Link>}
          {tip.term && <button type="button" className={link} onClick={() => setExplain(true)}>Erklärung</button>}
        </p>
      </div>
      <button type="button" aria-label="Tipp ausblenden" className="grid size-11 shrink-0 place-items-center rounded-lg text-muted hover:text-text" onClick={async () => {
        await db.meta.put({ key, value: 1 })
        toast('Tipp ausgeblendet.', () => db.meta.delete(key))
      }}><X size={18} aria-hidden /></button>
      {explain && tip.term && <TermModal term={termById(tip.term)} onClose={() => setExplain(false)} />}
    </aside>
  )
}

/** Echte Probleme bleiben sichtbar, auch wenn Tipps abgeschaltet sind. */
export function Warnings({ list }: { list: { text: string; to: string; action: string }[] }) {
  return list.map((w) => (
    <div key={w.to} role="note" className="mb-4 flex gap-3 rounded-xl bg-warn-soft px-4 py-3 text-warn">
      <TriangleAlert size={20} aria-label="Achtung" className="mt-0.5 shrink-0" />
      <p className="min-w-0 flex-1">{w.text} <Link to={w.to} className="font-semibold underline">{w.action}</Link></p>
    </div>
  ))
}
