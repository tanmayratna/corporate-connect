import { bank } from '../auth/store'
import { bandsAt, bandText, first, PEOPLE, ruleOf, setApprover, setBands } from '../work/matrix'
import type { Band, PersonId } from '../work/matrix'
import { inrShort } from '../work/money'
import { actor, getWork, notify, setWork } from '../work/store'
import { accountName, patchUser, ROLE_NAMES, WEEK } from './data'
import type { AccountKey, Admin, AdminUser, Export, Field, Group, GroupId, Level, Right, Role, Settings } from './data'
import { admin, approves, givenName, isMaker, propose, setAdmin, TEMP_PASSWORD, users, waitingOn } from './store'

const person = (id: string) => (Object.keys(PEOPLE) as PersonId[]).find((p) => PEOPLE[p].userId === id)
const by = () => PEOPLE[actor()].name
export const logEvent = (action: string, object: string, about: string, at = Date.now()) => setAdmin({ events: [{ at, by: actor(), action, object, about }, ...admin().events] })

/* ---- Groups ---- */
export const membersOf = (g: GroupId, list = users()) => list.filter((u) => u.groups.includes(g))
export const activeIn = (g: GroupId) => membersOf(g).filter((u) => u.status === 'active')
/** A group that approves can't be left with nobody in it. */
export const isLast = (u: AdminUser, g: GroupId) => activeIn(g).filter((x) => x.id !== u.id).length === 0
/** Why someone can't leave a group, or lose access, right now. */
export function blocker(u: AdminUser, g: Group): string | null {
  if (!g.approves) return null
  if (isLast(u, g.id)) return `${g.name} ${g.why}, so it needs at least one active person. Add someone else first.`
  if (g.id !== 'directors' || u.status !== 'active') return null
  const alone = bandsAt().find((b) => b.directors === 1), most = bandsAt().toSorted((x, y) => y.directors - x.directors)[0], left = activeIn('directors').length - 1
  if (u.id === 'RAKESH.S' && alone) return `Rule ${alone.no} asks Rakesh Sharma on their own. Change that rule first.`
  return left < most.directors ? `Rule ${most.no} needs ${most.directors} directors, and only ${left} would be left. Add someone, unlock a director or change the rule first.` : null
}
export const blockedIn = (u: AdminUser) => admin().groups.filter((g) => u.groups.includes(g.id)).map((g) => blocker(u, g)).find(Boolean) ?? null
export const eligible = (g: GroupId) => users().filter((u) => !u.groups.includes(g) && u.status === 'active' && !waitingOn(u.id, 'member') && (g === 'managers' ? u.roles.includes('checker') : g === 'directors' ? u.roles.includes('authorizer') : g === 'treasury' ? u.roles.includes('treasury') : isMaker(u)))
export function proposeMember(u: AdminUser, g: Group, add: boolean) {
  const after = add ? [...u.groups, g.id] : u.groups.filter((x) => x !== g.id), names = (ids: GroupId[]) => admin().groups.filter((x) => ids.includes(x.id)).map((x) => x.name).join(', ') || 'None'
  return propose({ kind: 'member', title: `${add ? 'Add to' : 'Remove from'} ${g.name} · ${u.name}`, crumb: u.name, sub: `${u.name}: ${names(u.groups)} → ${names(after)}`, target: u.id, badge: 'Group change waiting', fields: [['Groups', names(u.groups), names(after)], ['Role', ROLE_NAMES[u.roles[0]], ROLE_NAMES[u.roles[0]]]],
    plain: `${u.name} ${add ? `joins ${g.name}, the group that ${g.why}` : `leaves ${g.name}. They won’t be asked for approvals there any more, and can still sign in`}.`, done: { title: `${u.name} is ${add ? 'in' : 'out of'} ${g.name}`, text: `The change is live, and ${by()} has been told.` },
    run: (a) => patchUser(u.id, { groups: add ? [...(a.users.find((x) => x.id === u.id)?.groups ?? []), g.id] : (a.users.find((x) => x.id === u.id)?.groups ?? []).filter((x) => x !== g.id) })(a), after: () => { const p = person(u.id); if (p && g.approves) setApprover(p, add) } })
}

/* ---- One person's access ---- */
/** The only admin action that needs nobody else: stopping someone fast. */
export function lockNow(u: AdminUser) {
  setAdmin(patchUser(u.id, { status: 'locked', since: Date.now(), why: `locked by ${by()}` })(admin()))
  bank.setAccess(u.id, false); logEvent('Locked user', u.id, u.name)
  notify(actor() === 'rakesh' ? 'kiran' : 'rakesh', `${first(actor())} locked ${u.name}`, 'They can’t sign in or approve until an unlock is approved.', `/admin/users/${u.id}`, 'shield')
}
const activate = (u: AdminUser) => ({ run: patchUser(u.id, { status: 'active', since: undefined, why: undefined }), after: () => { bank.setAccess(u.id, true); const p = person(u.id); if (p) setApprover(p, true) } })
const roles = (u: AdminUser) => u.roles.map((r) => ROLE_NAMES[r]).join(' + '), told = () => `${by()} has been told.`
export const proposeUnlock = (u: AdminUser) => propose({ kind: 'unlock', title: `Unlock · ${u.name}`, crumb: u.name, sub: u.why ? u.why[0].toUpperCase() + u.why.slice(1) : 'Locked', target: u.id, badge: 'Unlock waiting', fields: [['Access', 'Locked', 'Active'], ['Role', roles(u), roles(u)]], plain: `${u.name} will be able to sign in${approves(u) ? ' and approve' : ''} again, with the same role, groups and limits as before.`, done: { title: `${u.name} is unlocked`, text: `They can sign in${approves(u) ? ' and approve' : ''} again. ${told()}` }, ...activate(u) })
export const proposeEnable = (u: AdminUser) => propose({ kind: 'enable', title: `Turn on access · ${u.name}`, crumb: u.name, sub: 'Disabled → Active', target: u.id, badge: 'Enable waiting', fields: [['Access', 'Disabled', 'Active'], ['Role', roles(u), roles(u)]], plain: `${u.name}’s groups and rules come back as they were before the account was disabled.`, done: { title: `${u.name}’s account is back on`, text: `They can sign in again. ${told()}` }, ...activate(u) })
export const proposeDisable = (u: AdminUser) => propose({ kind: 'disable', title: `Disable · ${u.name}`, crumb: u.name, sub: 'Access ends until it’s turned back on', target: u.id, badge: 'Disable waiting', fields: [['Access', u.status === 'locked' ? 'Locked' : 'Active', 'Disabled'], ['Role', roles(u), roles(u)]], plain: `${u.name} loses access until a second admin turns the account back on.${approves(u) ? ' Payments waiting for them go to the other approvers.' : ''}`, done: { title: `${u.name}’s access is off`, text: `They can’t sign in any more. ${told()}` },
  run: patchUser(u.id, { status: 'disabled', since: Date.now(), why: `turned off by ${by()}` }), after: () => { bank.setAccess(u.id, false); const p = person(u.id); if (p) setApprover(p, false) } })
export const proposePassword = (u: AdminUser) => propose({ kind: 'reset', title: `Password reset · ${u.name}`, crumb: u.name, sub: 'Sends a new temporary password', target: u.id, badge: 'Reset waiting', fields: [['Sign-in password', 'Current password', 'Temporary, by SMS'], ['Access', 'Active', 'Active']], plain: `${u.name} gets a temporary password by SMS and sets a new one at the next sign-in. The old password stops working.`, done: { title: `${u.name} has a temporary password`, text: `It went by SMS. They set a new one when they sign in. ${told()}` }, after: () => bank.resetLogin(u.id, TEMP_PASSWORD) })
export const txnLocked = (u: AdminUser) => (getWork().submitLocks[u.id] ?? 0) > Date.now()
export const proposeTxnReset = (u: AdminUser) => propose({ kind: 'reset', title: `Transaction password reset · ${u.name}`, crumb: u.name, sub: txnLocked(u) ? 'Locked after 3 wrong tries' : 'Sends a temporary one by SMS', target: u.id, badge: 'Reset waiting', fields: [['Transaction password', txnLocked(u) ? 'Locked' : 'Current password', 'Temporary, by SMS'], ['Sign-in password', 'No change', 'No change']], plain: `${u.name} gets a temporary transaction password by SMS and can submit again.`, done: { title: `${u.name} can submit again`, text: `The temporary transaction password went by SMS. ${told()}` },
  after: () => setWork({ submitLocks: { ...getWork().submitLocks, [u.id]: 0 }, submitWrong: { ...getWork().submitWrong, [u.id]: 0 } }) })

/* ---- Approval rules ---- */
export const BOARD_FROM = 2_500_000
export type BandProblem = { field: 'band' | 'count' | 'board'; text: string; why?: string; fix?: Band[] }
/** Every amount must fit exactly one rule, each step needs enough active people, and the board resolution is the floor. */
export function checkBand(b: Band, all: Band[]): BandProblem | null {
  if (!(b.upTo > b.from)) return { field: 'band', text: 'The band must end above where it starts.' }
  const i = all.findIndex((x) => x.no === b.no), below = all[i - 1], above = all[i + 1], money = (n: number) => inrShort(Math.floor(n)), start = (n: number) => Math.round(n * 100 + 1) / 100, end = (n: number) => Math.round(n * 100 - 1) / 100
  if (!below && b.from > 0) return { field: 'band', text: `No rule covers amounts up to ${money(b.from)}. This rule must start at ₹0.` }
  if (!above && b.upTo !== Infinity) return { field: 'band', text: `No rule covers amounts above ${money(b.upTo)}. Leave this empty for the top band.` }
  if (above && b.upTo === Infinity) return { field: 'band', text: `Rule ${above.no} already covers the largest amounts. Enter where this band ends.` }
  if (below && b.from <= below.from + 1) return { field: 'band', text: `This would leave nothing for rule ${below.no}.` }
  if (above && b.upTo >= above.upTo - 1) return { field: 'band', text: `This would leave nothing for rule ${above.no}.` }
  const gap = (lo: number, hi: number, fix: Band[]): BandProblem => ({ field: 'band', text: lo > hi ? `Amount bands overlap between ${money(hi)} and ${money(lo)}. Adjust them so every amount fits one band.` : `No rule covers ${money(lo)} to ${money(hi)}. Adjust them so every amount fits one band.`, fix })
  if (below && Math.abs(below.upTo - end(b.from)) > 0.011) return gap(below.upTo, b.from, [{ ...below, upTo: end(b.from) }])
  if (above && Math.abs(above.from - start(b.upTo)) > 0.011) return gap(b.upTo, above.from, [{ ...above, from: start(b.upTo) }])
  const names = activeIn('directors').length, out = membersOf('directors').filter((u) => u.status !== 'active')
  if (b.directors > names) return { field: 'count', text: `Group Directors has ${names} active ${names === 1 ? 'member' : 'members'} but this step needs ${b.directors}. Add a member or lower the count.`, why: out.length ? `${out.map((u) => u.name).join(' and ')} ${out.length === 1 ? 'is' : 'are'} ${out[0].status === 'pending' ? 'not active yet' : out[0].status}, so Directors has ${names} active ${names === 1 ? 'member' : 'members'} until that changes.` : undefined }
  if (b.upTo > BOARD_FROM && b.directors < 2) return { field: 'board', text: 'This rule allows less approval than your board resolution on file' }
  return null
}
export const directorsText = (n: number) => (n === 0 ? 'No directors step' : `${n} ${n === 1 ? 'approval' : 'approvals'}`)
export function proposeRule(b: Band, moved: Band[], old: Band[]) {
  const was = old.find((x) => x.no === b.no)!, fields: Field[] = [['Amount band', bandText(was), bandText(b)], ['Directors step', directorsText(was.directors), directorsText(b.directors)], ...moved.map((m): Field => [`Rule ${m.no} amount band`, bandText(old.find((x) => x.no === m.no)!), bandText(m)]), ['Payment types', 'NEFT, RTGS, IMPS and salary files', 'NEFT, RTGS, IMPS and salary files']]
  return propose({ kind: 'rule', title: `Approval rule ${b.no} · ${bandText(b)}`, crumb: `Approval rule ${b.no}`, sub: was.directors !== b.directors ? `Directors step: ${was.directors} → ${b.directors}` : `${bandText(was)} → ${bandText(b)}`, target: `rule-${b.no}`, fields, plain: plainRule(b), done: { title: `Rule ${b.no} is updated`, text: 'It applies to payments created from now on. Payments already waiting keep the old rule.' }, after: () => setBands([b, ...moved.map((m) => ({ ...bandsAt().find((x) => x.no === m.no)!, from: m.from, upTo: m.upTo }))]) })
}
export const plainRule = (b: Band) => { const n = b.directors, all = ruleOf({ ...b, directors: 2 }).steps[1].who.length; return `Payments of any type from any account, ${bandText(b)[0].toLowerCase()}${bandText(b).slice(1)}, need 1 approval from Accounts Managers${!n ? ' and nobody else' : n === 1 ? ', then Rakesh Sharma from Directors' : n >= all ? `, then all ${n} Directors` : `, then any ${n} of the ${all} Directors`}.` }

/* ---- Roles, account access and settings ---- */
export const conflict = (r: Pick<Role, 'rights'>) => r.rights.admin.some((x) => x !== 'view') && r.rights.payments.includes('create')
const list = (r: Right[]) => r.map((x) => x[0].toUpperCase() + x.slice(1)).join(', ') || 'None'
export const AREAS: [string, [keyof Role['rights'], string][]][] = [['Accounts', [['balances', 'Balances and statements'], ['statements', 'Statement downloads']]], ['Payments', [['payments', 'Single and bulk payments'], ['payees', 'Beneficiaries']]], ['Administration', [['admin', 'Users, roles and rules']]]]
export function proposeRole(r: Role, was?: Role) {
  const fields: Field[] = AREAS.flatMap(([, rows]) => rows).filter(([k]) => !was || list(was.rights[k]) !== list(r.rights[k])).map(([k, name]) => [name, was ? list(was.rights[k]) : '—', list(r.rights[k])])
  return propose({ kind: 'role', title: `${was ? 'Role change' : 'New role'} · ${r.name}`, crumb: r.name, sub: was ? `${fields.length} ${fields.length === 1 ? 'right changes' : 'rights change'}` : `Copy of ${r.based}`, target: r.id, fields: was ? fields : [['Role', '—', r.name], ...fields], plain: was ? `Everyone with the ${r.name} role gets these rights.` : `${r.name} becomes one of your company’s roles. Nobody has it yet.`, done: { title: `${r.name} is ${was ? 'updated' : 'one of your roles'}`, text: `The change is live, and ${by()} has been told.` },
    run: (a: Admin) => ({ roles: was ? a.roles.map((x) => (x.id === r.id ? r : x)) : [...a.roles, r] }) })
}
export type AccessEdit = { user: string; account: AccountKey; from: Level; to: Level }
export const LEVEL: Record<Level, string> = { none: 'None', view: 'View', initiate: 'Initiate', approve: 'Approve' }
export const levelsFor = (u: AdminUser): Level[] => (isMaker(u) ? ['none', 'view', 'initiate'] : approves(u) ? ['none', 'view', 'approve'] : ['none', 'view'])
export const editText = (e: AccessEdit) => `${users().find((u) => u.id === e.user)?.name} · ${accountName(e.account)}: ${LEVEL[e.from].toLowerCase()} → ${LEVEL[e.to].toLowerCase()}`
export const proposeAccess = (edits: AccessEdit[]) => propose({ kind: 'access', title: `Account access · ${edits.length === 1 ? users().find((u) => u.id === edits[0].user)!.name : `${edits.length} changes`}`, crumb: 'Account access', sub: edits.length === 1 ? editText(edits[0]).split(' · ')[1] : `${new Set(edits.map((e) => e.user)).size} people`, target: 'access', fields: edits.map((e) => [`${users().find((u) => u.id === e.user)!.name}, ${accountName(e.account)}`, LEVEL[e.from], LEVEL[e.to]]), plain: edits.map((e) => `${givenName(users().find((u) => u.id === e.user)!.name)} ${e.to === 'none' ? 'loses access to' : `can ${e.to === 'view' ? 'see' : e.to === 'approve' ? 'approve payments from' : 'start payments from'}`} ${accountName(e.account)}.`).join(' '), done: { title: 'The new access is live', text: `${by()} has been told.` },
  run: (a) => ({ users: a.users.map((u) => { const mine = edits.filter((e) => e.user === u.id); return mine.length ? { ...u, access: { ...u.access, ...Object.fromEntries(mine.map((e) => [e.account, e.to])) } } : u }) }) })
export const SETTING: Record<keyof Settings, string> = { stepUp: 'Password and OTP on submit', badRows: 'Bulk files with failed rows', window: 'Duplicate check', oneTime: 'One-time payees', remind: 'Approval reminders' }
const show = (v: string | boolean) => (typeof v === 'string' ? v : v ? 'On' : 'Off')
export function proposeSetting<K extends keyof Settings>(key: K, to: Settings[K], reason?: string) {
  const off = key === 'stepUp' && !to, from = show(admin().settings[key]), makers = users().filter((u) => isMaker(u) && u.status !== 'disabled').map((u): [string, string] => [u.name, 'Maker'])
  return propose({ kind: 'setting', title: `Security setting · ${SETTING[key]}`, crumb: 'Security setting', sub: `${from} → ${show(to)}`, target: key, fields: [[SETTING[key], from, show(to)], ['Applies to', 'All makers', 'All makers']], plain: off ? '' : `${SETTING[key]} changes from “${from}” to “${show(to)}” for the whole company.`, reason: reason || undefined, done: { title: `${SETTING[key]}: ${show(to)}`, text: `The setting is live for the whole company. ${by()} has been told.` },
    ...(off ? { warn: { title: 'This turns a protection off for the whole company', text: 'Makers will submit payments, salary files, transfers, sweeps and challans without their transaction password and OTP. Approvers still sign as they do today.' }, affects: [...makers, ['Priya Nair', 'Treasury, when starting a sweep'] as [string, string]] } : {}), run: (a) => ({ settings: { ...a.settings, [key]: to } }) })
}

/* ---- Exports ---- */
/** The file takes a moment to prepare, then waits in Downloads for 7 days. Making one is itself logged. */
export function startExport(name: string, about: string, csv: string) {
  const now = Date.now(), file: Export = { id: `x${now}${admin().exports.length}`, name, about, by: actor(), at: now, until: now + WEEK, ready: false, csv }
  setAdmin({ exports: [file, ...admin().exports] }); logEvent('Exported', name, about)
  setTimeout(() => { if (admin().exports.some((e) => e.id === file.id)) setAdmin({ exports: admin().exports.map((e) => (e.id === file.id ? { ...e, ready: true } : e)) }) }, 4000)
}
