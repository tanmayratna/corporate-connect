import { bank } from '../auth/store'
import type { User } from '../auth/mockBank'
import { formatDate, formatShortDate, formatTime } from '../auth/format'
import { shortDay, TODAY } from '../work/dates'
import { addPerson, first, PEOPLE } from '../work/matrix'
import type { PersonId } from '../work/matrix'
import { actor, getWork, notify, setWork } from '../work/store'
import { inrShort, parseAmount } from '../work/money'
import { ACCOUNTS, accountName, ROLE_NAMES, WEEK } from './data'
import type { AccountKey, Admin, AdminUser, Change, Field, GroupId, Level, NewUser, RoleId } from './data'

export const admin = () => getWork().admin
export const setAdmin = (patch: Partial<Admin>) => setWork({ admin: { ...admin(), ...patch } })
export const userOf = (id?: string) => admin().users.find((u) => u.id === id)
export const personId = (p: PersonId) => PEOPLE[p].userId ?? ''
export const isAdmin = (p: PersonId) => { const u = userOf(personId(p)); return !!u && u.roles.includes('admin') && u.status === 'active' }
/** The admin who has to agree when `p` proposes something. */
export const otherAdmin = (p: PersonId): PersonId => (p === 'rakesh' ? 'kiran' : 'rakesh')
export const givenName = (name: string) => name.split(' ')[0]

export const isMaker = (u: AdminUser) => u.roles.includes('maker')
export const approves = (u: AdminUser) => u.roles.includes('checker') || u.roles.includes('authorizer')
export const roleText = (u: AdminUser) => {
  if (u.roles.includes('auditor')) return 'Auditor (read-only)'
  const g = admin().groups.find((x) => u.groups.includes(x.id))
  return u.roles.map((r) => ROLE_NAMES[r]).join(' + ') + (approves(u) && g ? ` · ${g.name}` : '')
}
export const accountsText = (u: AdminUser) => {
  const all = Object.values(u.access).filter((l) => l !== 'none'), act = all.filter((l) => l !== 'view').length, n = act || all.length
  return u.roles.includes('auditor') ? 'View all' : !n ? 'No accounts' : u.roles.includes('authorizer') ? 'All accounts' : `${n} ${n === 1 ? 'account' : 'accounts'}`
}
export const stamp = (at: number) => { const d = formatShortDate(at); return `${d === shortDay(TODAY) ? 'Today' : d}, ${formatTime(at)}` }
/** The bank knows when someone finished their first sign-in, so a pending user turns active by themselves. */
export const live = (u: AdminUser): AdminUser => {
  const b = bank.users.find((x) => x.userId === u.id), last = b && bank.lastSignIn(b)
  return { ...u, mobile: b?.mobile ?? u.mobile, status: u.status === 'pending' && b?.status === 'active' ? 'active' : u.status, lastSignIn: last ?? u.lastSignIn }
}
export const users = () => admin().users.map(live)
export const USER_STATUS: Record<AdminUser['status'], ['success' | 'info' | 'danger' | 'neutral', string]> = { active: ['success', 'Active'], pending: ['info', 'Pending activation'], locked: ['danger', 'Locked'], disabled: ['neutral', 'Disabled'] }

/* ---- Pending changes ---- */
export const statusNow = (c: Change, now = Date.now()): Change['status'] => (c.status === 'waiting' && now >= c.expires ? 'expired' : c.status)
export const waitingChanges = () => admin().changes.filter((c) => statusNow(c) === 'waiting')
export const changesFor = (p: PersonId) => (isAdmin(p) ? waitingChanges().filter((c) => c.by !== p) : [])
export const waitingOn = (target: string, kind?: Change['kind']) => waitingChanges().find((c) => c.target === target && (!kind || c.kind === kind))
const auditRef = (now: number) => { const [d, m, y] = [formatDate(now).split(' ')[0].padStart(2, '0'), String(['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].indexOf(formatDate(now).split(' ')[1]) + 1).padStart(2, '0'), formatDate(now).slice(-2)], [hm, ap] = formatTime(now).split(' '), [h, min] = hm.split(':'); return `AUD-${d}${m}${y}${String((Number(h) % 12) + (ap === 'pm' ? 12 : 0)).padStart(2, '0')}${min}-${20417 + admin().changes.filter((c) => c.decided).length}` }

export function propose(c: Omit<Change, 'id' | 'by' | 'at' | 'expires' | 'status'>, at = Date.now()): string {
  const me = actor(), a = admin(), id = `ADM-2612-${String(a.seq).padStart(4, '0')}`
  setAdmin({ seq: a.seq + 1, changes: [{ ...c, id, by: me, at, expires: at + WEEK, status: 'waiting' }, ...a.changes] })
  notify(otherAdmin(me), 'Admin change waiting for you', `${c.title}, from ${PEOPLE[me].name}.`, `/admin/changes/${id}`, 'shield')
  return id
}
/** Only another admin may decide, and only while the change is still waiting. */
export function decide(id: string, ok: boolean, reason?: string, note?: string): boolean {
  const c = admin().changes.find((x) => x.id === id), me = actor(), now = Date.now()
  if (!c || statusNow(c) !== 'waiting' || c.by === me || !isAdmin(me)) return false
  const decided = { by: me, at: now, reason, note: note || undefined, audit: auditRef(now) }
  setAdmin({ ...((ok ? c.run : c.undo)?.(admin()) ?? {}), changes: admin().changes.map((x) => (x.id === id ? { ...x, status: ok ? 'approved' as const : 'rejected' as const, decided } : x)) })
  if (ok) c.after?.()
  notify(c.by, `${first(me)} ${ok ? 'approved' : 'rejected'} ${c.title}`, ok ? 'The change is live.' : [reason, note && `“${note}”`].filter(Boolean).join('. '), `/admin/changes/${id}`, ok ? 'check' : 'back')
  return true
}
export function withdrawChange(id: string): boolean {
  const c = admin().changes.find((x) => x.id === id), me = actor()
  if (!c || statusNow(c) !== 'waiting' || c.by !== me) return false
  setAdmin({ ...(c.undo?.(admin()) ?? {}), changes: admin().changes.map((x) => (x.id === id ? { ...x, status: 'withdrawn' as const, decided: { by: me, at: Date.now(), audit: auditRef(Date.now()) } } : x)) })
  notify(otherAdmin(me), `${first(me)} withdrew a change`, `${c.title}. There’s nothing for you to approve.`, `/admin/changes/${id}`, 'back')
  return true
}

/* ---- Adding a user ---- */
export const emptyUser = (): NewUser => ({ name: '', userId: '', email: '', mobile: '', designation: '', reportsTo: 'Rakesh Sharma, Director', role: 'maker', alsoAdmin: false, accounts: [], perPayment: '', daily: '', types: ['NEFT', 'RTGS', 'IMPS'], groups: [], ends: '31 Mar 2027' })
export const sampleUser = (): NewUser => ({ ...emptyUser(), name: 'Meena Pillai', userId: 'MEENA.P2', email: 'meena.pillai@sharmatextiles.in', mobile: '98250 41377', designation: 'Accounts assistant', accounts: ['main', 'salary'], perPayment: '10,00,000.00', daily: '25,00,000.00', types: ['NEFT', 'RTGS', 'IMPS', 'Salary files'], groups: ['makers', 'salary'] })
export const cleanId = (v: string) => v.trim().toUpperCase()
const taken = (id: string) => admin().users.some((u) => u.id === id) || bank.users.some((u) => u.userId === id)
/** "Meena Pillai" becomes MEENA.P, or MEENA.P2 when that is taken. */
export function suggestId(name: string): string {
  const [a, ...rest] = name.trim().toUpperCase().replace(/[^A-Z ]/g, '').split(/ +/)
  if (!a || !rest.length) return ''
  const base = `${a.slice(0, 12)}.${rest.at(-1)![0]}`
  for (let n = 1; ; n++) { const id = n === 1 ? base : base + n; if (!taken(id)) return id }
}
export type UserErrors = Partial<Record<keyof NewUser, string>>
export const digits = (m: string) => m.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '')
export function checkPerson(d: NewUser): UserErrors {
  const e: UserErrors = {}, id = cleanId(d.userId), mobile = digits(d.mobile), twin = users().find((u) => u.mobile === mobile) ?? bank.users.find((u) => u.mobile === mobile)
  if (d.name.trim().split(/ +/).length < 2) e.name = 'Enter their first and last name.'
  if (!/^[A-Z0-9.]{4,20}$/.test(id)) e.userId = 'Use 4 to 20 letters, numbers and dots.'
  else if (taken(id)) e.userId = `This user ID is taken.${suggestId(d.name) ? ` Try ${suggestId(d.name)}.` : ''}`
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) e.email = 'Enter a work email, like name@sharmatextiles.in.'
  if (!/^[6-9]\d{9}$/.test(mobile)) e.mobile = 'Enter a 10-digit mobile number.'
  else if (twin) e.mobile = `This mobile number is already used by ${twin.name}. Each user needs their own number.`
  if (!d.designation.trim()) e.designation = 'Enter their job title.'
  return e
}
export function checkRole(d: NewUser): UserErrors {
  if (d.alsoAdmin && d.role === 'maker') return { role: 'A role can’t both manage users and make payments' }
  if (d.alsoAdmin && d.role === 'auditor') return { role: 'A role can’t both manage users and audit them' }
  return d.accounts.length ? {} : { accounts: 'Pick at least one account.' }
}
export function checkLimits(d: NewUser): UserErrors {
  const e: UserErrors = {}, per = parseAmount(d.perPayment), day = parseAmount(d.daily)
  if (d.role !== 'maker' && d.role !== 'approver') return e
  if (!(per > 0)) e.perPayment = 'Enter an amount, like 10,00,000.00'
  if (!(day > 0)) e.daily = 'Enter an amount, like 25,00,000.00'
  else if (per > day) e.daily = 'The daily total can’t be lower than one payment.'
  if (d.role === 'maker' && !d.types.length) e.types = 'Pick at least one payment type.'
  return e
}
export const checkGroups = (d: NewUser): UserErrors => (d.role === 'approver' && !d.groups.some((g) => g === 'managers' || g === 'directors') ? { groups: 'Pick the group they approve with.' } : {})
export const formMobile = (m: string) => { const x = digits(m); return `+91 ${x.slice(0, 5)} ${x.slice(5)}` }
const rolesFor = (d: NewUser): RoleId[] => [...(d.role === 'approver' ? [d.groups.includes('directors') ? 'authorizer' as const : 'checker' as const] : [d.role]), ...(d.alsoAdmin ? ['admin' as const] : [])]
export const levelFor = (d: NewUser): Level => (d.role === 'maker' ? 'initiate' : d.role === 'approver' ? 'approve' : 'view')
export const groupNames = (ids: GroupId[]) => admin().groups.filter((g) => ids.includes(g.id)).map((g) => g.name).join(', ')
export const roleName = (d: NewUser) => rolesFor(d).map((r) => ROLE_NAMES[r]).join(' + ')
const lakh = (n: number) => (n >= 10_000_000 ? `₹${n / 10_000_000} crore` : n >= 100_000 ? `₹${n / 100_000} lakh` : inrShort(n))
const list = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0] ?? '')
export const TEMP_PASSWORD = 'Temp#50418'

/** Sends the new person to the second admin. They show in Users as pending, and get no access until it is approved. */
export function submitUser(d: NewUser, at?: number): string {
  const id = cleanId(d.userId), name = d.name.trim(), roles = rolesFor(d), level = levelFor(d), money = d.role === 'maker' || d.role === 'approver', per = parseAmount(d.perPayment), day = parseAmount(d.daily), mobile = digits(d.mobile)
  const user: AdminUser = { id, name, roles, designation: d.designation.trim(), mobile, email: d.email.trim(), groups: d.groups, access: Object.fromEntries(d.accounts.map((k) => [k, level])), signing: d.role === 'approver' ? 'Soft token' : admin().settings.stepUp ? 'Transaction password and OTP' : 'Password at sign-in', lastSignIn: null, status: 'pending', reportsTo: d.reportsTo,
    ...(d.role === 'maker' ? { perPayment: per, daily: day, types: d.types } : d.role === 'approver' ? { approveUpTo: day, perPayment: per } : {}), ends: d.role === 'auditor' ? d.ends : undefined }
  const what = d.role === 'maker' ? `create ${list(d.types.map((x) => (x === 'Salary files' ? 'salary' : x)))} payments from ${list(d.accounts.map((k) => (k === 'salary' ? 'the Salary account' : ACCOUNTS[k].name)))}, up to ${lakh(per)} each and ${lakh(day)} a day. They can’t approve anything${d.alsoAdmin ? '' : ' or manage users'}.`
    : d.role === 'approver' ? `approve payments from ${list(d.accounts.map((k) => ACCOUNTS[k].name))}, up to ${lakh(per)} each and ${lakh(day)} a day, as part of ${groupNames(d.groups)}. They can’t create payments.` : d.role === 'auditor' ? `read the audit log, users and approval rules until ${d.ends}. They can’t change anything.` : `see balances, statements and reports for ${list(d.accounts.map((k) => ACCOUNTS[k].name))}. They can’t create or approve anything.`
  const fields: Field[] = ([['Full name', name], ['Designation', user.designation], ['Reports to', d.reportsTo], ['Mobile', formMobile(mobile)], ['Email', user.email], ['User ID', id], ['Role', roleName(d)], ...d.accounts.map((k: AccountKey) => ['Account access', `${accountName(k)}: ${level}`]),
    ...(money ? [['Limit per payment', inrShort(per)], ['Daily limit', inrShort(day)]] : []), ...(d.role === 'maker' ? [['Payment types', d.types.join(', ')]] : []), ['Groups', d.groups.length ? groupNames(d.groups) : 'None'], ['Signing method', user.signing], ['Access ends', user.ends ?? 'No end date']] as [string, string][]).map(([k, v]) => [k, '—', v])
  setAdmin({ users: [...admin().users, user].sort((a, b) => a.name.localeCompare(b.name)), draft: undefined })
  return propose({ kind: 'user', title: `New user · ${name}`, crumb: name, sub: `${roleName(d)} · ${list(d.accounts.map((k) => ACCOUNTS[k].name))}`, target: id, badge: 'Waiting for approval', fields, plain: `${name} will be able to ${what}`,
    then: 'User ID by email, temporary password by SMS', done: { title: `${name} is now a user`, text: `Their user ID went to ${user.email} and a temporary password went by SMS. They need to sign in within 72 hours and set a new password. ${PEOPLE[actor()].name} has been told.` },
    undo: (a) => ({ users: a.users.filter((u) => u.id !== id) }), after: () => createLogin(user) }, at)
}
/** The bank makes the login only now, so nobody can sign in before the second admin agrees. */
function createLogin(u: AdminUser) {
  const role: User['role'] = u.roles[0] === 'maker' ? 'Maker' : u.roles[0] === 'checker' ? 'Checker' : u.roles[0] === 'authorizer' ? 'Director' : u.roles[0] === 'auditor' ? 'Auditor' : 'Viewer'
  const [box, host] = u.email.split('@')
  bank.addUser({ corporateId: 'SHARMATEX', company: 'Sharma Textiles Pvt Ltd', userId: u.id, name: u.name, role, mobile: u.mobile, email: u.email, maskedEmail: `${box.slice(0, 2)}••••@${host}`, password: TEMP_PASSWORD, transactionPassword: 'Txn#Surat26', oldPasswords: [], status: 'first-sign-in', approver: u.roles.includes('checker') || u.roles.includes('authorizer'), trustedBrowser: true })
  addPerson(u.id, u.name, role)
}
