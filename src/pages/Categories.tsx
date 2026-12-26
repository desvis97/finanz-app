import { useState } from 'react'
import { ChevronRight, Plus } from 'lucide-react'
import { useData } from '../data'
import { deleteCategory } from '../db/actions'
import { db, newId } from '../db/db'
import type { Category } from '../db/types'
import { sameName } from '../lib/assets'
import { TextInput } from '../ui/fields'
import { Button, Card, Field, Form, Modal, PageHeader, plural, useConfirm, useToast } from '../ui/ui'

export function Categories() {
  const { categories, items } = useData()
  const [edit, setEdit] = useState<Category | 'new' | null>(null)
  return (
    <>
      <PageHeader title="Kategorien"><Button variant="primary" onClick={() => setEdit('new')}><Plus size={18} aria-hidden /> Kategorie</Button></PageHeader>
      <Card className="max-w-2xl py-1!">
        <ul className="divide-y divide-line">
          {categories.map((c) => {
            const n = items.filter((i) => i.categoryId === c.id).length
            return <li key={c.id}><button type="button" onClick={() => setEdit(c)} className="flex min-h-12 w-full items-center gap-3 text-left hover:underline"><span className="flex-1 truncate">{c.name}</span>{n > 0 && <span className="text-sm text-muted">{plural(n, 'Posten', 'Posten')}</span>}<ChevronRight size={18} aria-hidden className="text-muted" /></button></li>
          })}
        </ul>
      </Card>
      {edit && <CategoryForm existing={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    </>
  )
}

function CategoryForm({ existing, onClose }: { existing?: Category; onClose: () => void }) {
  const { categories, items } = useData()
  const toast = useToast()
  const confirm = useConfirm()
  const [name, setName] = useState(existing?.name ?? '')
  const [tried, setTried] = useState(false)
  const error = !name.trim() ? 'Bitte einen Namen eingeben' : categories.some((c) => c.id !== existing?.id && sameName(c.name, name)) && 'Diese Kategorie gibt es schon'
  const save = async () => {
    setTried(true)
    if (error) return
    await db.categories.put({ id: existing?.id ?? newId(), name: name.trim(), sort: existing?.sort ?? Math.max(-1, ...categories.map((c) => c.sort)) + 1 })
    onClose()
    toast('Kategorie gespeichert.')
  }
  const remove = async () => {
    const n = items.filter((i) => i.categoryId === existing!.id).length
    if (!(await confirm({ title: `„${existing!.name}“ löschen?`, action: 'Kategorie löschen', text: n ? `${plural(n, 'Posten bleibt', 'Posten bleiben')} erhalten, danach aber „Ohne Kategorie“.` : 'Die Kategorie wird nicht verwendet.' }))) return
    await deleteCategory(existing!.id)
    onClose()
    toast('Kategorie gelöscht.')
  }
  return (
    <Modal title={existing ? 'Kategorie bearbeiten' : 'Neue Kategorie'} onClose={onClose}>
      <Form onSubmit={save} extra={existing && <Button variant="danger" onClick={remove}>Löschen</Button>}>
        <Field label="Name" error={tried && error}><TextInput value={name} onChange={setName} autoFocus /></Field>
      </Form>
    </Modal>
  )
}
