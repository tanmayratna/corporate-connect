import { inrShort } from './money'

export type PersonId = 'meena' | 'arjun' | 'neha' | 'rakesh' | 'sunita' | 'vikram' | 'kiran' | 'priya' | 'anil'
export const PEOPLE: Record<PersonId, { name: string; role: string; userId?: string }> = {
  meena: { name: 'Meena Patel', role: 'Maker', userId: 'MEENA.P' },
  arjun: { name: 'Arjun Mehta', role: 'Checker', userId: 'ARJUN.M' },
  neha: { name: 'Neha Joshi', role: 'Checker' },
  rakesh: { name: 'Rakesh Sharma', role: 'Director', userId: 'RAKESH.S' },
  sunita: { name: 'Sunita Rao', role: 'Director' },
  vikram: { name: 'Vikram Shah', role: 'Director', userId: 'VIKRAM.S' },
  kiran: { name: 'Kiran Desai', role: 'Admin', userId: 'KIRAN.D' },
  priya: { name: 'Priya Nair', role: 'Treasury', userId: 'PRIYA.N' },
  anil: { name: 'Anil Kulkarni', role: 'Auditor', userId: 'ANIL.K' },
}
const START = Object.keys(PEOPLE)
/** People Kiran adds while the demo runs. Their user ID doubles as their key. */
export const addPerson = (userId: string, name: string, role: string) => { PEOPLE[userId as PersonId] = { name, role, userId }; if (role === 'Checker') { CHECKERS.push(userId as PersonId); ALL_CHECKERS.push(userId as PersonId) } }
/** Back to the sample people and rules. */
export const resetMatrix = () => { for (const p of Object.keys(PEOPLE)) if (!START.includes(p)) delete PEOPLE[p as PersonId]; ALL_CHECKERS.length = 2; CHECKERS.splice(0, 9, ...ALL_CHECKERS); DIRECTORS.splice(0, 9, ...ALL_DIRECTORS); versions = versions.slice(0, 1) }
/** First names, except for someone added later: two Meenas must not look like one person. */
export const first = (p: PersonId) => (p === 'rakesh' ? 'Mr. Sharma' : START.includes(p) ? PEOPLE[p].name.split(' ')[0] : PEOPLE[p].name)
export const initials = (name: string) => name.split(' ').map((n) => n[0]).join('').slice(0, 2)

export const ARJUN_LIMIT = 500_000
export const DIRECTOR_LIMIT = 2_500_000
export const CHECKERS: PersonId[] = ['arjun', 'neha']
export const DIRECTORS: PersonId[] = ['rakesh', 'sunita', 'vikram']

/** Rules 2 to 4. `directors` is how many of them must approve after the checker; with 1 it goes to Rakesh Sharma. */
export type Band = { no: 2 | 3 | 4; from: number; upTo: number; directors: 0 | 1 | 2 | 3 }
const ALL_CHECKERS: PersonId[] = [...CHECKERS], ALL_DIRECTORS: PersonId[] = [...DIRECTORS]
const START_BANDS: Band[] = [{ no: 2, from: 0, upTo: ARJUN_LIMIT, directors: 0 }, { no: 3, from: ARJUN_LIMIT + 0.01, upTo: DIRECTOR_LIMIT, directors: 1 }, { no: 4, from: DIRECTOR_LIMIT + 0.01, upTo: Infinity, directors: 2 }]
let versions = [{ since: 0, bands: START_BANDS }]
export const bandsAt = (at = Infinity) => versions.findLast((v) => v.since <= at)!.bands
export const setBands = (changed: Band[], since = Date.now()) => { versions = [...versions, { since, bands: bandsAt().map((b) => changed.find((c) => c.no === b.no) ?? b) }] }
export const bandText = ({ from, upTo }: Pick<Band, 'from' | 'upTo'>) => (from <= 1 ? `Up to ${inrShort(upTo)}` : upTo === Infinity ? `Above ${inrShort(Math.floor(from))}` : `${inrShort(Math.floor(from))} to ${inrShort(upTo)}`)
/** Someone who loses access, or their place in a group, stops being asked. The order stays as it was. */
export const setApprover = (p: PersonId, on: boolean) => { for (const [list, all] of [[CHECKERS, ALL_CHECKERS], [DIRECTORS, ALL_DIRECTORS]]) { if (all.includes(p)) { const next = all.filter((x) => (x === p ? on : list.includes(x))); list.length = 0; list.push(...next) } } }

export type Rule = { no: 0 | 2 | 3 | 4; steps: { who: PersonId[]; need: number }[]; dsc: boolean; text: string }
/** One matrix for payments, salary files and challans: the amount alone decides who approves.
 *  An item keeps the rules that were in force when it was submitted, so pass that time for an existing one. */
export function ruleFor(amount: number, at?: number): Rule {
  const bands = bandsAt(at), band = bands.find((b) => amount <= b.upTo && amount >= b.from) ?? bands.at(-1)!
  return ruleOf(band)
}
export function ruleOf(b: Band): Rule {
  const { no, directors: n } = b
  const dsc = no === 4, all = DIRECTORS.length
  const steps = [{ who: CHECKERS, need: 1 }, ...(n ? [{ who: n === 1 ? ['rakesh' as const] : DIRECTORS, need: n }] : [])]
  return { no, dsc, steps, text: `${bandText(b)}: ${first(CHECKERS[0])}${!n ? ' approves alone' : n === 1 ? ', then Rakesh Sharma' : n === all ? `, then ${all === 2 ? 'both' : `all ${all}`} directors` : `, then any ${n} of ${all} directors`}${dsc ? ', signed with DSC' : ''} (rule ${no}).` }
}
/** Who comes after Arjun, in a few words. */
export const afterArjun = (r: Rule) => { const s = r.steps[1]; return !s ? '' : s.who.length === 1 ? 'Rakesh Sharma' : s.need === s.who.length ? (s.need === 2 ? 'both directors' : `all ${s.need} directors`) : `${s.need} of ${s.who.length} directors` }

export type Method = 'NEFT' | 'RTGS' | 'IMPS'
export const METHODS: Record<Method, { note: string; fits: (n: number) => boolean; reaches: string; arrives: string }> = {
  NEFT: { note: 'Any amount, in batches', fits: () => true, reaches: 'NEFT, settles in the next half-hourly batch', arrives: 'In the next half-hourly batch after the last approval' },
  RTGS: { note: '₹2,00,000 and above', fits: (n) => n >= 200_000, reaches: 'RTGS, reaches the payee within 30 minutes', arrives: 'Within minutes of the last approval' },
  IMPS: { note: 'Up to ₹5,00,000, instant', fits: (n) => n <= 500_000, reaches: 'IMPS, reaches the payee in seconds', arrives: 'Within seconds of the last approval' },
}
export const suggestMethod = (amount: number): Method => (amount >= 200_000 ? 'RTGS' : 'NEFT')
export const NEW_PAYEE_LIMIT = 50_000
export const LEI_FROM = 500_000_000
