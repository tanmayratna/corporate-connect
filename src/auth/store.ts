import { useEffect, useState, useSyncExternalStore } from 'react'
import { MockBank } from './mockBank'
import type { User } from './mockBank'
import { RULES } from './rules'
import { BANKS } from '../brand/banks'
import type { BankId } from '../brand/banks'

export let bank = new MockBank()

export type Stage = 'none' | 'code' | 'new-device' | 'locked' | 'disabled' | 'temp-expired' | 'first-sign-in' | 'reset' | 'user-id' | 'ended'
export type Notice = 'mismatch' | 'last-try' | 'too-many-codes' | null
/** `demo` pre-fills a screen when it is opened from the demo panel. */
export type Demo = { code?: string; submit?: boolean; password?: string; confirm?: string }
export type Flow = {
  stage: Stage; corporateId: string; userId: string; mobile: string; notice: Notice
  /** First sign-in: 1 password, 2 terms, 3 soft token, 4 done. Reset: 1 mobile, 2 second way, 3 password, 4 done. */
  step: number
  passwordAt?: number; termsAt?: number; unlockedFrom?: number | null; endedAt?: number; demo?: Demo
}
export type Session = { user: User; startedAt: number; lastActivity: number; previousSignIn: number }
type State = { bankId: BankId; flow: Flow; session: Session | null; run: number }

const store = {
  get(key: string) { try { return localStorage.getItem(key) } catch { return null } },
  set(key: string, value: string | null) { try { if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value) } catch { /* storage blocked: carry on without it */ } },
}
const REMEMBER = 'cc.corporateId'
export const remembered = () => store.get(REMEMBER) ?? ''
/** Only the company code is ever kept on the computer. */
export const remember = (corporateId: string | null) => store.set(REMEMBER, corporateId)

const emptyFlow = (): Flow => ({ stage: 'none', corporateId: remembered(), userId: '', mobile: '', notice: null, step: 0 })
let state: State = { bankId: 'lumen', flow: emptyFlow(), session: null, run: 0 }
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; listeners.forEach((l) => l()) }

export const getState = () => state
export const useStore = () => useSyncExternalStore((l) => { listeners.add(l); return () => listeners.delete(l) }, getState)
export const useBank = () => BANKS[useStore().bankId]
export const setBank = (bankId: BankId) => set({ bankId })
export const setFlow = (patch: Partial<Flow>) => set({ flow: { ...state.flow, demo: undefined, ...patch } })
export const resetFlow = (patch: Partial<Flow> = {}) => set({ flow: { ...emptyFlow(), ...patch } })
export const flowKey = (purpose = '') => purpose + bank.key(state.flow.corporateId, state.flow.userId)
export const flowUser = () => bank.find(state.flow.corporateId, state.flow.userId)
export function resetDemo() { bank = new MockBank(); set({ flow: emptyFlow(), session: null, run: state.run + 1 }) }

/* One active web session per user: a new sign-in tells other tabs to stop. */
const tabId = Math.random().toString(36).slice(2)
let channel: BroadcastChannel | null = null
try { channel = new BroadcastChannel('cc.session') } catch { channel = null }
channel?.addEventListener('message', (e: MessageEvent<{ tab: string; user: string; at: number }>) => {
  if (e.data.tab !== tabId && state.session?.user.userId === e.data.user) endSession(e.data.at)
})

export function startSession(user: User, result: 'Signed in' | 'New device, confirmed' = 'Signed in') {
  const now = Date.now()
  const previousSignIn = bank.history(user).find((e) => e.result !== 'Wrong password' && e.result !== 'Signed out after idle')?.at ?? now
  bank.log(user, result)
  channel?.postMessage({ tab: tabId, user: user.userId, at: now })
  set({ session: { user, startedAt: now, lastActivity: now, previousSignIn }, flow: emptyFlow() })
}
function endSession(at: number) {
  const user = state.session?.user
  set({ session: null, flow: { ...emptyFlow(), stage: 'ended', step: 2, corporateId: user?.corporateId ?? '', userId: user?.userId ?? '', endedAt: at } })
}
export const signOut = () => set({ session: null, flow: emptyFlow() })
export function signOutIdle() {
  const user = state.session?.user
  if (!user) return
  bank.log(user, 'Signed out after idle')
  set({ session: null, flow: { ...emptyFlow(), stage: 'ended', step: 1, corporateId: user.corporateId, userId: user.userId, endedAt: Date.now() } })
}
export const touch = (at = Date.now()) => { if (state.session) state.session.lastActivity = at }
export const isSessionOver = (s: Session, now: number) => now - s.lastActivity >= RULES.idleSignOutMs || now - s.startedAt >= RULES.absoluteSessionMs

export function useNow(everyMs = 1000) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), everyMs); return () => clearInterval(t) }, [everyMs])
  return now
}
