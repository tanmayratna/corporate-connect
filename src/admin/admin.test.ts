import { beforeEach, describe, expect, it } from 'vitest'
import { bank, resetDemo, startSession } from '../auth/store'
import { ruleFor } from '../work/matrix'
import * as W from '../work/store'
import * as A from './store'

const as = (id: string) => startSession(bank.users.find((u) => u.userId === id)!)
beforeEach(() => { resetDemo(); W.resetWork(); as('KIRAN.D') })
const change = (id: string) => A.admin().changes.find((c) => c.id === id)!

describe('adding a user', () => {
  it('suggests a free user ID', () => { expect(A.suggestId('Meena Pillai')).toBe('MEENA.P2'); expect(A.suggestId('Neha Joshi')).toBe('NEHA.J') })
  it('stops a taken ID, a shared mobile and an admin who also makes payments', () => {
    expect(A.checkPerson({ ...A.sampleUser(), userId: 'meena.p' }).userId).toBe('This user ID is taken. Try MEENA.P2.')
    expect(A.checkPerson({ ...A.sampleUser(), mobile: '+91 98250 15563' }).mobile).toMatch(/already used by Arjun Mehta/)
    expect(A.checkPerson(A.sampleUser())).toEqual({})
    expect(A.checkRole({ ...A.sampleUser(), alsoAdmin: true }).role).toMatch(/both manage users and make payments/)
    expect(A.checkLimits({ ...A.sampleUser(), daily: '5' }).daily).toMatch(/can’t be lower/)
  })
  it('gives no login until the other admin approves, then a first sign-in with their own limits', () => {
    const id = A.submitUser(A.sampleUser())
    expect(bank.users.some((u) => u.userId === 'MEENA.P2')).toBe(false)
    expect(A.decide(id, true)).toBe(false)
    as('ARJUN.M'); expect(A.decide(id, true)).toBe(false)
    as('RAKESH.S'); expect(A.decide(id, true)).toBe(true); expect(A.decide(id, true)).toBe(false)
    const u = bank.users.find((x) => x.userId === 'MEENA.P2')!
    expect(u.status).toBe('first-sign-in'); expect(A.users().find((x) => x.id === 'MEENA.P2')!.status).toBe('pending')
    u.status = 'active'; as('MEENA.P2')
    expect(A.users().find((x) => x.id === 'MEENA.P2')!.status).toBe('active')
    expect(W.dailyLeft()).toBe(2_500_000); expect(W.myAccounts().map((a) => a.id)).toEqual(['main', 'salary'])
  })
  it('removes the person again when the change is rejected or withdrawn', () => {
    const a = A.submitUser(A.sampleUser()); as('RAKESH.S'); A.decide(a, false, 'Limit is too high'); expect(A.userOf('MEENA.P2')).toBeUndefined()
    as('KIRAN.D'); const b = A.submitUser(A.sampleUser()); as('RAKESH.S'); expect(A.withdrawChange(b)).toBe(false); as('KIRAN.D'); expect(A.withdrawChange(b)).toBe(true); expect(A.userOf('MEENA.P2')).toBeUndefined()
  })
})
describe('pending changes', () => {
  it('can’t be approved after they expire', () => {
    A.setAdmin({ changes: A.admin().changes.map((c) => ({ ...c, expires: Date.now() - 1 })) }); as('RAKESH.S')
    expect(A.decide('ADM-2612-0045', true)).toBe(false); expect(A.statusNow(change('ADM-2612-0045'))).toBe('expired')
  })
  it('turning the password and code off reaches makers and treasury, not admins', () => {
    as('RAKESH.S'); A.setAdmin({ changes: A.admin().changes.map((c) => ({ ...c, expires: Date.now() + 9e8 })) }); A.decide('ADM-2612-0043', true)
    expect(W.stepUp()).toBe(true); as('MEENA.P'); expect(W.stepUp()).toBe(false); as('PRIYA.N'); expect(W.stepUp()).toBe(false); as('KIRAN.D'); expect(W.stepUp()).toBe(true)
  })
  it('a rule change only reaches payments made after it', () => {
    const before = Date.now() - 1000
    A.setAdmin({ changes: A.admin().changes.map((c) => ({ ...c, expires: Date.now() + 9e8 })) }); as('RAKESH.S'); A.decide('ADM-2612-0039', true)
    expect(ruleFor(1_000_000).steps[1].need).toBe(2); expect(ruleFor(1_000_000, before).steps[1].need).toBe(1)
  })
  it('a wrong code on one login doesn’t lock another', () => {
    for (let n = 0; n < 3; n++) { bank.sendCode(W.submitKey()); W.checkSubmit('x', '000000') }
    expect(W.submitLock()).toBeGreaterThan(Date.now()); as('MEENA.P'); expect(W.submitLock()).toBe(0)
  })
})
