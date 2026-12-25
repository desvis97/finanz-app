import { describe, expect, it } from 'vitest'
import { FinanzDB } from '../src/db/db'
import { applyRules, runImport, undoImport } from '../src/db/importing'
import type { Category, ImportRun, Transaction } from '../src/db/types'
import { decodeCsv, guessMapping, mapRows, readTable, rowKey, type CsvRow } from '../src/lib/csv'
import { findDuplicates } from '../src/lib/dedupe'
import { matchRule, suggestPattern } from '../src/lib/rules'

const read = (text: string) => { const t = readTable(text); return { t, m: guessMapping(t), ...mapRows(t, guessMapping(t)) } }

describe('CSV lesen', () => {
  it('Semikolon, Kopfzeilen davor, deutsche Zahlen und mehrzeiliger Zweck', () => {
    const r = read(`"Musterbank";"Umsatzanzeige"\n"Konto:";"DE00 0000"\n"Zeitraum:";"01.01.2026 - 31.01.2026"\n\n"Buchungstag";"Wertstellung";"Auftraggeber / Begünstigter";"Verwendungszweck";"Betrag (€)"\n"05.01.2026";"06.01.2026";"Bäcker ""Müller""";"Brötchen;\nKaffee";"-1.234,56"\n"07.01.26";"07.01.2026";"Arbeit GmbH";"Lohn";"2.500,00"\n"";"";"Endsaldo";"";"99,00"\n`)
    expect(r.t.headerRow).toBe(4)
    expect(r.rows).toEqual([
      { line: 1, date: '2026-01-05', amount: -123456, payee: 'Bäcker "Müller"', purpose: 'Brötchen; Kaffee' },
      { line: 2, date: '2026-01-07', amount: 250000, payee: 'Arbeit GmbH', purpose: 'Lohn' },
    ])
    expect(r.problems).toMatchObject([{ line: 3, reason: 'Kein lesbares Datum' }])
  })
  it('genossenschaftliches Format mit Währung und Saldo', () => {
    const r = read('Bezeichnung Auftragskonto;IBAN Auftragskonto;Buchungstag;Valutadatum;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag;Waehrung;Saldo nach Buchung\nGiro;DE1;02.02.2026;03.02.2026;REWE;DE2;Kartenzahlung;Einkauf;-20,05;EUR;100,00\nGiro;DE1;02.02.2026;03.02.2026;Shop;DE2;Karte;USA;-9,00;USD;91,00')
    expect(r.rows).toEqual([{ line: 1, date: '2026-02-02', amount: -2005, payee: 'REWE', purpose: 'Einkauf' }])
    expect(r.problems[0].reason).toBe('Fremdwährung USD')
  })
  it('Komma und englische Zahlen', () =>
    expect(read('Date,Payee,Amount\n2026-01-05,"Shop, Inc","-1,234.50"\n2026-01-06,X,12.00').rows.map((r) => r.amount)).toEqual([-123450, 1200]))
  it('getrennte Soll- und Haben-Spalten', () =>
    expect(read('Datum;Text;Soll;Haben\n01.01.2026;A;5,00;\n02.01.2026;B;;7,50\n03.01.2026;C;-3,00;').rows.map((r) => r.amount)).toEqual([-500, 750, -300]))
  it('Soll/Haben-Kennzeichen', () =>
    expect(read('Datum;Text;Umsatz;Soll/Haben\n01.01.2026;A;5,00;S\n02.01.2026;B;7,50;H').rows.map((r) => r.amount)).toEqual([-500, 750]))
  it('erkennt UTF-8 und Windows-1252', () => {
    expect(decodeCsv(new TextEncoder().encode('\ufeffMüller €').buffer as ArrayBuffer)).toBe('Müller €')
    expect(decodeCsv(new Uint8Array([0x4d, 0xfc, 0x6c, 0x6c, 0x65, 0x72, 0x20, 0x80]).buffer)).toBe('Müller €')
  })
})

const row = (p: Partial<CsvRow> = {}): CsvRow => ({ line: 1, date: '2026-01-10', amount: -1000, payee: 'Bäcker', purpose: '', ...p })
const tx = (p: Partial<Transaction>): Transaction => ({ id: Math.random().toString(), type: 'expense', amount: 1000, date: '2026-01-10', accountId: 'a', createdAt: 0, ...p })
const run: ImportRun = { id: 'i', accountId: 'a', fileName: '', count: 1, createdAt: 0 }
const kinds = (rows: CsvRow[], txs: Transaction[]) => findDuplicates(rows, txs, 'a', [run], () => '').map((d) => d?.kind ?? null)

describe('Dubletten', () => {
  const imported = (r: CsvRow, p: Partial<Transaction> = {}) => tx({ importId: 'i', importKey: rowKey(r), ...p })
  it('lässt zwei gleiche Käufe am selben Tag zu', () => {
    expect(kinds([row(), row()], [])).toEqual([null, null])
    expect(kinds([row(), row()], [imported(row())])).toEqual(['exact', null])
    expect(kinds([row(), row()], [tx({})])).toEqual(['likely', null])
  })
  it('erkennt importierte Zeilen auch nach dem Bearbeiten', () =>
    expect(kinds([row()], [imported(row(), { payee: 'Anders', amount: 1, date: '2020-01-01' })])).toEqual(['exact']))
  it('verwechselt gleiche Beträge verschiedener Händler nicht', () =>
    expect(kinds([row({ payee: 'Kiosk' })], [imported(row())])).toEqual([null]))
  it('findet manuelle und Dauerbuchungen mit Tagesabweichung, aber nur in gleicher Richtung', () => {
    expect(kinds([row({ date: '2026-01-13' })], [tx({ recurringId: 'r' })])).toEqual(['likely'])
    expect(kinds([row({ date: '2026-01-16' })], [tx({})])).toEqual([null])
    expect(kinds([row({ amount: 1000 })], [tx({})])).toEqual([null])
  })
  it('ordnet die zeitlich nächste Buchung zu', () =>
    expect(kinds([row({ date: '2026-01-13' }), row({ date: '2026-01-10' })], [tx({})])).toEqual([null, 'likely']))
  it('erkennt die Gegenseite einer Umbuchung und Kreditraten als Summe', () => {
    expect(kinds([row({ amount: 1000 })], [tx({ type: 'transfer', accountId: 'b', toAccountId: 'a' })])).toEqual(['likely'])
    expect(kinds([row()], [tx({ amount: 300, groupId: 'g' }), tx({ type: 'transfer', amount: 700, groupId: 'g', loanId: 'l' })])).toEqual(['likely'])
  })
})

describe('Regeln', () => {
  const cats = new Map<string, Category>([['l', { id: 'l', name: 'L', kind: 'expense', sort: 0 }], ['m', { id: 'm', name: 'M', kind: 'expense', sort: 0 }], ['e', { id: 'e', name: 'E', kind: 'income', sort: 0 }]])
  const rules = [{ id: '1', pattern: 'Amazon', categoryId: 'l' }, { id: '2', pattern: 'amazon prime', categoryId: 'm' }, { id: '3', pattern: 'amazon', categoryId: 'e' }]
  it('nimmt den längsten Treffer passend zur Richtung', () => {
    expect(matchRule('AMAZON  Prime DE', 'expense', rules, cats)).toBe('m')
    expect(matchRule('Amazon EU', 'expense', rules, cats)).toBe('l')
    expect(matchRule('Amazon EU', 'income', rules, cats)).toBe('e')
    expect(matchRule('Rewe', 'expense', rules, cats)).toBeUndefined()
  })
  it('schlägt einen allgemeinen Suchtext vor', () => {
    expect(suggestPattern('REWE Markt 4711 Berlin')).toBe('REWE Markt')
    expect(suggestPattern('EDEKA//Hamburg/DE')).toBe('EDEKA')
  })
})

describe('Import speichern', () => {
  it('bucht, macht rückgängig und stellt wieder her', async () => {
    const d = new FinanzDB('import')
    await d.transactions.add(tx({ id: 'alt' }))
    const r = await runImport('a', 'x.csv', [{ row: row(), target: {} }, { row: row({ amount: 500 }), target: { transferAccountId: 'b' } }], d)
    expect(await d.transactions.where('importId').equals(r.id).count()).toBe(2)
    expect((await d.transactions.toArray()).find((t) => t.type === 'transfer')).toMatchObject({ accountId: 'b', toAccountId: 'a', amount: 500 })
    await d.rules.add({ id: 'r', pattern: 'bäcker', categoryId: 'cat-lebensmittel' })
    expect(await applyRules(d)).toBe(1)
    const redo = await undoImport(r, d)
    expect((await d.transactions.toArray()).map((t) => t.id)).toEqual(['alt'])
    expect(await d.imports.count()).toBe(0)
    await redo()
    expect(await d.transactions.count()).toBe(3)
  })
})
