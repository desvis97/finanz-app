import type { Category, Flow, Rule } from '../db/types'

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()

/** Der längste passende Suchtext gewinnt („amazon prime“ vor „amazon“). */
export function matchRule(text: string, flow: Flow, rules: Rule[], categories: Map<string, Category>): string | undefined {
  const hay = norm(text)
  let best: Rule | undefined
  for (const r of rules) {
    if (categories.get(r.categoryId)?.kind !== flow) continue
    const p = norm(r.pattern)
    if (p && hay.includes(p) && (!best || p.length > norm(best.pattern).length)) best = r
  }
  return best?.categoryId
}

/** Vorschlag für einen Suchtext: der Name ohne Filialnummern und Ortsangaben */
export function suggestPattern(payee: string): string {
  const words = payee.replace(/\/\/.*$/, '').trim().split(/\s+/)
  const cut = words.findIndex((w, i) => i > 0 && /\d/.test(w))
  return (cut > 0 ? words.slice(0, cut) : words).slice(0, 4).join(' ')
}
