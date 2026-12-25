import { addMonths, diffDays, monthOf, monthStart, shiftMonth, today } from '../lib/date'
import { DATA_TABLES, dataTables, db as defaultDb, type FinanzDB } from './db'
import { postLoans, postRecurring } from './posting'
import { tradeTransactions, valuation } from './assets'
import type { Trade, Transaction } from './types'

/** Frei erfundene Daten. Alle IDs beginnen mit demo-, damit sie sich sauber entfernen lassen. */
export async function loadDemo(d: FinanzDB = defaultDb, now = today()) {
  const first = monthStart(shiftMonth(monthOf(now), -13))
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const day = (m: string, n: number) => `${m}-${String(n).padStart(2, '0')}`
  const months = Array.from({ length: 14 }, (_, i) => shiftMonth(monthOf(first), i))
  const txs: Transaction[] = []
  const add = (date: string, amount: number, payee: string, categoryId: string | undefined, type: 'income' | 'expense' = 'expense', accountId = 'demo-giro') => {
    if (date <= now) txs.push({ id: `demo-tx-${txs.length}`, type, amount: Math.round(amount), date, accountId, payee, categoryId, createdAt: txs.length })
  }
  months.forEach((m, i) => {
    for (const n of [3, 9, 15, 21, 27]) add(day(m, n), 4200 + rnd() * 5200, 'Supermarkt am Markt', 'cat-lebensmittel-supermarkt')
    for (const n of [6, 19]) add(day(m, n), 5500 + rnd() * 2000, 'Tankstelle Nord', 'cat-mobilitaet-tanken-laden')
    for (const n of [5, 13, 24]) add(day(m, n), 1800 + rnd() * 3500, 'Café Sonnenschein', 'cat-freizeit-restaurant-caf-')
    add(day(m, 11), 2500 + rnd() * 9000, 'Modehaus Linde', 'cat-einkaeufe-kleidung')
    add(day(m, 17), 600 + rnd() * 900, 'Bäckerei Korn', 'cat-lebensmittel-baecker', 'expense', 'demo-bar')
    if (i % 5 === 3) add(day(m, 20), 42000 + rnd() * 30000, 'Reisebüro Fernweh', 'cat-freizeit-urlaub')
    if (i % 6 === 2) add(day(m, 8), 9000 + rnd() * 9000, 'Finanzamt Erstattung', 'cat-erstattung', 'income')
  })
  add(addMonths(now, 0), 1890, 'Kartenzahlung 4711', undefined)

  const trades: Trade[] = []
  const etf = (i: number) => (92 + i * 1.1 + Math.sin(i) * 3).toFixed(2)
  months.forEach((m, i) => { if (day(m, 5) <= now) trades.push({ id: `demo-t-${i}`, securityId: 'demo-etf', type: 'buy', date: day(m, 5), quantity: (200 / +etf(i)).toFixed(4), price: etf(i), fees: 0, taxes: 0, accountId: 'demo-giro' }) })
  trades.push({ id: 'demo-t-btc', securityId: 'demo-krypto', type: 'buy', date: first, quantity: '0.015', price: '52000', fees: 0, taxes: 0 })
  trades.push({ id: 'demo-t-aktie', securityId: 'demo-aktie', type: 'buy', date: first, quantity: '25', price: '61.4', fees: 0, taxes: 0 })
  const names: Record<string, string> = { 'demo-etf': 'Welt-ETF', 'demo-krypto': 'Bitcoin', 'demo-aktie': 'Muster AG' }

  await d.transaction('rw', dataTables(d), async () => {
    if ((await d.accounts.count()) + (await d.transactions.count())) throw new Error('Beispieldaten lassen sich nur in eine leere App laden.')
    await d.accounts.bulkAdd([
      { id: 'demo-giro', name: 'Girokonto', type: 'giro', openingBalance: 241000, openingDate: first, archived: false },
      { id: 'demo-tag', name: 'Tagesgeld', type: 'tagesgeld', openingBalance: 620000, openingDate: first, archived: false, interestRate: '2' },
      { id: 'demo-fest', name: 'Festgeld', type: 'festgeld', openingBalance: 500000, openingDate: first, archived: false, interestRate: '2.6', maturityDate: addMonths(now, 9) },
      { id: 'demo-bar', name: 'Bargeld', type: 'bargeld', openingBalance: 30000, openingDate: first, archived: false },
    ])
    await d.transactions.bulkAdd([...txs, ...trades.flatMap((t) => tradeTransactions(t, names[t.securityId]))])
    const rec = (id: string, name: string, amount: number, n: number, categoryId?: string, x: object = {}) =>
      ({ id: `demo-${id}`, name, type: 'expense' as const, amount, accountId: 'demo-giro', categoryId, rhythm: 'monthly' as const, startDate: day(monthOf(first), n), paused: false, ...x })
    await d.recurring.bulkAdd([
      rec('gehalt', 'Gehalt', 298000, 28, 'cat-gehalt', { type: 'income' }),
      rec('miete', 'Miete', 89000, 1, 'cat-wohnen-miete'),
      rec('strom', 'Strom', 7800, 15, 'cat-wohnen-strom-gas'),
      rec('internet', 'Internet', 3999, 10, 'cat-wohnen-internet-telefon'),
      rec('stream', 'Streaming', 1399, 12, 'cat-abos-streaming'),
      rec('kfz', 'Kfz-Versicherung', 16500, 2, 'cat-versicherung-kfz-versicherung', { rhythm: 'quarterly' }),
      rec('riester', 'Riester-Beitrag', 8000, 3, 'cat-versicherung-altersvorsorge'),
      rec('sparen', 'Sparen', 25000, 2, undefined, { type: 'transfer', toAccountId: 'demo-tag' }),
      rec('abheben', 'Geldautomat', 3000, 14, undefined, { type: 'transfer', toAccountId: 'demo-bar' }),
    ])
    await d.rules.add({ id: 'demo-regel', pattern: 'Supermarkt', categoryId: 'cat-lebensmittel-supermarkt' })
    await d.securities.bulkAdd([{ id: 'demo-etf', name: 'Welt-ETF', type: 'etf' }, { id: 'demo-krypto', name: 'Bitcoin', symbol: 'BTC', type: 'krypto' }, { id: 'demo-aktie', name: 'Muster AG', type: 'aktie' }])
    await d.trades.bulkAdd(trades)
    const at = months.map((m, i) => ({ i, date: day(m, 28) })).filter((x) => x.date <= now && diffDays(x.date, now) >= 0)
    await d.valuations.bulkAdd([
      ...at.flatMap(({ i, date }) => [valuation('demo-etf', date, etf(i + 0.8)), valuation('demo-krypto', date, String(52000 + Math.round(Math.sin(i / 2) * 9000) + i * 700)), valuation('demo-aktie', date, (61.4 - i * 0.5 + Math.cos(i) * 2).toFixed(2))]),
      ...[0, 6, 12].filter((i) => at[i]).map((i) => valuation('demo-riester', at[i].date, String(8400 + i * 95))),
    ])
    await d.loans.add({ id: 'demo-auto', name: 'Autokredit', openingBalance: 1150000, openingDate: first, interestRate: '4.2', payment: 24500, nextPayment: day(monthOf(first), 15), accountId: 'demo-giro', autoBook: true })
    await d.pensions.add({ id: 'demo-riester', name: 'Riester-Rente', type: 'riester', contribution: 8000, rhythm: 'monthly', maturityDate: addMonths(now, 12 * 27), expectedPayout: 31000, payoutKind: 'monthly' })
  })
  await postRecurring(now, d)
  await postLoans(now, d)
}

/** Entfernt Beispieldaten und alles, was sich darauf bezieht. Eigene Daten bleiben. */
export async function removeDemo(d: FinanzDB = defaultDb) {
  const demo = (v: unknown) => typeof v === 'string' && v.startsWith('demo-')
  await d.transaction('rw', dataTables(d), async () => {
    for (const t of DATA_TABLES)
      await d.table(t).filter((r) => ['id', 'accountId', 'toAccountId', 'refId', 'securityId', 'loanId', 'recurringId'].some((k) => demo(r[k]))).delete()
  })
}
export const isDemo = (accounts: { id: string }[]) => accounts.some((a) => a.id.startsWith('demo-'))
