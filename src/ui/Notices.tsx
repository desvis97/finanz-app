import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useData } from '../data'
import { backupDue } from '../db/backup'
import { db } from '../db/db'
import { isDemo } from '../db/demo'
import { Button } from './ui'

/** Hinweise über der Seite: neue Version, fälliges Backup */
export function Notices() {
  const data = useData()
  const { meta } = data
  const { needRefresh: [needRefresh], updateServiceWorker } = useRegisterSW()
  const hasData = data.items.length + data.assets.length + data.exemptions.length + data.goals.length > 0 && !isDemo(data)
  const firstUse = meta.get('firstUseAt') as number | undefined
  useEffect(() => {
    if (!hasData || firstUse) return
    void db.meta.put({ key: 'firstUseAt', value: Date.now() })
    void navigator.storage?.persist?.()
  }, [hasData, firstUse])
  const due = backupDue(meta.get('lastBackupAt') as number | undefined, firstUse, hasData)
  const box = 'mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl px-4 py-2'
  return (
    <>
      {needRefresh && <div className={`${box} bg-accent-soft`}><span>Eine neue Version ist bereit.</span><Button variant="ghost" onClick={() => updateServiceWorker(true)}>Jetzt aktualisieren</Button></div>}
      {due && (
        <div className={`${box} bg-warn-soft text-warn`}>
          <span>{due.never ? 'Du hast noch kein Backup deiner Daten.' : `Dein letztes Backup ist ${due.days} Tage alt.`}</span>
          <Link to="/backup" className="py-2 font-semibold underline">Backup erstellen</Link>
        </div>
      )}
    </>
  )
}
