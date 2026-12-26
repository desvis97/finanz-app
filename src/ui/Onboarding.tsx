import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Circle, Lock } from 'lucide-react'
import { useData } from '../data'
import { isDemo, loadDemo, removeDemo } from '../db/demo'
import { Button, Card, useConfirm, useToast } from './ui'

export function Welcome() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <div className="mx-auto max-w-2xl py-4 md:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Alle Finanzen an einem Ort</h1>
      <p className="mt-3 text-lg text-muted">Sieh auf einen Blick, was reinkommt, was für Fixkosten und Budgets rausgeht, was du besitzt und wo deine Freistellungsaufträge liegen. Ganz ohne einzelne Buchungen.</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/plan" className="inline-flex min-h-12 items-center rounded-lg bg-accent px-5 font-medium text-on-accent hover:opacity-90">Monatsplan anlegen</Link>
        <Button className="min-h-12" disabled={busy} onClick={async () => { setBusy(true); try { await loadDemo() } catch (e) { toast((e as Error).message); setBusy(false) } }}>Mit Beispieldaten ausprobieren</Button>
      </div>
      <p className="mt-8 flex gap-3 rounded-xl bg-accent-soft p-4"><Lock size={20} aria-hidden className="mt-0.5 shrink-0 text-accent" /><span>Deine Daten bleiben auf diesem Gerät. Es gibt kein Konto, keine Cloud und kein Tracking. <Link to="/hilfe" className="font-medium text-accent underline">So funktioniert es</Link></span></p>
      <p className="mt-4 text-muted">Schon ein Backup? <Link to="/backup" className="font-medium text-accent underline">Daten übertragen</Link></p>
    </div>
  )
}

export function DemoBanner() {
  const data = useData()
  const confirm = useConfirm()
  const toast = useToast()
  if (!isDemo(data)) return null
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 rounded-xl bg-accent-soft px-4 py-2">
      <span>Du siehst erfundene Beispieldaten.</span>
      <Button variant="ghost" onClick={async () => {
        if (!(await confirm({ title: 'Beispieldaten löschen?', text: 'Alle Beispiele werden entfernt, auch wenn du sie geändert hast. Selbst hinzugefügte Einträge bleiben.', action: 'Beispieldaten löschen' }))) return
        await removeDemo()
        toast('Beispieldaten gelöscht. Jetzt kannst du mit deinen eigenen starten.')
      }}>Löschen und selbst starten</Button>
    </div>
  )
}

/** Erste Schritte, bis alles erledigt oder ausgeblendet ist */
export function Checklist() {
  const d = useData()
  const [hidden, setHidden] = useState(localStorage.getItem('checklistHidden') === '1')
  if (hidden || isDemo(d)) return null
  const steps: [boolean, string, string][] = [
    [d.items.some((i) => i.kind === 'income'), 'Einnahmen eintragen', '/plan'],
    [d.items.some((i) => i.kind !== 'income'), 'Fixkosten und Budgets eintragen', '/plan'],
    [d.assets.length > 0, 'Konten und Wertpapiere mit aktuellem Stand anlegen', '/vermoegen'],
    [d.exemptions.length > 0, 'Freistellungsaufträge eintragen', '/freistellung'],
    [d.meta.has('lastBackupAt'), 'Erstes Backup erstellen', '/backup'],
  ]
  const done = steps.filter(([ok]) => ok).length
  if (done === steps.length) return null
  return (
    <Card title={`Erste Schritte (${done} von ${steps.length})`} className="mb-4" action={<Button variant="ghost" className="-mr-3" onClick={() => { localStorage.setItem('checklistHidden', '1'); setHidden(true) }}>Ausblenden</Button>}>
      <ul>
        {steps.map(([ok, label, to]) => (
          <li key={label}>{ok
            ? <span className="flex min-h-11 items-center gap-3 text-muted"><Check size={20} className="shrink-0 text-gain" aria-label="Erledigt" /> <span className="line-through">{label}</span></span>
            : <Link to={to} className="flex min-h-11 items-center gap-3 hover:underline"><Circle size={20} className="shrink-0 text-muted" aria-label="Offen" /> {label}</Link>}</li>
        ))}
      </ul>
    </Card>
  )
}
