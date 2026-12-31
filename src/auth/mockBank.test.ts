import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MockBank, DEMO_CODES, demoMode } from './mockBank'
import { checkPassword } from './rules'

let now = 0
let bank: MockBank
const C = 'SHARMATEX', U = 'MEENA.P', PW = 'Mills#Surat26', KEY = `${C}/${U}`
beforeEach(() => { now = 1_800_000_000_000; bank = new MockBank(() => now) })

describe('password sign-in', () => {
  it('ignores case for the IDs but not the password', () => {
    expect(bank.signIn('sharmatex', 'meena.p', PW)).toBe('otp')
    expect(bank.signIn(C, U, PW.toLowerCase())).toBe('mismatch')
  })
  it('warns on the 4th wrong try and locks on the 5th, for that user only', () => {
    const tries = Array.from({ length: 5 }, () => bank.signIn(C, U, 'x'))
    expect(tries).toEqual(['mismatch', 'mismatch', 'mismatch', 'last-try', 'locked'])
    expect(bank.signIn(C, U, PW)).toBe('locked')
    expect(bank.signIn(C, 'RSHARMA', 'Loom#Mumbai26')).toBe('otp')
    now += 24 * 3_600_000 + 1
    expect(bank.signIn(C, U, PW)).toBe('otp')
  })
  it('treats an unknown user the same as a known one', () => {
    expect(Array.from({ length: 5 }, () => bank.signIn(C, 'NOBODY', 'x'))).toEqual(['mismatch', 'mismatch', 'mismatch', 'last-try', 'locked'])
  })
  it('a password reset clears the lock', () => {
    for (let i = 0; i < 5; i++) bank.signIn(C, U, 'x')
    expect(bank.setPassword(bank.find(C, U)!, 'Silk#Surat27')).toBe(now)
    expect(bank.signIn(C, U, 'Silk#Surat27')).toBe('otp')
  })
})

describe('one-time codes', () => {
  beforeEach(() => { bank.signIn(C, U, PW) })
  it('works once', () => {
    expect(bank.verify(KEY, DEMO_CODES.sms, 'sms').kind).toBe('ok')
    expect(bank.verify(KEY, DEMO_CODES.sms, 'sms').kind).toBe('ended')
  })
  it('expires after 3 minutes', () => {
    now += 180_000
    expect(bank.verify(KEY, DEMO_CODES.sms, 'sms').kind).toBe('expired')
  })
  it('ends after 3 wrong codes, and a resend does not reset the count', () => {
    expect(bank.verify(KEY, '000000', 'sms')).toEqual({ kind: 'wrong', triesLeft: 2 })
    now += 30_000
    bank.resend(KEY)
    expect(bank.verify(KEY, '000000', 'sms')).toEqual({ kind: 'wrong', triesLeft: 1 })
    expect(bank.verify(KEY, '000000', 'sms').kind).toBe('ended')
  })
  it('opens resend after 30 seconds and pauses after 3 in 15 minutes', () => {
    expect(bank.resend(KEY)).toBe(false)
    for (let i = 0; i < 3; i++) { now += 30_000; expect(bank.resend(KEY)).toBe(true) }
    now += 30_000
    expect(bank.resend(KEY)).toBe(false)
    expect(bank.resendStatus(KEY).pausedUntil).toBe(now - 30_000 + 15 * 60_000)
    now += 15 * 60_000
    expect(bank.resend(KEY)).toBe(true)
  })
  it('never accepts a code when the details match nobody', () => {
    bank.sendCode('x')
    expect(bank.verify('x', DEMO_CODES.sms, 'sms', false).kind).toBe('wrong')
  })
})

it('checks password rules', () => {
  expect(Object.values(checkPassword('Silk#Surat27', C, U)).every(Boolean)).toBe(true)
  expect(checkPassword('Meena.p#2026', C, U).noIds).toBe(false)
  expect(checkPassword('short', C, U).length).toBe(false)
})

describe('demo mode', () => {
  afterEach(() => { demoMode.acceptAny = false })
  it('is off unless a demo build turns it on', () => { expect(demoMode.acceptAny).toBe(false) })
  it('takes any corporate ID, password and code, but only a known user ID', () => {
    demoMode.acceptAny = true
    expect(bank.signIn('ANY', 'arjun.m', 'x')).toBe('otp')
    expect(bank.find('ANY', 'arjun.m')!.role).toBe('Checker')
    expect(bank.verify('ANY/ARJUN.M', '999999', 'sms').kind).toBe('ok')
    expect(bank.signIn('ANY', 'GHOST', 'x')).toBe('mismatch')
  })
  it('still shows the first sign-in and turned-off cases', () => {
    demoMode.acceptAny = true
    expect(['PRIYA.S', 'ASHA.K', 'NIKHIL.R'].map((u) => bank.signIn('ANY', u, 'x'))).toEqual(['first-sign-in', 'temp-expired', 'disabled'])
  })
})
