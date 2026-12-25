import { useState } from 'react'
import { Plus } from 'lucide-react'
import { categoryLabel, useData } from '../data'
import type { Rule } from '../db/types'
import { RuleForm } from '../ui/RuleForm'
import { Button, Card, Empty, PageHeader } from '../ui/ui'

export function Rules() {
  const data = useData()
  const [edit, setEdit] = useState<Rule | 'new' | null>(null)
  return (
    <>
      <PageHeader title="Regeln"><Button variant="primary" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Regel</Button></PageHeader>
      <Card className="max-w-3xl">
        {!data.rules.length ? <Empty title="Noch keine Regeln">Eine Regel ordnet importierte Umsätze automatisch zu, zum Beispiel „REWE“ zu Lebensmittel.</Empty> : (
          <ul className="divide-y divide-line">
            {data.rules.map((r) => (
              <li key={r.id}><button type="button" onClick={() => setEdit(r)} className="flex min-h-12 w-full items-center justify-between gap-4 rounded-lg px-1 text-left hover:bg-sunken">
                <span className="truncate font-medium">{r.pattern}</span><span className="truncate text-sm text-muted">{categoryLabel(data, r.categoryId)}</span>
              </button></li>
            ))}
          </ul>
        )}
      </Card>
      {edit && <RuleForm existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  )
}
