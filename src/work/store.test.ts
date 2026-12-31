import { beforeEach, describe, expect, it } from 'vitest'
import { bank, resetDemo, startSession } from '../auth/store'
import * as W from './store'

const as = (userId: string) => startSession(bank.users.find((u) => u.userId === userId)!)
const id = (n: number) => `PAY-2026-12-31-${String(n).padStart(5, '0')}`
beforeEach(() => { resetDemo(); W.resetWork(); as('ARJUN.M') })

describe('approvals', () => {
  it('starts with the 15 items and total in the design', () => {
    const q = W.queueFor('arjun')
    expect([q.length, q.reduce((n, i) => n + i.amount, 0)]).toEqual([15, 15450000])
  })
  it('sends a small payment after one approval, and moves the money once', () => {
    const before = W.account('main').balance
    W.approve([id(51)], 'token'); W.approve([id(51)], 'token')
    expect(W.findItem(id(51))!.status).toBe('sending')
    expect(W.account('main').balance).toBe(before - 48000)
  })
  it('asks Mr. Sharma above five lakh', () => {
    W.approve([id(27)], 'token')
    expect(W.findItem(id(27))).toMatchObject({ status: 'waiting', step: 1 })
    expect(W.waitsFor(W.findItem(id(27))!, 'rakesh')).toBe(true)
    expect(W.waitsFor(W.findItem(id(27))!, 'vikram')).toBe(false)
  })
  it('needs a DSC, and two different directors, above twenty-five lakh', () => {
    W.approve(['BLK-2026-1230-07'], 'token')
    const file = () => W.findItem('BLK-2026-1230-07')!
    as('RAKESH.S'); W.approve([file().id], 'token'); expect(file().approvals).toHaveLength(1)
    W.approve([file().id], 'dsc'); W.approve([file().id], 'dsc'); expect(file()).toMatchObject({ status: 'waiting', approvals: { length: 2 } })
    as('VIKRAM.S'); W.approve([file().id], 'dsc'); expect(file().status).toBe('scheduled')
  })
  it('never lets the maker or a viewer approve', () => {
    W.patchItem(id(42), { maker: 'arjun' }); W.approve([id(42)], 'token')
    as('MEENA.P'); W.approve([id(51)], 'token'); as('PRIYA.N'); W.approve([id(51)], 'token')
    expect([W.findItem(id(42))!.status, W.findItem(id(51))!.status]).toEqual(['waiting', 'waiting'])
  })
  it('does not send without enough balance or to a paused payee', () => {
    W.setWork({ accounts: W.getWork().accounts.map((a) => ({ ...a, balance: 100 })) })
    expect(W.approve([id(51)], 'token').notSent).toHaveLength(1)
    W.patchItem(id(42), { blocked: true }); W.approve([id(42)], 'token')
    expect([W.findItem(id(51))!.status, W.findItem(id(42))!.status]).toEqual(['waiting', 'waiting'])
  })
})

describe('salary files', () => {
  const FILE = 'BLK-2026-1231-04'
  it('replaces the earlier version, so salaries are paid once', () => {
    as('MEENA.P'); W.submitFile(FILE, false)
    expect(W.findItem('BLK-2026-1230-07')!.status).toBe('withdrawn')
    expect(W.findItem(FILE)!.amount).toBe(13610400)
  })
  it('spots the same upload again after rows were fixed', () => {
    as('MEENA.P')
    const rows = W.getWork().files.find((f) => f.id === FILE)!.rows
    expect(W.fixRow(FILE, 112, { account: '50100234561234' })).toBeNull()
    W.submitFile(FILE, false)
    W.setWork({ upload: { name: 'copy.csv', size: 1, phase: 'ready', done: 1, total: 1, rows, valueDate: '2027-01-01', account: 'main' } })
    W.checkFile()
    expect(W.getWork().upload!.phase).toBe('duplicate')
  })
})

describe('submitting', () => {
  it('locks after three wrong tries, shared between password and code', () => {
    as('MEENA.P'); bank.sendCode(W.submitKey())
    expect(W.checkSubmit('bad', '482917').kind).toBe('password')
    expect(W.checkSubmit('Txn#Surat26', '000000').kind).toBe('code')
    expect(W.checkSubmit('bad', '482917').kind).toBe('locked')
    expect(W.checkSubmit('Txn#Surat26', '482917').kind).toBe('locked')
  })
})
