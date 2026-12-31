import { useSyncExternalStore } from 'react'
import { DEMO_CODES, demoMode } from '../auth/mockBank'
import type { User } from '../auth/mockBank'
import { bank, getState as authState, useStore } from '../auth/store'
import { formatShortDate, formatTime } from '../auth/format'
import { at, addDays, daysFrom, fullDay, shortDay, TODAY } from './dates'
import { inr, inrShort, plural } from './money'
import { CHECKERS, DIRECTORS, first, resetMatrix, NEW_PAYEE_LIMIT, PEOPLE, ruleFor } from './matrix'
import type { Rule } from './matrix'
import type { PersonId } from './matrix'
import { BANK_REPLIES, checkRows, fingerprint, MAX_BYTES, parseCsv, parseXlsx, readTable, rowAmount } from './salary'
import type { Checked, Row } from './salary'
import { available, cashAccount, cashText, howOf, moveCash, moveName, seedCash } from '../treasury/cash'
import type { Cash, CashId } from '../treasury/cash'
import { seedAdmin } from '../admin/data'
import type { Admin } from '../admin/data'
import { seedAccounts, seedFiles, seedItems, seedNotices, seedPayees } from './seed'
import type { Account, AccountId, Change, FileResult, Item, NewPayee, Notice, PayDraft, Payee, SalaryFile, Saved, TaxDraft, TaxType, Upload, WorkEvent } from './types'

/** Stand-in for the bank's payments API, shared by everyone who signs in to this tab. It resets when the page reloads. */
export type View = 'ok' | 'loading' | 'error' | 'empty'
export type WorkState = {
  items: Item[]; payees: Payee[]; files: SalaryFile[]; accounts: Account[]; saved: Saved[]; notices: Notice[]
  toast: { id: number; text: string; undo?: () => void } | null
  pay: PayDraft; tax: TaxDraft; newPayee: NewPayee; upload: Upload | null
  dailyLimit: number; sentToday: number; lei: string | null; draftBy?: PersonId; submitLocks: Record<string, number>; submitWrong: Record<string, number>; aiOff: boolean
  view: View; open?: string; seq: number; cash: Cash; admin: Admin
}
export const emptyPay = (account: AccountId = 'main'): PayDraft => ({ step: 1, amount: '', account, date: TODAY, purpose: 'Supplier payment', invoice: '', remarks: '', note: '' })
export const emptyTax = (account: AccountId = 'main'): TaxDraft => ({ step: 1, type: 'GST', ref: '', account })
export const emptyPayee = (): NewPayee => ({ step: 1, name: '', about: '', account: '', again: '', ifsc: '', branch: '' })
const fresh = (): WorkState => ({
  items: seedItems(), payees: seedPayees(), files: seedFiles(), accounts: seedAccounts(), saved: [], notices: seedNotices(), toast: null,
  pay: emptyPay(), tax: emptyTax(), newPayee: emptyPayee(), upload: null,
  dailyLimit: 10_000_000, sentToday: 0, lei: null, submitLocks: {}, submitWrong: {}, aiOff: false, view: 'ok', seq: 418, cash: seedCash(), admin: seedAdmin(),
})
let state = fresh()
const listeners = new Set<() => void>()
const timers = new Set<ReturnType<typeof setTimeout>>()
export const setWork = (patch: Partial<WorkState>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()) }
export const getWork = () => state
export const useWork = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getWork)
export function resetWork() { timers.forEach(clearTimeout); timers.clear(); resetMatrix(); setWork({ ...fresh(), open: undefined }) }
const later = (ms: number, run: () => void) => { const t = setTimeout(() => { timers.delete(t); run() }, ms); timers.add(t) }

/* ---- People ---- */
export type Access = 'maker' | 'approver' | 'viewer' | 'treasury' | 'admin' | 'auditor'
export const personOf = (user: User): PersonId => (Object.keys(PEOPLE) as PersonId[]).find((p) => PEOPLE[p].userId === user.userId) ?? 'meena'
export const accessOf = (user: User): Access => (user.role === 'Maker' ? 'maker' : user.approver ? 'approver' : user.role === 'Treasury' ? 'treasury' : user.role === 'Admin' ? 'admin' : user.role === 'Auditor' ? 'auditor' : 'viewer')
export function useMe() {
  const user = useStore().session?.user
  return { user, me: user ? personOf(user) : 'meena' as PersonId, access: user ? accessOf(user) : 'maker' as Access }
}
export const actor = () => { const u = authState().session?.user; return u ? personOf(u) : 'meena' }

/* ---- Small helpers ---- */
export const toast = (text: string, undo?: () => void) => {
  const id = Date.now() + Math.random()
  setWork({ toast: { id, text, undo } })
  later(undo ? 10_000 : 7000, () => { if (state.toast?.id === id) setWork({ toast: null }) })
}
export const notify = (to: PersonId, title: string, body: string, link: string, icon: Notice['icon']) => setWork({ notices: [{ id: Date.now() + Math.random(), to, title, body, at: Date.now(), link, icon, read: false }, ...state.notices] })
export const markRead = (me: PersonId, id?: number) => setWork({ notices: state.notices.map((n) => (n.to === me && (id === undefined || n.id === id) ? { ...n, read: true } : n)) })
export const findItem = (id?: string) => state.items.find((i) => i.id === id)
export const findPayee = (id?: string) => state.payees.find((p) => p.id === id)
export const account = (id: AccountId) => state.accounts.find((a) => a.id === id)!
export const accountText = (id: AccountId) => { const a = account(id); return `${a.name}  ···· ${a.last4}` }
/** Where an item's money comes from: a payment account, or one of the accounts in Priya's cash position. */
export const debit = (i: Item) => { if (!i.sweep) { const a = account(i.account); return { text: accountText(i.account).replace('  ', ' '), balance: a.balance } } const a = cashAccount(state.cash, i.sweep.from); return { text: cashText(a), balance: available(a) } }
export const payeeBank = (p: Payee) => `${p.bank} ···· ${p.last4}`
export const setPayDraft = (patch: Partial<PayDraft>) => setWork({ draftBy: actor(), pay: { ...state.pay, ...patch } })
export const patchItem = (id: string, patch: Partial<Item>, event?: Omit<WorkEvent, 'at'>) =>
  setWork({ items: state.items.map((i) => (i.id === id ? { ...i, ...patch, events: event ? [{ at: Date.now(), ...event }, ...i.events] : (patch.events ?? i.events) } : i)) })
const patchPayee = (id: string, patch: Partial<Payee>, event?: Omit<WorkEvent, 'at'>) =>
  setWork({ payees: state.payees.map((p) => (p.id === id ? { ...p, ...patch, events: event ? [{ at: Date.now(), ...event }, ...p.events] : p.events } : p)) })
export const nextRef = (prefix: string) => { const n = state.seq; setWork({ seq: n + 1 }); return `${prefix}-${TODAY}-${String(n).padStart(5, '0')}` }

/* ---- Who can act ---- */
export const itemRule = (i: Item): Rule => (i.kind === 'sweep' ? { no: 0, steps: [{ who: ['rakesh'] as PersonId[], need: 1 }], dsc: false, text: 'Money between your own accounts: Rakesh Sharma approves, whatever the amount.' } : ruleFor(i.amount, i.submittedAt || undefined))
export const waitsFor = (i: Item, me: PersonId) => i.status === 'waiting' && i.maker !== me && !!itemRule(i).steps[i.step]?.who.includes(me) && !i.approvals.some((a) => a.who === me)
export const needsDsc = (i: Item) => i.step === 1 && itemRule(i).dsc
export const queueFor = (me: PersonId) => state.items.filter((i) => waitsFor(i, me)).sort((a, b) => (a.valueDate ?? '9').localeCompare(b.valueDate ?? '9'))
/** Flagged items must be opened one by one. */
export const flagged = (i: Item) => (!!i.hint && !i.hint.dismissed) || !!i.duplicate || !!i.blocked
export function statusOf(i: Item): { tone: 'success' | 'danger' | 'warning' | 'neutral' | 'info'; text: string } {
  switch (i.status) {
    case 'waiting': {
      if (i.hint?.reported) return { tone: 'warning', text: 'Held by the bank' }
      const rule = itemRule(i)
      const me = actor()
      if (waitsFor(i, me)) return { tone: 'warning', text: 'Waiting for you' }
      if (i.step === 0 && i.kind !== 'sweep') return { tone: 'warning', text: `Waiting for ${first(CHECKERS.find((p) => p !== i.maker) ?? 'arjun')}` }
      return { tone: 'info', text: rule.steps[1]?.who.length > 1 ? `With directors · ${i.approvals.filter((a) => a.step === 1).length} of ${rule.steps[1].need}` : 'With Mr. Sharma' }
    }
    case 'sentback': return { tone: 'warning', text: i.maker === actor() ? 'Sent back to you' : `Sent back to ${first(i.maker)}` }
    case 'rejected': return { tone: 'danger', text: 'Rejected' }
    case 'withdrawn': return { tone: 'neutral', text: 'Withdrawn' }
    case 'cancelled': return { tone: 'neutral', text: 'Cancelled' }
    case 'expired': return { tone: 'neutral', text: i.kind === 'tax' ? 'CPIN expired' : 'Expired' }
    case 'scheduled': return { tone: 'neutral', text: 'Scheduled' }
    case 'sending': return { tone: 'info', text: 'Sending' }
    case 'paid': return { tone: 'success', text: i.kind === 'payee' ? 'Approved' : i.kind === 'sweep' ? 'Moved' : 'Paid' }
    case 'returned': return { tone: 'warning', text: 'Returned by bank' }
    case 'failed': return { tone: 'danger', text: 'Failed' }
  }
}

/* ---- Submitting: transaction password and OTP ---- */
export type SubmitCheck = { kind: 'ok' } | { kind: 'password' | 'code'; left: number } | { kind: 'expired' } | { kind: 'locked'; until: number }
const SUBMIT_KEY = 'submit/'
export const submitKey = () => SUBMIT_KEY + (authState().session?.user.userId ?? '')
/** When this person may submit again; 0 if they aren't locked. */
export const submitLock = (userId = authState().session?.user.userId ?? '') => state.submitLocks[userId] ?? 0
/** Kiran can switch the password and code off for people who start payments. Admins and approvers always confirm. */
export const stepUp = () => { const u = authState().session?.user; return state.admin.settings.stepUp || !u || !['maker', 'treasury'].includes(accessOf(u)) }
export const confirmText = () => (stepUp() ? 'You’ll confirm with your transaction password and an OTP.' : 'Password and OTP are off for makers, so this goes straight for approval.')
/** Wrong passwords and wrong codes share three tries. The third locks submitting for 30 minutes. */
export function checkSubmit(password: string, code: string): SubmitCheck {
  const user = authState().session!.user
  const id = user.userId, lock = submitLock(id)
  if (lock > Date.now()) return { kind: 'locked', until: lock }
  const c = bank.challenge(submitKey())
  const wrong = (kind: 'password' | 'code'): SubmitCheck => {
    const n = (state.submitWrong[id] ?? 0) + 1
    if (n < 3) { setWork({ submitWrong: { ...state.submitWrong, [id]: n } }); return { kind, left: 3 - n } }
    const until = Date.now() + 30 * 60_000
    setWork({ submitWrong: { ...state.submitWrong, [id]: 0 }, submitLocks: { ...state.submitLocks, [id]: until } }); bank.endChallenge(submitKey())
    return { kind: 'locked', until }
  }
  if (password !== user.transactionPassword && !demoMode.acceptAny) return wrong('password')
  if (!c || Date.now() >= c.expiresAt) return { kind: 'expired' }
  if (code !== DEMO_CODES.sms && !demoMode.acceptAny) return wrong('code')
  bank.endChallenge(submitKey()); setWork({ submitWrong: { ...state.submitWrong, [id]: 0 } })
  return { kind: 'ok' }
}

/* ---- Payments ---- */
export const findDuplicate = (d: PayDraft, amount: number) => state.items.find((i) => i.kind === 'payment' && i.payeeId === d.payeeId && i.id !== d.editId && i.amount === amount && !!d.invoice.trim() && i.invoice?.toLowerCase() === d.invoice.trim().toLowerCase() && ['paid', 'sending', 'scheduled', 'waiting'].includes(i.status) && Math.abs(daysFrom(i.valueDate ?? TODAY)) <= parseInt(state.admin.settings.window))
/** Limits an admin set for someone who was added later. The sample people keep the company's limits. */
export const myLimits = () => { const me = actor(), u = state.admin.users.find((x) => x.id === me); return u?.daily ? { per: u.perPayment ?? Infinity, daily: u.daily, accounts: u.access, types: u.types ?? [] } : null }
/** The accounts this person may pay from. */
export const myAccounts = () => { const mine = myLimits(); if (mine) return state.accounts.filter((a) => mine.accounts[a.id as 'main' | 'salary'] === 'initiate')
  // The other two accounts aren't on the admin pages in Figma, so only these two follow Account access.
  const u = state.admin.users.find((x) => x.id === authState().session?.user.userId), level = (id: string) => u?.access[id as 'main' | 'salary'] ?? 'none'
  return u?.roles.includes('maker') ? state.accounts.filter((a) => (a.id !== 'main' && a.id !== 'salary') || level(a.id) === 'initiate') : state.accounts }
export const dailyLimit = () => myLimits()?.daily ?? state.dailyLimit
export const dailyLeft = () => { const me = actor(), mine = myLimits(); return Math.max(0, mine ? mine.daily - state.items.filter((i) => i.maker === me && !['withdrawn', 'rejected', 'cancelled', 'expired'].includes(i.status)).reduce((n, i) => n + i.amount, 0) : state.dailyLimit - state.sentToday) }
export function startPayment(patch: Partial<PayDraft> = {}) { setWork({ draftBy: actor(), pay: { ...emptyPay(myAccounts()[0]?.id), ...patch } }) }
export function savePayDraft() {
  const id = state.pay.draftId ?? `DRAFT-${state.seq}`
  setWork({ seq: state.seq + (state.pay.draftId ? 0 : 1), saved: [{ id, savedAt: Date.now(), draft: { ...state.pay, draftId: id } }, ...state.saved.filter((s) => s.id !== id)], pay: emptyPay() })
}
export const removeDraft = (id?: string) => setWork({ saved: state.saved.filter((s) => s.id !== id) })
const askChecker = (i: Item, title = 'Waiting for your approval') => notify(CHECKERS[0], title, `${i.name}${i.amount ? `, ${inr(i.amount)}` : ''}, from ${first(i.maker)}.`, `/approvals/${i.id}`, 'check')

export function submitPayment(amount: number): string {
  const d = state.pay, payee = findPayee(d.payeeId)!, now = Date.now(), me = actor()
  const twin = findDuplicate(d, amount)
  const old = findItem(d.editId)
  const cooling = payee.status === 'cooling'
  const common: Partial<Item> = {
    name: old?.name ?? payee.name, payeeId: payee.id, amount, method: d.method!, account: d.account, valueDate: d.date, purpose: d.purpose, invoice: d.invoice.trim(), remarks: d.remarks.trim(), note: d.note.trim() || undefined,
    status: 'waiting', step: 0, approvals: [], decision: undefined, submittedAt: now, askedAt: undefined, notSent: undefined, balanceBefore: undefined,
    duplicate: twin && { ref: twin.id, day: twin.valueDate ?? TODAY },
    hint: cooling || !payee.past.length ? { lead: `${payee.name} is a new payee.`, reasons: [`${payee.name} was added on ${shortDay(payee.added)}.`, payee.past.length ? 'It has only a few earlier payments.' : 'There are no regular payments to compare this one with.'], basis: 'Checked against all of Sharma Textiles’ payees.' } : undefined,
  }
  setWork({ sentToday: state.sentToday + amount - (old && old.status === 'sentback' ? old.amount : 0) })
  if (old) {
    const changes = ([['Amount', inr(old.amount), inr(amount)], ['Method', old.method, d.method!], ['Value date', fullDay(old.valueDate!), fullDay(d.date)], ['Invoice', old.invoice ?? '', d.invoice.trim()], ['From', accountText(old.account), accountText(d.account)], ['Remarks', old.remarks ?? '', d.remarks.trim()]] as const)
      .filter(([, a, b]) => a !== b).map(([what, from, to]): Change => ({ what, from: from || '—', to: to || '—' }))
    const title = `Edited by ${PEOPLE[me].name}, Maker`
    const hadApproval = old.approvals.length > 0
    patchItem(old.id, { ...common, reset: hadApproval && old.amount !== amount ? { from: old.amount, to: amount, at: now } : undefined, events: [{ kind: 'submitted', title: 'Submitted again with transaction password and OTP', at: now, who: me }, { kind: 'edited', title, at: now, who: me, changes }, ...old.events] })
    removeDraft(d.draftId); setPayDraft({ step: 4, doneId: old.id }); askChecker(findItem(old.id)!, `${first(me)} edited a payment`)
    return old.id
  }
  const id = nextRef('PAY')
  const events: WorkEvent[] = [{ kind: 'submitted', title: `Submitted by ${PEOPLE[me].name}, Maker`, at: now, who: me, note: 'With transaction password and OTP' }, { kind: 'created', title: `Created by ${PEOPLE[me].name}, Maker`, at: now - 1000, who: me }]
  if (twin) events.unshift({ kind: 'risk', title: `Duplicate check: matches ${twin.id}`, at: now, note: `${first(me)} saw the warning and submitted it anyway.` })
  else if (common.hint) events.unshift({ kind: 'risk', title: 'AI risk check: review carefully', at: now, note: common.hint.reasons[0] })
  const item: Item = { id, kind: 'payment', maker: me, createdAt: now, events, ...common } as Item
  setWork({ items: [item, ...state.items] })
  removeDraft(d.draftId); setPayDraft({ step: 4, doneId: id }); askChecker(item)
  return id
}
export function editPayment(i: Item) {
  startPayment({ step: 2, payeeId: i.payeeId, amount: inr(i.amount).slice(1), method: i.method, account: i.account, date: (i.valueDate ?? TODAY) < TODAY ? TODAY : i.valueDate!, purpose: i.purpose ?? 'Supplier payment', invoice: i.invoice ?? '', remarks: i.remarks ?? '', note: i.note ?? '', editId: i.id })
}
export function copyPayment(i: Item, keepInvoice = true) { editPayment(i); setPayDraft({ editId: undefined, date: TODAY, invoice: keepInvoice ? (i.invoice ?? '') : '' }) }
export function withdraw(id: string) {
  const i = findItem(id)!, me = actor()
  if (!['waiting', 'sentback'].includes(i.status)) return
  patchItem(id, { status: 'withdrawn', settledAt: Date.now() }, { kind: 'withdrawn', title: `Withdrawn by ${PEOPLE[me].name}`, who: me })
  if (i.kind === 'payment' && i.payeeId) {
    const keep = state.pay
    copyPayment(i); setPayDraft({ step: 2 }); savePayDraft(); setWork({ pay: keep })
  }
  if (i.kind === 'salary') patchFile(id, { stage: 'draft', sent: undefined })
  if (i.sweep) { notify('rakesh', `${first(me)} withdrew a ${i.sweep.how}`, `${inr(i.amount)}. No money moved, and there’s nothing for you to approve.`, `/approvals/${id}`, 'back'); return }
  if (i.kind !== 'salary') setWork({ sentToday: Math.max(0, state.sentToday - i.amount) })
  notify(CHECKERS[0], `${first(me)} withdrew a payment`, `${i.name}, ${inr(i.amount)}. There’s nothing for you to approve.`, `/approvals/${id}`, 'back')
}
export function cancelScheduled(i: Item) {
  patchItem(i.id, { status: 'cancelled' }, { kind: 'withdrawn', title: `Cancelled by ${PEOPLE[actor()].name}`, who: actor() })
  toast(`Payment to ${i.name} on ${shortDay(i.valueDate!)} is cancelled.`, () => { patchItem(i.id, { status: 'scheduled' }, { kind: 'note', title: 'Cancellation undone', who: actor() }); setWork({ toast: null }) })
}

/* ---- Approvals ---- */
export type ApproveOutcome = { sent: Item[]; next: Item[]; notSent: Item[] }
/** Approves every item the person may approve right now. Balance is checked per item, so one refusal never stops the rest. */
export function approve(ids: string[], by: 'token' | 'dsc'): ApproveOutcome {
  const me = actor(), now = Date.now(), out: ApproveOutcome = { sent: [], next: [], notSent: [] }
  for (const id of ids) {
    const i = findItem(id)
    if (!i || !waitsFor(i, me) || i.blocked || (needsDsc(i) && by !== 'dsc')) continue
    const rule = itemRule(i)
    const approvals = [...i.approvals, { who: me, step: i.step, at: now, by }]
    const stepDone = approvals.filter((a) => a.step === i.step).length >= rule.steps[i.step].need
    const last = stepDone && i.step === rule.steps.length - 1
    const moves = i.kind === 'payment' || i.kind === 'salary' || i.kind === 'tax'
    if (last && i.sweep && debit(i).balance < i.amount) {
      patchItem(id, { notSent: `${debit(i).text} didn’t have enough balance at ${formatTime(now)}.` }, { kind: 'note', title: 'Not moved: not enough balance', who: me })
      out.notSent.push(findItem(id)!); continue
    }
    if (last && moves && (i.refuseOnce || account(i.account).balance < i.amount)) {
      patchItem(id, { refuseOnce: undefined, notSent: `${accountText(i.account).replace(/ {2}/g, ' ')} didn’t have enough balance at ${formatTime(now)}.` }, { kind: 'note', title: 'Not sent: not enough balance', who: me })
      out.notSent.push(findItem(id)!); continue
    }
    const event = { kind: 'approved' as const, title: by === 'dsc' ? `Signed by ${PEOPLE[me].name} with DSC` : `Approved by ${PEOPLE[me].name}`, who: me }
    if (!last) {
      patchItem(id, { approvals, step: stepDone ? i.step + 1 : i.step, askedAt: stepDone ? now : i.askedAt, notSent: undefined, hint: i.hint, reset: undefined }, event)
      if (stepDone) for (const d of rule.steps[i.step + 1].who) notify(d, 'Waiting for your approval', `${i.name}, ${inr(i.amount)}, after ${first(me)}.`, `/approvals/${id}`, 'check')
      out.next.push(findItem(id)!); continue
    }
    if (moves) setWork({ accounts: state.accounts.map((a) => (a.id === i.account ? { ...a, balance: a.balance - i.amount } : a)) })
    patchItem(id, { approvals, notSent: undefined, reset: undefined, hint: i.hint && { ...i.hint, reported: undefined }, status: moves ? (i.valueDate && i.valueDate > TODAY ? 'scheduled' : 'sending') : 'paid' }, event)
    out.sent.push(findItem(id)!)
    if (i.sweep) {
      setWork({ cash: { ...moveCash(state.cash, i.sweep.from, i.sweep.to, i.amount), at: now } })
      const to = cashAccount(state.cash, i.sweep.to).name
      patchItem(id, { settledAt: now }, { kind: 'paid', title: `Moved into ${to} by Lumen Bank` })
      notify(i.maker, `${first(me)} approved your ${i.sweep.how}`, `${inr(i.amount)} is in ${to} now.`, linkFor(i), 'check')
    } else if (i.kind === 'payee') {
      const until = now + 24 * 3_600_000
      patchPayee(i.payeeId!, { status: 'cooling', coolingUntil: until, was: undefined }, { kind: 'approved', title: `Approved by ${PEOPLE[me].name}, Checker`, who: me, note: `Cooling period: up to ${inr(NEW_PAYEE_LIMIT)} a payment until ${formatShortDate(until)}, ${formatTime(until)}` })
      notify(i.maker, `${findPayee(i.payeeId)!.name} is approved`, `You can pay them up to ${inr(NEW_PAYEE_LIMIT)} at a time for 24 hours.`, `/beneficiaries/${i.payeeId}`, 'check')
    } else if (moves) {
      notify(i.maker, `${first(me)} approved ${i.name}`, i.valueDate && i.valueDate > TODAY ? `${inr(i.amount)} goes out on ${shortDay(i.valueDate)}.` : `${inr(i.amount)} is on its way to the bank.`, linkFor(i), 'check')
      if (findItem(id)!.status === 'sending') later(8000, () => settle(id))
    }
  }
  return out
}
/** The maker's page for an item. */
export const linkFor = (i: Item) => (i.kind === 'salary' ? `/files/${i.id}` : i.kind === 'tax' ? `/tax/${i.id}` : i.kind === 'payee' ? `/beneficiaries/${i.payeeId}` : i.kind === 'sweep' ? `/sweeps/${i.id}` : `/payments/${i.id}`)

export function settle(id: string) {
  const i = findItem(id)
  if (!i || !['sending', 'scheduled'].includes(i.status)) return
  const early = i.valueDate && i.valueDate > TODAY
  const now = early ? at(i.valueDate!, '9:30') : Date.now()
  const utr = `LUMNR5${(early ? i.valueDate! : TODAY).replace(/-/g, '')}${String(47000 + state.seq).padStart(8, '1')}`
  setWork({ seq: state.seq + 1 })
  const file = state.files.find((f) => f.id === id)
  patchItem(id, { status: 'paid', utr, settledAt: now, tax: i.tax && { ...i.tax, cin: `SBIN26123100${String(45612 + state.seq - 419).padStart(6, '0')}` } })
  const paid = findItem(id)!
  patchItem(id, { events: [{ kind: 'paid', title: i.kind === 'salary' ? 'Run by Lumen Bank' : `Paid by Lumen Bank · UTR ${utr}`, at: now }, ...paid.events] })
  if (file?.rows.length) patchFile(id, { result: resultOf(file, now), updatedAt: now })
  const payee = findPayee(i.payeeId)
  if (payee && i.kind === 'payment') patchPayee(payee.id, { lastPaid: { amount: i.amount, day: i.valueDate ?? TODAY } })
  notify(i.maker, i.kind === 'salary' ? `The bank ran ${i.name}` : `Credited to ${i.name}`, i.kind === 'salary' ? 'See which rows were paid and which came back.' : `${inr(i.amount)}. UTR ${utr}.`, linkFor(i), 'check')
}
/** Demo only: moves the bank on, so scheduled items and files get their result now. */
export const runBank = () => { const due = state.items.filter((i) => i.status === 'sending' || (i.status === 'scheduled' && !i.id.startsWith('PAY-2027'))); due.forEach((i) => settle(i.id)); toast(due.length ? `The bank ran ${plural(due.length, 'item')}.` : 'Nothing is waiting at the bank.') }

export function reject(ids: string[], reason: string, note: string) {
  const me = actor(), now = Date.now()
  for (const id of ids) {
    const i = findItem(id)
    if (!i || !waitsFor(i, me)) continue
    patchItem(id, { status: 'rejected', decision: { by: me, at: now, reason, note }, settledAt: now, hint: i.hint && { ...i.hint, reported: undefined } }, { kind: 'rejected', title: `Rejected by ${PEOPLE[me].name}`, who: me, note: [reason, note && `“${note}”`].filter(Boolean).join(' · ') })
    if (i.kind === 'payee') patchPayee(i.payeeId!, findPayee(i.payeeId)!.was ? { ...findPayee(i.payeeId)!.was, was: undefined } : { status: 'rejected' }, { kind: 'rejected', title: `Rejected by ${PEOPLE[me].name}, Checker`, who: me, note: note || reason })
    notify(i.maker, `${first(me)} rejected ${i.name}`, note ? `${reason}. “${note}”` : `${reason}.`, linkFor(i), 'back')
  }
}
export function sendBack(id: string, reason: string, note: string) {
  const me = actor(), i = findItem(id)!
  if (!waitsFor(i, me)) return
  patchItem(id, { status: 'sentback', decision: { by: me, at: Date.now(), reason, note } }, { kind: 'sentback', title: `Sent back by ${PEOPLE[me].name}`, who: me, note: [reason, note && `“${note}”`].filter(Boolean).join(' · ') })
  notify(i.maker, `${first(me)} sent back ${i.name}`, note ? `“${note}”` : `${reason}.`, linkFor(i), 'back')
}
export function dismissHint(id: string, reason: string) {
  const i = findItem(id)!, me = actor()
  patchItem(id, { hint: { ...i.hint!, dismissed: { by: me, reason, at: Date.now() } } }, { kind: 'dismissed', title: `Risk hint dismissed by ${PEOPLE[me].name}`, who: me, note: `Reason: “${reason}”` })
}
export function reportToBank(id: string) {
  const i = findItem(id)!, me = actor(), ref = 'LBF-2612-0091'
  patchItem(id, { hint: { ...i.hint!, reported: { ref, at: Date.now() } } }, { kind: 'reported', title: `Reported to Lumen Bank by ${PEOPLE[me].name}`, who: me, note: `Report ${ref}. The payment is on hold.` })
  notify(i.maker, `${i.name} is on hold`, `Arjun reported it to Lumen Bank’s fraud team. Report ${ref}.`, linkFor(i), 'risk')
}

/* ---- Sweeps between the company's own accounts ---- */
export function submitSweep(from: CashId, to: CashId, amount: number, why: string): string {
  const me = actor(), now = Date.now(), id = nextRef('SWP'), a = cashAccount(state.cash, from), b = cashAccount(state.cash, to)
  const item: Item = { id, kind: 'sweep', name: moveName(a, to), to: b.name, amount, maker: me, status: 'waiting', step: 0, approvals: [], createdAt: now, submittedAt: now, valueDate: TODAY, method: 'RTGS', account: 'main', purpose: why, sweep: { from, to, how: howOf(from, to) },
    events: [{ kind: 'submitted', title: `Submitted by ${PEOPLE[me].name}, ${PEOPLE[me].role}`, at: now, who: me, note: 'With transaction password and OTP' }] }
  setWork({ items: [item, ...state.items] })
  notify('rakesh', 'Waiting for your approval', `${item.name}, ${inr(amount)} into ${b.name}, from ${first(me)}.`, `/approvals/${id}`, 'check')
  return id
}
export const sweepWaiting = (match: (s: NonNullable<Item['sweep']>) => boolean) => state.items.find((i) => i.sweep && i.status === 'waiting' && match(i.sweep))

/* ---- Beneficiaries ---- */
const askPayee = (payee: Payee, title: string) => {
  const now = Date.now(), id = `BEN-2026-1231-${String(state.seq - 400).padStart(2, '0')}`
  setWork({ seq: state.seq + 1, items: [{ id, kind: 'payee', name: `${title} · ${payee.name}`, payeeId: payee.id, amount: 0, maker: actor(), status: 'waiting', step: 0, approvals: [], createdAt: now, submittedAt: now, valueDate: null, method: 'NEFT', account: 'main', events: [{ kind: 'created', title: `Added by ${PEOPLE[actor()].name}`, at: now, who: actor() }],
    hint: payee.match === 'none' ? { lead: 'The name at the bank is different. Check it with the supplier before you approve.', reasons: [`${payee.bank} says this account belongs to ${payee.nameAtBank}.`, 'Meena saw this and saved it anyway.'], basis: 'Checked against all of Sharma Textiles’ payees.' } : undefined }, ...state.items] })
  notify(CHECKERS[0], 'Payee waiting for you', `${title}: ${payee.name}, from ${first(actor())}.`, `/approvals/${id}`, 'shield')
}
export function addPayee(p: Pick<Payee, 'name' | 'legal' | 'bank' | 'last4' | 'ifsc' | 'about' | 'match' | 'nameAtBank'>) {
  const id = `${p.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${state.seq}`
  const payee: Payee = { id, ...p, added: TODAY, status: 'waiting', past: [], events: [{ kind: 'created', title: `Added by ${PEOPLE[actor()].name}, Maker`, at: Date.now(), who: actor(), note: p.match === 'strong' ? `Name check: strong match with “${p.nameAtBank}” at ${p.bank}` : `Name check: does not match “${p.nameAtBank}” at ${p.bank}. Saved anyway.` }] }
  setWork({ payees: [payee, ...state.payees] }); askPayee(payee, 'New payee')
  return id
}
export function changePayeeAccount(id: string, bankName: string, last4: string, ifsc: string) {
  const p = findPayee(id)!
  patchPayee(id, { bank: bankName, last4, ifsc, status: 'waiting', pastBank: payeeBank(p), was: { bank: p.bank, last4: p.last4, ifsc: p.ifsc, status: p.status } }, { kind: 'edited', title: `Account details changed by ${PEOPLE[actor()].name}`, who: actor(), note: 'Waiting for Arjun’s approval. Payments stay on hold until then.', changes: [{ what: 'Account number', from: `···· ${p.last4}`, to: `···· ${last4}` }, { what: 'IFSC', from: p.ifsc, to: ifsc }] })
  askPayee(findPayee(id)!, 'Account change')
}

/* ---- Challans ---- */
export type Challan = { type: TaxType; title: string; form: string; portal: string; refName: string; payer: [string, string][]; period: string; validTill: string; lines: [string, number][]; total: number }
const MADE: Record<TaxType, Omit<Challan, 'type' | 'total'>> = {
  GST: { title: 'GST', form: 'GST PMT-06', portal: 'GST portal', refName: 'CPIN', payer: [['GSTIN', '24AAACS1234F1Z5'], ['Legal name', 'Sharma Textiles Pvt Ltd']], period: 'November 2026', validTill: '2027-01-14', lines: [['CGST', 184500], ['SGST', 184500], ['Interest and late fee', 0]] },
  'Income tax': { title: 'income tax', form: 'Challan 281', portal: 'income tax portal', refName: 'CRN', payer: [['TAN', 'SRTS01234F'], ['Legal name', 'Sharma Textiles Pvt Ltd']], period: 'December 2026', validTill: '2027-01-07', lines: [['TDS on salaries (192)', 286000], ['Interest', 0], ['Fee', 0]] },
  Customs: { title: 'customs duty', form: 'Customs duty', portal: 'ICEGATE', refName: 'ICEGATE challan', payer: [['IEC', '0596012345'], ['Legal name', 'Sharma Textiles Pvt Ltd']], period: 'December 2026', validTill: '2027-01-05', lines: [['Basic customs duty', 84600], ['Social welfare surcharge', 8460], ['IGST', 41300]] },
  'EPF and ESIC': { title: 'EPF', form: 'EPF ECR', portal: 'EPFO portal', refName: 'TRRN', payer: [['Establishment', 'GJSRT0012345000'], ['Legal name', 'Sharma Textiles Pvt Ltd']], period: 'December 2026', validTill: '2027-01-15', lines: [['Employee share', 241800], ['Employer share', 220100], ['Admin charges', 11200]] },
}
export const challan = (type: TaxType): Challan => ({ type, ...MADE[type], total: MADE[type].lines.reduce((n, [, a]) => n + a, 0) })
export const EXPIRED_CPIN = '24122600009871'
/** Looks the number up on the tax portal. Returns what's wrong, or null when it can be paid. */
export function lookUpChallan(type: TaxType, ref: string): string | null {
  const c = challan(type), clean = ref.replace(/\s/g, '')
  const ok = type === 'GST' ? /^\d{14}$/ : type === 'EPF and ESIC' ? /^\d{10,13}$/ : type === 'Income tax' ? /^\d{14}$/ : /^\d{7,10}$/
  if (!ok.test(clean)) return type === 'GST' ? 'A CPIN has 14 digits.' : type === 'Income tax' ? 'A CRN has 14 digits.' : type === 'Customs' ? 'An ICEGATE challan number has 7 to 10 digits.' : 'A TRRN has 10 to 13 digits.'
  if (clean === EXPIRED_CPIN) return `This challan expired on 28 Dec 2026. Create a new one on the ${c.portal}.`
  const twin = state.items.find((i) => i.kind === 'tax' && i.tax?.ref.split(' ').at(-1) === clean && !['rejected', 'withdrawn'].includes(i.status))
  if (twin) return twin.status === 'expired' ? `This challan has expired. Create a new one on the ${c.portal}.` : `This challan is already ${twin.status === 'paid' ? 'paid' : 'on its way'}. See ${twin.id} in Tax and challans.`
  return null
}
export function submitChallan() {
  const now = Date.now(), c = challan(state.tax.type), me = actor(), id = nextRef('TAX')
  const item: Item = { id, kind: 'tax', name: `${c.form} · ${c.period.split(' ')[0]}`, amount: c.total, maker: me, status: 'waiting', step: 0, approvals: [], createdAt: now, submittedAt: now, valueDate: TODAY, method: 'NEFT', account: state.tax.account, purpose: c.type,
    tax: { type: c.type, ref: `${c.refName} ${state.tax.ref.replace(/\s/g, '')}`, period: c.period, split: c.lines.filter(([, a]) => a).map(([n, a]) => `${n} ${inr(a)}`).join('  ·  '), gstin: c.payer[0][1], validTill: c.validTill },
    events: [{ kind: 'submitted', title: `Submitted by ${PEOPLE[me].name}, Maker`, at: now, who: me, note: 'With transaction password and OTP' }] }
  setWork({ items: [item, ...state.items], tax: { ...state.tax, step: 4, doneId: id } }); askChecker(item)
  return id
}

/* ---- Salary files ---- */
const cache = new WeakMap<Row[], Checked>()
export const checked = (f: { rows: Row[] }): Checked => { let c = cache.get(f.rows); if (!c) { c = checkRows(f.rows); cache.set(f.rows, c) } return c }
export const patchFile = (id: string, patch: Partial<SalaryFile>) => setWork({ files: state.files.map((f) => (f.id === id ? { ...f, ...patch } : f)) })
/** Rows still in Meena's hands: all of a draft, or what was left behind when the file went for approval. */
export const openRows = (f: SalaryFile) => f.rows.filter((r) => !f.sent?.includes(r.row) && !f.moved?.includes(r.row))
export const readyRows = (f: SalaryFile) => { const c = checked(f); return openRows(f).filter((r) => !c.problems.has(r.row)) }
export const problemRows = (f: SalaryFile) => { const c = checked(f); return openRows(f).filter((r) => c.problems.has(r.row)) }
export const sentRows = (f: SalaryFile) => { const s = new Set(f.sent); return f.rows.filter((r) => s.has(r.row)) }
export const sumRows = (rows: Row[]) => rows.reduce((n, r) => n + (rowAmount(r) || 0), 0)

/** Tries a fix on one row. Returns what's still wrong, or null when the row now passes. */
export function fixRow(fileId: string, row: number, patch: Partial<Row>): string | null {
  const f = state.files.find((x) => x.id === fileId)!, before = f.rows.find((r) => r.row === row)!
  const rows = f.rows.map((r) => (r.row === row ? { ...r, ...patch } : r))
  const c = checkRows(rows), still = c.problems.get(row)
  if (still) return still.text
  const label: Partial<Record<keyof Row, string>> = { id: 'Employee ID', name: 'Name', account: 'Account number', ifsc: 'IFSC', amount: 'Amount' }
  const changed = (Object.keys(patch) as (keyof Row)[]).filter((k) => patch[k] !== before[k])
  const text = `${changed.map((k) => `${label[k]} changed to ${k === 'amount' ? inr(rowAmount({ ...before, ...patch })) : patch[k]}`).join(', ')} and checked`
  cache.set(rows, c)
  patchFile(fileId, { rows, print: f.print ?? fingerprint(f.rows), fixes: { ...f.fixes, [row]: { before: f.fixes[row]?.before ?? before, text } }, updatedAt: Date.now() })
  return null
}
export function undoFix(fileId: string, row: number) {
  const f = state.files.find((x) => x.id === fileId)!, { [row]: fix, ...fixes } = f.fixes
  if (fix) patchFile(fileId, { rows: f.rows.map((r) => (r.row === row ? fix.before : r)), fixes, updatedAt: Date.now() })
}

/** Same rows as a file that already went for approval, also when some of its rows were fixed after the upload. */
const twinOf = (rows: Row[]) => {
  const print = fingerprint(rows)
  return state.files.find((f) => f.stage === 'submitted' && f.rows.length === rows.length && !['withdrawn', 'rejected', 'expired'].includes(findItem(f.id)?.status ?? '') && (f.print === print || fingerprint(f.rows) === print))
}
export async function startUpload(file: File, valueDate: string, accountId: AccountId) {
  const base: Upload = { name: file.name, size: file.size, phase: 'uploading', done: 0, total: 100, rows: [], valueDate, account: accountId }
  setWork({ upload: base })
  const fail = (short: string, text: string) => setWork({ upload: { ...base, phase: 'error', error: { short, text } } })
  if (!/\.(csv|xlsx)$/i.test(file.name)) return fail(`${file.name} isn’t a CSV or XLSX file.`, 'Save it as CSV or XLSX and drop it again. The template opens in Excel.')
  if (file.size > MAX_BYTES) return fail(`${file.name} is larger than 5 MB.`, 'Split it into smaller files and upload them one at a time.')
  let table: string[][]
  try { table = /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : await parseXlsx(file) } catch { return fail(`${file.name} can’t be opened. Save it again and drop it here.`, 'The file is damaged or has a password. Save a fresh copy without a password, then upload it again.') }
  const read = readTable(table, file.name)
  let p = 0
  const mine = () => state.upload?.name === base.name && state.upload.phase === 'uploading'
  const step = () => {
    if (!mine()) return
    p += 16
    if (p < 100) { setWork({ upload: { ...base, done: p } }); later(130, step); return }
    if (!read.ok) return fail(read.short, read.text)
    setWork({ upload: { ...state.upload!, phase: 'ready', done: 100, rows: read.rows } })
  }
  step()
}
export function checkFile() {
  const u = state.upload
  if (!u || (u.phase !== 'ready' && u.phase !== 'duplicate')) return
  const twin = twinOf(u.rows)
  if (twin) setWork({ upload: { ...u, phase: 'duplicate', twin: { id: twin.id, itemId: twin.id } } })
  else checkUpload(u)
}
/** Counts through the rows over about five seconds. It keeps going when the person leaves the page. */
export function checkUpload(u: Upload, from = 0) {
  setWork({ upload: { ...u, phase: 'checking', done: from, total: u.rows.length } })
  const step = () => {
    const cur = state.upload
    if (!cur || cur.phase !== 'checking' || cur.name !== u.name) return
    const done = Math.min(cur.total, cur.done + Math.max(1, Math.ceil(cur.total / 24)))
    if (done < cur.total) { setWork({ upload: { ...cur, done } }); later(200, step); return }
    finishUpload(cur)
  }
  later(200, step)
}
function finishUpload(u: Upload) {
  const print = fingerprint(u.rows), now = Date.now()
  const same = state.files.find((f) => f.stage === 'draft' && f.name === u.name && f.rows.length === u.rows.length && (fingerprint(f.rows) === print || Object.keys(f.fixes).length > 0))
  const id = same?.id ?? `BLK-2026-1231-${String(state.seq - 410).padStart(2, '0')}`
  const file: SalaryFile = { id, name: u.name, size: u.size, stage: 'draft', updatedAt: now, checkedAt: now, valueDate: u.valueDate, account: u.account, rows: u.rows, fixes: {} }
  setWork({ seq: state.seq + (same ? 0 : 1), upload: null, files: [file, ...state.files.filter((f) => f.id !== id)], open: `checked:${id}` })
  const c = checked(file)
  notify(actor(), c.problems.size ? `${plural(c.problems.size, 'row')} in ${u.name} need${c.problems.size === 1 ? 's' : ''} fixing` : `${u.name} is checked`, `${plural(c.readyCount, 'row')} ready to pay.`, `/files/${id}/${c.problems.size ? 'fix' : 'review'}`, 'file')
}
/** A linked file with only the given rows, e.g. corrected rows or rows the bank sent back. */
export function linkedFile(parent: SalaryFile, rows: Row[], name: string, from = rows.map((r) => r.row)): string {
  const id = `BLK-2026-1231-${String(state.seq - 410).padStart(2, '0')}`, now = Date.now()
  setWork({ seq: state.seq + 1, files: [{ id, name, size: rows.length * 80, stage: 'draft', updatedAt: now, checkedAt: now, valueDate: parent.valueDate < TODAY ? TODAY : parent.valueDate, account: parent.account, rows: rows.map((r, i) => ({ ...r, row: i + 1 })), fixes: {}, linkedTo: parent.id }, ...state.files.map((f) => (f.id === parent.id ? { ...f, moved: [...(f.moved ?? []), ...from] } : f))] })
  return id
}
/** An earlier version of the same month's file that nobody has approved yet: sending both would pay salaries twice. */
export const replacedBy = (f: SalaryFile) => state.items.find((i) => i.kind === 'salary' && i.id !== f.id && i.status === 'waiting' && i.approvals.length === 0 && i.name === f.name && !f.linkedTo)
export function submitFile(id: string, remind: boolean) {
  const f = state.files.find((x) => x.id === id)!, ready = readyRows(f), total = sumRows(ready), now = Date.now(), me = actor()
  const old = replacedBy(f), left = problemRows(f)
  if (old) patchItem(old.id, { status: 'withdrawn', settledAt: now }, { kind: 'withdrawn', title: `Replaced by ${id}`, who: me })
  const item: Item = { id, kind: 'salary', name: f.name, amount: total, maker: me, status: 'waiting', step: 0, approvals: [], createdAt: f.checkedAt, submittedAt: now, valueDate: f.valueDate, method: 'NEFT', account: f.account, purpose: 'Salaries',
    file: { rows: ready.length, toFix: left.length, methods: `NEFT for ${plural(ready.length, 'row')}`, replaces: old?.id },
    events: [{ kind: 'submitted', title: `Submitted by ${PEOPLE[me].name}, Maker`, at: now, who: me, note: `${plural(ready.length, 'row')}, ${inr(total)}` }, { kind: 'created', title: `Uploaded by ${PEOPLE[me].name}, Maker`, at: f.checkedAt, who: me }] }
  patchFile(id, { stage: 'submitted', updatedAt: now, sent: ready.map((r) => r.row) })
  setWork({ items: [item, ...state.items.filter((i) => i.id !== id)] })
  askChecker(item, remind && daysFrom(f.valueDate) <= 1 ? `Salaries are due ${daysFrom(f.valueDate) ? `tomorrow, ${shortDay(f.valueDate)}` : 'today'}` : 'Salary file waiting for you')
}
export function rowResult(r: Row): { status: 'Paid' | 'Failed at bank' | 'Returned'; text: string; needsAccount: boolean } {
  const reply = BANK_REPLIES[r.id]
  return reply ? { status: reply.status, text: reply.reason, needsAccount: reply.needsAccount } : { status: 'Paid', text: `N0012701010${String(4511 + r.row).padStart(5, '0')}`, needsAccount: false }
}
function resultOf(f: SalaryFile, when: number): FileResult {
  const out: FileResult = { paid: 0, failed: 0, returned: 0, paidTotal: 0, failedTotal: 0, returnedTotal: 0, at: when }
  for (const r of sentRows(f)) {
    const s = f.linkedTo ? 'Paid' : rowResult(r).status, n = rowAmount(r)
    if (s === 'Paid') { out.paid++; out.paidTotal += n } else if (s === 'Returned') { out.returned++; out.returnedTotal += n } else { out.failed++; out.failedTotal += n }
  }
  return out
}
export { addDays, inrShort, DIRECTORS }
