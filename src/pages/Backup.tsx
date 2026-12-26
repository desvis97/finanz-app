import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useData } from '../data'
import { createBackup, openBackup, restoreBackup, summarize, type Snapshot, type Summary } from '../db/backup'
import { db } from '../db/db'
import { formatDate, today } from '../lib/date'
import { Button, Card, Field, Form, Modal, PageHeader, useToast } from '../ui/ui'

const dateTime = (t: number) => new Date(t).toLocaleString('de-DE', { dateStyle: 'medium', timeStyle: 'short' })

export function download(content: string | Uint8Array, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content as BlobPart], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const Password = ({ value, onChange, isNew, focus }: { value: string; onChange: (v: string) => void; isNew?: boolean; focus?: boolean }) => (
  <input type="password" className="input" autoComplete={isNew ? 'new-password' : 'current-password'} data-autofocus={focus || undefined} value={value} onChange={(e) => onChange(e.target.value)} />
)

export function Backup() {
  const data = useData()
  const [mode, setMode] = useState<'export' | null>(null)
  const [file, setFile] = useState<{ name: string; text: string } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const last = data.meta.get('lastBackupAt') as number | undefined
  useEffect(() => { navigator.storage?.persisted?.().then(setPersisted) }, [])
  return (
    <>
      <PageHeader title="Backup" />
      <div className="max-w-2xl space-y-4">
        <Card title="Backup erstellen">
          <p className="text-muted">Speichert alle Daten in einer verschlüsselten Datei. Bewahre sie außerhalb dieses Geräts auf, denn die App speichert sonst nirgendwo eine Kopie.</p>
          <p className="mt-3">{last ? `Letztes Backup: ${dateTime(last)}` : 'Von diesem Gerät gibt es noch kein Backup.'}</p>
          <Button variant="primary" className="mt-4" onClick={() => setMode('export')}>Backup erstellen</Button>
        </Card>
        <Card title="Backup einspielen">
          <p className="text-muted">Ersetzt alle Daten auf diesem Gerät durch den Stand aus der Datei. So überträgst du deine Daten auch zwischen Handy und PC. Eine Zusammenführung beider Stände findet nicht statt.</p>
          <input ref={input} type="file" className="sr-only" tabIndex={-1} aria-label="Backup-Datei" onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setFile({ name: f.name, text: await f.text() })
          }} />
          <Button className="mt-4" onClick={() => input.current?.click()}>Datei auswählen</Button>
        </Card>
        {persisted !== null && (
          <Card title="Speicherschutz">
            <p className="text-muted">{persisted
              ? 'Der Browser hat dauerhaften Speicher zugesagt und löscht deine Daten nicht von sich aus.'
              : 'Der Browser hat noch keinen dauerhaften Speicher zugesagt und könnte Daten bei Platzmangel löschen. Installiere die App auf dem Startbildschirm und erstelle regelmäßig Backups.'}</p>
            {!persisted && <Button className="mt-4" onClick={() => navigator.storage.persist().then(setPersisted)}>Schutz anfordern</Button>}
          </Card>
        )}
      </div>
      {mode === 'export' && <ExportDialog onClose={() => setMode(null)} />}
      {file && <ImportDialog file={file} onClose={() => setFile(null)} />}
    </>
  )
}

function ExportDialog({ onClose }: { onClose: () => void }) {
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [tried, setTried] = useState(false)
  const tooShort = pw.length < 10 && 'Bitte mindestens 10 Zeichen verwenden'
  const differs = pw !== pw2 && 'Die Passwörter stimmen nicht überein'
  return (
    <Modal title="Backup erstellen" onClose={onClose}>
      <Form submit="Verschlüsseln und speichern" onSubmit={async () => {
        setTried(true)
        if (tooShort || differs) return
        download(await createBackup(pw), `finanzen-${today()}.finanzbackup`, 'application/octet-stream')
        await db.meta.put({ key: 'lastBackupAt', value: Date.now() })
        onClose()
        toast('Backup erstellt. Prüfe, ob die Datei gespeichert wurde.')
      }}>
        <Field label="Passwort" error={tried && tooShort}><Password value={pw} onChange={setPw} isNew focus /></Field>
        <Field label="Passwort wiederholen" error={tried && differs}><Password value={pw2} onChange={setPw2} isNew /></Field>
        <p className="rounded-lg bg-warn-soft p-3 text-warn">Ohne dieses Passwort lässt sich das Backup nicht öffnen. Niemand kann es zurücksetzen.</p>
      </Form>
    </Modal>
  )
}

function ImportDialog({ file, onClose }: { file: { name: string; text: string }; onClose: () => void }) {
  const data = useData()
  const toast = useToast()
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [snap, setSnap] = useState<Snapshot | null>(null)
  if (snap) {
    const next = summarize(snap.tables)
    const now = summarize(data)
    const row = (label: string, f: (s: Summary) => ReactNode) => <tr><th className="py-2 pr-2 text-left font-normal text-muted">{label}</th><td className="num py-2 text-right">{f(now)}</td><td className="num py-2 pl-2 text-right font-medium">{f(next)}</td></tr>
    return (
      <Modal title="Daten ersetzen?" onClose={onClose}>
        <Form submit="Alle Daten ersetzen" extra={<Button onClick={onClose}>Abbrechen</Button>} onSubmit={async () => {
          await restoreBackup(snap)
          await db.meta.put({ key: 'lastBackupAt', value: snap.createdAt })
          onClose()
          toast('Backup eingespielt.')
        }}>
          <p>Backup vom <strong>{dateTime(snap.createdAt)}</strong></p>
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line"><th /><th className="py-2 text-right font-medium">Dieses Gerät</th><th className="py-2 pl-2 text-right font-medium">Backup</th></tr></thead>
            <tbody className="divide-y divide-line">
              {row('Neuester Stand', (s) => (s.lastValue ? formatDate(s.lastValue) : '–'))}
              {row('Einnahmen, Fixkosten, Budgets', (s) => s.items)}
              {row('Vermögenswerte und Kredite', (s) => s.assets)}
              {row('Freistellungsaufträge', (s) => s.exemptions)}
              {row('Sparziele', (s) => s.goals)}
            </tbody>
          </table>
          {now.items + now.assets + now.exemptions + now.goals > 0 && <p className="rounded-lg bg-warn-soft p-3 text-warn">Die Daten auf diesem Gerät werden vollständig ersetzt. Das lässt sich nicht rückgängig machen. Erstelle im Zweifel vorher ein eigenes Backup.</p>}
        </Form>
      </Modal>
    )
  }
  return (
    <Modal title="Backup öffnen" onClose={onClose}>
      <Form submit="Öffnen" onSubmit={async () => {
        try { setSnap(await openBackup(file.text, pw)) } catch (e) { setError((e as Error).message) }
      }}>
        <p className="truncate text-muted">{file.name}</p>
        <Field label="Passwort" error={error}><Password value={pw} onChange={(v) => { setPw(v); setError('') }} focus /></Field>
      </Form>
    </Modal>
  )
}
