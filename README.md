# Finanzen

Web-App für den Überblick über die eigenen Finanzen, bewusst **ohne einzelne Buchungen**. Sie läuft auf Handy und PC, funktioniert offline und speichert alles **nur auf dem eigenen Gerät**: kein Server, kein Benutzerkonto, kein Tracking.

## Funktionen

- **Übersicht** mit Kennzahlen, die sich per Klick erklären und vorrechnen
- **Monatsplan**: Einnahmen, Fixkosten und Budgets, mit Zusatzkosten in eigenem Rhythmus, nach Art oder Kategorie, pro Monat oder Jahr
- **Vermögen**: Konten, Wertpapiere, Krypto, Vorsorge und Kredite je Institut, jeder Stand mit Datum, dazu Zinssatz (auch je Jahr beim Wachstumssparen), geschätzte Zinsen, Markierung als Notgroschen und Hinweis vor dem Ende von Zinsgarantie oder Laufzeit
- **Vermögensentwicklung** als Balkendiagramm je Stand, Monat oder Jahr, auch für einzelne Posten
- **Sparziele** mit Fortschritt aus verknüpften Konten oder eigener Eingabe, nötiger Rate und Abgleich mit dem Monatsplan
- **Freistellungsaufträge** je Institut, abgeglichen mit den erwarteten Zinsen und geprüft gegen den Sparerpauschbetrag (1.000 € oder 2.000 €)
- **Wissen und Tipps**: Begriffe per Info-Symbol erklärt, Tipps passend zu den eigenen Zahlen, abschaltbar
- **Export** als PDF, Excel oder CSV mit Exportdatum
- **Backup**, mit Passwort verschlüsselt

## Entwickeln

Voraussetzung: Node.js 22 oder neuer.

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Logiktests
npm run build      # Typprüfung und Build nach dist/
npx playwright install chromium   # einmalig, für die Browsertests
npm run e2e        # Browsertests in Handy- und Desktopgröße
```

## Veröffentlichen

`npm run build` erzeugt in `dist/` eine statische Seite. Jeder Anbieter mit **HTTPS** genügt; ohne HTTPS funktionieren Installation, Offline-Betrieb und Verschlüsselung nicht.

**Cloudflare Pages:** Repository verbinden, Build-Befehl `npm run build`, Ausgabeverzeichnis `dist`. Die Sicherheitsheader aus `public/_headers` werden übernommen.

**GitHub Pages (eingerichtet):** Jeder Push auf `main` testet, baut und veröffentlicht die App über `.github/workflows/deploy.yml`. In den Repository-Einstellungen muss unter „Pages“ als Quelle „GitHub Actions“ gewählt sein. Eigene Header sind dort nicht möglich, die Content Security Policy steht deshalb zusätzlich in der HTML-Datei.

Die Daten hängen an der Webadresse. Wechselt die Adresse, müssen Nutzer vorher ein Backup erstellen und es unter der neuen Adresse einspielen.

## Installieren

- **iPhone/iPad:** in Safari „Teilen“ → „Zum Home-Bildschirm“
- **Android:** im Browsermenü „App installieren“
- **PC/Mac:** Installationssymbol in der Adressleiste (Chrome, Edge)

Auf dem iPhone hat die installierte App einen eigenen Speicher, getrennt von Safari. Also zuerst installieren, dann Daten eintragen.

## Backup und Übertragung zwischen Geräten

1. Auf Gerät A unter „Backup“ eine Datei erstellen und ein Passwort vergeben.
2. Datei auf Gerät B übertragen.
3. Dort „Backup einspielen“, Passwort eingeben, beide Stände vergleichen und bestätigen.

Das Einspielen **ersetzt** alle Daten auf Gerät B. Es gibt keinen Abgleich und keine Zusammenführung. Ohne Passwort lässt sich ein Backup nicht öffnen.

Verschlüsselt wird mit AES-256-GCM, der Schlüssel entsteht per PBKDF2-SHA-256 mit 600.000 Runden und zufälligem Salt. Der Bestand im Browser selbst ist nicht zusätzlich verschlüsselt, hier schützt die Gerätesperre.

## Fachliche Regeln

- Beträge sind ganze Cent.
- Der Monatsplan rechnet jeden Rhythmus auf Monat oder Jahr um (52 Wochen, 12 Monate, 4 Quartale, 2 Halbjahre).
- Das Nettovermögen nutzt je Posten den letzten Stand bis zum jeweiligen Tag. Kredite zählen negativ.
- Ein zweiter Stand am selben Tag ersetzt den ersten.
- Daten aus der ersten Version (Einzelbuchungen) wandelt `src/db/migrate.ts` beim Öffnen und beim Einspielen alter Backups um.

Steuerliche Texte und Beträge stehen in `src/lib/glossary.ts` und `src/lib/assets.ts`. Bei Gesetzesänderungen beide anpassen und `TAX_STATUS` aktualisieren.

## Aufbau

| Ordner | Inhalt |
|---|---|
| `src/lib` | Rechenlogik ohne Oberfläche |
| `src/db` | Datenbank, Backup, Umwandlung alter Daten |
| `src/export` | Export als PDF, Excel und CSV |
| `src/pages`, `src/ui` | Seiten und Bausteine |
| `tests`, `e2e` | Logik- und Browsertests |

Schemaänderungen immer als neue Dexie-Version in `src/db/db.ts` ergänzen, `DB_VERSION` erhöhen und ältere Backups in `src/db/backup.ts` umwandeln.

**Echte Finanzdaten, Exporte und Backups gehören nie ins Repository.** `.gitignore` schließt sie aus.
