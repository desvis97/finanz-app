import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight } from 'lucide-react'
import { secondary } from '../App'
import { Card, PageHeader, Segmented } from '../ui/ui'

type Theme = 'system' | 'light' | 'dark'
export function applyTheme(t: Theme) {
  localStorage.setItem('theme', t)
  document.documentElement.classList.toggle('dark', t === 'dark' || (t === 'system' && matchMedia('(prefers-color-scheme: dark)').matches))
}

export function More() {
  const [theme, setTheme] = useState((localStorage.getItem('theme') as Theme) ?? 'system')
  return (
    <>
      <PageHeader title="Einstellungen" />
      <div className="max-w-2xl space-y-4">
        <Card className="py-1! md:hidden">
          <ul className="divide-y divide-line">
            {secondary.map(([to, label, Icon]) => (
              <li key={to}><Link to={to} className="flex min-h-12 items-center gap-3"><Icon size={20} aria-hidden className="text-muted" /> {label} <ChevronRight size={18} aria-hidden className="ml-auto text-muted" /></Link></li>
            ))}
          </ul>
        </Card>
        <Card title="Darstellung">
          <Segmented label="Farbschema" value={theme} onChange={(t) => { setTheme(t); applyTheme(t) }} options={[['system', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']]} />
        </Card>
      </div>
    </>
  )
}
