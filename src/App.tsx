import { useEffect, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { CircleHelp, GraduationCap, HardDriveDownload, Landmark, LayoutDashboard, Menu, Plus, ReceiptEuro, ShieldCheck, Tags, Target, type LucideIcon } from 'lucide-react'
import { Dashboard } from './pages/Dashboard'
import { PlanPage } from './pages/PlanPage'
import { Assets } from './pages/Assets'
import { Goals } from './pages/Goals'
import { Exemptions } from './pages/Exemptions'
import { Categories } from './pages/Categories'
import { Backup } from './pages/Backup'
import { More } from './pages/More'
import { Knowledge } from './pages/Knowledge'
import { Help } from './pages/Help'
import { DemoBanner } from './ui/Onboarding'
import { Notices } from './ui/Notices'
import { QuickAdd } from './ui/QuickAdd'
import { Button, cx } from './ui/ui'

type Item = [to: string, label: string, icon: LucideIcon, short?: string]
const main: Item[] = [
  ['/', 'Übersicht', LayoutDashboard],
  ['/plan', 'Monatsplan', ReceiptEuro],
  ['/vermoegen', 'Vermögen', Landmark],
  ['/ziele', 'Sparziele', Target],
  ['/freistellung', 'Freistellungsaufträge', ShieldCheck, 'Freistellung'],
]
const secondary: Item[] = [
  ['/wissen', 'Wissen', GraduationCap],
  ['/kategorien', 'Kategorien', Tags],
  ['/backup', 'Backup', HardDriveDownload],
  ['/hilfe', 'Hilfe', CircleHelp],
]
/** Auf dem Handy unter „Mehr“; die Leiste unten bietet nur Platz für vier Seiten und das Plus */
export const mobileMore: Item[] = [...main.slice(3), ...secondary]
const more: Item = ['/mehr', 'Mehr', Menu]

export function App() {
  const { pathname } = useLocation()
  const [adding, setAdding] = useState(false)
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const side = ([to, label, Icon, short]: Item) => (
    <NavLink key={to} to={to} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-lg px-3', isActive ? 'bg-accent-soft font-medium text-accent' : 'hover:bg-sunken')}>
      <Icon size={19} aria-hidden className="shrink-0" /> {short ?? label}
    </NavLink>
  )
  const tab = ([to, label, Icon, short]: Item) => {
    const active = pathname === to || (to === '/mehr' && mobileMore.some(([s]) => pathname === s))
    return (
      <Link key={to} to={to} aria-current={active ? 'page' : undefined} className={cx('flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[0.7rem]', active ? 'font-semibold text-accent' : 'text-muted')}>
        <Icon size={22} aria-hidden /> {short ?? label}
      </Link>
    )
  }

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-line p-4 md:flex">
        <p className="mb-3 px-3 pt-1 text-lg font-semibold tracking-tight">Finanzen</p>
        <Button variant="primary" className="mb-4" onClick={() => setAdding(true)}><Plus size={19} aria-hidden /> Neuer Eintrag</Button>
        <nav aria-label="Hauptnavigation" className="flex flex-1 flex-col gap-1">
          {main.map(side)}
          <hr className="my-3 border-line" />
          {secondary.map(side)}
          <div className="mt-auto pt-4">{side(['/mehr', 'Einstellungen', Menu])}</div>
        </nav>
      </aside>
      <main className="mx-auto w-full max-w-6xl px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-28 md:px-8 md:py-8">
        <Notices />
        <DemoBanner />
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/plan" element={<PlanPage />} />
          <Route path="/vermoegen" element={<Assets />} />
          <Route path="/ziele" element={<Goals />} />
          <Route path="/freistellung" element={<Exemptions />} />
          <Route path="/kategorien" element={<Categories />} />
          <Route path="/backup" element={<Backup />} />
          <Route path="/wissen" element={<Knowledge />} />
          <Route path="/hilfe" element={<Help />} />
          <Route path="/mehr" element={<More />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {tab(main[0])}{tab(main[1])}
        <div className="grid place-items-center">
          <button type="button" aria-label="Neuer Eintrag" onClick={() => setAdding(true)} className="grid size-13 place-items-center rounded-full bg-accent text-on-accent shadow-md active:scale-95"><Plus size={28} aria-hidden /></button>
        </div>
        {tab(main[2])}{tab(more)}
      </nav>
      {adding && <QuickAdd onClose={() => setAdding(false)} />}
    </div>
  )
}
