import type { Method, PersonId } from './matrix'
import type { Row } from './salary'
import type { CashId, How } from '../treasury/cash'

export type AccountId = 'main' | 'salary' | 'capex' | 'vapi'
export type Account = { id: AccountId; name: string; last4: string; balance: number; frozenSince?: string }
export type Change = { what: string; from: string; to: string }
export type EventKind = 'created' | 'edited' | 'submitted' | 'approved' | 'rejected' | 'sentback' | 'withdrawn' | 'risk' | 'dismissed' | 'reported' | 'paid' | 'returned' | 'waiting' | 'note'
export type WorkEvent = { kind: EventKind; title: string; at: number; who?: PersonId; note?: string; changes?: Change[] }
export type Status = 'waiting' | 'sentback' | 'rejected' | 'withdrawn' | 'expired' | 'scheduled' | 'sending' | 'paid' | 'returned' | 'failed' | 'cancelled'
export type Hint = { lead: string; reasons: string[]; basis: string; dismissed?: { by: PersonId; reason: string; at: number }; reported?: { ref: string; at: number } }
export type Duplicate = { ref: string; day: string; note?: string }
export type Kind = 'payment' | 'salary' | 'tax' | 'payee' | 'admin' | 'sweep'
/** Anything that goes for approval: a payment, a salary file, a challan, a new payee, an admin change or a sweep between own accounts. */
export type Item = {
  id: string; kind: Kind; name: string; amount: number; maker: PersonId; status: Status
  /** 0 = checker, 1 = directors. */
  step: number; approvals: { who: PersonId; step: number; at: number; by: 'token' | 'dsc' }[]
  createdAt: number; submittedAt: number; askedAt?: number; valueDate: string | null; method: Method; account: AccountId
  purpose?: string; invoice?: string; remarks?: string; note?: string; attachments?: string[]; standing?: boolean
  payeeId?: string; to?: string; toBadge?: string; balanceBefore?: number
  hint?: Hint; duplicate?: Duplicate; events: WorkEvent[]
  decision?: { by: PersonId; at: number; reason: string; note: string }
  reset?: { from: number; to: number; at: number }; notSent?: string; refuseOnce?: boolean
  blocked?: boolean; awayUntil?: string; utr?: string; settledAt?: number; returnReason?: string
  sweep?: { from: CashId; to: CashId; how: How }
  file?: { rows: number; toFix: number; methods: string; compared?: string; replaces?: string }
  tax?: { type: string; ref: string; period: string; split?: string; gstin?: string; validTill?: string; cin?: string }
}
export type PayeeStatus = 'active' | 'cooling' | 'waiting' | 'rejected'
export type Payee = {
  id: string; name: string; legal: string; bank: string; last4: string; ifsc: string; about: string; added: string; status: PayeeStatus
  lastPaid?: { amount: number; day: string }; past: { day: string; method: Method; amount: number }[]; coolingUntil?: number; events: WorkEvent[]
  match: 'strong' | 'none'; nameAtBank: string; pastBank?: string
  /** Bank details before a change that Arjun hasn't approved yet. */
  was?: { bank: string; last4: string; ifsc: string; status: PayeeStatus }
}
export type FileResult = { paid: number; failed: number; returned: number; paidTotal: number; failedTotal: number; returnedTotal: number; at: number }
export type SalaryFile = {
  id: string; name: string; size: number; stage: 'draft' | 'submitted'; updatedAt: number; checkedAt: number; valueDate: string; account: AccountId
  rows: Row[]; fixes: Record<number, { before: Row; text: string }>
  /** Rows that went for approval, and rows that moved to a linked file. */
  sent?: number[]; moved?: number[]
  linkedTo?: string; result?: FileResult
  /** Fingerprint of the file as uploaded, kept once a row is fixed. */
  print?: string
  /** Older files keep only their totals. */
  past?: { rows: number; total: number; status: string; tone: 'success' | 'warning' }
}
export type PayDraft = { step: 1 | 2 | 3 | 4; payeeId?: string; amount: string; method?: Method; account: AccountId; date: string; purpose: string; invoice: string; remarks: string; note: string; editId?: string; draftId?: string; doneId?: string }
export type TaxType = 'GST' | 'Income tax' | 'Customs' | 'EPF and ESIC'
export type TaxDraft = { step: 1 | 2 | 3 | 4; type: TaxType; ref: string; error?: string; account: AccountId; fetchedAt?: number; doneId?: string }
export type NewPayee = { step: 1 | 2 | 3; name: string; about: string; account: string; again: string; ifsc: string; branch: string; id?: string }
export type Upload = { name: string; size: number; phase: 'uploading' | 'ready' | 'checking' | 'error' | 'duplicate'; done: number; total: number; rows: Row[]; error?: { short: string; text: string }; twin?: { id: string; itemId: string }; valueDate: string; account: AccountId }
export type Notice = { id: number; to: PersonId; title: string; body: string; at: number; link: string; icon: 'clock' | 'risk' | 'file' | 'shield' | 'check' | 'back'; read: boolean }
export type Saved = { id: string; savedAt: number; draft: PayDraft }
