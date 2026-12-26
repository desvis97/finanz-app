import { jsPDF } from 'jspdf'
import autoTable, { type CellHookData, type UserOptions } from 'jspdf-autotable'
import regularUrl from '../assets/fonts/NotoSans-Regular.ttf?url'
import boldUrl from '../assets/fonts/NotoSans-Bold.ttf?url'
import { formatDate } from '../lib/date'
import { formatEuro, formatPercent } from '../lib/money'
import { reportFacts, TITLE, type Report } from './report'

type RGB = [number, number, number]
const GREEN: RGB = [23, 97, 74]
const SOFT: RGB = [223, 236, 229]
const TEXT: RGB = [26, 33, 29]
const MUTED: RGB = [90, 101, 94]
const LOSS: RGB = [179, 56, 44]
const LINE: RGB = [218, 223, 215]
const M = 15 // Seitenrand in mm
const W = 210 - 2 * M

async function base64(url: string) {
  const b = new Uint8Array(await (await fetch(url)).arrayBuffer())
  let s = ''
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000))
  return btoa(s)
}

export async function toPdf(r: Report): Promise<Uint8Array> {
  const f = reportFacts(r)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  // Eigene Schrift, da die Standardschriften z. B. ł, ş und das Minuszeichen nicht kennen
  for (const [url, style] of [[regularUrl, 'normal'], [boldUrl, 'bold']]) {
    doc.addFileToVFS(`noto-${style}.ttf`, await base64(url))
    doc.addFont(`noto-${style}.ttf`, 'noto', style)
  }
  doc.setProperties({ title: `${TITLE} ${f.period}` })
  const put = (s: string, x: number, y: number, size: number, color: RGB, bold = false, align: 'left' | 'right' = 'left') => {
    doc.setFont('noto', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...color)
    doc.text(s, x, y, { align })
  }

  doc.setFillColor(...GREEN).rect(0, 0, 210, 34, 'F')
  put(TITLE, M, 16, 20, [255, 255, 255], true)
  put(r.rows ? `${f.period} · ${r.account}` : 'Vermögenswerte', M, 25, 10, [255, 255, 255])
  put('Exportiert am', 210 - M, 15, 8, SOFT, false, 'right')
  put(f.exported, 210 - M, 21, 10, [255, 255, 255], true, 'right')
  let y = 44

  const tiles: [string, number][] = []
  if (r.income !== null) tiles.push(['Einnahmen', r.income])
  if (r.expense !== null) tiles.push(['Ausgaben', -r.expense])
  if (f.surplus !== null) tiles.push(['Überschuss', f.surplus])
  if (r.assets) tiles.push([`Nettovermögen ${formatDate(r.assets.date)}`, r.assets.total])
  if (tiles.length) {
    const w = (W - (tiles.length - 1) * 4) / tiles.length
    tiles.forEach(([label, v], i) => {
      const x = M + i * (w + 4)
      doc.setDrawColor(...LINE).setLineWidth(0.3).roundedRect(x, y, w, 20, 2, 2, 'S')
      put(label, x + 4, y + 7, 8, MUTED)
      put(formatEuro(v), x + 4, y + 15, 12, v < 0 ? LOSS : TEXT, true)
    })
    y += 30
  }

  const base: UserOptions = {
    theme: 'plain', margin: { left: M, right: M, top: 18, bottom: 18 }, rowPageBreak: 'avoid',
    styles: { font: 'noto', fontSize: 8.5, textColor: TEXT, cellPadding: { top: 1.8, bottom: 1.8, left: 2, right: 2 }, lineColor: LINE, lineWidth: { bottom: 0.2 }, overflow: 'linebreak', valign: 'middle' },
    headStyles: { fillColor: SOFT, textColor: GREEN, fontStyle: 'bold', lineWidth: 0 },
  }
  const table = (o: UserOptions) => { autoTable(doc, { ...base, startY: y, ...o }); y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10 }
  // Überschrift nie allein ans Seitenende setzen
  const heading = (s: string, need = 30) => { if (y + need > 279) { doc.addPage(); y = 20 } put(s, M, y, 12, TEXT, true); y += 3 }
  const right = { halign: 'right' as const }
  const redNegative = (column: number, values: number[]) => (d: CellHookData) => { if (d.section === 'body' && d.column.index === column && values[d.row.index] < 0) d.cell.styles.textColor = LOSS }

  for (const c of r.categories) {
    const total = c.list.reduce((s, x) => s + x.amount, 0)
    heading(c.title)
    table({
      head: [['Kategorie', '', { content: 'Betrag', styles: right }, { content: 'Anteil', styles: right }]],
      body: c.list.map((x) => [x.name, '', formatEuro(x.amount), formatPercent(x.amount / total, 0)]),
      columnStyles: { 0: { cellWidth: 58 }, 2: { ...right, cellWidth: 32, fontStyle: 'bold' }, 3: { ...right, cellWidth: 18, textColor: MUTED } },
      didDrawCell: (d) => {
        if (d.section !== 'body' || d.column.index !== 1) return
        doc.setFillColor(...GREEN).rect(d.cell.x + 2, d.cell.y + d.cell.height / 2 - 1, Math.max(0.5, (d.cell.width - 4) * (c.list[d.row.index].amount / c.list[0].amount)), 2, 'F')
      },
    })
  }

  if (r.assets) {
    heading(`Vermögenswerte am ${formatDate(r.assets.date)}`)
    for (const g of r.assets.groups) {
      table({
        head: [[g.title, 'Details', { content: 'Wert', styles: right }]],
        body: g.rows.map((x) => [x.name, x.detail, formatEuro(x.amount)]),
        foot: [['Summe', '', { content: formatEuro(g.total), styles: right }]], showFoot: 'lastPage',
        footStyles: { fontStyle: 'bold', textColor: g.total < 0 ? LOSS : TEXT },
        columnStyles: { 0: { cellWidth: 52 }, 1: { textColor: MUTED }, 2: { ...right, cellWidth: 34 } },
        didParseCell: redNegative(2, g.rows.map((x) => x.amount)),
      })
      y -= 5
    }
    table({ body: [['Nettovermögen', formatEuro(r.assets.total)]], bodyStyles: { fontStyle: 'bold', fontSize: 10, fillColor: SOFT }, columnStyles: { 1: right } })
  }

  if (r.rows) {
    heading(`Buchungen (${r.rows.length})`)
    if (r.rows.length)
      table({
        head: [['Datum', 'Beschreibung', 'Kategorie', 'Konto', { content: 'Betrag', styles: right }]],
        body: r.rows.map((x) => [formatDate(x.date), [x.payee, x.note].filter(Boolean).join('\n') || x.type, x.category || x.type, x.account, formatEuro(x.amount)]),
        alternateRowStyles: { fillColor: [248, 249, 247] },
        columnStyles: { 0: { cellWidth: 21 }, 2: { cellWidth: 43 }, 3: { cellWidth: 34 }, 4: { ...right, cellWidth: 27 } },
        didParseCell: redNegative(4, r.rows.map((x) => x.amount)),
      })
    else put('Keine Buchungen im gewählten Zeitraum.', M, y + 5, 9, MUTED)
  }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setDrawColor(...LINE).setLineWidth(0.2).line(M, 284, 210 - M, 284)
    put(`${TITLE} · Exportiert am ${f.exported}`, M, 289, 7.5, MUTED)
    put(`Seite ${i} von ${pages}`, 210 - M, 289, 7.5, MUTED, false, 'right')
  }
  return new Uint8Array(doc.output('arraybuffer'))
}
