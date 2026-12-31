import { bandsAt, bandText, ruleOf } from '../work/matrix'
import { inrShort } from '../work/money'
import { membersOf } from './actions'
import { csv } from './audit'
import { accountName } from './data'
import type { AccountKey, AdminUser } from './data'
import { USER_STATUS, users } from './store'

export type Step = { name: string; need: number; people: AdminUser[]; through: string; noLimit?: boolean }
export type Fn = { id: string; name: string; verb: string; steps: Step[]; rule?: number }
const KEYS: AccountKey[] = ['main', 'salary', 'coll', 'eefc']
/** Worked out from roles, groups, account access and rules each time, never stored. */
export function functions(): Fn[] {
  const all = users(), managers = membersOf('managers', all), directors = membersOf('directors', all)
  return [
    ...[...bandsAt()].reverse().map((b): Fn => ({ id: `rule-${b.no}`, rule: b.no, name: `Approve payments ${bandText(b)[0].toLowerCase()}${bandText(b).slice(1)}`, verb: 'approve', steps: [{ name: 'Step 1', need: 1, people: managers, through: `Accounts Managers · rule ${b.no}`, noLimit: b.directors > 0 }, ...(b.directors ? [{ name: 'Step 2', need: ruleOf(b).steps[1].need, people: b.directors === 1 ? directors.filter((u) => u.id === 'RAKESH.S') : directors, through: `Directors · rule ${b.no}` }] : [])] })),
    ...KEYS.map((k): Fn => ({ id: `start-${k}`, name: `Start payments from ${accountName(k)}`, verb: 'start payments', steps: [{ name: 'Maker', need: 1, people: all.filter((u) => u.access[k] === 'initiate'), through: 'Account access' }] })),
    { id: 'payee', name: 'Approve new beneficiaries', verb: 'approve', steps: [{ name: 'Step 1', need: 1, people: managers, through: 'Accounts Managers' }] },
    { id: 'sweep', name: 'Start a sweep between accounts', verb: 'start a sweep', steps: [{ name: 'Treasury', need: 1, people: membersOf('treasury', all), through: 'Treasury' }] },
    { id: 'admin', name: 'Propose and approve admin changes', verb: 'do this, each approving the other’s changes', steps: [{ name: 'Admins', need: 2, people: all.filter((u) => u.roles.includes('admin')), through: 'Admin role' }] },
  ]
}
export const cap = (f: Fn, s: Step, u: AdminUser) => (f.verb !== 'approve' ? (u.perPayment && f.id.startsWith('start') ? inrShort(u.perPayment) : '—') : f.id === 'payee' ? '—' : s.noLimit ? 'No limit in this step' : u.approveUpTo === null ? 'No limit' : u.approveUpTo ? inrShort(u.approveUpTo) : '—')
export const canNow = (u: AdminUser): ['success' | 'danger' | 'neutral' | 'info', string] => (u.status === 'active' ? ['success', 'Can do this'] : USER_STATUS[u.status])
export const byPerson = (u: AdminUser) => functions().flatMap((f) => f.steps.filter((s) => s.people.some((p) => p.id === u.id)).map((s) => ({ f, s })))
export const whoCanCsv = () => csv([['Function', 'Step', 'Person', 'User ID', 'Through', 'Limit', 'Status'], ...functions().flatMap((f) => f.steps.flatMap((s) => s.people.map((u) => [f.name, s.name, u.name, u.id, s.through, cap(f, s, u), USER_STATUS[u.status][1]])))])
