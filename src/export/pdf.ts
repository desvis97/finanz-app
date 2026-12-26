import { jsPDF } from 'jspdf'
import autoTable, { type CellHookData, type UserOptions } from 'jspdf-autotable'
import regularUrl from '../assets/fonts/NotoSans-Regular.ttf?url'
import boldUrl from '../assets/fonts/NotoSans-Bold.ttf?url'
import { formatEuro, formatPercent } from '../lib/money'
import { TITLE, type Report } from './report'

type RGB = [number, number, number]
const GREEN: RGB = [23, 97, 74]
const SOFT: RGB = [223, 236, 229]
const FIXED: RGB = [37, 125, 224]
const BUDGET: RGB = [244, 114, 48]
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
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  // Eigene Schrift, da die Standardschriften z. B. ł, ş und das Minuszeichen nicht kennen
  for (const [url, style] of [[regularUrl, 'normal'], [boldUrl, 'bold']]) {
    doc.addFileToVFS(`noto-${style}.ttf`, await base64(url))
    doc.addFont(`noto-${style}.ttf`, 'noto', style)
  }
  doc.setProperties({ title: `${TITLE} ${r.exportedDate}` })
  const put = (s: string, x: number, y: number, size: number, color: RGB, bold = false, align: 'left' | 'right' = 'left') => {
    doc.setFont('noto', bold ? 'bold' : 'normal').setFontSize(size).setTextColor(...color)
    doc.text(s, x, y, { align })
  }

  doc.setFillColor(...GREEN).rect(0, 0, 210, 34, 'F')
  put(TITLE, M, 16, 20, [255, 255, 255], true)
  put([r.plan && 'Monatsplan', r.assets && 'Vermögen', r.goals && 'Sparziele', r.exemptions && 'Freistellungsaufträge'].filter(Boolean).join(' · '), M, 25, 10, [255, 255, 255])
  put('Exportiert am', 210 - M, 15, 8, SOFT, false, 'right')
  put(r.exported, 210 - M, 21, 10, [255, 255, 255], true, 'right')
  let y = 44

  const tiles: [string, number][] = []
  if (r.plan) tiles.push(['Einnahmen im Monat', r.plan.month.income], ['Ausgaben im Monat', -r.plan.month.expense], [r.plan.month.left < 0 ? 'Es fehlen im Monat' : 'Übrig im Monat', r.plan.month.left])
  if (r.assets) tiles.push(['Nettovermögen', r.assets.total])
  if (r.exemptions && tiles.length < 4) tiles.push(['Freistellung noch frei', r.exemptions.free])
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

  const total: UserOptions = { showFoot: 'lastPage', footStyles: { fontStyle: 'bold', textColor: TEXT } }

  if (r.plan) {
    const { groups, expense } = r.plan.month
    if (groups.length) {
      heading('Ausgaben nach Kategorie im Monat')
      table({
        head: [['Kategorie', '', { content: 'Fixkosten', styles: right }, { content: 'Budgets', styles: right }, { content: 'Anteil', styles: right }]],
        body: groups.map((g) => [g.name, '', formatEuro(g.fixed), formatEuro(g.budget), formatPercent(g.total / (expense || 1), 0)]),
        columnStyles: { 0: { cellWidth: 52 }, 2: { ...right, cellWidth: 27 }, 3: { ...right, cellWidth: 27 }, 4: { ...right, cellWidth: 17, textColor: MUTED } },
        didDrawCell: (d) => {
          if (d.section !== 'body' || d.column.index !== 1) return
          const g = groups[d.row.index]
          const scale = (d.cell.width - 4) / groups[0].total
          const top = d.cell.y + d.cell.height / 2 - 1
          doc.setFillColor(...FIXED).rect(d.cell.x + 2, top, g.fixed * scale, 2, 'F')
          doc.setFillColor(...BUDGET).rect(d.cell.x + 2 + g.fixed * scale, top, g.budget * scale, 2, 'F')
        },
      })
      y -= 5
      doc.setFillColor(...FIXED).rect(M + 2, y - 2, 2.5, 2.5, 'F')
      put('Fixkosten', M + 6, y + 0.3, 8, MUTED)
      doc.setFillColor(...BUDGET).rect(M + 25, y - 2, 2.5, 2.5, 'F')
      put('Budgets', M + 29, y + 0.3, 8, MUTED)
      y += 12
    }
    for (const s of r.plan.sections) {
      heading(s.title)
      const income = s.title === 'Einnahmen'
      table({
        head: [['Bezeichnung', income ? '' : 'Kategorie', 'Rhythmus', { content: 'Betrag', styles: right }, { content: 'Pro Monat', styles: right }]],
        body: s.rows.map((x) => [x.name, x.category, x.rhythm, formatEuro(x.amount), formatEuro(x.month)]),
        foot: [['Summe', '', '', '', { content: formatEuro(s.month), styles: right }]], ...total,
        columnStyles: { 1: { cellWidth: 48, textColor: MUTED }, 2: { cellWidth: 28, textColor: MUTED }, 3: { ...right, cellWidth: 27 }, 4: { ...right, cellWidth: 27 } },
      })
    }
  }

  if (r.assets) {
    heading('Vermögen')
    for (const g of r.assets.groups) {
      table({
        head: [[g.title, 'Institut', { content: 'Zinssatz', styles: right }, 'Stand', { content: 'Wert', styles: right }]],
        body: g.rows.map((x) => [x.name, x.institution, x.rate, x.date, formatEuro(x.amount)]),
        foot: [['Summe', '', '', '', { content: formatEuro(g.total), styles: { ...right, textColor: g.total < 0 ? LOSS : TEXT } }]], ...total,
        columnStyles: { 1: { cellWidth: 48, textColor: MUTED }, 2: { ...right, cellWidth: 20 }, 3: { cellWidth: 25, textColor: MUTED }, 4: { ...right, cellWidth: 32 } },
        didParseCell: redNegative(4, g.rows.map((x) => x.amount)),
      })
      y -= 5
    }
    table({ body: [['Nettovermögen', formatEuro(r.assets.total)]], bodyStyles: { fontStyle: 'bold', fontSize: 10, fillColor: SOFT }, columnStyles: { 1: right } })
  }

  if (r.goals) {
    const g = r.goals
    heading('Sparziele', 40)
    table({
      head: [['Bezeichnung', ...['Ziel', 'Gespart', '', 'Fehlt', 'Bis', 'Nötig im Monat'].map((content) => ({ content, styles: right }))]],
      body: g.rows.map((x) => [x.name, formatEuro(x.target), formatEuro(x.saved), formatPercent(x.ratio, 0), formatEuro(x.missing), x.due, x.monthly === null ? x.note : formatEuro(x.monthly)]),
      columnStyles: { 1: { ...right, cellWidth: 27 }, 2: { ...right, cellWidth: 27 }, 3: { ...right, cellWidth: 15, textColor: MUTED }, 4: { ...right, cellWidth: 27 }, 5: { ...right, cellWidth: 22, textColor: MUTED }, 6: { ...right, cellWidth: 28, fontStyle: 'bold' } },
    })
    if (g.balance.length) {
      y -= 4
      table({
        body: g.balance.map((x) => [x.label, formatEuro(x.value)]),
        ...(g.verdict && { foot: [[{ content: g.verdict, colSpan: 2 }]], ...total }),
        columnStyles: { 0: { textColor: MUTED }, 1: { ...right, cellWidth: 40 } }, didParseCell: redNegative(1, g.balance.map((x) => x.value)),
      })
    }
  }

  if (r.exemptions) {
    const e = r.exemptions
    heading('Freistellungsaufträge', 45)
    table({
      head: [['Institut', { content: 'Betrag', styles: right }]],
      body: e.rows.map((x) => [x.institution, formatEuro(x.amount)]),
      foot: [['Verteilt', { content: formatEuro(e.used), styles: right }], ['Höchstbetrag', { content: formatEuro(e.limit), styles: right }], ['Noch frei', { content: formatEuro(e.free), styles: { ...right, textColor: e.free < 0 ? LOSS : TEXT } }]], ...total,
      columnStyles: { 1: { ...right, cellWidth: 40 } },
    })
  }

  const pages = doc.getNumberOfPages()
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setDrawColor(...LINE).setLineWidth(0.2).line(M, 284, 210 - M, 284)
    put(`${TITLE} · Exportiert am ${r.exported}`, M, 289, 7.5, MUTED)
    put(`Seite ${i} von ${pages}`, 210 - M, 289, 7.5, MUTED, false, 'right')
  }
  return new Uint8Array(doc.output('arraybuffer'))
}
