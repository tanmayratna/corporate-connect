import { describe, expect, it } from 'vitest'
import { bank, startSession } from '../auth/store'
import * as W from '../work/store'
import { available, cashAccount, moveCash, seedCash, shortfalls, totals, waysToCover } from './cash'

const as = (id: string) => startSession(bank.find('SHARMATEX', id)!)
const reset = () => { W.resetWork(); W.setWork({ cash: seedCash('short') }) }
const ho = () => available(cashAccount(W.getWork().cash, 'ho'))

describe('cash position', () => {
  it('matches the designs', () => {
    expect(totals(seedCash('healthy'))).toEqual({ ledger: 20_870_000, available: 20_300_000, waiting: 480_000, usable: 19_820_000 })
    expect(totals(seedCash('short')).usable).toBe(6_689_600)
    expect(totals(seedCash('many')).usable).toBe(2_189_600)
    expect(totals(seedCash('frozen')).usable).toBe(15_960_000)
    expect(available(cashAccount(seedCash(), 'credit'))).toBe(4_360_000)
  })
  it('finds each shortfall and suggests the account that covers it alone', () => {
    const [s] = shortfalls(seedCash()), ways = waysToCover(seedCash(), s)
    expect(s.amount).toBe(12_410_400)
    expect(ways.map((w) => [w.id, w.enough])).toEqual([['surat', true], ['ahmedabad', false], ['credit', false]])
    expect(shortfalls(seedCash('many')).map((x) => x.amount)).toEqual([12_410_400, 640_000])
    expect(shortfalls(seedCash('healthy'))).toEqual([])
  })
  it('moving money keeps the company total the same', () => {
    const c = seedCash(), next = moveCash(c, 'surat', 'ho', 12_410_400)
    expect(totals(next).available).toBe(totals(c).available); expect(shortfalls(next)).toEqual([])
  })
})

describe('sweeps', () => {
  it('move nothing until Mr. Sharma approves', () => {
    reset(); as('PRIYA.N'); const id = W.submitSweep('surat', 'ho', 15_240_000, 'Cover tomorrow’s payments')
    expect(ho()).toBe(1_200_000)
    W.approve([id], 'token'); as('ARJUN.M'); W.approve([id], 'token'); expect(W.findItem(id)!.status).toBe('waiting')
    as('RAKESH.S'); expect(W.approve([id], 'token').sent).toHaveLength(1)
    expect(ho()).toBe(16_440_000); expect(shortfalls(W.getWork().cash)).toEqual([])
  })
  it('are refused when the account no longer has the money', () => {
    reset(); as('PRIYA.N'); const id = W.submitSweep('ahmedabad', 'ho', 3_860_000, 'Other')
    W.setWork({ cash: moveCash(W.getWork().cash, 'ahmedabad', 'surat', 1) })
    as('RAKESH.S'); expect(W.approve([id], 'token').notSent).toHaveLength(1); expect(ho()).toBe(1_200_000)
  })
  it('can be withdrawn, without touching Meena’s daily limit', () => {
    reset(); W.setWork({ sentToday: 500 }); as('PRIYA.N'); const id = W.submitSweep('credit', 'ho', 100_000, 'Other'); W.withdraw(id)
    expect(W.findItem(id)!.status).toBe('withdrawn'); expect(W.getWork().sentToday).toBe(500)
    as('RAKESH.S'); W.approve([id], 'token'); expect(ho()).toBe(1_200_000)
  })
})

it('old user IDs still open the renamed people', () => {
  expect(['rsharma', 'VSHAH', 'PRIYA.S'].map((id) => bank.find('SHARMATEX', id)!.userId)).toEqual(['RAKESH.S', 'VIKRAM.S', 'PRIYA.N'])
})
