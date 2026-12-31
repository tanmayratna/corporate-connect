import { inrShort } from './money'

export type PersonId = 'meena' | 'arjun' | 'neha' | 'rakesh' | 'sunita' | 'vikram' | 'kiran' | 'priya'
export const PEOPLE: Record<PersonId, { name: string; role: string; userId?: string }> = {
  meena: { name: 'Meena Patel', role: 'Maker', userId: 'MEENA.P' },
  arjun: { name: 'Arjun Mehta', role: 'Checker', userId: 'ARJUN.M' },
  neha: { name: 'Neha Joshi', role: 'Checker' },
  rakesh: { name: 'Rakesh Sharma', role: 'Director', userId: 'RAKESH.S' },
  sunita: { name: 'Sunita Rao', role: 'Director' },
  vikram: { name: 'Vikram Shah', role: 'Director', userId: 'VIKRAM.S' },
  kiran: { name: 'Kiran Desai', role: 'Admin' },
  priya: { name: 'Priya Nair', role: 'Treasury', userId: 'PRIYA.N' },
}
export const first = (p: PersonId) => (p === 'rakesh' ? 'Mr. Sharma' : PEOPLE[p].name.split(' ')[0])
export const initials = (name: string) => name.split(' ').map((n) => n[0]).join('').slice(0, 2)

export const ARJUN_LIMIT = 500_000
export const DIRECTOR_LIMIT = 2_500_000
export const CHECKERS: PersonId[] = ['arjun', 'neha']
export const DIRECTORS: PersonId[] = ['rakesh', 'sunita', 'vikram']

export type Rule = { no: 2 | 3 | 4; steps: { who: PersonId[]; need: number }[]; dsc: boolean; text: string }
/** One matrix for payments, salary files and challans: the amount alone decides who approves. */
export function ruleFor(amount: number): Rule {
  const checker = { who: CHECKERS, need: 1 }
  if (amount <= ARJUN_LIMIT) return { no: 2, steps: [checker], dsc: false, text: `Up to ${inrShort(ARJUN_LIMIT)}: Arjun approves alone (rule 2).` }
  if (amount <= DIRECTOR_LIMIT) return { no: 3, steps: [checker, { who: ['rakesh'], need: 1 }], dsc: false, text: `${inrShort(ARJUN_LIMIT)} to ${inrShort(DIRECTOR_LIMIT)}: Arjun, then Rakesh Sharma (rule 3).` }
  return { no: 4, steps: [checker, { who: DIRECTORS, need: 2 }], dsc: true, text: `Above ${inrShort(DIRECTOR_LIMIT)}: Arjun, then any 2 of 3 directors, signed with DSC (rule 4).` }
}

export type Method = 'NEFT' | 'RTGS' | 'IMPS'
export const METHODS: Record<Method, { note: string; fits: (n: number) => boolean; reaches: string; arrives: string }> = {
  NEFT: { note: 'Any amount, in batches', fits: () => true, reaches: 'NEFT, settles in the next half-hourly batch', arrives: 'In the next half-hourly batch after the last approval' },
  RTGS: { note: '₹2,00,000 and above', fits: (n) => n >= 200_000, reaches: 'RTGS, reaches the payee within 30 minutes', arrives: 'Within minutes of the last approval' },
  IMPS: { note: 'Up to ₹5,00,000, instant', fits: (n) => n <= 500_000, reaches: 'IMPS, reaches the payee in seconds', arrives: 'Within seconds of the last approval' },
}
export const suggestMethod = (amount: number): Method => (amount >= 200_000 ? 'RTGS' : 'NEFT')
export const NEW_PAYEE_LIMIT = 50_000
export const LEI_FROM = 500_000_000
