import { at, addDays, TODAY } from './dates'
import type { Account, Item, Notice, Payee, SalaryFile, WorkEvent } from './types'
import type { Method, PersonId } from './matrix'
import { PEOPLE } from './matrix'
import { sampleRows } from './salary'

const t = (time: string, day = TODAY) => at(day, time)
const ev = (kind: WorkEvent['kind'], title: string, when: number, who?: PersonId, note?: string): WorkEvent => ({ kind, title, at: when, who, note })
const months = (days: string[], method: Method, amounts: number[]) => days.map((day, i) => ({ day, method, amount: amounts[i] }))

export const seedAccounts = (): Account[] => [
  { id: 'main', name: 'Surat main', last4: '4521', balance: 18_620_000 },
  { id: 'salary', name: 'Salary account', last4: '7710', balance: 13_105_000 },
  { id: 'capex', name: 'Surat capex', last4: '6158', balance: 16_697_500 },
  { id: 'vapi', name: 'Vapi unit', last4: '3307', balance: 2_410_000, frozenSince: '30 Dec' },
]

type P = [id: string, name: string, legal: string, bank: string, last4: string, ifsc: string, about: string, added: string, last?: [number, string, Method]]
const PAYEES: P[] = [
  ['patel', 'Patel Yarns', 'PATEL YARNS', 'HDFC', '4418', 'HDFC0001234', 'Yarn supplier', '2026-03-12', [462500, '2026-12-28', 'RTGS']],
  ['surat-pack', 'Surat Packaging Co.', 'SURAT PACKAGING CO', 'SBI', '7730', 'SBIN0001045', 'Boxes and cartons', '2026-12-31', [50000, '2026-12-30', 'IMPS']],
  ['guj-dyes', 'Gujarat Dyes', 'GUJARAT DYES', 'SBI', '2207', 'SBIN0002207', 'Dyes and chemicals', '2026-02-04', [118000, '2026-12-19', 'NEFT']],
  ['coimbatore', 'Coimbatore Spinning Machinery', 'COIMBATORE SPINNING MACHINERY LTD', 'Axis', '6120', 'UTIB0000612', 'Machinery', '2026-09-02'],
  ['kiran-log', 'Kiran Logistics', 'KIRAN LOGISTICS', 'ICICI', '3310', 'ICIC0000331', 'Freight', '2026-05-18', [72400, '2026-12-27', 'NEFT']],
  ['shree-elec', 'Shree Electricals', 'SHREE ELECTRICALS', 'PNB', '8840', 'PUNB0118400', 'Maintenance', '2026-01-09', [215000, '2026-12-26', 'RTGS']],
  ['gupta', 'Gupta Machinery', 'GUPTA MACHINERY', 'ICICI', '7731', 'ICIC0000771', 'Capital equipment', '2024-01-09', [640000, '2026-08-12', 'RTGS']],
  ['ganesh', 'Shree Ganesh Threads', 'SHREE GANESH THREADS PVT LTD', 'HDFC', '6619', 'HDFC0000661', 'Threads', '2026-05-12', [305000, '2026-11-28', 'RTGS']],
  ['silk', 'Gujarat Silk Mills', 'GUJARAT SILK MILLS PVT LTD', 'HDFC', '9034', 'HDFC0000903', 'Silk', '2025-03-03', [320000, '2026-12-14', 'NEFT']],
  ['kaveri', 'Kaveri Cotton Traders', 'KAVERI COTTON TRADERS', 'ICICI', '5182', 'ICIC0000518', 'Raw cotton', '2026-12-31'],
  ['vasant', 'Vasant Fabrics', 'VASANT FABRICS', 'Axis', '2094', 'UTIB0000209', 'Grey cloth', '2025-06-20', [980000, '2026-11-30', 'NEFT']],
  ['mehta', 'Mehta Logistics', 'MEHTA LOGISTICS', 'HDFC', '1187', 'HDFC0000118', 'Freight', '2025-08-11', [198000, '2026-12-02', 'NEFT']],
  ['rathi', 'Rathi Transport', 'RATHI TRANSPORT', 'BoB', '4406', 'BARB0RINGRO', 'Transport', '2025-10-06', [46500, '2026-12-17', 'IMPS']],
  ['anand', 'Anand Dyeing Works', 'ANAND DYEING WORKS', 'SBI', '9921', 'SBIN0004512', 'Dyeing', '2024-11-18', [441000, '2026-11-29', 'NEFT']],
  ['desai', 'Desai Estates', 'DESAI ESTATES', 'Kotak', '6603', 'KKBK0000660', 'Warehouse rent', '2024-04-01', [275000, '2026-12-05', 'NEFT']],
  ['jain', 'Jain Electricals', 'JAIN ELECTRICALS', 'HDFC', '7208', 'HDFC0000720', 'Maintenance', '2025-01-15', [96000, '2026-11-20', 'NEFT']],
  ['bhavani', 'Bhavani Chemicals', 'BHAVANI CHEMICALS', 'PNB', '3115', 'PUNB0031150', 'Dyes and chemicals', '2025-02-22', [124000, '2026-11-25', 'NEFT']],
  ['rapid', 'Rapid Movers', 'RAPID MOVERS LLP', 'Kotak', '0451', 'KKBK0000451', 'Transport', '2026-12-22'],
]
export function seedPayees(): Payee[] {
  const past: Record<string, Payee['past']> = {
    ganesh: months(['2026-11-28', '2026-10-30', '2026-09-29', '2026-08-31', '2026-07-31'], 'RTGS', [305000, 298000, 312000, 290000, 301500]),
    silk: months(['2026-12-14', '2026-11-28', '2026-11-12', '2026-10-30', '2026-10-14'], 'NEFT', [320000, 310000, 325000, 318000, 322000]),
    gupta: months(['2026-08-12', '2026-03-03', '2025-11-18', '2025-06-02', '2025-01-20'], 'RTGS', [640000, 1275000, 490000, 920000, 1500000]),
    patel: months(['2026-12-28', '2026-11-28', '2026-10-27', '2026-09-28', '2026-08-26'], 'RTGS', [462500, 388000, 402500, 391000, 376500]),
  }
  const list = PAYEES.map(([id, name, legal, bank, last4, ifsc, about, added, last]): Payee => ({
    id, name, legal, bank, last4, ifsc, about, added, status: 'active', match: 'strong', nameAtBank: legal,
    lastPaid: last && { amount: last[0], day: last[1] },
    past: past[id] ?? (last ? [0, 1, 2].map((i) => ({ day: addDays(last[1], -30 * i), method: last[2], amount: Math.round((last[0] * (1 - 0.03 * i)) / 500) * 500 })) : []),
    events: [ev('approved', 'Approved by Arjun Mehta, Checker', t('11:30', added), 'arjun'), ev('created', 'Added by Meena Patel, Maker', t('10:12', added), 'meena', `Name check: strong match with “${legal}” at ${bank}`)],
  }))
  const set = (id: string, patch: Partial<Payee>) => Object.assign(list.find((p) => p.id === id)!, patch)
  const pack = list.find((p) => p.id === 'surat-pack')!
  set('surat-pack', { status: 'cooling', added: '2026-12-31', coolingUntil: t('10:12', '2027-01-01'), past: [], lastPaid: { amount: 50000, day: '2026-12-30' }, events: [{ ...pack.events[0], at: t('10:12', '2026-12-31'), note: 'Cooling period: up to ₹50,000.00 a payment until 1 Jan, 10:12 am' }, { ...pack.events[1], at: t('9:40', '2026-12-31') }] })
  set('silk', { pastBank: 'SBI ···· 2271' })
  set('rapid', { status: 'rejected', match: 'none', nameAtBank: 'RAPID MOVERS AND PACKERS', events: [ev('rejected', 'Rejected by Arjun Mehta, Checker', t('15:20', '2026-12-22'), 'arjun', 'The account belongs to a different company.'), ev('created', 'Added by Meena Patel, Maker', t('14:05', '2026-12-22'), 'meena')] })
  list.splice(2, 0, {
    id: 'navsari-looms', name: 'Navsari Looms', legal: 'NAVSARI LOOMS', bank: 'BoB', last4: '6650', ifsc: 'BARB0NAVSAR', about: 'Weaving', added: TODAY, status: 'waiting', match: 'strong', nameAtBank: 'NAVSARI LOOMS', past: [],
    events: [ev('created', 'Added by Meena Patel, Maker', t('12:40'), 'meena', 'Name check: strong match with “NAVSARI LOOMS” at Bank of Baroda')],
  })
  return list
}

type Seed = Partial<Item> & Pick<Item, 'id' | 'name' | 'amount'>
function item(s: Seed, created: number, submitted: number): Item {
  const events = [ev('submitted', 'Submitted with transaction password and OTP', submitted, 'meena'), ev('created', `Created by ${PEOPLE[s.maker ?? 'meena'].name}`, created, s.maker ?? 'meena')]
  return { kind: 'payment', maker: 'meena', status: 'waiting', step: 0, approvals: [], valueDate: TODAY, method: 'NEFT', account: 'main', purpose: 'Supplier payment', createdAt: created, submittedAt: submitted, ...s, events: [...(s.events ?? []), ...events].sort((a, b) => b.at - a.at) }
}
const ref = (n: number, day = TODAY) => `PAY-${day}-${String(n).padStart(5, '0')}`
export function seedItems(): Item[] {
  const d30 = '2026-12-30'
  const done = (s: Seed, day: string, paidAt = '15:12'): Item => {
    const status = s.status ?? 'paid'
    const made = day > TODAY ? '2026-12-28' : day // scheduled payments were set up and approved earlier
    const base = item({ ...s, status, valueDate: day }, t('10:05', made), t('10:07', made))
    const approved = status !== 'rejected'
    const extra: WorkEvent[] = []
    const utr = `HDFCR52${day.replace(/-/g, '')}${s.id.slice(-5)}`
    if (status === 'paid') extra.push(ev('paid', `Paid by Lumen Bank · UTR ${utr}`, t(paidAt, day)))
    if (status === 'returned') extra.push(ev('returned', `Returned by ICICI Bank: ${s.returnReason}`, t('16:02', day)))
    if (status === 'failed') extra.push(ev('returned', `Failed: ${s.returnReason}`, t('16:02', day)))
    if (approved) extra.push(ev('approved', 'Approved by Arjun Mehta, Checker', t('15:10', made), 'arjun'))
    else extra.push(ev('rejected', 'Rejected by Arjun Mehta, Checker', t('15:05', day), 'arjun'))
    return { ...base, events: [...extra, ...base.events], utr: status === 'paid' ? utr : undefined, settledAt: status === 'scheduled' ? undefined : t(status === 'paid' ? paidAt : '16:02', day), approvals: approved ? [{ who: 'arjun', step: 0, at: t('15:10', made), by: 'token' }] : [] }
  }
  return [
    item({ id: ref(31), name: 'Gujarat Silk Mills', to: 'Gujarat Silk Mills Pvt Ltd', payeeId: 'silk', amount: 480000, method: 'NEFT', invoice: 'GSM/2526/0418', note: 'They emailed new bank details on 28 Dec.', attachments: ['GSM_new_bank_letter.pdf · 180 KB'], toBadge: 'Changed 29 Dec', balanceBefore: 18620000,
      hint: { lead: 'Two details are different from your usual payments to Gujarat Silk Mills.', reasons: ['Gujarat Silk Mills’ bank account was changed 2 days ago. Past 14 payments went to a different account (SBI ···· 2271).', 'This is 1.5 times your usual amount to this payee (usual: about ₹3,20,000).'], basis: 'Checked against 22 months of Sharma Textiles’ payments.' },
      events: [ev('risk', 'AI risk check: review carefully', t('10:14'), undefined, 'Account changed 2 days ago; amount 1.5 times usual')] }, t('10:12'), t('10:14')),
    item({ id: ref(27), name: 'Kaveri Cotton Traders', payeeId: 'kaveri', amount: 980000, method: 'RTGS', purpose: 'Raw cotton, first order', invoice: 'KCT/26/0007', toBadge: 'First payment', balanceBefore: 17677500,
      hint: { lead: 'This is your first payment to Kaveri Cotton Traders.', reasons: ['Kaveri Cotton Traders was added as a beneficiary today, and this is its first payment.', 'It is the largest payment to a new payee this month.'], basis: 'Checked against all of Sharma Textiles’ payees.' },
      events: [ev('risk', 'AI risk check: review carefully', t('10:00'), undefined, 'First payment to this payee, and the largest this month')] }, t('9:58'), t('10:00')),
    item({ id: ref(38), name: 'Patel Yarns', payeeId: 'patel', amount: 462500, method: 'RTGS', invoice: 'INV-2412-088', note: 'Second lot of the same order.', attachments: ['INV-2412-088.pdf · 210 KB'], balanceBefore: 18140000, duplicate: { ref: 'PAY-2026-12-28-00311', day: '2026-12-28', note: 'Second lot of the same order.' },
      events: [ev('note', 'Marked not a duplicate by Meena', t('11:32'), 'meena', '“Second lot of the same order.”'), ev('risk', 'Duplicate check: matches PAY-2026-12-28-00311', t('11:31'), undefined, 'Same payee, amount and invoice on 28 Dec')] }, t('11:30'), t('11:32')),
    item({ id: ref(51), name: 'Rathi Transport', payeeId: 'rathi', amount: 48000, method: 'IMPS', invoice: 'RT-0921', purpose: 'Freight' }, t('13:05'), t('13:06')),
    item({ id: 'BLK-2026-1230-07', kind: 'salary', name: 'Salary_Dec_2026.csv', amount: 11240000, account: 'salary', valueDate: '2027-01-01', purpose: 'Salaries', balanceBefore: 13105000, file: { rows: 798, toFix: 14, methods: 'NEFT for 786 rows · IMPS for 12 rows', compared: '₹2,30,000.00 more (2.1%) · 6 new employees' } }, t('16:18', d30), t('16:20', d30)),
    item({ id: ref(12, d30), name: 'Mehta Logistics', payeeId: 'mehta', amount: 215000, invoice: 'ML-4410', purpose: 'Freight', valueDate: '2027-01-02' }, t('12:15', d30), t('12:16', d30)),
    item({ id: ref(14, d30), name: 'Surat Packaging Co.', payeeId: 'surat-pack', amount: 235000, invoice: 'SPC/1226/38', valueDate: '2027-01-02' }, t('12:40', d30), t('12:42', d30)),
    item({ id: ref(18), name: 'Anand Dyeing Works', payeeId: 'anand', amount: 455000, invoice: 'ADW-778', valueDate: '2027-01-02', refuseOnce: true }, t('9:10'), t('9:12')),
    item({ id: ref(42), name: 'Shree Ganesh Threads', to: 'Shree Ganesh Threads Pvt Ltd', payeeId: 'ganesh', amount: 320000, method: 'RTGS', invoice: 'INV-SGT-1184', note: 'December yarn order. Invoice attached.', attachments: ['INV-SGT-1184.pdf · 220 KB'], valueDate: '2027-01-04', balanceBefore: 18620000,
      events: [ev('note', 'Invoice INV-SGT-1184 attached', t('10:43'), 'meena')] }, t('10:42'), t('10:44')),
    item({ id: ref(44), name: 'Desai Estates · January rent', to: 'Desai Estates', payeeId: 'desai', amount: 275000, purpose: 'Warehouse rent', valueDate: '2027-01-05', standing: true }, t('8:00'), t('8:00')),
    item({ id: ref(46), name: 'Jain Electricals', payeeId: 'jain', amount: 120000, invoice: 'JE/2026/311', valueDate: '2027-01-06' }, t('11:50'), t('11:51')),
    item({ id: ref(47), name: 'Bhavani Chemicals', payeeId: 'bhavani', amount: 130000, invoice: 'BC-9012', valueDate: '2027-01-06' }, t('11:55'), t('11:56')),
    item({ id: ref(48), kind: 'tax', name: 'TDS challan · December', amount: 340000, purpose: 'TDS on salaries', valueDate: '2027-01-07', tax: { type: 'Income tax', ref: 'Challan 281', period: 'Dec 2026' } }, t('12:10'), t('12:11')),
    item({ id: ref(49), kind: 'tax', name: 'GST challan · December', amount: 149500, purpose: 'GST', valueDate: '2027-01-07', tax: { type: 'GST', ref: 'CPIN 24122600018733', period: 'Dec 2026', gstin: '24AAACS1234F1Z5', validTill: '2027-01-14' } }, t('12:20'), t('12:21')),
    item({ id: 'BEN-2026-1231-01', kind: 'payee', name: 'New payee · Navsari Looms', payeeId: 'navsari-looms', amount: 0, valueDate: null }, t('12:38'), t('12:40')),

    item({ id: ref(19), name: 'Gupta Machinery', payeeId: 'gupta', amount: 4000000, account: 'capex', method: 'RTGS', purpose: 'Capital equipment', invoice: 'GM-INV-1129', note: 'Second instalment for the new rapier loom, as per the purchase order.', attachments: ['PO-2026-044.pdf', 'GM-INV-1129.pdf'], balanceBefore: 16697500, step: 1, askedAt: t('11:20'),
      approvals: [{ who: 'arjun', step: 0, at: t('11:20'), by: 'token' }, { who: 'sunita', step: 1, at: t('14:05'), by: 'dsc' }],
      events: [ev('approved', 'Approved by Sunita Rao', t('14:05'), 'sunita'), ev('approved', 'Approved by Arjun Mehta', t('11:20'), 'arjun')] }, t('9:20'), t('9:22')),
    item({ id: ref(21), name: 'Vasant Fabrics', payeeId: 'vasant', amount: 1250000, account: 'capex', method: 'RTGS', invoice: 'VF-2212', valueDate: '2027-01-02', step: 1, askedAt: t('10:20'), approvals: [{ who: 'arjun', step: 0, at: t('10:20'), by: 'token' }], events: [ev('approved', 'Approved by Arjun Mehta', t('10:20'), 'arjun')] }, t('9:31'), t('9:33')),

    done({ id: ref(402, d30), name: 'Surat Packaging Co.', payeeId: 'surat-pack', amount: 50000, method: 'IMPS', invoice: 'SPC/1226/30' }, d30),
    done({ id: ref(389, '2026-12-29'), name: 'Gujarat Dyes', payeeId: 'guj-dyes', amount: 118000, invoice: 'GD-5521', status: 'rejected', decision: { by: 'arjun', at: t('15:05', '2026-12-29'), reason: 'Duplicate payment', note: 'Invoice GD-5521 was already paid on 19 Dec. Please check before sending again.' } }, '2026-12-29'),
    done({ id: ref(311, '2026-12-28'), name: 'Patel Yarns', payeeId: 'patel', amount: 462500, method: 'RTGS', invoice: 'INV-2412-088' }, '2026-12-28'),
    done({ id: ref(290, '2026-12-27'), name: 'Kiran Logistics', payeeId: 'kiran-log', amount: 72400, invoice: 'KL-3307', purpose: 'Freight', status: 'returned', returnReason: 'account closed' }, '2026-12-27'),
    done({ id: ref(271, '2026-12-26'), name: 'Shree Electricals', payeeId: 'shree-elec', amount: 215000, method: 'RTGS', invoice: 'SE-1190', status: 'failed', returnReason: 'the beneficiary’s bank didn’t respond' }, '2026-12-26'),
    done({ id: 'PAY-2027-01-05-00008', name: 'Gujarat Dyes', payeeId: 'guj-dyes', amount: 85000, purpose: 'Monthly retainer', standing: true, status: 'scheduled' }, '2027-01-05'),
    done({ id: 'PAY-2027-01-15-00012', name: 'Surat Municipal Corporation', amount: 340000, purpose: 'Property tax', to: 'Surat Municipal Corporation  ·  SBI ···· 0091', status: 'scheduled' }, '2027-01-15'),
    ...([
      ['GST PMT-06', 'GST', 'CPIN 24112600377105', 352400, 'Oct 2026', '2026-11-18'], ['EPF ECR', 'EPF and ESIC', 'TRRN 3412600918', 486240, 'Nov 2026', '2026-12-14'], ['ESIC challan', 'EPF and ESIC', 'Ch. 2312260044', 62180, 'Nov 2026', '2026-12-14'],
      ['TDS 281', 'Income tax', 'Section 192, salaries', 274500, 'Nov 2026', '2026-12-06'], ['Advance tax 280', 'Income tax', 'Q3 instalment', 640000, 'FY 2026-27', '2026-12-15'], ['GST PMT-06', 'GST', 'CPIN 24102600311480', 338900, 'Sep 2026', '2026-10-20'],
    ] as const).map(([name, type, taxRef, amount, period, day], i) => done({ id: `TAX-${day}-${String(i + 1).padStart(5, '0')}`, kind: 'tax', name, amount, purpose: type, tax: { type, ref: taxRef, period, cin: `SBIN${day.slice(2).replace(/-/g, '')}000${45000 + i * 37}` } }, day)),
    { ...done({ id: 'TAX-2026-12-22-00009', kind: 'tax', name: 'Customs duty', amount: 112800, purpose: 'Customs', status: 'expired', tax: { type: 'Customs', ref: 'ICEGATE 7710264', period: 'Nov 2026' } }, '2026-12-22'), settledAt: undefined, approvals: [], events: [ev('returned', 'The challan expired before it was approved', t('23:59', '2026-12-22')), ev('created', 'Created by Meena Patel', t('10:05', '2026-12-22'), 'meena')] },
  ]
}

export function seedFiles(): SalaryFile[] {
  const past = (id: string, name: string, rows: number, total: number, status: string, tone: 'success' | 'warning', day: string, time: string): SalaryFile => ({ id, name, size: rows * 520, stage: 'submitted', updatedAt: t(time, day), checkedAt: t(time, day), valueDate: day, account: 'main', rows: [], fixes: {}, past: { rows, total, status, tone } })
  return [
    { id: 'BLK-2026-1231-04', name: 'Salary_Dec_2026.csv', size: 412 * 1024, stage: 'draft', updatedAt: t('14:41'), checkedAt: t('14:41'), valueDate: '2027-01-01', account: 'main', rows: sampleRows(), fixes: {} },
    past('BLK-2026-1130-03', 'Salary_Nov_2026.csv', 806, 13492150, 'Paid', 'success', '2026-12-01', '10:12'),
    past('BLK-2026-1031-01', 'Salary_Oct_2026.csv', 801, 13310600, 'Paid · 2 returned', 'warning', '2026-11-01', '9:48'),
    past('BLK-2026-1027-01', 'Diwali_Bonus_2026.csv', 798, 3990000, 'Paid', 'success', '2026-10-28', '16:02'),
  ]
}

export function seedNotices(): Notice[] {
  const n = (to: PersonId, title: string, body: string, when: number, link: string, icon: Notice['icon'], read = false): Omit<Notice, 'id'> => ({ to, title, body, at: when, link, icon, read })
  return [
    n('meena', '14 rows in Salary_Dec_2026.csv need fixing', '798 rows are ready. Fix the rest here or pay them later.', t('14:41'), '/files/BLK-2026-1231-04/fix', 'file'),
    n('meena', 'Salaries are due tomorrow, 1 Jan', 'Salary_Dec_2026.csv (₹1,12,40,000.00) is still waiting for Arjun’s approval.', t('13:00'), '/files/BLK-2026-1230-07', 'clock'),
    n('meena', 'Gujarat Dyes was rejected', 'Arjun: “Invoice GD-5521 was already paid on 19 Dec.”', t('15:05', '2026-12-29'), '/payments/PAY-2026-12-29-00389', 'back', true),
    n('meena', 'Payment to Kiran Logistics came back', '₹72,400.00 is back in Surat main. Their account is closed.', t('16:02', '2026-12-27'), '/payments/PAY-2026-12-27-00290', 'back', true),
    n('arjun', 'New payee waiting for you', 'Meena added Navsari Looms. Check it before the first payment.', t('12:40'), '/approvals/BEN-2026-1231-01', 'shield'),
    n('arjun', '2 payments were flagged by the AI risk check', 'Gujarat Silk Mills and Kaveri Cotton Traders. Open them one by one.', t('10:14'), '/approvals?flag=1', 'risk'),
    n('arjun', 'Salaries are due tomorrow, 1 Jan', 'Salary_Dec_2026.csv, ₹1,12,40,000.00, needs you and then 2 directors.', t('9:00'), '/approvals/BLK-2026-1230-07', 'clock', true),
    n('rakesh', 'Gupta Machinery is due today', 'Arjun and Sunita Rao have approved ₹40,00,000.00. It needs your DSC.', t('14:05'), '/approvals/PAY-2026-12-31-00019', 'clock'),
    n('rakesh', 'Payment waiting for you', '₹12,50,000.00 to Vasant Fabrics, after Arjun.', t('10:20'), '/approvals/PAY-2026-12-31-00021', 'check'),
    n('rakesh', 'Rule 3 change expires today', 'Kiran Desai asked for 2 directors on ₹5 lakh to ₹25 lakh. Decide by 3:00 pm.', t('9:15'), '/admin/changes/ADM-2612-0039', 'shield', true),
    n('kiran', 'Rule 3 change expires today', 'Mr. Sharma hasn’t decided yet. It lapses at 3:00 pm.', t('9:00'), '/admin/changes/ADM-2612-0039', 'clock'),
    n('kiran', 'Quarterly access review is due by 15 Jan', 'Check every user and role. Mr. Sharma signs off as second admin.', t('9:00', '2026-12-30'), '/admin/users', 'shield', true),
    n('priya', 'HO Current will be short tomorrow', '₹1,24,10,400 short for the December salaries. Cover it before 9:00 am.', t('11:40'), '/cash/shortfall/ho', 'risk'),
    n('priya', 'LC 0042 expires on 12 Jan', 'Import LC for Toyo Looms, ₹48,00,000.00.', t('9:00'), '/trade', 'clock', true),
    n('vikram', 'Gupta Machinery needs one more director', '₹40,00,000.00, due today. Arjun and Sunita Rao have approved.', t('14:05'), '/approvals/PAY-2026-12-31-00019', 'clock'),
  ].map((x, id) => ({ ...x, id }))
}
