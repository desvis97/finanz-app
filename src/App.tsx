import { useEffect } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { CircleHelp, HardDriveDownload, Landmark, LayoutDashboard, Menu, ReceiptEuro, ShieldCheck, Tags, type LucideIcon } from 'lucide-react'
import { Dashboard } from './pages/Dashboard'
import { PlanPage } from './pages/PlanPage'
import { Assets } from './pages/Assets'
import { Exemptions } from './pages/Exemptions'
import { Categories } from './pages/Categories'
import { Backup } from './pages/Backup'
import { More } from './pages/More'
import { Help } from './pages/Help'
import { DemoBanner } from './ui/Onboarding'
import { Notices } from './ui/Notices'
import { cx } from './ui/ui'

type Item = [to: string, label: string, icon: LucideIcon, short?: string]
const main: Item[] = [
  ['/', 'Übersicht', LayoutDashboard],
  ['/plan', 'Monatsplan', ReceiptEuro],
  ['/vermoegen', 'Vermögen', Landmark],
  ['/freistellung', 'Freistellungsaufträge', ShieldCheck, 'Freistellung'],
]
export const secondary: Item[] = [
  ['/kategorien', 'Kategorien', Tags],
  ['/backup', 'Backup', HardDriveDownload],
  ['/hilfe', 'Hilfe', CircleHelp],
]
const more: Item = ['/mehr', 'Mehr', Menu]

export function App() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  const side = ([to, label, Icon, short]: Item) => (
    <NavLink key={to} to={to} className={({ isActive }) => cx('flex min-h-11 items-center gap-3 rounded-lg px-3', isActive ? 'bg-accent-soft font-medium text-accent' : 'hover:bg-sunken')}>
      <Icon size={19} aria-hidden className="shrink-0" /> {short ?? label}
    </NavLink>
  )
  const tab = ([to, label, Icon, short]: Item) => {
    const active = pathname === to || (to === '/mehr' && secondary.some(([s]) => pathname === s))
    return (
      <NavLink key={to} to={to} aria-current={active ? 'page' : undefined} className={cx('flex h-16 min-w-0 flex-col items-center justify-center gap-1 text-[0.7rem]', active ? 'font-semibold text-accent' : 'text-muted')}>
        <Icon size={22} aria-hidden /> {short ?? label}
      </NavLink>
    )
  }

  return (
    <div className="md:grid md:min-h-dvh md:grid-cols-[15rem_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh flex-col gap-1 overflow-y-auto border-r border-line p-4 md:flex">
        <p className="mb-3 px-3 pt-1 text-lg font-semibold tracking-tight">Finanzen</p>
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
          <Route path="/freistellung" element={<Exemptions />} />
          <Route path="/kategorien" element={<Categories />} />
          <Route path="/backup" element={<Backup />} />
          <Route path="/hilfe" element={<Help />} />
          <Route path="/mehr" element={<More />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav aria-label="Navigation" className="fixed inset-x-0 bottom-0 z-10 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden">
        {[...main, more].map(tab)}
      </nav>
    </div>
  )
}
