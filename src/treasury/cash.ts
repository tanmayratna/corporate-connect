import { inrShort } from '../work/money'

/** Priya's cash position: the accounts, what is about to leave them, and what that means for tomorrow. */
export type CashId = 'ho' | 'surat' | 'ahmedabad' | 'credit' | 'coastal'
export type CashAccount = { id: CashId; name: string; last4: string; group: 'current' | 'credit' | 'other'; ledger: number; cheques: number; held: number; limit?: number; note: string; frozen?: boolean }
export type Outgoing = { id: string; title: string; kind: string; rows?: string; account: CashId; amount: number; needs: string; purpose: string; with: string; tomorrow: boolean }
export type Cash = { accounts: CashAccount[]; outgoing: Outgoing[]; at: number; stale?: boolean }

const accounts = (): CashAccount[] => [
  { id: 'ho', name: 'HO Current', last4: '4521', group: 'current', ledger: 1_770_000, cheques: 420_000, held: 150_000, note: 'Ring Road, Surat' },
  { id: 'surat', name: 'Surat Collection', last4: '7810', group: 'current', ledger: 15_240_000, cheques: 0, held: 0, note: 'sweeps on Fridays' },
  { id: 'ahmedabad', name: 'Ahmedabad Collection', last4: '3307', group: 'current', ledger: 3_860_000, cheques: 0, held: 0, note: 'sweeps on Fridays' },
  { id: 'credit', name: 'Cash credit', last4: '9902', group: 'credit', ledger: -11_840_000, cheques: 0, held: 0, limit: 16_200_000, note: '' },
  { id: 'coastal', name: 'Coastal Bank Current', last4: '1180', group: 'other', ledger: 625_000, cheques: 0, held: 0, note: 'statement at 9:00 am' },
]
const SALARY: Outgoing = { id: 'SAL-DEC-2026', title: 'Salary file SAL-DEC-2026', kind: 'Salary file', rows: '798 rows', account: 'ho', amount: 13_610_400, needs: 'The December salary file', purpose: 'salaries', with: 'Rakesh Sharma', tomorrow: true }
const GST: Outgoing = { id: 'GST-DEC-2026', title: 'GST payment, December', kind: 'GST payment', account: 'ahmedabad', amount: 4_500_000, needs: 'The GST payment', purpose: 'the GST payment', with: 'Rakesh Sharma', tomorrow: true }
const VENDOR: Outgoing = { id: 'PAY-VENDOR', title: '1 vendor payment', kind: 'Vendor payment', account: 'ho', amount: 480_000, needs: 'A vendor payment', purpose: 'a vendor payment', with: 'Arjun', tomorrow: false }
export type Scene = 'short' | 'healthy' | 'many' | 'stale' | 'frozen'
export const seedCash = (scene: Scene = 'short', at = Date.now()): Cash => ({
  accounts: accounts().map((a) => (scene === 'frozen' && a.id === 'ahmedabad' ? { ...a, frozen: true } : a)),
  outgoing: scene === 'short' ? [SALARY] : scene === 'many' ? [SALARY, GST] : [VENDOR], at, stale: scene === 'stale' || undefined,
})

/** What can be paid out now: ledger less uncleared cheques and holds. For cash credit, the drawing power that is left. */
export const available = (a: CashAccount) => (a.frozen ? 0 : a.group === 'credit' ? Math.max(0, a.limit! + a.ledger) : a.ledger - a.cheques - a.held)
export const waitingFrom = (c: Cash, id: CashId) => c.outgoing.filter((o) => o.account === id).reduce((n, o) => n + o.amount, 0)
export const usable = (c: Cash, a: CashAccount) => available(a) - waitingFrom(c, a.id)
export const cashAccount = (c: Cash, id: CashId) => c.accounts.find((a) => a.id === id)!
export const cashText = (a: CashAccount) => `${a.name} ···· ${a.last4}`
export const currentAccounts = (c: Cash) => c.accounts.filter((a) => a.group === 'current')
export const totals = (c: Cash) => currentAccounts(c).reduce((t, a) => ({ ledger: t.ledger + a.ledger, available: t.available + available(a), waiting: t.waiting + waitingFrom(c, a.id), usable: t.usable + usable(c, a) }), { ledger: 0, available: 0, waiting: 0, usable: 0 })
export const creditUsed = (c: Cash) => { const a = cashAccount(c, 'credit'); return Math.round((-a.ledger / a.limit!) * 100) }
/** Friday's standing sweep: everything the two collection accounts can release. */
export const nextSweep = (c: Cash) => { const from = c.accounts.filter((a) => (a.id === 'surat' || a.id === 'ahmedabad') && !a.frozen); return { from, amount: from.reduce((n, a) => n + available(a), 0) } }

export type Shortfall = { account: CashAccount; amount: number; needed: number; causes: Outgoing[] }
export const shortfalls = (c: Cash): Shortfall[] => currentAccounts(c).filter((a) => !a.frozen && usable(c, a) < 0).map((account) => ({ account, amount: -usable(c, account), needed: waitingFrom(c, account.id), causes: c.outgoing.filter((o) => o.account === account.id) }))

export type How = 'sweep' | 'transfer' | 'draw'
export const howOf = (from: CashId, to: CashId): How => (from === 'credit' ? 'draw' : from === 'surat' && to === 'ho' ? 'sweep' : 'transfer')
export const moveName = (from: CashAccount, to: CashId) => { const how = howOf(from.id, to); return how === 'draw' ? 'Draw from cash credit' : `${how === 'sweep' ? 'Sweep' : 'Transfer'} from ${from.name}` }
export const CREDIT_RATE = 10.25

const part = (n: number) => (Math.abs(n - 1 / 3) < 0.05 ? 'about a third' : Math.abs(n - 0.5) < 0.05 ? 'about half' : Math.abs(n - 2 / 3) < 0.05 ? 'about two thirds' : `about ${Math.round(n * 100)}%`)
export type Option = { id: CashId; title: string; note: string; max: number; enough: boolean }
/** Ways to cover a gap, best first. An account that is itself short, frozen or empty is left out. */
export function waysToCover(c: Cash, s: Shortfall): Option[] {
  const mine = c.accounts.filter((a) => a.id !== s.account.id && a.group !== 'other' && !a.frozen && usable(c, a) > 0)
  return mine.map((a) => {
    const max = usable(c, a), enough = max >= s.amount, name = a.name.split(' ')[0]
    return { id: a.id, title: moveName(a, s.account.id), max, enough, note: a.group === 'credit' ? `You can draw ${inrShort(max)} at ${CREDIT_RATE}% a year.` : `${howOf(a.id, s.account.id) === 'sweep' ? 'Run Friday’s sweep now. ' : ''}${name} has ${inrShort(max)}${enough ? ', enough on its own.' : `. Covers ${part(max / s.amount)} of the gap.`}` }
  }).sort((a, b) => Number(b.enough) - Number(a.enough))
}
/** Moves money between two of the company's own accounts. */
export const moveCash = (c: Cash, from: CashId, to: CashId, amount: number): Cash => ({ ...c, accounts: c.accounts.map((a) => (a.id === from ? { ...a, ledger: a.ledger - amount } : a.id === to ? { ...a, ledger: a.ledger + amount } : a)) })
