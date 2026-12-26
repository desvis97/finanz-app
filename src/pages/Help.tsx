import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, PageHeader } from '../ui/ui'

const a = 'font-medium text-accent underline'
const sections: [string, [string, ReactNode][]][] = [
  ['Loslegen', [
    ['Wie richte ich die App ein?', <>Lege unter <Link className={a} to="/vermoegen">Vermögen</Link> deine Konten mit dem heutigen Stand an. Richte dann Gehalt, Miete und Abos als <Link className={a} to="/dauerbuchungen">Dauerbuchungen</Link> ein. Den Rest erfasst du über das Plus oder per <Link className={a} to="/import">CSV-Import</Link>.</>],
    ['Wie installiere ich die App?', <>iPhone: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Android: im Browsermenü „App installieren“ wählen. PC: auf das Installationssymbol in der Adressleiste klicken. Danach startet die App auch ohne Internet.</>],
    ['Was ist der Stichtag beim Konto?', 'Der Anfangssaldo gilt am Morgen dieses Tages. Buchungen ab dem Stichtag verändern den Kontostand. Ältere Buchungen, etwa aus einem Import, ändern nur den Verlauf davor.'],
  ]],
  ['Buchen', [
    ['Wann ist etwas eine Umbuchung?', 'Immer wenn Geld nur den Platz wechselt: vom Girokonto aufs Tagesgeld, in ein Wertpapier oder in die Tilgung eines Kredits. Umbuchungen zählen nie als Einnahme oder Ausgabe.'],
    ['Wie vermeide ich doppelte Buchungen beim Import?', 'Die App vergleicht jede Zeile mit vorhandenen Buchungen und wählt mögliche Dubletten ab. Du entscheidest in der Vorschau. Einen ganzen Import kannst du später rückgängig machen.'],
    ['Warum taucht meine Kreditrate zweimal auf?', 'Jede Rate besteht aus Zinsen und Tilgung. Nur die Zinsen sind eine Ausgabe, die Tilgung senkt deine Restschuld.'],
  ]],
  ['Exportieren', [
    ['Wie exportiere ich meine Einträge?', 'Unter „Buchungen“, „Auswertungen“ und „Vermögen“ findest du „Exportieren“. Dort wählst du PDF, Excel oder CSV sowie Inhalt und Zeitraum. Das Exportdatum steht in jeder Datei.'],
    ['Ist ein Export ein Backup?', 'Nein. Ein Export ist zum Lesen und Weiterverarbeiten gedacht und lässt sich nicht wieder einspielen. Zum Sichern und Übertragen brauchst du ein Backup.'],
  ]],
  ['Daten und Sicherheit', [
    ['Wo liegen meine Daten?', 'Nur im Speicher dieses Browsers auf diesem Gerät. Die App überträgt keine Finanzdaten, nutzt keine Cookies zur Auswertung und bindet keine fremden Dienste ein. Beim Aufruf der Seite verarbeitet der Hosting-Anbieter wie bei jeder Website technische Daten, etwa die IP-Adresse.'],
    ['Wie kommen meine Daten auf ein anderes Gerät?', <>Erstelle auf dem einen Gerät ein <Link className={a} to="/backup">Backup</Link> und spiele es auf dem anderen ein. Das ersetzt dort alle Daten, ein automatischer Abgleich findet nicht statt. Am besten erfasst du deshalb auf einem Hauptgerät.</>],
    ['Was passiert, wenn ich mein Gerät verliere?', 'Dann sind die Daten ohne Backup verloren. Auch das Löschen der Browserdaten entfernt sie. Bewahre Backups deshalb an einem zweiten Ort auf und merke dir das Passwort.'],
    ['Sind die Daten auf dem Gerät verschlüsselt?', 'Die Backup-Datei ist verschlüsselt. Der Bestand in der App selbst ist nur so gut geschützt wie dein Gerät. Nutze eine Bildschirmsperre und teile dein Benutzerkonto nicht.'],
  ]],
]

export function Help() {
  return (
    <>
      <PageHeader title="Hilfe" />
      <div className="max-w-3xl space-y-4">
        {sections.map(([title, items]) => (
          <Card key={title} title={title}>
            <div className="divide-y divide-line">
              {items.map(([q, text]) => <details key={q}><summary className="min-h-11 cursor-pointer py-3 font-medium">{q}</summary><p className="pb-4 text-muted">{text}</p></details>)}
            </div>
          </Card>
        ))}
        <p className="px-1 text-sm text-muted">Kennzahlen, Faustregeln und Hinweise dienen der persönlichen Übersicht. Sie sind keine Anlage-, Steuer- oder Rechtsberatung.</p>
      </div>
    </>
  )
}
