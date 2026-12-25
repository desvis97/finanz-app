import { accountName, categoryLabel, useData } from '../data'
import type { Transaction } from '../db/types'
import { formatDate } from '../lib/date'
import { formatEuro } from '../lib/money'
import { Badge, cx } from './ui'

export function useTxText() {
  const d = useData()
  return (t: Transaction) => {
    const loan = d.loans.find((l) => l.id === t.loanId)?.name
    const sec = d.securities.find((s) => s.id === t.securityId)?.name
    const route = `${t.accountId ? accountName(d, t.accountId) : loan ?? sec ?? '–'} → ${t.toAccountId ? accountName(d, t.toAccountId) : loan ?? sec ?? '–'}`
    return {
      title: t.payee || t.note || (t.type === 'transfer' ? 'Umbuchung' : categoryLabel(d, t.categoryId)),
      category: t.type === 'transfer' ? 'Umbuchung' : categoryLabel(d, t.categoryId),
      account: t.type === 'transfer' ? route : accountName(d, t.accountId),
    }
  }
}

export function TransactionRow({ t, onClick, showDate }: { t: Transaction; onClick: () => void; showDate?: boolean }) {
  const text = useTxText()(t)
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left hover:bg-sunken">
      <span className="min-w-0 flex-1 md:grid md:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)] md:items-center md:gap-4">
        <span className="block truncate font-medium">{text.title}</span>
        <span className="block truncate text-sm text-muted">{text.category}<span className="md:hidden"> · {text.account}</span></span>
        <span className="hidden truncate text-sm text-muted md:block">{text.account}</span>
      </span>
      {t.recurringId && <span className="hidden md:block"><Badge>Dauerbuchung</Badge></span>}
      <span className="text-right">
        <span className={cx('num block font-medium', t.type === 'income' && 'text-gain')}>
          {t.type === 'income' ? '+' : t.type === 'expense' ? '−' : ''}{formatEuro(t.amount)}
        </span>
        {showDate && <span className="num block text-sm text-muted">{formatDate(t.date)}</span>}
      </span>
    </button>
  )
}
