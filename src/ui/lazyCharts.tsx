import { lazy, Suspense, type ComponentProps } from 'react'

// Die Diagramme laden getrennt, damit die App schneller startet.
const Wealth = lazy(() => import('./charts').then((m) => ({ default: m.WealthChart })))
const Single = lazy(() => import('./charts').then((m) => ({ default: m.AssetChart })))

export const WealthChart = () => <Suspense fallback={<div className="h-112 rounded-xl border border-line bg-surface" />}><Wealth /></Suspense>
export const AssetChart = (p: ComponentProps<typeof Single>) => <Suspense fallback={<div className="h-52" />}><Single {...p} /></Suspense>
