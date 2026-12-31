import { CLOCK_SHIFT, formatDate, formatTime } from '../auth/format'
import { at as when } from '../work/dates'
import { PEOPLE } from '../work/matrix'
import { inr } from '../work/money'
import { csvCell } from '../work/salary'
import { getWork, itemRule } from '../work/store'
import type { EventKind, Item, WorkEvent } from '../work/types'
import { ROLE_NAMES } from './data'
import type { AdminUser } from './data'
import { accountsText, admin, roleText, stamp, USER_STATUS, users } from './store'

export type AuditKind = 'approve' | 'submit' | 'return' | 'admin' | 'export'
export type AuditEvent = { id: string; at: number; name: string; userId: string; role: string; roleLong: string; kind: AuditKind; action: string; object: string; about: string; amount?: number; auth: string; comment?: string; history?: WorkEvent[] }

const pad = (n: number, w = 2) => String(n).padStart(w, '0')
const parts = (ts: number) => { const d = new Date(ts + CLOCK_SHIFT + 19_800_000); return { d: pad(d.getUTCDate()), m: pad(d.getUTCMonth() + 1), y: pad(d.getUTCFullYear() % 100), h: pad(d.getUTCHours()), min: pad(d.getUTCMinutes()), s: pad(d.getUTCSeconds()) } }
/** The log records seconds, unlike the rest of the app. */
export const exact = (ts: number) => { const [t, half] = formatTime(ts).split(' '); return `${formatDate(ts)}, ${t}:${parts(ts).s} ${half}` }
export const monthOf = (ts: number) => { const p = parts(ts); return `20${p.y}-${p.m}` }
const ref = (ts: number, seed: string) => { const p = parts(ts); let h = 7; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) % 90_000; return `AUD-${p.d}${p.m}${p.y}${p.h}${p.min}-${h + 10_000}` }
const who = (name: string) => { const u = admin().users.find((x) => x.name === name), p = Object.values(PEOPLE).find((x) => x.name === name); return { name, userId: u?.id ?? p?.userId ?? '—', role: p?.role ?? ROLE_NAMES[u?.roles[0] ?? 'viewer'], roleLong: u ? roleText(u) : p?.role ?? '—', signing: u?.signing ?? 'Soft token' } }

const NOV: [day: string, time: string, name: string, object: string, about: string, amount: number, id?: string][] = [
  ['2026-11-28', '16:12:09', 'Rakesh Sharma', 'PAY2611280117', 'Gupta Machinery · RTGS', 4_000_000, 'AUD-2811261612-77812'], ['2026-11-28', '15:58:41', 'Arjun Mehta', 'PAY2611280117', 'Gupta Machinery · RTGS', 4_000_000],
  ['2026-11-21', '14:40:17', 'Sunita Rao', 'PAY2611210042', 'Surat Dyes · RTGS', 6_250_000], ['2026-11-21', '13:05:52', 'Arjun Mehta', 'PAY2611210042', 'Surat Dyes · RTGS', 6_250_000],
  ['2026-11-14', '17:21:30', 'Vikram Shah', 'PAY2611140009', 'Reliance Polymers · RTGS', 11_200_000], ['2026-11-14', '16:48:03', 'Rakesh Sharma', 'PAY2611140009', 'Reliance Polymers · RTGS', 11_200_000], ['2026-11-14', '11:02:44', 'Deepak Iyer', 'PAY2611140009', 'Reliance Polymers · RTGS', 11_200_000],
  ['2026-11-06', '10:15:26', 'Sunita Rao', 'SAL-NOV-2026', 'Salary file · 796 rows', 13_184_200],
]
const nov = (): AuditEvent[] => {
  const stampOf = (day: string, time: string) => when(day, time.slice(0, 5)) + Number(time.slice(6)) * 1000
  return NOV.map(([day, time, name, object, about, amount, id]) => {
    const p = who(name), at = stampOf(day, time), file = object.startsWith('SAL')
    const history: WorkEvent[] = [...(object === 'PAY2611280117' ? [{ at: when(day, '11:40'), kind: 'created' as const, title: 'Meena Patel created it' }] : []),
      ...NOV.filter((n) => n[3] === object).reverse().map((n): WorkEvent => ({ at: stampOf(n[0], n[1]), kind: 'approved', title: `${n[2]} approved, ${who(n[2]).role === 'Checker' ? 'step 1' : 'step 2'}` })), ...(object === 'PAY2611280117' ? [{ at: when(day, '16:20'), kind: 'approved' as const, title: 'Sunita Rao approved; sent to bank' }] : [])]
    return { id: id ?? ref(at, name + object), at, ...p, kind: 'approve', action: file ? 'Approved file' : 'Approved payment', object, about, amount, auth: p.signing.replace(' · ', ' · serial '), history }
  })
}

const NOUN: Record<Item['kind'], string> = { payment: 'payment', salary: 'salary file', tax: 'challan', payee: 'beneficiary', sweep: 'sweep' } as Record<Item['kind'], string>
const VERB: Partial<Record<EventKind, [string, AuditKind]>> = { created: ['Created', 'submit'], edited: ['Edited', 'submit'], submitted: ['Submitted', 'submit'], withdrawn: ['Withdrew', 'return'], approved: ['Approved', 'approve'], rejected: ['Rejected', 'return'], sentback: ['Sent back', 'return'] }
const fromItems = (): AuditEvent[] => getWork().items.flatMap((i) => i.events.flatMap((e): AuditEvent[] => {
  const v = VERB[e.kind]; if (!v || !e.who) return []
  const p = who(PEOPLE[e.who].name), signed = i.approvals.find((a) => a.who === e.who)
  return [{ id: ref(e.at, i.id + e.kind + e.who + e.title), at: e.at, ...p, kind: v[1], action: `${v[0]} ${NOUN[i.kind]}`, object: i.id, about: i.kind === 'payment' ? `${i.name} · ${i.method}` : i.name, amount: i.amount || undefined, auth: e.kind === 'approved' ? (signed?.by === 'dsc' ? 'DSC token' : 'Soft token') : e.kind === 'submitted' && admin().settings.stepUp ? 'Transaction password and OTP' : 'Signed-in session', comment: e.note, history: i.events }]
}))
const fromAdmin = (): AuditEvent[] => admin().changes.flatMap((c) => {
  const first = c.title.split(' · '), what = first[0].toLowerCase(), base = { kind: 'admin' as const, object: c.id, about: c.title }
  const history: WorkEvent[] = [{ at: c.at, kind: 'created', title: `${PEOPLE[c.by].name} proposed it` }, ...(c.decided ? [{ at: c.decided.at, kind: c.status === 'approved' ? 'approved' as const : c.status === 'rejected' ? 'rejected' as const : 'withdrawn' as const, title: `${PEOPLE[c.decided.by].name} ${c.status === 'withdrawn' ? 'withdrew' : c.status} it` }] : [])]
  return [{ id: ref(c.at, c.id), at: c.at, ...who(PEOPLE[c.by].name), ...base, action: `Proposed ${what}`, auth: 'Transaction password and OTP', comment: c.reason, history },
    ...(c.decided ? [{ id: c.decided.audit, at: c.decided.at, ...who(PEOPLE[c.decided.by].name), ...base, action: `${c.status[0].toUpperCase()}${c.status.slice(1)} ${what}`, auth: c.status === 'withdrawn' ? 'Signed-in session' : 'Transaction password and OTP', comment: [c.decided.reason, c.decided.note].filter(Boolean).join('. ') || undefined, history }] : [])]
})
const fromEvents = (): AuditEvent[] => admin().events.map((e) => ({ id: ref(e.at, e.object + e.action), at: e.at, ...who(PEOPLE[e.by].name), kind: e.action === 'Exported' ? 'export' : 'admin', action: e.action, object: e.object, about: e.about, auth: e.action === 'Exported' ? 'Signed-in session' : 'Transaction password and OTP' }))
/** Everything recorded, newest first. Built from what really happened in the app, so it can't be edited. */
export const auditLog = (): AuditEvent[] => [...fromEvents(), ...fromAdmin(), ...fromItems(), ...nov()].filter((e) => e.at <= Date.now()).sort((a, b) => b.at - a.at)

export type Filters = { month: string; action: string; amount: string; user: string; q: string }
export function search(log: AuditEvent[], f: Filters) {
  const q = f.q.trim().toLowerCase()
  return log.filter((e) => (!f.month || monthOf(e.at) === f.month) && (!f.action || e.kind === f.action) && (!f.amount || (e.amount ?? 0) > Number(f.amount)) && (!f.user || e.userId === f.user) && (!q || [e.object, e.about, e.userId, e.name, e.id].some((v) => v.toLowerCase().includes(q))))
}
const csv = (rows: string[][]) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n')
export const auditCsv = (list: AuditEvent[]) => csv([['Event ID', 'Date and time (IST)', 'User', 'User ID', 'Role', 'Action', 'Object', 'Details', 'Amount', 'Outcome'], ...list.map((e) => [e.id, exact(e.at), e.name, e.userId, e.role, e.action, e.object, e.about, e.amount ? inr(e.amount) : '', 'Success'])])
export const usersCsv = (list: AdminUser[] = users()) => csv([['Name', 'User ID', 'Role', 'Accounts', 'Last sign-in', 'Status'], ...list.map((u) => [u.name, u.id, roleText(u), accountsText(u), u.lastSignIn ? stamp(u.lastSignIn) : 'Not signed in yet', USER_STATUS[u.status][1]])])
export { csv }
/** Payments waiting under each rule. */
export const waitingUnder = (no: number) => getWork().items.filter((i) => i.status === 'waiting' && i.kind !== 'payee' && i.kind !== 'sweep' && itemRule(i).no === no)
