import { strToU8, zipSync } from 'fflate'
import { TITLE, type Report } from './report'

/* Kleiner Excel-Schreiber: genau die Teile des Formats, die der Export braucht. */
type Style = { bold?: boolean; size?: number; color?: string; fill?: string; format?: string; align?: 'right'; line?: boolean; wrap?: boolean; indent?: number }
type Cell = { v: string | number; s?: Style } | null
interface Sheet { name: string; widths: number[]; rows: Cell[][]; merges?: string[]; heights?: Record<number, number>; freeze?: number; filter?: string; bars?: string[]; landscape?: boolean; onePage?: boolean; repeat?: number }

const GREEN = 'FF17614A'
const SOFT = 'FFDFECE5'
const ZEBRA = 'FFF4F5F2'
const MUTED = 'FF5A655E'
const EURO = '#,##0.00\\ "€"'

// In XML 1.0 verbotene Steuerzeichen würden die Datei unlesbar machen.
// eslint-disable-next-line no-control-regex
const esc = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const col = (i: number): string => (i >= 26 ? col(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26))

function workbook(sheets: Sheet[], created: string): Uint8Array {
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
    put(`xl/worksheets/sheet${n + 1}.xml`, `<worksheet ${ns}><sheetPr><tabColor rgb="${GREEN}"/><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView showGridLines="0"${n ? '' : ' tabSelected="1"'} workbookViewId="0">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="17" customHeight="1"/><cols>${s.widths.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows}</sheetData>${s.filter ? `<autoFilter ref="${s.filter}"/>` : ''}${s.merges?.length ? `<mergeCells count="${s.merges.length}">${s.merges.map((m) => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}${(s.bars ?? []).map((b, i) => `<conditionalFormatting sqref="${b}"><cfRule type="dataBar" priority="${i + 1}"><dataBar><cfvo type="num" val="0"/><cfvo type="num" val="1"/><color rgb="FF9CCDB8"/></dataBar></cfRule></conditionalFormatting>`).join('')}<pageMargins left="0.5" right="0.5" top="0.6" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="${s.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="${s.onePage ? 1 : 0}"/><headerFooter><oddFooter>&amp;LExportiert am ${created}&amp;RSeite &amp;P von &amp;N</oddFooter></headerFooter></worksheet>`)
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

/** Grüner Titelbalken und Zeile mit Exportdatum über `n` Spalten */
function banner(title: string, sub: string, n: number) {
  const fill = (s: Style, v: string): Cell[] => Array.from({ length: n }, (_, i) => ({ v: i ? '' : v, s }))
  return {
    rows: [fill({ bold: true, size: 18, color: 'FFFFFFFF', fill: GREEN, indent: 1 }, title), fill({ color: 'FFFFFFFF', fill: GREEN, indent: 1 }, sub), []] as Cell[][],
    merges: [`A1:${col(n - 1)}1`, `A2:${col(n - 1)}2`],
    heights: { 0: 32, 1: 22 } as Record<number, number>,
  }
}
const header = (labels: string[], right: number[] = []): Cell[] => labels.map((v, i) => ({ v, s: { bold: true, color: GREEN, fill: SOFT, align: right.includes(i) ? 'right' : undefined } }))
const amount = (c: number, extra: Style = {}): Cell => ({ v: c / 100, s: { format: EURO, align: 'right', color: c < 0 ? 'FFB3382C' : undefined, line: true, ...extra } })

export function toXlsx(r: Report): Uint8Array {
  const sub = `Exportiert am ${r.exported}`
  const sheets: Sheet[] = []
  const text = (v: string, s: Style = {}): Cell => ({ v, s: { line: true, ...s } })
  const strong: Style = { bold: true, fill: SOFT }

  const o = banner(TITLE, sub, 4)
  const bars: string[] = []
  const heading = (v: string) => { o.rows.push([{ v, s: { bold: true, size: 13 } }]); o.heights[o.rows.length - 1] = 24 }
  if (r.plan) {
    const { month: m, year: y } = r.plan
    heading('Einnahmen und Ausgaben')
    o.rows.push(header(['', 'Pro Monat', 'Pro Jahr'], [1, 2]))
    o.rows.push([text('Einnahmen'), amount(m.income), amount(y.income)], [text('Fixkosten'), amount(-m.fixed), amount(-y.fixed)], [text('Budgets'), amount(-m.budget), amount(-y.budget)])
    o.rows.push([text(m.left < 0 ? 'Es fehlen' : 'Übrig', strong), amount(m.left, strong), amount(y.left, strong)], [])
    if (m.groups.length) {
      heading('Ausgaben nach Kategorie im Monat')
      o.rows.push(header(['Kategorie', 'Fixkosten', 'Budgets', 'Anteil'], [1, 2, 3]))
      const start = o.rows.length + 1
      for (const g of m.groups) o.rows.push([text(g.name), amount(g.fixed), amount(g.budget), { v: g.total / (m.expense || 1), s: { format: '0%', align: 'right', line: true } }])
      bars.push(`D${start}:D${o.rows.length}`)
      o.rows.push([])
    }
  }
  if (r.assets) {
    heading('Vermögen')
    for (const g of r.assets.groups) o.rows.push([text(g.title), amount(g.total)])
    o.rows.push([text('Nettovermögen', strong), amount(r.assets.total, strong)], [])
  }
  if (r.exemptions) {
    heading('Freistellungsaufträge')
    o.rows.push([text('Höchstbetrag'), amount(r.exemptions.limit)], [text('Verteilt'), amount(r.exemptions.used)], [text('Noch frei', strong), amount(r.exemptions.free, strong)])
  }
  sheets.push({ name: 'Übersicht', widths: [36, 18, 18, 16], ...o, bars, onePage: true })

  if (r.plan) {
    const p = banner('Monatsplan', sub, 7)
    p.rows.push(header(['Art', 'Bezeichnung', 'Kategorie', 'Rhythmus', 'Betrag', 'Pro Monat', 'Pro Jahr'], [4, 5, 6]))
    p.heights[3] = 22
    r.plan.sections.flatMap((s) => s.rows).forEach((x, i) => {
      const s: Style = { line: true, fill: i % 2 ? ZEBRA : undefined }
      p.rows.push([x.kind, x.name, x.category, x.rhythm].map((v): Cell => ({ v, s })).concat([x.amount, x.month, x.year].map((c) => amount(c, s))))
    })
    sheets.push({ name: 'Monatsplan', widths: [14, 32, 30, 18, 16, 16, 16], ...p, freeze: 4, repeat: 4, filter: p.rows.length > 4 ? `A4:G${p.rows.length}` : undefined, landscape: true })
  }
  if (r.assets) {
    const a = banner('Vermögen', sub, 7)
    for (const g of r.assets.groups) {
      a.rows.push(header([g.title, 'Art', 'Institut', 'Zinssatz', 'Zins/Laufzeit bis', 'Stand', 'Wert'], [3, 4, 5, 6]))
      for (const x of g.rows) a.rows.push([text(x.name), text(x.type, { color: MUTED }), text(x.institution), text(x.rate, { align: 'right' }), text(x.until, { align: 'right' }), text(x.date, { color: MUTED, align: 'right' }), amount(x.amount)])
      a.rows.push([text('Summe', { bold: true }), ...['', '', '', '', ''].map((v) => text(v)), amount(g.total, { bold: true })], [])
    }
    a.rows.push([text('Nettovermögen', strong), ...['', '', '', '', ''].map((v) => text(v, strong)), amount(r.assets.total, strong)])
    sheets.push({ name: 'Vermögen', widths: [34, 16, 30, 12, 18, 14, 18], ...a, landscape: true })
  }
  if (r.goals) {
    const g = banner('Sparziele', sub, 7)
    g.rows.push(header(['Bezeichnung', 'Zielbetrag', 'Gespart', 'Fortschritt', 'Fehlt', 'Bis', 'Nötig im Monat'], [1, 2, 3, 4, 5, 6]))
    const start = g.rows.length + 1
    for (const x of r.goals.rows) g.rows.push([text(x.name), amount(x.target), amount(x.saved), { v: x.ratio, s: { format: '0%', align: 'right', line: true } }, amount(x.missing), text(x.due, { align: 'right' }), x.monthly === null ? text(x.note, { align: 'right', color: MUTED }) : amount(x.monthly, { bold: true })])
    const bars = [`D${start}:D${g.rows.length}`]
    if (r.goals.balance.length) {
      g.rows.push([], header(['Vergleich mit dem Monatsplan', 'Betrag'], [1]))
      for (const x of r.goals.balance) g.rows.push([text(x.label), amount(x.value)])
      if (r.goals.verdict) g.rows.push([], [{ v: r.goals.verdict, s: { bold: true } }])
    }
    sheets.push({ name: 'Sparziele', widths: [40, 16, 16, 14, 16, 14, 18], ...g, bars, landscape: true })
  }
  if (r.exemptions) {
    const f = banner('Freistellungsaufträge', sub, 2)
    f.rows.push(header(['Institut', 'Betrag'], [1]))
    for (const x of r.exemptions.rows) f.rows.push([text(x.institution), amount(x.amount)])
    f.rows.push([text('Verteilt', { bold: true }), amount(r.exemptions.used, { bold: true })], [text('Höchstbetrag'), amount(r.exemptions.limit)], [text('Noch frei', strong), amount(r.exemptions.free, strong)])
    sheets.push({ name: 'Freistellung', widths: [48, 20], ...f })
  }
  return workbook(sheets, r.exportedDate)
}
