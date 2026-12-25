import { useState } from 'react'
import { categoryLabel, useData } from '../data'
import { db, newId } from '../db/db'
import { applyRules } from '../db/importing'
import type { Flow, Rule } from '../db/types'
import { CategorySelect, TextInput } from './fields'
import { Button, Check, Field, Form, Modal, Segmented, useToast } from './ui'

export function RuleForm({ existing, preset, onClose, onSaved }: { existing?: Rule; preset?: { pattern: string; categoryId: string }; onClose: () => void; onSaved?: (r: Rule) => void }) {
  const data = useData()
  const toast = useToast()
  const init = existing ?? preset
  const [pattern, setPattern] = useState(init?.pattern ?? '')
  const [categoryId, setCategory] = useState(init?.categoryId ?? '')
  const [kind, setKind] = useState<Flow>(data.categoryById.get(categoryId)?.kind ?? 'expense')
  const [apply, setApply] = useState(true)
  const [tried, setTried] = useState(false)
  const errors = { pattern: pattern.trim().length < 2 && 'Bitte mindestens 2 Zeichen eingeben', cat: !categoryId && 'Bitte eine Kategorie wählen' }
  const save = async () => {
    setTried(true)
    if (errors.pattern || errors.cat) return
    const same = data.rules.find((r) => r.pattern.toLowerCase() === pattern.trim().toLowerCase() && data.categoryById.get(r.categoryId)?.kind === kind)
    const rule = { id: existing?.id ?? same?.id ?? newId(), pattern: pattern.trim(), categoryId }
    await db.rules.put(rule)
    const n = apply ? await applyRules() : 0
    onClose()
    onSaved?.(rule)
    toast(n ? `Regel gespeichert und auf ${n} ${n === 1 ? 'Buchung' : 'Buchungen'} angewendet.` : 'Regel gespeichert.')
  }
  return (
    <Modal title={existing ? 'Regel bearbeiten' : 'Regel anlegen'} onClose={onClose}>
      <Form onSubmit={save} submit="Regel speichern" extra={existing
        ? <Button variant="danger" onClick={async () => { await db.rules.delete(existing.id); onClose(); toast('Regel gelöscht.', () => db.rules.put(existing)) }}>Löschen</Button>
        : preset && <Button onClick={onClose}>Nicht nötig</Button>}>
        {preset && <p className="text-muted">Sollen ähnliche Buchungen künftig automatisch unter „{categoryLabel(data, preset.categoryId)}“ landen?</p>}
        <Field label="Empfänger oder Zweck enthält" error={tried && errors.pattern} hint="Groß- und Kleinschreibung ist egal."><TextInput value={pattern} onChange={setPattern} placeholder="z. B. REWE" autoFocus={!preset} /></Field>
        {!preset && <Segmented label="Art" value={kind} onChange={(k) => { setKind(k); setCategory('') }} options={[['expense', 'Ausgabe'], ['income', 'Einnahme']]} />}
        <Field label="Kategorie" error={tried && errors.cat}><CategorySelect kind={kind} value={categoryId} onChange={setCategory} none="Bitte wählen" /></Field>
        <Check label="Auch auf vorhandene Buchungen ohne Kategorie anwenden" checked={apply} onChange={setApply} />
      </Form>
    </Modal>
  )
}
