import { strToU8, zipSync } from 'fflate'
import { formatDate, type ISODate } from '../lib/date'
import { reportFacts, TITLE, type Report } from './report'

/* Kleiner Excel-Schreiber: genau die Teile des Formats, die der Export braucht. */
type Style = { bold?: boolean; size?: number; color?: string; fill?: string; format?: string; align?: 'right' | 'center'; line?: boolean; wrap?: boolean; indent?: number }
type Cell = { v: string | number; s?: Style } | null
interface Sheet { name: string; widths: number[]; rows: Cell[][]; merges?: string[]; heights?: Record<number, number>; freeze?: number; filter?: string; bars?: string[]; landscape?: boolean; onePage?: boolean; repeat?: number }

const GREEN = 'FF17614A'
const SOFT = 'FFDFECE5'
const ZEBRA = 'FFF4F5F2'
const MUTED = 'FF5A655E'
const EURO = '#,##0.00\\ "€"'
const DATE = 'dd\\.mm\\.yyyy'

// In XML 1.0 verbotene Steuerzeichen würden die Datei unlesbar machen.
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))
const serial = (d: ISODate) => (Date.parse(d) - Date.UTC(1899, 11, 30)) / 864e5

function workbook(sheets: Sheet[], created: Date): Uint8Array {
  const reg = (init: string[]) => { const l = [...init]; return { l, id: (x: string) => { const i = l.indexOf(x); return i >= 0 ? i : l.push(x) - 1 } } }
  const font = (s: Style) => `<font>${s.bold ? '<b/>' : ''}<sz val="${s.size ?? 11}"/><color rgb="${s.color ?? 'FF1A211D'}"/><name val="Calibri"/><family val="2"/></font>`
  const fonts = reg([font({})])
  const fills = reg(['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'])
  const borders = reg(['<border><left/><right/><top/><bottom/><diagonal/></border>'])
  const formats = reg([])
  const xfs = reg(['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'])
  const style = (s?: Style) => {
    if (!s) return 0
    const fill = s.fill ? fills.id(`<fill><patternFill patternType="solid"><fgColor rgb="${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0
    const border = s.line ? borders.id('<border><left/><right/><top/><bottom style="thin"><color rgb="FFDADFD7"/></bottom><diagonal/></border>') : 0
    const align = `<alignment vertical="center"${s.align ? ` horizontal="${s.align}"` : s.indent ? ` horizontal="left" indent="${s.indent}"` : ''}${s.wrap ? ' wrapText="1"' : ''}/>`
    return xfs.id(`<xf numFmtId="${s.format ? 164 + formats.id(s.format) : 0}" fontId="${fonts.id(font(s))}" fillId="${fill}" borderId="${border}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align}</xf>`)
  }
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
  const ns = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"'
  const files: Record<string, Uint8Array> = {}
  const put = (p: string, x: string) => { files[p] = strToU8(head + x) }
  sheets.forEach((s, n) => {
    const rows = s.rows.map((r, i) => {
      const cells = r.map((c, j) => !c ? '' : typeof c.v === 'number'
        ? `<c r="${col(j)}${i + 1}" s="${style(c.s)}"><v>${c.v}</v></c>`
        : c.v === '' ? `<c r="${col(j)}${i + 1}" s="${style(c.s)}"/>`
        : `<c r="${col(j)}${i + 1}" s="${style(c.s)}" t="inlineStr"><is><t xml:space="preserve">${esc(c.v.slice(0, 32000))}</t></is></c>`).join('')
      const h = s.heights?.[i]
      return `<row r="${i + 1}"${h ? ` ht="${h}" customHeight="1"` : ''}>${cells}</row>`
    }).join('')
    const pane = s.freeze ? `<pane ySplit="${s.freeze}" topLeftCell="A${s.freeze + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft"/>` : ''
    put(`xl/worksheets/sheet${n + 1}.xml`, `<worksheet ${ns}><sheetPr><tabColor rgb="${GREEN}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${n ? '' : ' tabSelected="1"'} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="17" customHeight="1"/><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${s.filter ? `<autoFilter ref="${s.filter}"/>` : ''}${s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${(s.bars ?? []).map((b, i) => `<conditionalFormatting sqref="${b}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="num" val="1"/><color rgb="FF9CCDB8"/></dataBar></cfRule></conditionalFormatting>`).join('')}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${s.onePage ? 1 : 0}"/><headerFooter><oddFooter>&amp;LExportiert am ${formatDate(localIso(created))}&amp;RSeite &amp;P von &amp;N</oddFooter></headerFooter></worksheet>`)
  })
  const names = sheets.flatMap((s, i) => [
    ...(s.filter ? [`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">'${s.name}'!${s.filter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2')}</definedName>`] : []),
    ...(s.repeat ? [`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${s.name}'!$${s.repeat}:$${s.repeat}</definedName>`] : []),
  ])
  const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
  const list = (tag: string, l: string[]) => `<${tag} count="${l.length}">${l.join('')}</${tag}>`
  put('xl/workbook.xml', `<workbook ${ns} xmlns:r="${rel}"><sheets>${sheets.map((s, i) => `<sheet name="${esc(s.name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${names.length ? `<definedNames>${names.join('')}</definedNames>` : ''}</workbook>`)
  put('xl/_rels/workbook.xml.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`)
  put('xl/styles.xml', `<styleSheet ${ns}>${formats.l.length ? list('numFmts', formats.l.map((f, i) => `<numFmt numFmtId="${164 + i}" formatCode="${esc(f)}"/>`)) : ''}${list('fonts', fonts.l)}${list('fills', fills.l)}${list('borders', borders.l)}<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>${list('cellXfs', xfs.l)}<cellStyles count="1"><cellStyle name="Standard" xfId="0" builtinId="0"/></cellStyles></styleSheet>`)
  put('_rels/.rels', `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`)
  put('[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`)
  return zipSync(files)
}
const localIso = (d: Date): ISODate => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Grüner Titelbalken und Zeile mit Exportdatum über `n` Spalten */
function banner(title: string, sub: string, n: number) {
  const fill = (s: Style, v: string): Cell[] => Array.from({ length: n }, (_, i) => ({ v: i ? '' : v, s }))
  return {
    rows: [fill({ bold: true, size: 18, color: 'FFFFFFFF', fill: GREEN, indent: 1 }, title), fill({ color: 'FFFFFFFF', fill: GREEN, indent: 1 }, sub), []] as Cell[][],
    merges: [`A1:${col(n - 1)}1`, `A2:${col(n - 1)}2`],
    heights: { 0: 32, 1: 22 } as Record<number, number>,
  }
}
const header = (labels: string[], right: number[] = [], indent = -1): Cell[] => labels.map((v, i) => ({ v, s: { bold: true, color: GREEN, fill: SOFT, align: right.includes(i) ? 'right' : undefined, indent: i === indent ? 1 : undefined } }))
const amount = (c: number, extra: Style = {}): Cell => ({ v: c / 100, s: { format: EURO, align: 'right', color: c < 0 ? 'FFB3382C' : undefined, line: true, ...extra } })

export function toXlsx(r: Report): Uint8Array {
  const f = reportFacts(r)
  const sub = `Exportiert am ${f.exported}`
  const sheets: Sheet[] = []

  const o = banner(TITLE, sub, 3)
  const text = (v: string, s: Style = {}): Cell => ({ v, s: { line: true, ...s } })
  const bars: string[] = []
  const heading = (v: string) => { o.rows.push([], [{ v, s: { bold: true, size: 13 } }]); o.heights[o.rows.length - 1] = 22 }
  if (r.rows) {
    o.rows.push([text('Zeitraum', { color: MUTED }), text(f.period, { align: 'right' })], [text('Konto', { color: MUTED }), text(r.account, { align: 'right' })])
    if (r.income !== null || r.expense !== null) heading('Summen')
    if (r.income !== null) o.rows.push([text('Einnahmen'), amount(r.income)])
    if (r.expense !== null) o.rows.push([text('Ausgaben'), amount(-r.expense)])
    if (f.surplus !== null) o.rows.push([text('Überschuss', { bold: true, fill: SOFT }), amount(f.surplus, { bold: true, fill: SOFT })])
  }
  for (const c of r.categories) {
    const total = c.list.reduce((s, x) => s + x.amount, 0)
    heading(c.title)
    o.rows.push(header(['Kategorie', 'Betrag', 'Anteil'], [1, 2]))
    const start = o.rows.length + 1
    for (const x of c.list) {
      o.rows.push([text(x.name, { bold: true }), amount(x.amount, { bold: true }), { v: x.amount / total, s: { format: '0%', align: 'right', line: true } }])
      for (const y of x.children) o.rows.push([text(y.name, { color: MUTED, indent: 2 }), amount(y.amount, { color: MUTED }), text('')])
    }
    bars.push(`C${start}:C${o.rows.length}`)
  }
  if (r.assets) {
    heading(`Vermögen am ${formatDate(r.assets.date)}`)
    for (const g of r.assets.groups) o.rows.push([text(g.title), amount(g.total)])
    o.rows.push([text('Nettovermögen', { bold: true, fill: SOFT }), amount(r.assets.total, { bold: true, fill: SOFT })])
  }
  sheets.push({ name: 'Übersicht', widths: [38, 26, 16], ...o, bars, onePage: true })

  if (r.rows) {
    const b = banner('Buchungen', `${f.period} · ${r.account} · ${sub}`, 7)
    b.rows.push(header(['Datum', 'Art', 'Betrag', 'Kategorie', 'Konto', 'Empfänger', 'Notiz'], [2], 3))
    b.heights[3] = 22
    r.rows.forEach((x, i) => {
      const s: Style = { line: true, fill: i % 2 ? ZEBRA : undefined }
      b.rows.push([{ v: serial(x.date), s: { ...s, format: DATE, align: 'center' } }, { v: x.type, s }, amount(x.amount, s), ...[x.category, x.account, x.payee, x.note].map((v, j): Cell => ({ v, s: j ? s : { ...s, indent: 1 } }))])
    })
    sheets.push({ name: 'Buchungen', widths: [13, 13, 16, 46, 30, 32, 44], ...b, freeze: 4, repeat: 4, filter: r.rows.length ? `A4:G${b.rows.length}` : undefined, landscape: true })
  }
  if (r.assets) {
    const a = banner('Vermögenswerte', `Stand ${formatDate(r.assets.date)} · ${sub}`, 3)
    for (const g of r.assets.groups) {
      a.rows.push(header([g.title, 'Details', 'Wert'], [2]))
      for (const x of g.rows) a.rows.push([text(x.name), text(x.detail, { color: MUTED }), amount(x.amount)])
      a.rows.push([text('Summe', { bold: true }), text(''), amount(g.total, { bold: true })], [])
    }
    a.rows.push([text('Nettovermögen', { bold: true, fill: SOFT }), text('', { fill: SOFT }), amount(r.assets.total, { bold: true, fill: SOFT })])
    sheets.push({ name: 'Vermögen', widths: [34, 62, 18], ...a, landscape: true })
  }
  return workbook(sheets, r.createdAt)
}
