import { bank, flowKey, remember, resetDemo, resetFlow, setBank, setFlow, startSession, touch } from '../auth/store'
import type { Flow } from '../auth/store'
import { demoMode } from '../auth/mockBank'
import { resetWork } from '../work/store'
import { openWorkScreen } from './workScreens'

export const SCREENS: [string, string][] = [
  ['A1', 'Sign in'], ['A2', 'Details filled'], ['A3', 'Details don’t match'], ['A4', 'Last try before lock'], ['A5', 'Access locked'], ['A6', 'Access turned off'],
  ['B1', 'Enter OTP'], ['B2', 'Wrong code'], ['B3', 'Code expired'], ['B4', 'Too many codes'], ['B5', 'Too many wrong codes'], ['B6', 'New device check'],
  ['C1', 'Set a new password'], ['C2', 'Passwords don’t match'], ['C3', 'Accept the terms'], ['C4', 'Set up soft token'], ['C5', 'All set'], ['C6', 'Temporary password expired'],
  ['D1', 'Confirm who you are'], ['D2', 'Verify your mobile'], ['D3', 'Verify a second way'], ['D4', 'Set a new password'], ['D5', 'Password changed'],
  ['E1', 'Find your User ID'], ['E2', 'Verify your mobile'], ['E3', 'Check your email'],
  ['F1', 'Session timeout warning'], ['F2', 'Signed out after idle'], ['F3', 'Signed in somewhere else'], ['F4', 'Login history'],
  ['W1', 'Lumen Bank'], ['W2', 'Saffron Trust Bank'], ['W3', 'Empty slot'],
]
const S = 1000, MIN = 60 * S

/** Puts the mock bank and the flow into the state a Figma screen shows, and returns its path. */
export function openScreen(id: string): string {
  // Error screens are set up with real wrong tries, so the checks are on while a screen is prepared.
  const { acceptAny } = demoMode
  demoMode.acceptAny = false
  try { return prepare(id) } finally { demoMode.acceptAny = acceptAny }
}
function prepare(id: string): string {
  remember(null); resetDemo(); resetWork(); setBank(id === 'W2' ? 'saffron' : id === 'W3' ? 'empty' : 'lumen')
  if (/^[MATK]-/.test(id)) return openWorkScreen(id)
  const as = (userId: string, patch: Partial<Flow> = {}) => resetFlow({ corporateId: 'SHARMATEX', userId, ...patch })
  const now = Date.now()
  switch (id) {
    case 'A2': as('MEENA.P', { demo: { password: 'Mills#Surat26' } }); return '/sign-in'
    case 'A3': bank.signIn('SHARMATEX', 'MEENA.P', 'x'); as('MEENA.P', { notice: 'mismatch' }); remember('SHARMATEX'); return '/sign-in'
    case 'A4': for (let i = 0; i < 4; i++) bank.signIn('SHARMATEX', 'MEENA.P', 'x'); as('MEENA.P', { notice: 'last-try' }); remember('SHARMATEX'); return '/sign-in'
    case 'A5': as('MEENA.P', { stage: 'locked' }); bank.lock(flowKey()); return '/locked'
    case 'A6': as('NIKHIL.R', { stage: 'disabled' }); return '/access-off'
    case 'B1': as('MEENA.P', { stage: 'code', demo: { code: '48' } }); bank.demoChallenge(flowKey(), 6 * S, 0); return '/sign-in/code'
    case 'B2': as('MEENA.P', { stage: 'code', demo: { code: '482197', submit: true } }); bank.demoChallenge(flowKey(), 40 * S, 0); return '/sign-in/code'
    case 'B3': as('MEENA.P', { stage: 'code' }); bank.demoChallenge(flowKey(), 3 * MIN, 1); return '/sign-in/code'
    case 'B4': as('MEENA.P', { stage: 'code' }); bank.demoChallenge(flowKey(), 5 * S, 3); return '/sign-in/code'
    case 'B5': as('MEENA.P', { notice: 'too-many-codes' }); return '/sign-in'
    case 'B6': as('RAKESH.S', { stage: 'new-device', demo: { code: '48' } }); bank.sendCode(flowKey('device/')); return '/sign-in/new-device'
    case 'C1': as('PRIYA.N', { stage: 'first-sign-in', step: 1, demo: { password: 'Cotton2026' } }); return '/first-sign-in/password'
    case 'C2': as('PRIYA.N', { stage: 'first-sign-in', step: 1, demo: { password: 'Cotton#20267', confirm: 'Cotton#2026' } }); return '/first-sign-in/password'
    case 'C3': as('PRIYA.N', { stage: 'first-sign-in', step: 2 }); return '/first-sign-in/terms'
    case 'C4': as('PRIYA.N', { stage: 'first-sign-in', step: 3 }); bank.sendCode(flowKey('token/')); return '/first-sign-in/soft-token'
    case 'C5': as('PRIYA.N', { stage: 'first-sign-in', step: 4, passwordAt: now - 2 * MIN, termsAt: now - MIN }); return '/first-sign-in/done'
    case 'C6': as('ASHA.K', { stage: 'temp-expired' }); return '/password-expired'
    case 'D1': as('MEENA.P'); return '/reset'
    case 'D2': as('MEENA.P', { stage: 'reset', step: 1, demo: { code: '603915' } }); bank.demoChallenge(flowKey('reset/'), 48 * S, 0); return '/reset/mobile'
    case 'D3': as('MEENA.P', { stage: 'reset', step: 2, demo: { code: '48' } }); bank.demoChallenge(flowKey('reset2/'), 12 * S, 0); return '/reset/second-way'
    case 'D4': as('MEENA.P', { stage: 'reset', step: 3, demo: { password: 'Cotton#2026', confirm: 'Cotton#2026' } }); return '/reset/password'
    case 'D5': as('MEENA.P', { stage: 'reset', step: 4, unlockedFrom: now - 20 * MIN }); return '/reset/done'
    case 'E1': resetFlow({ corporateId: 'SHARMATEX', mobile: '98250 14821' }); return '/user-id'
    case 'E2': resetFlow({ corporateId: 'SHARMATEX', mobile: '98250 14821', stage: 'user-id', step: 1, demo: { code: '275084' } }); bank.demoChallenge('user-id/9825014821', 30 * S, 0); return '/user-id/code'
    case 'E3': resetFlow({ corporateId: 'SHARMATEX', mobile: '98250 14821', stage: 'user-id', step: 2 }); return '/user-id/sent'
    case 'F1': startSession(bank.users[0]); touch(now - 8 * MIN); return '/home'
    case 'F2': as('MEENA.P', { stage: 'ended', step: 1, endedAt: now }); return '/signed-out'
    case 'F3': as('MEENA.P', { stage: 'ended', step: 2, endedAt: now }); return '/signed-in-elsewhere'
    case 'F4': startSession(bank.users[0]); return '/login-history'
    default: setFlow({ notice: null }); return '/sign-in'
  }
}
