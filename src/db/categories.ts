import type { Category, Flow } from './types'

const tree: Record<Flow, [id: string, name: string, children: string[]][]> = {
  expense: [
    ['wohnen', 'Wohnen', ['Miete', 'Nebenkosten', 'Strom & Gas', 'Internet & Telefon', 'Einrichtung']],
    ['lebensmittel', 'Lebensmittel', ['Supermarkt', 'Bäcker', 'Drogerie']],
    ['mobilitaet', 'Mobilität', ['Tanken & Laden', 'Bus & Bahn', 'Werkstatt', 'Parken']],
    ['freizeit', 'Freizeit', ['Restaurant & Café', 'Hobby & Sport', 'Kultur', 'Urlaub']],
    ['abos', 'Abos & Medien', ['Streaming', 'Software', 'Zeitungen']],
    ['einkaeufe', 'Einkäufe', ['Kleidung', 'Elektronik', 'Geschenke']],
    ['gesundheit', 'Gesundheit', ['Arzt & Apotheke', 'Fitness']],
    ['versicherung', 'Versicherungen & Vorsorge', ['Haftpflicht & Hausrat', 'Kfz-Versicherung', 'Altersvorsorge']],
    ['familie', 'Familie & Bildung', ['Kinder', 'Weiterbildung', 'Haustiere']],
    ['finanzen', 'Bank & Finanzen', ['Gebühren', 'Kreditzinsen', 'Steuern']],
    ['sonstige-ausgaben', 'Sonstige Ausgaben', []],
  ],
  income: [
    ['gehalt', 'Gehalt', ['Bonus & Sonderzahlung']],
    ['nebeneinkunft', 'Nebeneinkünfte', []],
    ['kapital', 'Kapitalerträge', ['Dividenden', 'Zinsen']],
    ['erstattung', 'Erstattungen', []],
    ['staat', 'Staatliche Leistungen', []],
    ['sonstige-einnahmen', 'Sonstige Einnahmen', []],
  ],
}

const slug = (s: string) =>
  s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-')

export function defaultCategories(): Category[] {
  const out: Category[] = []
  for (const kind of ['expense', 'income'] as const)
    tree[kind].forEach(([id, name, children], i) => {
      const parentId = 'cat-' + id
      out.push({ id: parentId, name, kind, sort: i })
      children.forEach((c, j) => out.push({ id: `${parentId}-${slug(c)}`, name: c, kind, parentId, sort: j }))
    })
  return out
}

/** Kategorien, auf die automatische Buchungen verweisen (falls noch vorhanden) */
export const CAT = {
  fees: 'cat-finanzen-gebuehren',
  interest: 'cat-finanzen-kreditzinsen',
  taxes: 'cat-finanzen-steuern',
  dividend: 'cat-kapital-dividenden',
}
