import { describe, expect, it } from 'vitest'
import { inWords, inr, inrShort, parseAmount } from './money'
import { ruleFor, suggestMethod } from './matrix'
import { checkRows, parseCsv, readTable, sampleRows, toCsv } from './salary'

describe('money', () => {
  it('groups in lakh and crore', () => { expect(inr(13610400)).toBe('₹1,36,10,400.00'); expect(inr(-2580400)).toBe('−₹25,80,400.00'); expect(inrShort(500000)).toBe('₹5,00,000') })
  it('spells amounts the Indian way', () => {
    expect(inWords(462500)).toBe('Four lakh sixty-two thousand five hundred rupees')
    expect(inWords(4000000)).toBe('Forty lakh rupees')
    expect(inWords(518000000)).toBe('Fifty-one crore eighty lakh rupees')
    expect(inWords(12000000000)).toBe('One thousand two hundred crore rupees')
    expect(inWords(1.05)).toBe('One rupee and five paise')
  })
  it('reads typed amounts and refuses bad ones', () => { expect(parseAmount('4,62,500.00')).toBe(462500); for (const bad of ['', 'abc', '-5', '1.234', '1e5']) expect(parseAmount(bad)).toBeNaN() })
})

describe('approval matrix', () => {
  it('changes exactly above each limit', () => {
    expect([1, 500000, 500000.01, 2500000, 2500000.01].map((n) => ruleFor(n).no)).toEqual([2, 2, 3, 3, 4])
    expect(ruleFor(4000000)).toMatchObject({ dsc: true, steps: [{ need: 1 }, { need: 2 }] })
  })
  it('suggests RTGS from two lakh', () => { expect(suggestMethod(199999)).toBe('NEFT'); expect(suggestMethod(200000)).toBe('RTGS') })
})

describe('salary file', () => {
  const rows = sampleRows()
  it('matches the totals in the design', () => {
    const c = checkRows(rows)
    expect({ rows: rows.length, ready: c.readyCount, readyTotal: c.readyTotal, bad: c.problems.size, badTotal: c.problemTotal, warnings: c.warnings.size }).toEqual({ rows: 812, ready: 798, readyTotal: 13610400, bad: 14, badTotal: 242200, warnings: 3 })
    expect(rows.every((r) => Number(r.amount) < 200000)).toBe(true)
    expect(c.problems.get(37)?.text).toBe('SBIN00O4512 has the letter O in place of a zero')
    expect(c.problems.get(112)?.text).toBe('9 digits; HDFC accounts have 14')
  })
  it('clears both rows when a repeated employee is fixed', () => {
    const c = checkRows(rows.map((r) => (r.row === 517 ? { ...r, id: 'ST-1151' } : r)))
    expect(c.problems.has(402)).toBe(false); expect(c.problems.has(517)).toBe(false)
  })
  it('survives a round trip through CSV', () => { const r = readTable(parseCsv(toCsv(rows)), 'x.csv'); expect(r.ok && r.rows).toEqual(rows) })
  it('names the missing column', () => { const r = readTable(parseCsv('Employee ID,Name,Account number,Amount,Remarks\n1,a,2,3,'), 'x.csv'); expect(!r.ok && r.text).toContain('the IFSC column is missing') })
  it('reads quotes, commas and line breaks', () => expect(parseCsv('a,"b, ""c""\nd"\r\ne,f')).toEqual([['a', 'b, "c"\nd'], ['e', 'f']]))
  it('stops spreadsheet formulas', () => expect(toCsv([{ ...rows[0], name: '=1+1' }])).toContain('"\'=1+1"'))
})
