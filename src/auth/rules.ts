/** Sign-in rules from the CBP-62 notes and PRD. Change them here only. */
const MIN = 60_000
export const RULES = {
  wrongPasswordLimit: 5,
  lockMs: 24 * 60 * MIN,
  codeLifeMs: 3 * MIN,
  resendAfterMs: 30_000,
  wrongCodeLimit: 3,
  resendLimit: 3,
  resendWindowMs: 15 * MIN,
  idleWarnMs: 8 * MIN,
  idleSignOutMs: 10 * MIN,
  absoluteSessionMs: 8 * 60 * MIN,
  draftLifeMs: 24 * 60 * MIN,
} as const

/** User IDs that were renamed. The old ones still work. */
const RENAMED: Record<string, string> = { RSHARMA: 'RAKESH.S', VSHAH: 'VIKRAM.S', 'PRIYA.S': 'PRIYA.N' }
export const normaliseId = (value: string) => { const id = value.trim().toUpperCase(); return RENAMED[id] ?? id }

export function checkPassword(password: string, corporateId: string, userId: string) {
  const upper = password.toUpperCase()
  const contains = (id: string) => id !== '' && upper.includes(id.toUpperCase())
  return {
    length: password.length >= 8 && password.length <= 20,
    cases: /[a-z]/.test(password) && /[A-Z]/.test(password),
    number: /\d/.test(password),
    special: /[^A-Za-z0-9\s]/.test(password),
    noIds: password !== '' && !contains(corporateId) && !contains(userId),
  }
}
export type PasswordChecks = ReturnType<typeof checkPassword>

export function passwordStrength(checks: PasswordChecks) {
  const passed = Object.values(checks).filter(Boolean).length
  if (passed === 5) return { label: 'Strong', percent: 100 }
  if (passed === 4) return { label: 'Fair', percent: 51 }
  return { label: passed <= 1 ? 'None yet' : 'Weak', percent: passed <= 1 ? 0 : 25 }
}
