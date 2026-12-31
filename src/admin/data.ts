import { at, TODAY } from '../work/dates'
import { bandsAt, setApprover, setBands } from '../work/matrix'
import type { PersonId } from '../work/matrix'

export type AccountKey = 'main' | 'salary' | 'coll' | 'fd' | 'eefc'
export type Level = 'none' | 'view' | 'initiate' | 'approve'
/** Accounts as the admin pages in Figma name them. */
export const ACCOUNTS: Record<AccountKey, { name: string; last4: string; note: string }> = {
  main: { name: 'Surat main', last4: '4521', note: 'Current account · make payments' }, salary: { name: 'Salary account', last4: '8810', note: 'Salary files only' },
  coll: { name: 'Surat collection', last4: '3307', note: 'Collections from buyers' }, fd: { name: 'Fixed deposits', last4: '6620', note: 'Deposits and interest' }, eefc: { name: 'EEFC USD', last4: '9902', note: 'Dollar account' },
}
export const accountName = (k: AccountKey) => `${ACCOUNTS[k].name} ···· ${ACCOUNTS[k].last4}`

export type GroupId = 'managers' | 'directors' | 'treasury' | 'makers' | 'salary'
export type RoleId = 'maker' | 'checker' | 'authorizer' | 'treasury' | 'viewer' | 'admin' | 'auditor'
export const ROLE_NAMES: Record<RoleId, string> = { maker: 'Maker', checker: 'Checker', authorizer: 'Authorizer', treasury: 'Viewer · Treasury', viewer: 'Viewer', admin: 'Admin', auditor: 'Auditor' }
export type PayType = 'NEFT' | 'RTGS' | 'IMPS' | 'Salary files'
export type AdminUser = {
  id: string; name: string; roles: RoleId[]; designation: string; mobile: string; email: string; groups: GroupId[]
  access: Partial<Record<AccountKey, Level>>; perPayment?: number; daily?: number; approveUpTo?: number | null; types?: PayType[]
  signing: string; lastSignIn: number | null; status: 'active' | 'pending' | 'locked' | 'disabled'; why?: string; since?: number; ends?: string; expires?: string; reportsTo?: string
}
export type Group = { id: GroupId; name: string; about: string; approves: boolean; why: string }
export type Settings = { stepUp: boolean; badRows: string; window: string; oneTime: boolean; remind: string }

export type Field = [what: string, from: string, to: string]
export type ChangeKind = 'user' | 'limit' | 'unlock' | 'enable' | 'disable' | 'reset' | 'member' | 'role' | 'access' | 'rule' | 'setting'
export type Change = {
  id: string; kind: ChangeKind; title: string; crumb: string; sub: string; by: PersonId; at: number; expires: number; status: 'waiting' | 'approved' | 'rejected' | 'withdrawn' | 'expired'
  fields: Field[]; plain: string; reason?: string; target?: string; badge?: string; warn?: { title: string; text: string }; affects?: [string, string][]
  /** What the approver's confirmation and the success message say. */
  then?: string; done: { title: string; text: string }
  decided?: { by: PersonId; at: number; reason?: string; note?: string; audit: string }
  run?: (a: Admin) => Partial<Admin>; undo?: (a: Admin) => Partial<Admin>; after?: () => void
}
export type Right = 'view' | 'create' | 'approve' | 'release'
export type AreaId = 'balances' | 'statements' | 'payments' | 'payees' | 'admin'
export type Rights = Record<AreaId, Right[]>
export type Role = { id: string; name: string; based: string; about: string; template: boolean; transact: string; rights: Rights; status: 'template' | 'active'; lastChanged?: string }
/** A file in the audit log's Downloads. `csv` is what the Download button saves. */
export type Export = { id: string; name: string; about: string; by: PersonId; at: number; until: number; ready: boolean; csv?: string }
/** Admin events that aren't a change request: a lock, an export. */
export type AdminEvent = { at: number; by: PersonId; action: string; object: string; about: string }
export type Admin = { roles: Role[]; exports: Export[]; events: AdminEvent[]; users: AdminUser[]; groups: Group[]; settings: Settings; changes: Change[]; seq: number; draft?: NewUser & { step: number } }
export type NewUser = { name: string; userId: string; email: string; mobile: string; designation: string; reportsTo: string; role: 'maker' | 'approver' | 'viewer' | 'auditor'; alsoAdmin: boolean; accounts: AccountKey[]; perPayment: string; daily: string; types: PayType[]; groups: GroupId[]; ends: string }

const DAY = 86_400_000
export const WEEK = 7 * DAY
const t = (time: string, day = TODAY) => at(day, time)
export const patchUser = (id: string, patch: Partial<AdminUser>) => (a: Admin): Partial<Admin> => ({ users: a.users.map((u) => (u.id === id ? { ...u, ...patch } : u)) })

const everything = { main: 'approve', salary: 'approve', coll: 'approve', eefc: 'approve' } as const, checker = { main: 'approve', salary: 'approve', coll: 'approve', eefc: 'view' } as const, look = { main: 'view', salary: 'view', coll: 'view', eefc: 'view' } as const
const mail = (n: string) => `${n}@sharmatextiles.in`, token = 'Soft token', step = 'Transaction password and OTP'

const only = (view: AreaId[], more: Partial<Rights> = {}): Rights => { const r: Rights = { balances: [], statements: [], payments: [], payees: [], admin: [] }; view.forEach((a) => { r[a] = ['view'] }); for (const [a, x] of Object.entries(more)) r[a as AreaId] = [...r[a as AreaId], ...x]; return r }
const seedRoles = (): Role[] => [
  { id: 'maker', name: 'Maker', based: 'Bank template', about: 'Creates payments, salary files and beneficiaries', template: true, transact: 'Initiate only', status: 'template', rights: only(['balances', 'statements', 'payments', 'payees'], { payments: ['create'], payees: ['create'] }) },
  { id: 'checker', name: 'Checker', based: 'Bank template', about: 'Approves the first step', template: true, transact: 'Approve only', status: 'template', rights: only(['balances', 'statements', 'payments', 'payees'], { payments: ['approve'], payees: ['approve'] }) },
  { id: 'authorizer', name: 'Authorizer', based: 'Bank template', about: 'Approves larger payments as a director', template: true, transact: 'Approve only', status: 'template', rights: only(['balances', 'statements', 'payments', 'payees'], { payments: ['approve'], payees: ['approve'] }) },
  { id: 'treasury', name: 'Viewer · Treasury', based: 'Bank template', about: 'Sees every account and plans sweeps', template: true, transact: 'Own accounts, if granted', status: 'template', rights: only(['balances', 'statements', 'payments']) },
  { id: 'admin', name: 'Admin', based: 'Bank template', about: 'Manages users, roles and rules', template: true, transact: 'Never', status: 'template', rights: only(['balances', 'statements', 'payments', 'admin'], { admin: ['create', 'approve'] }) },
  { id: 'auditor', name: 'Auditor', based: 'Viewer · Treasury', about: 'Reads everything, changes nothing', template: false, transact: 'Never', status: 'active', rights: only(['balances', 'statements', 'payments', 'payees', 'admin']), lastChanged: '18 Dec 2026' },
]
const seedExports = (): Export[] => [
  { id: 'e4', name: 'Approvals above ₹25 lakh, Nov 2026', about: 'CSV · 8 events', by: 'kiran', at: t('10:05'), until: t('10:05', '2027-01-07'), ready: true },
  { id: 'e3', name: 'Who can do what, 31 Dec 2026', about: 'CSV · by function', by: 'kiran', at: t('9:40'), until: t('9:40', '2027-01-07'), ready: true },
  { id: 'e2', name: 'User access report, Dec 2026', about: 'CSV · 11 users', by: 'rakesh', at: t('16:18', '2026-12-29'), until: t('16:18', '2027-01-05'), ready: true },
  { id: 'e1', name: 'Admin change log, Nov 2026', about: 'CSV · 23 changes', by: 'kiran', at: t('11:02', '2026-12-20'), until: t('11:02', '2026-12-27'), ready: true },
]

export function seedAdmin(): Admin {
  const users: AdminUser[] = [
    { id: 'ANIL.K', name: 'Anil Kulkarni', roles: ['auditor'], designation: 'External auditor', mobile: '9825016304', email: 'anil@kulkarniassociates.in', groups: [], access: look, signing: 'Password and OTP at sign-in', lastSignIn: t('15:10', '2026-12-28'), status: 'active', ends: '31 Mar 2027' },
    { id: 'ARJUN.M', name: 'Arjun Mehta', roles: ['checker'], designation: 'Accounts manager', mobile: '9825011842', email: mail('arjun.mehta'), groups: ['managers'], access: checker, approveUpTo: 500_000, signing: token, lastSignIn: t('9:12'), status: 'active', expires: '2 Jan' },
    { id: 'DEEPAK.I', name: 'Deepak Iyer', roles: ['checker'], designation: 'Accounts manager', mobile: '9825010938', email: mail('deepak.iyer'), groups: ['managers'], access: checker, approveUpTo: 500_000, signing: token, lastSignIn: t('18:40', '2026-12-30'), status: 'active' },
    { id: 'FARHAN.Q', name: 'Farhan Qureshi', roles: ['maker'], designation: 'Accounts assistant', mobile: '9825019276', email: mail('farhan.qureshi'), groups: ['makers'], access: { main: 'initiate' }, perPayment: 500_000, daily: 1_500_000, types: ['NEFT', 'IMPS'], signing: step, lastSignIn: null, status: 'pending' },
    { id: 'KIRAN.D', name: 'Kiran Desai', roles: ['admin'], designation: 'Head of accounts systems', mobile: '9825043318', email: mail('kiran.desai'), groups: [], access: {}, signing: step, lastSignIn: t('9:58'), status: 'active' },
    { id: 'MEENA.P', name: 'Meena Patel', roles: ['maker'], designation: 'Accounts executive', mobile: '9825014410', email: mail('meena.patel'), groups: ['makers', 'salary'], access: { main: 'initiate', salary: 'initiate' }, perPayment: 5_000_000, daily: 10_000_000, types: ['NEFT', 'RTGS', 'IMPS', 'Salary files'], signing: step, lastSignIn: t('9:42'), status: 'active', expires: '5 Jan' },
    { id: 'PRIYA.N', name: 'Priya Nair', roles: ['treasury'], designation: 'Treasury manager', mobile: '9825016642', email: mail('priya.nair'), groups: ['treasury'], access: look, approveUpTo: 5_000_000, signing: step, lastSignIn: t('8:55'), status: 'active' },
    { id: 'RAKESH.S', name: 'Rakesh Sharma', roles: ['authorizer', 'admin'], designation: 'Managing director', mobile: '9825017210', email: mail('rakesh.sharma'), groups: ['directors'], access: everything, approveUpTo: null, signing: 'DSC token · ST-77104', lastSignIn: t('10:02'), status: 'active' },
    { id: 'RITU.S', name: 'Ritu Shah', roles: ['maker'], designation: 'Accounts assistant', mobile: '9825013367', email: mail('ritu.shah'), groups: ['makers'], access: { main: 'initiate' }, perPayment: 200_000, daily: 500_000, types: ['NEFT'], signing: step, lastSignIn: t('17:20', '2026-11-12'), status: 'disabled', since: t('10:30', '2026-11-13'), why: 'left the company' },
    { id: 'SUNITA.R', name: 'Sunita Rao', roles: ['authorizer'], designation: 'Director, finance', mobile: '9825012276', email: mail('sunita.rao'), groups: ['directors'], access: everything, approveUpTo: 10_000_000, signing: 'DSC token · ST-88197', lastSignIn: t('17:15', '2026-12-30'), status: 'active' },
    { id: 'VIKRAM.S', name: 'Vikram Shah', roles: ['authorizer'], designation: 'Director, operations', mobile: '9825015520', email: mail('vikram.shah'), groups: ['directors'], access: everything, approveUpTo: 10_000_000, signing: 'DSC token · ST-88213', lastSignIn: t('11:20', '2026-12-30'), status: 'locked', since: t('11:18', '2026-12-30'), why: '5 wrong passwords' },
  ]
  const kiran = (c: Omit<Change, 'by' | 'expires' | 'status'>): Change => ({ ...c, by: 'kiran', status: 'waiting', expires: c.at + WEEK })
  const old = (c: Omit<Change, 'by' | 'expires' | 'plain' | 'done' | 'status'> & Pick<Change, 'status'>, when: number, audit: string, reason?: string): Change => ({ ...c, by: 'kiran', expires: c.at + WEEK, plain: c.sub, done: { title: 'This change is live', text: '' }, decided: { by: 'rakesh', at: when, audit, reason } })
  return {
    users, seq: 47, roles: seedRoles(), exports: seedExports(), events: [],
    groups: [
      { id: 'managers', name: 'Accounts Managers', about: 'Checkers for every payment', approves: true, why: 'approves the first step of every payment' },
      { id: 'directors', name: 'Directors', about: 'Second step for larger payments', approves: true, why: 'approves the second step of larger payments' },
      { id: 'treasury', name: 'Treasury', about: 'Plans manual sweeps', approves: true, why: 'plans manual sweeps' },
      { id: 'makers', name: 'Payment makers', about: 'Start payments and challans', approves: false, why: 'starts payments' },
      { id: 'salary', name: 'Salary team', about: 'Upload salary files', approves: false, why: 'uploads salary files' },
    ],
    settings: { stepUp: true, badRows: 'Submit valid rows, fix the rest later', window: '7 days', oneTime: false, remind: '4 working hours' },
    changes: [
      kiran({ id: 'ADM-2612-0046', kind: 'limit', title: 'Limit change · Sunita Rao', crumb: 'Sunita Rao', sub: 'Daily approval limit ₹1 crore → ₹2 crore', target: 'SUNITA.R', badge: 'Limit change waiting', at: t('16:10', '2026-12-30'),
        fields: [['Daily approval limit', '₹1,00,00,000', '₹2,00,00,000'], ['Limit per payment', 'Same as the daily limit', 'Same as the daily limit']], plain: 'Sunita Rao will be able to approve payments of up to ₹2 crore a day, instead of ₹1 crore. Nothing else about their access changes.',
        done: { title: 'Sunita Rao’s new limit is live', text: 'They can approve up to ₹2 crore a day from now. Kiran Desai has been told.' }, run: patchUser('SUNITA.R', { approveUpTo: 20_000_000 }) }),
      kiran({ id: 'ADM-2612-0045', kind: 'unlock', title: 'Unlock · Vikram Shah', crumb: 'Vikram Shah', sub: 'Locked after 5 wrong passwords', target: 'VIKRAM.S', badge: 'Unlock waiting', at: t('11:40', '2026-12-30'),
        fields: [['Access', 'Locked', 'Active'], ['Role', 'Authorizer · Directors', 'Authorizer · Directors']], plain: 'Vikram Shah will be able to sign in and approve again, with the same role, groups and limits as before.',
        done: { title: 'Vikram Shah is unlocked', text: 'They can sign in and approve again. Kiran Desai has been told.' }, run: patchUser('VIKRAM.S', { status: 'active', since: undefined, why: undefined }), after: () => setApprover('vikram', true) }),
      kiran({ id: 'ADM-2612-0043', kind: 'setting', title: 'Security setting · Maker password and OTP', crumb: 'Security setting', sub: 'On submit: On → Off', target: 'stepUp', at: t('18:20', '2026-12-29'),
        fields: [['Password and OTP on submit', 'On', 'Off'], ['Applies to', 'All makers', 'All makers']], plain: '', reason: 'Makers asked for fewer steps during the salary run. Turning it back on after 7 Jan.',
        warn: { title: 'This turns a protection off for the whole company', text: 'Makers will submit payments, salary files, transfers, sweeps and challans without their transaction password and OTP. Approvers still sign as they do today.' },
        affects: [['Meena Patel', 'Maker'], ['Farhan Qureshi', 'Maker'], ['Priya Nair', 'Treasury, when starting a sweep']], done: { title: 'Password and OTP on submit is off', text: 'Makers can now submit without them. Kiran Desai has been told.' }, run: (a) => ({ settings: { ...a.settings, stepUp: false } }) }),
      kiran({ id: 'ADM-2612-0039', kind: 'rule', title: 'Approval rule 3 · ₹5 lakh to ₹25 lakh', crumb: 'Approval rule 3', sub: 'Directors step: 1 → 2 approvals', target: 'rule-3', at: t('15:00', '2026-12-24'),
        fields: [['Directors step', '1 approval', '2 approvals'], ['Applies to', 'Surat main, ₹5,00,000.01 to ₹25,00,000', 'Surat main, ₹5,00,000.01 to ₹25,00,000']], plain: 'Payments between ₹5 lakh and ₹25 lakh will need 2 of the 3 directors instead of 1, after Arjun or Deepak.',
        done: { title: 'Rule 3 is updated', text: 'Payments created from now on need 2 directors. Payments already waiting keep the old rule.' }, after: () => setBands([{ ...bandsAt().find((b) => b.no === 3)!, directors: 2 }]) }),
      old({ id: 'ADM-2612-0036', kind: 'role', title: 'New role · Auditor', crumb: 'Auditor', sub: 'Read-only copy of Viewer · Treasury', status: 'approved', at: t('11:05', '2026-12-18'), fields: [['Role', '—', 'Auditor'], ['Can transact', '—', 'Never']] }, t('16:30', '2026-12-18'), 'AUD-1812261630-19822'),
      old({ id: 'ADM-2612-0037', kind: 'user', title: 'New user · Anil Kulkarni', crumb: 'Anil Kulkarni', sub: 'Auditor · access ends 31 Mar 2027', status: 'approved', at: t('11:30', '2026-12-18'), fields: [['Full name', '—', 'Anil Kulkarni'], ['User ID', '—', 'ANIL.K'], ['Role', '—', 'Auditor'], ['Access ends', '—', '31 Mar 2027']] }, t('16:32', '2026-12-18'), 'AUD-1812261632-19824'),
      old({ id: 'ADM-2612-0031', kind: 'limit', title: 'Limit change · Farhan Qureshi', crumb: 'Farhan Qureshi', sub: 'Limit per payment ₹5 lakh → ₹50 lakh', status: 'rejected', at: t('12:10', '2026-12-11'), fields: [['Limit per payment', '₹5,00,000', '₹50,00,000']] }, t('9:45', '2026-12-12'), 'AUD-1212260945-19377', 'Limit is too high'),
    ],
  }
}
