import { lazy, Suspense, useEffect, useState } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowLeftRight, CalendarSync, ChartColumn, CircleHelp, FileUp, HardDriveDownload, Landmark, LayoutDashboard, Menu, Plus, Tags, Wand2, type LucideIcon } from 'lucide-react'
import { Dashboard } from './pages/Dashboard'
import { Transactions } from './pages/Transactions'
import { Assets } from './pages/Assets'
import { Categories } from './pages/Categories'
import { Backup } from './pages/Backup'
import { Import } from './pages/Import'
import { Rules } from './pages/Rules'
import { More } from './pages/More'
import { RecurringPage } from './pages/RecurringPage'
import { Help } from './pages/Help'
import { DemoBanner } from './ui/Onboarding'
import { Notices } from './ui/Notices'
import { TransactionForm } from './ui/TransactionForm'
import { Button, cx, useToast } from './ui/ui'
import { postDue } from './db/posting'

const Reports = lazy(() => import('./pages/Reports').then((m) => ({ default: m.Reports })))

type Item = [to: string, label: string, icon: LucideIcon]
const main: Item[] = [
  ['/', 'Übersicht', LayoutDashboard],
  ['/buchungen', 'Buchungen', ArrowLeftRight],
  ['/vermoegen', 'Vermögen', Landmark],
]
export const secondary: Item[] = [
  ['/auswertungen', 'Auswertungen', ChartColumn],
  ['/dauerbuchungen', 'Dauerbuchungen', CalendarSync],
  ['/import', 'CSV-Import', FileUp],
  ['/kategorien', 'Kategorien', Tags],
  ['/regeln', 'Regeln', Wand2],
  ['/backup', 'Backup', HardDriveDownload],
  ['/hilfe', 'Hilfe', CircleHelp],
]
const more: Item = ['/mehr', 'Mehr', Menu]

export function App() {
  const [adding, setAdding] = useState(false)
  const { pathname } = useLocation()
  const toast = useToast()
  // Fälliges beim Öffnen und bei jeder Rückkehr zur App nachbuchen
  useEffect(() => {
    const run = async () => {
      if (document.visibilityState !== 'visible') return
      const n = await postDue()
      if (n) toast(n === 1 ? '1 fällige Zahlung eingetragen.' : `${n} fällige Zahlungen eingetragen.`)
    }
    void run()
    document.addEventListener('visibilitychange', run)
    return () => document.removeEventListener('visibilitychange', run)
  }, [toast])
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const side = ([to, label, Icon]: Item) => (
    <NavLink key={to} to={to} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-lg px-3', isActive ? 'bg-accent-soft font-medium text-accent' : 'hover:bg-sunken')}>
      <Icon size={19} aria-hidden /> {label}
    </NavLink>
  )
  const tab = ([to, label, Icon]: Item) => {
    const active = to === '/mehr' ? pathname === to || secondary.some(([s]) => pathname.startsWith(s)) : to === '/' ? pathname === to : pathname.startsWith(to)
    return (
      <NavLink key={to} to={to} aria-current={active ? 'page' : undefined} className={cx('flex h-16 flex-col items-center justify-center gap-1 text-xs', active ? 'font-semibold text-accent' : 'text-muted')}>
        <Icon size={22} aria-hidden /> {label}
      </NavLink>
    )
  }

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-line p-4 md:flex">
        <p className="mb-3 px-3 pt-1 text-lg font-semibold tracking-tight">Finanzen</p>
        <Button variant="primary" className="mb-4" onClick={() => setAdding(true)}><Plus size={19} aria-hidden /> Neue Buchung</Button>
        <nav aria-label="Hauptnavigation" className="space-y-1">{[...main, ...secondary].map(side)}</nav>
        <div className="mt-auto pt-4">{side(['/mehr', 'Einstellungen', Menu])}</div>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28 md:px-8 md:py-8">
        <Notices />
        <DemoBanner />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/buchungen" element={<Transactions />} />
          <Route path="/vermoegen" element={<Assets />} />
          <Route path="/dauerbuchungen" element={<RecurringPage />} />
          <Route path="/import" element={<Import />} />
          <Route path="/regeln" element={<Rules />} />
          <Route path="/auswertungen" element={<Suspense fallback={null}><Reports /></Suspense>} />
          <Route path="/hilfe" element={<Help />} />
          <Route path="/kategorien" element={<Categories />} />
          <Route path="/backup" element={<Backup />} />
          <Route path="/mehr" element={<More />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {tab(main[0])}{tab(main[1])}
        <div className="grid place-items-center">
          <button type="button" aria-label="Neue Buchung" onClick={() => setAdding(true)} className="grid size-13 place-items-center rounded-full bg-accent text-on-accent"><Plus size={26} /></button>
        </div>
        {tab(main[2])}{tab(more)}
      </nav>
      {adding && <TransactionForm onClose={() => setAdding(false)} />}
    </div>
  )
}
