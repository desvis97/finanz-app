import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Card, PageHeader } from '../ui/ui'

const a = 'font-medium text-accent underline'
const sections: [string, [string, ReactNode][]][] = [
  ['Loslegen', [
    ['Wie richte ich die App ein?', <>Trage im <Link className={a} to="/plan">Monatsplan</Link> Einnahmen, Fixkosten und Budgets ein. Lege dann unter <Link className={a} to="/vermoegen">Vermögen</Link> Konten, Wertpapiere und Kredite mit ihrem aktuellen Wert an und ergänze deine <Link className={a} to="/freistellung">Freistellungsaufträge</Link>.</>],
    ['Wie trage ich schnell etwas ein?', 'Auf dem Handy über das Plus unten in der Mitte, am PC über „Neuer Eintrag“ in der Seitenleiste. Das geht von jeder Seite aus.'],
    ['Wo werden Begriffe erklärt?', <>Tippe auf das Info-Symbol neben einem Begriff oder öffne <Link className={a} to="/wissen">Wissen</Link>. Dort sind alle Begriffe gesammelt.</>],
    ['Kann ich Tipps abschalten?', <>Ja. Blende einzelne Tipps über das Kreuz aus oder schalte unter <Link className={a} to="/mehr">Einstellungen</Link> alle ab.</>],
    ['Wie installiere ich die App?', <>iPhone: in Safari auf „Teilen“ und dann „Zum Home-Bildschirm“ tippen. Android: im Browsermenü „App installieren“ wählen. PC: auf das Installationssymbol in der Adressleiste klicken. Danach startet die App auch ohne Internet.</>],
  ]],
  ['Monatsplan', [
    ['Wie zählen jährliche Zahlungen?', 'Die App rechnet jeden Betrag auf den Monat um. 120 € im Jahr zählen also mit 10 € im Monat.'],
    ['Mein Fitnessstudio kostet zusätzlich eine Servicegebühr. Wie trage ich das ein?', 'Öffne den Posten und tippe auf „Zusatzkosten hinzufügen“. Gib Betrag und Rhythmus ein. 30 € im Monat plus 15 € im Quartal ergeben dann 35 € im Monat.'],
    ['Wo trage ich einen Sparplan ein?', 'Als Fixkosten in der Kategorie „Sparen & Investieren“. „Übrig“ zeigt dann, was darüber hinaus bleibt.'],
  ]],
  ['Vermögen', [
    ['Wie halte ich mein Vermögen aktuell?', 'Tippe unter „Vermögen“ auf „Aktualisieren“ und trage die neuen Werte ein. Einmal im Monat genügt. Jeder Stand wird mit Datum gespeichert, daraus entsteht die Vermögensentwicklung.'],
    ['Wie sehe ich, wie sich mein Vermögen entwickelt?', 'Das Balkendiagramm steht auf der Übersicht und unter „Vermögen“. Du wählst, ob ein Balken für jeden eingetragenen Stand, für einen Monat oder für ein Jahr steht. Tippst du auf einen einzelnen Posten, siehst du dessen eigene Entwicklung, sobald zwei Stände vorhanden sind.'],
    ['Welchen Wert trage ich bei Wertpapieren ein?', 'Den aktuellen Kurswert der gesamten Position in Euro, so wie ihn dein Depot anzeigt. Stückzahl und Kaufpreis brauchst du nicht.'],
    ['Wie lege ich fest, was mein Notgroschen ist?', 'Girokonten, Tagesgeld und Bargeld zählen automatisch. Bei allen anderen Posten außer Krediten setzt du beim Anlegen oder über „Bearbeiten“ das Häkchen „Zählt als Notgroschen“, zum Beispiel beim Wachstumssparen.'],
    ['Wo trage ich Zinssatz und Laufzeit ein?', 'Beim Anlegen oder über „Bearbeiten“ bei Girokonto, Tagesgeld, Festgeld und Kredit. Die App schätzt daraus die Zinsen im Jahr und erinnert dich 30 Tage, bevor Zinsgarantie oder Laufzeit enden, sofern Tipps eingeschaltet sind.'],
    ['Wie trage ich eine Anlage ein, deren Zins sich jedes Jahr ändert?', 'Wähle beim Vermögenswert die Art „Wachstumssparen“. Dort gibst du Anlagebetrag, Beginn und für jedes Jahr einen Zinssatz ein. Die App erkennt das laufende Jahr selbst.'],
    ['Was mache ich nach einem Verkauf?', 'Trage 0 € als neuen Stand ein, dann bleibt der Verlauf erhalten. Löschst du den Eintrag, verschwindet er auch aus dem Verlauf.'],
  ]],
  ['Sparziele', [
    ['Woher kommt der Fortschritt?', 'Entweder aus verknüpften Posten unter „Vermögen“, dann folgt er deren Ständen. Oder du trägst den gesparten Betrag selbst ein, zum Beispiel wenn mehrere Ziele auf einem Konto liegen. Jeder Posten lässt sich nur mit einem Ziel verknüpfen.'],
    ['Wie prüft die App, ob meine Ziele passen?', 'Sie vergleicht die nötigen Raten mit dem, was im Monatsplan übrig bleibt, und zählt dazu, was du schon für „Sparen & Investieren“ eingeplant hast. Dein Plan wird dabei nicht verändert.'],
  ]],
  ['Freistellungsaufträge', [
    ['Woher kommen die erwarteten Zinsen?', 'Aus den Zinssätzen und Ständen deiner Konten bei dieser Bank. Damit das klappt, muss das Institut gleich geschrieben sein. Dividenden und Kursgewinne kennt die App nicht, plane dafür etwas mehr ein.'],
    ['Meldet die App etwas an meine Bank?', 'Nein. Sie zeigt nur, was du einträgst. Erteilen und ändern musst du den Auftrag direkt bei der Bank.'],
  ]],
  ['Exportieren', [
    ['Wie exportiere ich meine Übersicht?', 'Tippe auf der Übersicht auf „Exportieren“ und wähle PDF, Excel oder CSV. Du bestimmst, welche Bereiche hineinkommen. Das Exportdatum steht in jeder Datei. Der Vergleich deiner Sparziele mit dem Monatsplan ist nur dabei, wenn du auch Einnahmen, Fixkosten und Budgets auswählst.'],
    ['Ist ein Export ein Backup?', 'Nein. Ein Export ist zum Lesen und Weiterverarbeiten gedacht und lässt sich nicht wieder einspielen. Zum Sichern und Übertragen brauchst du ein Backup.'],
  ]],
  ['Daten und Sicherheit', [
    ['Wo liegen meine Daten?', 'Nur im Speicher dieses Browsers auf diesem Gerät. Die App überträgt keine Finanzdaten, nutzt keine Cookies zur Auswertung und bindet keine fremden Dienste ein. Beim Aufruf der Seite verarbeitet der Hosting-Anbieter wie bei jeder Website technische Daten, etwa die IP-Adresse.'],
    ['Wie kommen meine Daten auf ein anderes Gerät?', <>Erstelle auf dem einen Gerät ein <Link className={a} to="/backup">Backup</Link> und spiele es auf dem anderen ein. Das ersetzt dort alle Daten, ein automatischer Abgleich findet nicht statt. Am besten pflegst du deine Daten deshalb auf einem Hauptgerät.</>],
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
