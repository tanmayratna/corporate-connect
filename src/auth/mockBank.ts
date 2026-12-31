import { RULES, normaliseId } from './rules'

/** Stand-in for the bank's API. Sample people and codes only; it resets when the page reloads. */
export type User = {
  corporateId: string; company: string; userId: string; name: string; role: string
  mobile: string; email: string; maskedEmail: string
  password: string; transactionPassword: string; oldPasswords: string[]
  status: 'active' | 'first-sign-in' | 'disabled' | 'temp-expired'
  approver: boolean; trustedBrowser: boolean; draft?: string
}
export type SignInResult = 'mismatch' | 'last-try' | 'locked' | 'disabled' | 'temp-expired' | 'first-sign-in' | 'otp'
export type Channel = 'sms' | 'email' | 'token'
export type VerifyResult = { kind: 'ok' } | { kind: 'wrong'; triesLeft: number } | { kind: 'expired' } | { kind: 'ended' }
export type Challenge = { sentAt: number; expiresAt: number; wrong: number }
export type LogEntry = { at: number; device: string; place: string; result: 'Signed in' | 'Wrong password' | 'Signed out after idle' | 'New device, confirmed' }

export const DEMO_CODES: Record<Channel, string> = { sms: '482917', email: '260418', token: '135790' }

/** Demo builds only: any corporate ID, password or code works, and the user ID alone picks the person. Off by default, so other builds check everything. */
export const demoMode = { acceptAny: false }

const base = { transactionPassword: 'Txn#Surat26', corporateId: 'SHARMATEX', company: 'Sharma Textiles Pvt Ltd', oldPasswords: [], approver: false, trustedBrowser: true }
const seed = (): User[] => [
  { ...base, userId: 'MEENA.P', name: 'Meena Patel', role: 'Maker', mobile: '9825014821', email: 'meena@sharmatextiles.in', maskedEmail: 'me••••@sharmatextiles.in', password: 'Mills#Surat26', oldPasswords: ['Cotton#2026', 'Weave#2025'], status: 'active', draft: 'Gujarat Silk Mills' },
  { ...base, userId: 'RAKESH.S', name: 'Rakesh Sharma', role: 'Director', mobile: '9825017730', email: 'rakesh@sharmatextiles.in', maskedEmail: 'ra••••@sharmatextiles.in', password: 'Loom#Mumbai26', status: 'active', approver: true, trustedBrowser: false },
  { ...base, userId: 'ARJUN.M', name: 'Arjun Mehta', role: 'Checker', mobile: '9825015563', email: 'arjun@sharmatextiles.in', maskedEmail: 'ar••••@sharmatextiles.in', password: 'Yarn#Surat26', status: 'active', approver: true },
  { ...base, userId: 'VIKRAM.S', name: 'Vikram Shah', role: 'Director', mobile: '9825018807', email: 'vikram@sharmatextiles.in', maskedEmail: 'vi••••@sharmatextiles.in', password: 'Silk#Surat26', status: 'active', approver: true },
  { ...base, userId: 'PRIYA.N', name: 'Priya Nair', role: 'Treasury', mobile: '9825016642', email: 'priya@sharmatextiles.in', maskedEmail: 'pr••••@sharmatextiles.in', password: 'Temp#48213', status: 'first-sign-in' },
  { ...base, userId: 'KIRAN.D', name: 'Kiran Desai', role: 'Admin', mobile: '9825043318', email: 'kiran@sharmatextiles.in', maskedEmail: 'ki••••@sharmatextiles.in', password: 'Indigo#Surat26', status: 'active' },
  { ...base, userId: 'ANIL.K', name: 'Anil Kulkarni', role: 'Auditor', mobile: '9825016304', email: 'anil@kulkarniassociates.in', maskedEmail: 'an••••@kulkarniassociates.in', password: 'Ledger#Pune26', status: 'active' },
  { ...base, userId: 'ASHA.K', name: 'Asha Kulkarni', role: 'Maker', mobile: '9825013390', email: 'asha@sharmatextiles.in', maskedEmail: 'as••••@sharmatextiles.in', password: 'Temp#77120', status: 'temp-expired' },
  { ...base, userId: 'NIKHIL.R', name: 'Nikhil Rao', role: 'Maker', mobile: '9825011150', email: 'nikhil@sharmatextiles.in', maskedEmail: 'ni••••@sharmatextiles.in', password: 'Dye#Vapi2026', status: 'disabled' },
]

const HOUR = 3_600_000
function seedLog(now: number): LogEntry[] {
  const web = 'Chrome on Windows', surat = 'Surat, Gujarat'
  const rows: LogEntry[] = [
    { at: now - 2 * 60_000, device: web, place: surat, result: 'Wrong password' },
    { at: now - 1.2 * HOUR, device: 'Corporate Connect app, iPhone', place: surat, result: 'Signed in' },
    { at: now - 15.5 * HOUR, device: web, place: surat, result: 'Signed out after idle' },
    { at: now - 24.4 * HOUR, device: web, place: surat, result: 'Signed in' },
    { at: now - 38 * HOUR, device: 'Firefox on Windows', place: 'Ahmedabad, Gujarat', result: 'New device, confirmed' },
  ]
  for (let i = 0; rows.length < 20; i++) rows.push({ at: now - (48 + i * 23.7) * HOUR, device: web, place: surat, result: 'Signed in' })
  return rows
}

export class MockBank {
  users = seed()
  private wrong = new Map<string, number>()
  locks = new Map<string, { at: number; until: number }>()
  private challenges = new Map<string, Challenge>()
  private resends = new Map<string, number[]>()
  private logs = new Map<string, LogEntry[]>()
  private now: () => number
  private startedAt: number
  constructor(now: () => number = Date.now) { this.now = now; this.startedAt = now() }

  key = (corporateId: string, userId: string) => `${normaliseId(corporateId)}/${normaliseId(userId)}`
  find = (corporateId: string, userId: string) => this.users.find((u) => normaliseId(u.userId) === normaliseId(userId) && (demoMode.acceptAny || u.corporateId === normaliseId(corporateId)))
  findByMobile = (corporateId: string, mobile: string) => this.users.find((u) => (demoMode.acceptAny || u.corporateId === normaliseId(corporateId)) && u.mobile === mobile.replace(/\D/g, '').slice(-10))

  signIn(corporateId: string, userId: string, password: string): SignInResult {
    const key = this.key(corporateId, userId)
    const user = this.find(corporateId, userId)
    if (user?.status === 'disabled') return 'disabled'
    const lock = this.locks.get(key)
    if (lock && lock.until > this.now() && !demoMode.acceptAny) return 'locked'
    if (lock) { this.locks.delete(key); this.wrong.delete(key) }
    if (!user || (user.password !== password && !demoMode.acceptAny)) {
      const count = (this.wrong.get(key) ?? 0) + 1
      this.wrong.set(key, count)
      if (user) this.log(user, 'Wrong password')
      if (count >= RULES.wrongPasswordLimit) { this.lock(key); return 'locked' }
      return count === RULES.wrongPasswordLimit - 1 ? 'last-try' : 'mismatch'
    }
    this.wrong.delete(key)
    if (user.status === 'temp-expired') return 'temp-expired'
    if (user.status === 'first-sign-in') return 'first-sign-in'
    this.sendCode(key)
    return 'otp'
  }
  lock(key: string) { this.locks.set(key, { at: this.now(), until: this.now() + RULES.lockMs }) }

  /** Codes are bound to a purpose (sign-in, reset, ...) through the key. */
  sendCode(key: string) {
    const now = this.now()
    this.challenges.set(key, { sentAt: now, expiresAt: now + RULES.codeLifeMs, wrong: this.challenges.get(key)?.wrong ?? 0 })
  }
  challenge = (key: string) => this.challenges.get(key)
  endChallenge(key: string) { this.challenges.delete(key) }
  resendStatus(key: string) {
    const now = this.now()
    const recent = (this.resends.get(key) ?? []).filter((t) => t > now - RULES.resendWindowMs)
    const left = RULES.resendLimit - recent.length
    const last = recent.at(-1)
    const pausedUntil = left <= 0 && last ? last + RULES.resendWindowMs : null
    const opensAt = (this.challenges.get(key)?.sentAt ?? 0) + RULES.resendAfterMs
    return { left: Math.max(0, left), pausedUntil, opensAt, allowed: !pausedUntil && now >= opensAt }
  }
  resend(key: string): boolean {
    if (!this.resendStatus(key).allowed) return false
    const paused = this.resends.get(key) ?? []
    this.resends.set(key, [...paused.filter((t) => t > this.now() - RULES.resendWindowMs), this.now()])
    this.sendCode(key)
    return true
  }
  /** `known` is false when the typed details match nobody: the code step still shows, but no code works. */
  verify(key: string, code: string, channel: Channel, known = true): VerifyResult {
    const c = this.challenges.get(key)
    if (!c) return { kind: 'ended' }
    if (channel !== 'token' && this.now() >= c.expiresAt) return { kind: 'expired' }
    if (known && (demoMode.acceptAny || code === DEMO_CODES[channel])) { this.challenges.delete(key); return { kind: 'ok' } }
    c.wrong += 1
    const triesLeft = RULES.wrongCodeLimit - c.wrong
    if (triesLeft <= 0) { this.challenges.delete(key); return { kind: 'ended' } }
    return { kind: 'wrong', triesLeft }
  }

  isOldPassword = (user: User, password: string) => [user.password, ...user.oldPasswords].slice(0, 5).includes(password)
  /** Returns true when the change also cleared a lock. */
  setPassword(user: User, password: string): number | null {
    const key = this.key(user.corporateId, user.userId)
    user.oldPasswords = [user.password, ...user.oldPasswords].slice(0, 5)
    user.password = password
    const lockedAt = this.locks.get(key)?.at ?? null
    this.locks.delete(key)
    this.wrong.delete(key)
    return lockedAt
  }

  /** Admin actions. A locked or disabled person can't sign in at all until an admin turns access back on. */
  setAccess(userId: string, on: boolean) { const u = this.users.find((x) => x.userId === userId); if (u) u.status = on ? 'active' : 'disabled' }
  /** A temporary password. They choose a new one at the next sign-in. */
  resetLogin(userId: string, temp: string) { const u = this.users.find((x) => x.userId === userId); if (u) { u.password = temp; u.status = 'first-sign-in' } }
  /** A login made by the company's admins. It has no history yet. */
  addUser(user: User) { this.users.push(user); this.logs.set(user.userId, []) }
  /** Only sign-ins made in this tab count, not the sample history. */
  lastSignIn = (user: User) => (this.logs.get(user.userId) ?? []).find((e) => e.at >= this.startedAt && (e.result === 'Signed in' || e.result === 'New device, confirmed'))?.at

  log(user: User, result: LogEntry['result']) {
    this.logs.set(user.userId, [{ at: this.now(), device: 'Chrome on Windows', place: 'Surat, Gujarat', result }, ...this.history(user)].slice(0, 20))
  }
  history(user: User): LogEntry[] {
    if (!this.logs.has(user.userId)) this.logs.set(user.userId, seedLog(this.now()))
    return this.logs.get(user.userId)!
  }

  /** Demo screens only: put a code challenge into a given age and resend count. */
  demoChallenge(key: string, ageMs: number, resends: number) {
    const sentAt = this.now() - ageMs
    this.challenges.set(key, { sentAt, expiresAt: sentAt + RULES.codeLifeMs, wrong: 0 })
    this.resends.set(key, Array.from({ length: resends }, () => sentAt))
  }
}
