import type { Category } from './types'

export const SAVING: [string, string] = ['cat-sparen', 'Sparen & Investieren']
const list: [id: string, name: string][] = [
  ['cat-wohnen', 'Wohnen'],
  ['cat-lebensmittel', 'Lebensmittel'],
  ['cat-mobilitaet', 'Mobilität'],
  ['cat-versicherung', 'Versicherungen & Vorsorge'],
  ['cat-abos', 'Abos & Medien'],
  ['cat-freizeit', 'Freizeit'],
  ['cat-einkaeufe', 'Einkäufe'],
  ['cat-gesundheit', 'Gesundheit'],
  ['cat-familie', 'Familie & Bildung'],
  ['cat-finanzen', 'Bank & Kredite'],
  SAVING,
  ['cat-sonstige-ausgaben', 'Sonstiges'],
]
export const defaultCategories = (): Category[] => list.map(([id, name], sort) => ({ id, name, sort }))
