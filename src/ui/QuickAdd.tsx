import { useState } from 'react'
import { Landmark, RefreshCw, Repeat, ShieldCheck, Target, TrendingUp, Wallet, type LucideIcon } from 'lucide-react'
import { useData } from '../data'
import { assetRows, exemptionStatus } from '../lib/assets'
import { today } from '../lib/date'
import { AssetForm, UpdateAll } from '../pages/Assets'
import { GoalForm } from '../pages/Goals'
import { ExemptionForm } from '../pages/Exemptions'
import { ItemForm } from '../pages/PlanPage'
import { Modal } from './ui'

type Choice = 'income' | 'fixed' | 'budget' | 'asset' | 'goal' | 'exemption' | 'update'
const choices: [Choice, string, string, LucideIcon][] = [
  ['income', 'Einnahme', 'z. B. Gehalt oder Kindergeld', TrendingUp],
  ['fixed', 'Fixkosten', 'z. B. Miete, Versicherung oder Abo', Repeat],
  ['budget', 'Budget', 'z. B. für Lebensmittel oder Freizeit', Wallet],
  ['asset', 'Vermögenswert', 'Konto, Wertpapier, Vorsorge oder Kredit', Landmark],
  ['goal', 'Sparziel', 'z. B. Urlaub oder Notgroschen', Target],
  ['exemption', 'Freistellungsauftrag', 'Betrag je Bank', ShieldCheck],
  ['update', 'Stände aktualisieren', 'Neue Werte für vorhandenes Vermögen', RefreshCw],
]

/** Auswahl hinter dem Plus: von jeder Seite aus etwas eintragen */
export function QuickAdd({ onClose }: { onClose: () => void }) {
  const data = useData()
  const [choice, setChoice] = useState<Choice | null>(null)
  if (choice === 'income' || choice === 'fixed' || choice === 'budget') return <ItemForm kind={choice} onClose={onClose} />
  if (choice === 'asset') return <AssetForm onClose={onClose} />
  if (choice === 'goal') return <GoalForm onClose={onClose} />
  if (choice === 'exemption') return <ExemptionForm free={exemptionStatus(data, today()).free} onClose={onClose} />
  if (choice === 'update') return <UpdateAll rows={assetRows(data, today())} onClose={onClose} />
  return (
    <Modal title="Was möchtest du eintragen?" onClose={onClose}>
      <ul className="-my-2 divide-y divide-line">
        {choices.filter(([c]) => c !== 'update' || data.assets.length > 0).map(([c, label, hint, Icon]) => (
          <li key={c}>
            <button type="button" onClick={() => setChoice(c)} className="-mx-2 flex min-h-16 w-[calc(100%+1rem)] items-center gap-4 rounded-lg px-2 text-left hover:bg-sunken">
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-accent-soft text-accent"><Icon size={20} aria-hidden /></span>
              <span className="min-w-0"><span className="block font-medium">{label}</span><span className="block text-sm text-muted">{hint}</span></span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  )
}
