import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { mobileMore } from '../App'
import { useData } from '../data'
import { db } from '../db/db'
import { HIDDEN, TIPS_OFF } from '../ui/Tips'
import { Button, Card, Check, PageHeader, Segmented } from '../ui/ui'

type Theme = 'system' | 'light' | 'dark'
export function applyTheme(t: Theme) {
  localStorage.setItem('theme', t)
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
}

export function More() {
  const [theme, setTheme] = useState((localStorage.getItem('theme') as Theme) ?? 'system')
  const { meta } = useData()
  const off = meta.has(TIPS_OFF)
  const hidden = [...meta.keys()].filter((k) => k.startsWith(HIDDEN))
  return (
    <>
      <PageHeader title="Einstellungen" />
      <div className="max-w-2xl space-y-4">
        <Card className="py-1! md:hidden">
          <ul className="divide-y divide-line">
            {mobileMore.map(([to, label, Icon]) => (
              <li key={to}><Link to={to} className="flex min-h-12 items-center gap-3"><Icon size={20} aria-hidden className="text-muted" /> {label} <ChevronRight size={18} aria-hidden className="ml-auto text-muted" /></Link></li>
            ))}
          </ul>
        </Card>
        <Card title="Darstellung">
          <Segmented label="Farbschema" value={theme} onChange={(t) => { setTheme(t); applyTheme(t) }} options={[['system', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']]} />
        </Card>
        <Card title="Tipps">
          <Check label="Tipps anzeigen" checked={!off} onChange={(on) => (on ? db.meta.delete(TIPS_OFF) : db.meta.put({ key: TIPS_OFF, value: 1 }))} />
          <p className="text-sm text-muted">Warnungen, etwa bei zu hohen Freistellungsaufträgen, siehst du immer.</p>
          {!off && hidden.length > 0 && <Button className="mt-3" onClick={() => db.meta.bulkDelete(hidden)}>Ausgeblendete Tipps wieder anzeigen</Button>}
        </Card>
      </div>
    </>
  )
}
