import { useState } from 'react'
import { Plus } from 'lucide-react'
import { useData } from '../data'
import { deleteCategory } from '../db/actions'
import { db, newId } from '../db/db'
import type { Category, Flow } from '../db/types'
import { Select, TextInput } from '../ui/fields'
import { Button, Card, Field, Form, Modal, PageHeader, Segmented, useConfirm, useToast } from '../ui/ui'

export function Categories() {
  const { categories } = useData()
  const [kind, setKind] = useState<Flow>('expense')
  const [edit, setEdit] = useState<Category | 'new' | null>(null)
  const parents = categories.filter((c) => c.kind === kind && !c.parentId)
  return (
    <>
      <PageHeader title="Kategorien"><Button variant="primary" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Kategorie</Button></PageHeader>
      <div className="mb-4 max-w-sm"><Segmented label="Art" value={kind} onChange={setKind} options={[['expense', 'Ausgaben'], ['income', 'Einnahmen']]} /></div>
      <div className="grid gap-3 md:grid-cols-2">
        {parents.map((p) => (
          <Card key={p.id} title={p.name} action={<Button variant="ghost" aria-label={`${p.name} bearbeiten`} onClick={() => setEdit(p)}>Bearbeiten</Button>}>
            <div className="flex flex-wrap gap-2">
              {categories.filter((c) => c.parentId === p.id).map((c) => (
                <button key={c.id} type="button" onClick={() => setEdit(c)} className="min-h-9 rounded-full border border-line px-3 text-sm hover:bg-sunken">{c.name}</button>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {edit && <CategoryForm kind={kind} existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function CategoryForm({ existing, kind, onClose }: { existing?: Category; kind: Flow; onClose: () => void }) {
  const { categories, transactions } = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const [name, setName] = useState(existing?.name ?? '')
  const [parentId, setParent] = useState(existing?.parentId ?? '')
  const [tried, setTried] = useState(false)
  const children = existing ? categories.filter((c) => c.parentId === existing.id) : []
  const parents = categories.filter((c) => c.kind === kind && !c.parentId && c.id !== existing?.id)
  const save = async () => {
    setTried(true)
    if (!name.trim()) return
    const sort = existing && existing.parentId === (parentId || undefined) ? existing.sort : categories.filter((c) => (c.parentId ?? '') === parentId && c.kind === kind).length
    await db.categories.put({ id: existing?.id ?? newId(), name: name.trim(), kind, parentId: parentId || undefined, sort })
    onClose()
    toast('Kategorie gespeichert.')
  }
  const remove = async () => {
    const ids = [existing!.id, ...children.map((c) => c.id)]
    const n = transactions.filter((t) => t.categoryId && ids.includes(t.categoryId)).length
    const ok = await confirm({
      title: `„${existing!.name}“ löschen?`, action: 'Kategorie löschen',
      text: `${children.length ? `${children.length} Unterkategorien werden mitgelöscht. ` : ''}${n ? `${n} Buchungen bleiben erhalten, stehen danach aber unter „Ohne Kategorie“. ` : ''}Zugehörige Regeln werden entfernt.`,
    })
    if (!ok) return
    await deleteCategory(existing!.id)
    onClose()
    toast('Kategorie gelöscht.')
  }
  return (
    <Modal title={existing ? 'Kategorie bearbeiten' : 'Neue Kategorie'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        <Field label="Name" error={tried && !name.trim() && 'Bitte einen Namen eingeben'}><TextInput value={name} onChange={setName} autoFocus /></Field>
        <Field label="Übergeordnete Kategorie" hint={children.length ? 'Hat eigene Unterkategorien und bleibt deshalb eine Hauptkategorie.' : undefined}>
          <Select value={parentId} onChange={setParent} options={children.length ? [['', 'Keine (Hauptkategorie)']] : [['', 'Keine (Hauptkategorie)'], ...parents.map((p) => [p.id, p.name] as [string, string])]} />
        </Field>
      </Form>
    </Modal>
  )
}
