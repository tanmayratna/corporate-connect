import { beforeEach, describe, expect, it } from 'vitest'
import { bank, resetDemo, startSession } from '../auth/store'
import { bandsAt, DIRECTORS, ruleFor } from '../work/matrix'
import * as W from '../work/store'
import * as X from './actions'
import { auditLog, search } from './audit'
import * as A from './store'
import { functions } from './whoCan'

const as = (id: string) => startSession(bank.users.find((u) => u.userId === id)!)
beforeEach(() => { resetDemo(); W.resetWork(); as('KIRAN.D') })
const user = (id: string) => A.users().find((u) => u.id === id)!, group = (id: string) => A.admin().groups.find((g) => g.id === id)!
const agree = (id: string) => { as('RAKESH.S'); expect(A.decide(id, true)).toBe(true); as('KIRAN.D') }
const band = (no: number) => bandsAt().find((b) => b.no === no)!

describe('approval rules', () => {
  it('finds overlaps, gaps, short groups and rules below the board resolution', () => {
    const four = band(4)
    expect(X.checkBand(four, bandsAt())).toBeNull()
    const low = X.checkBand({ ...four, from: 2_000_000.01 }, bandsAt())!
    expect(low.text).toMatch(/overlap between ₹20,00,000 and ₹25,00,000/); expect(low.fix![0]).toMatchObject({ no: 3, upTo: 2_000_000 })
    expect(X.checkBand({ ...four, from: 3_000_000.01 }, bandsAt())!.text).toMatch(/No rule covers ₹25,00,000 to ₹30,00,000/)
    expect(X.checkBand({ ...four, directors: 3 }, bandsAt())!.why).toMatch(/Vikram Shah is locked/)
    expect(X.checkBand({ ...four, directors: 1 }, bandsAt())!.field).toBe('board')
    // Stretching a one-director rule past ₹25 lakh is the same problem from the other side.
    expect(X.checkBand({ ...band(3), upTo: 3_000_000 }, [band(2), { ...band(3), upTo: 3_000_000 }, { ...four, from: 3_000_000.01 }])!.field).toBe('board')
  })
  it('moves both bands in one change and keeps every amount covered', () => {
    const b = { ...band(4), from: 2_000_000.01 }, moved = X.checkBand(b, bandsAt())!.fix!
    const id = X.proposeRule(b, moved, bandsAt()); expect(ruleFor(2_200_000).no).toBe(3)
    agree(id); expect(ruleFor(2_200_000).no).toBe(4); expect(ruleFor(2_000_000).no).toBe(3)
  })
})

describe('user access', () => {
  it('locks at once, but unlocking waits for the second admin', () => {
    X.lockNow(user('ARJUN.M'))
    expect(user('ARJUN.M').status).toBe('locked'); expect(bank.users.find((u) => u.userId === 'ARJUN.M')!.status).toBe('disabled')
    const id = X.proposeUnlock(user('ARJUN.M')); expect(user('ARJUN.M').status).toBe('locked')
    expect(A.decide(id, true)).toBe(false)
    agree(id); expect(user('ARJUN.M').status).toBe('active'); expect(bank.users.find((u) => u.userId === 'ARJUN.M')!.status).toBe('active')
  })
  it('stops asking a disabled director, and asks them again once enabled', () => {
    agree(X.proposeDisable(user('VIKRAM.S'))); expect(DIRECTORS).toEqual(['rakesh', 'sunita']); expect(ruleFor(4_000_000).steps[1].need).toBe(2)
    agree(X.proposeEnable(user('VIKRAM.S'))); expect(DIRECTORS).toEqual(['rakesh', 'sunita', 'vikram'])
  })
  it('never leaves a group without enough people', () => {
    expect(X.blocker(user('PRIYA.N'), group('treasury'))).toMatch(/at least one active person/)
    expect(X.blocker(user('SUNITA.R'), group('directors'))).toMatch(/Rule 4 needs 2 directors/)
    expect(X.blocker(user('RAKESH.S'), group('directors'))).toMatch(/Rule 3 asks Rakesh Sharma/)
    expect(X.blocker(user('VIKRAM.S'), group('directors'))).toBeNull()
  })
  it('clears a transaction password lock only after approval', () => {
    W.setWork({ submitLocks: { 'MEENA.P': Date.now() + 60_000 } }); expect(X.txnLocked(user('MEENA.P'))).toBe(true)
    const id = X.proposeTxnReset(user('MEENA.P')); expect(X.txnLocked(user('MEENA.P'))).toBe(true)
    agree(id); expect(X.txnLocked(user('MEENA.P'))).toBe(false)
  })
})

describe('roles, access and settings', () => {
  it('refuses a role that manages users and makes payments', () => {
    const r = A.admin().roles.find((x) => x.id === 'admin')!
    expect(X.conflict(r)).toBe(false); expect(X.conflict({ rights: { ...r.rights, payments: ['view', 'create'] } })).toBe(true)
  })
  it('takes an account away from a maker once approved', () => {
    const id = X.proposeAccess([{ user: 'MEENA.P', account: 'salary', from: 'initiate', to: 'view' }])
    as('MEENA.P'); expect(W.myAccounts().some((a) => a.id === 'salary')).toBe(true)
    agree(id); as('MEENA.P'); expect(W.myAccounts().some((a) => a.id === 'salary')).toBe(false)
  })
  it('changes a setting only after approval', () => {
    const id = X.proposeSetting('window', '30 days'); expect(A.admin().settings.window).toBe('7 days')
    agree(id); expect(A.admin().settings.window).toBe('30 days')
  })
})

describe('who can do what, and the audit log', () => {
  it('works out people from access and groups', () => {
    const f = (id: string) => functions().find((x) => x.id === id)!
    expect(f('rule-4').steps.flatMap((s) => s.people).length).toBe(5); expect(f('start-eefc').steps[0].people).toEqual([])
    agree(X.proposeAccess([{ user: 'MEENA.P', account: 'eefc', from: 'none', to: 'initiate' }]))
    expect(f('start-eefc').steps[0].people.map((u) => u.id)).toEqual(['MEENA.P'])
  })
  it('finds the 8 November approvals and records new actions, each with its own ID', () => {
    expect(search(auditLog(), { month: '2026-11', action: 'approve', amount: '2500000', user: '', q: '' }).length).toBe(8)
    const before = auditLog().length; X.logEvent('Exported', 'Test', 'CSV', Date.now() - 1); const log = auditLog()
    expect(log.length).toBe(before + 1); expect(new Set(log.map((e) => e.id)).size).toBe(log.length)
  })
})
