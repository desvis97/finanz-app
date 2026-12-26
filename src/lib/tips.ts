import type { Data } from '../data'
import { SAVING } from '../db/categories'
import { formatDate, type ISODate } from './date'
import type { TermId } from './glossary'
import { formatEuro, formatPercent } from './money'
import type { Overview } from './overview'

export type TipPage = '/plan' | '/vermoegen' | '/freistellung'
export interface Tip {
  /** Bleibt nach dem Ausblenden verborgen, solange die ID gleich bleibt */
  id: string
  page: TipPage
  text: string
  term?: TermId
  /** Nur auf der eigenen Seite, nicht auf der Übersicht */
  local?: boolean
}

export const MIN_RESERVE = 3
export const MAX_FIXED = 0.5

/** Passende Tipps, der wichtigste zuerst */
export function tips(d: Pick<Data, 'items' | 'assets' | 'exemptions'>, o: Overview, today: ISODate): Tip[] {
  const p = o.plan
  const end = o.ending[0]?.asset
  const fixed = end?.type === 'festgeld' || !!end?.stairs
  const over = end && end.until! < today
  const out: (Tip | false)[] = [
    !!end && { id: `ende-${end.id}-${end.until}${over ? '-vorbei' : ''}`, page: '/vermoegen', term: end.stairs ? 'wachstumssparen' : fixed ? 'festgeld' : 'zinssatz', text: over
      ? `${fixed ? 'Die Laufzeit' : 'Der garantierte Zins'} von „${end.name}“ endete am ${formatDate(end.until!)}. ${end.stairs ? 'Trage ein, wo das Geld jetzt liegt, und lösche die Anlage oder setze sie auf 0 €.' : 'Prüfe, was jetzt gilt, und passe Zinssatz und Datum an.'}`
      : `${fixed ? 'Die Laufzeit' : 'Der garantierte Zins'} von „${end.name}“ endet am ${formatDate(end.until!)}. ${fixed ? 'Kläre rechtzeitig, ob sich das Geld automatisch neu anlegt.' : 'Danach kann der Zins sinken. Ein Vergleich kann sich lohnen.'}` },
    o.stale.length > 0 && { id: `alt-${o.stale.map((r) => r.date ?? '').sort()[0]}`, page: '/vermoegen', term: 'stand', text: `${o.stale.length === 1 ? `Der Stand von „${o.stale[0].asset.name}“ ist` : `${o.stale.length} Stände sind`} älter als 60 Tage. Aktualisiere deine Werte am besten einmal im Monat, dann stimmt auch der Verlauf.` },
    o.reserve !== null && d.assets.length > 0 && o.reserve < MIN_RESERVE && { id: 'notgroschen', page: '/vermoegen', term: 'notgroschen', text: `Dein schnell verfügbares Geld reicht für ${o.reserve.toLocaleString('de-DE', { maximumFractionDigits: 1 })} Monate. Üblich sind drei bis sechs. Es kann sich lohnen, zuerst diese Rücklage aufzubauen.` },
    o.tax.missing.length > 0 && o.tax.free > 0 && { id: `ohne-auftrag-${o.tax.missing.join('|')}`, page: '/freistellung', term: 'freistellungsauftrag', text: `Bei ${o.tax.missing.join(', ')} ist kein Freistellungsauftrag eingetragen. Du hast noch ${formatEuro(o.tax.free)} frei.` },
    o.fixedRatio !== null && o.fixedRatio > MAX_FIXED && { id: 'fixkosten', page: '/plan', term: 'fixkosten', text: `Deine Fixkosten machen ${formatPercent(o.fixedRatio, 0)} der Einnahmen aus. Als grobe Faustregel gelten höchstens 50 %. Sieh dir zuerst Abos, Versicherungen und den Stromtarif an.` },
    p.expense > 0 && p.left > 0 && !d.items.some((i) => i.categoryId === SAVING[0]) && { id: 'sparrate', page: '/plan', term: 'sparrate', text: `Im Monat bleiben ${formatEuro(p.left)} übrig. Plane davon einen festen Sparbetrag ein, am besten direkt nach dem Gehaltseingang.` },
    p.fixed > 0 && p.budget === 0 && { id: 'budgets', page: '/plan', term: 'budget', text: 'Du hast noch keine Budgets. Fang mit drei Bereichen an, zum Beispiel Lebensmittel, Mobilität und Freizeit. Eine gute Schätzung liefern die Kontoauszüge der letzten drei Monate.' },
    !d.items.length && { id: 'plan-start', page: '/plan', term: 'fixkosten', local: true, text: 'Fang einfach an: zuerst dein Gehalt, dann die Miete. Alles Weitere kannst du nach und nach ergänzen.' },
    !d.assets.length && { id: 'vermoegen-start', page: '/vermoegen', term: 'nettovermoegen', local: true, text: 'Für den Anfang genügen Girokonto und Sparkonto. Wertpapiere, Vorsorge und Kredite kannst du später ergänzen.' },
    !d.exemptions.length && !o.tax.missing.length && { id: 'freistellung-start', page: '/freistellung', term: 'freistellungsauftrag', local: true, text: 'Schau im Online-Banking nach „Freistellungsauftrag“. Dort siehst du, welchen Betrag du bei dieser Bank schon freigestellt hast.' },
  ]
  return out.filter((t): t is Tip => !!t)
}
