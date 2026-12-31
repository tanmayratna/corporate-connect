import { bank, startSession } from '../auth/store'
import * as W from '../work/store'
import { toCsv, sampleRows } from '../work/salary'
import { CLOCK_SHIFT } from '../auth/format'
import { TODAY } from '../work/dates'
import { seedCash } from '../treasury/cash'
import type { Scene } from '../treasury/cash'
import * as A from '../admin/store'
import * as X from '../admin/actions'
import type { NewUser } from '../admin/data'
import type { PayDraft } from '../work/types'

/** Every maker and approver screen in the Figma file, by its number there. */
export const MAKER_SCREENS: [string, string][] = [
  ['M-H0', 'Home'], ['M-N1', 'Notifications panel'],
  ['M-A1', 'Upload, empty'], ['M-A2', 'Uploading'], ['M-A3', 'Checking rows'], ['M-A4', 'File can’t be read'], ['M-A5', 'Duplicate file'],
  ['M-B1', 'Fix rows'], ['M-B2', 'Fixing a row in place'], ['M-B3', 'Pay 14 rows later'], ['M-B4', 'Bulk salary files'],
  ['M-C1', 'Review, ready to submit'], ['M-C2', 'Review, low balance'], ['M-C3', 'Review, due tomorrow'], ['M-C4', 'Submitting'],
  ['M-D1', 'Submitted'], ['M-D2', 'Bank result'], ['M-D3', 'Send failed rows again'],
  ['M-E1', 'New payment'], ['M-E2', 'Filled, with warnings'], ['M-E3', 'No beneficiaries'], ['M-E4', 'New beneficiary limit'], ['M-E5', 'Account can’t be debited'], ['M-E6', 'Daily limit reached'], ['M-E7', 'LEI needed'],
  ['M-F1', 'Review payment'], ['M-F2', 'Possible duplicate'], ['M-F3', 'Payment submitted'], ['M-P2', 'Review, Arjun only'], ['M-P3', 'Review, 2 of 3 directors'], ['M-G1', 'Password and OTP'],
  ['M-H1', 'Payment history'], ['M-H2', 'No payments yet'], ['M-H3', 'Loading'], ['M-H4', 'No results'], ['M-H5', 'Can’t load'], ['M-H6', 'Scheduled'], ['M-H7', 'Templates'], ['M-H8', 'Waiting for Arjun'], ['M-H9', 'Paid'], ['M-H10', 'Rejected'], ['M-H11', 'Returned by bank'], ['M-I1', 'Payment history tab'], ['M-I2', 'Beneficiary history tab'],
  ['M-J1', 'Pay a challan'], ['M-J2', 'Challan fetched'], ['M-J3', 'CPIN expired'], ['M-J4', 'Challan review'], ['M-J5', 'Challan submit'], ['M-J6', 'Challan receipt'], ['M-J7', 'Tax payment history'],
  ['M-K1', 'Beneficiaries'], ['M-K2', 'Add beneficiary'], ['M-K3', 'IFSC search'], ['M-K4', 'Name check, match'], ['M-K5', 'Name does not match'],
  ['M-R4', 'Payment rejected'], ['M-R5', 'Sent back to edit'], ['M-R6', 'Withdraw'],
]
export const TREASURY_SCREENS: [string, string][] = [
  ['T-S1', 'Treasury home, shortfall'], ['T-R3', 'Treasury home, healthy'],
  ['T-C1', 'Cash position, healthy'], ['T-C2', 'One shortfall'], ['T-C3', 'Many shortfalls'], ['T-C4', 'Out of date'], ['T-C5', 'Frozen account'], ['T-C6', 'Loading'], ['T-C7', 'What a balance word means'],
  ['T-S2', 'Three ways to cover it'], ['T-S3', 'Plan a sweep'], ['T-S4', 'Review the sweep'], ['T-S5', 'Password and OTP'], ['T-S6', 'Waiting for Mr. Sharma'], ['T-S7', 'Mr. Sharma’s view'], ['T-S8', 'Approved, money moved'], ['T-S9', 'Sweeps and pooling'],
]
export const ADMIN_SCREENS: [string, string][] = [
  ['K-R4', 'Home, Kiran'], ['K-R5', 'Home, Mr. Sharma'],
  ['K-A1', 'Users'], ['K-A2', 'Loading'], ['K-A3', 'No match'],
  ['K-B1', 'Add a user: person'], ['K-B2', 'Role and access'], ['K-B3', 'Limits'], ['K-B4', 'Groups and signing'], ['K-B5', 'Review'], ['K-B6', 'User ID taken'], ['K-B7', 'Mobile already used'], ['K-B8', 'Admin and maker clash'], ['K-B9', 'Password and OTP'], ['K-B10', 'Sent for approval'],
  ['K-C1', 'Pending changes, Mr. Sharma'], ['K-C2', 'New user, before and after'], ['K-C3', 'Approve with OTP'], ['K-C4', 'Reject'], ['K-C5', 'Your own change'], ['K-C6', 'Expired'], ['K-C7', 'Turning a protection off'], ['K-C8', 'Approved'],
  ['K-D1', 'Approval rules'], ['K-D2', 'Rule 4, edit'], ['K-D3', 'Bands overlap'], ['K-D4', 'Not enough directors'], ['K-D5', 'Below the board resolution'], ['K-D7', 'Send the rule'],
  ['K-D6', 'Rule sent'], ['K-E1', 'Groups'], ['K-E2', 'Directors'], ['K-E3', 'Where a group is used'], ['K-E4', 'Last member'], ['K-E5', 'Remove a member'],
  ['K-F1', 'User locked'], ['K-F2', 'Lock now'], ['K-F3', 'Unlock requested'], ['K-F4', 'Disable'], ['K-F5', 'Transaction password locked'], ['K-F6', 'Disabled director'],
  ['K-F7', 'Ask to unlock'], ['K-F8', 'Reset transaction password'], ['K-F9', 'Enable again'], ['K-G1', 'Roles'], ['K-G2', 'Auditor role'], ['K-G3', 'Admin and payments clash'],
  ['K-G8', 'Send the role'], ['K-G4', 'Account access'], ['K-G9', 'Send access changes'], ['K-G5', 'Security settings'], ['K-G6', 'Turn off password and OTP'], ['K-G7', 'Setting waiting'],
  ['K-H1', 'Who can: by function'], ['K-H2', 'Who can: by person'], ['K-H3', 'Export for auditors'], ['K-H4', 'Nobody can'], ['K-L1', 'Audit log, November'], ['K-L2', 'Audit record'],
  ['K-L3', 'Loading'], ['K-L4', 'No events'], ['K-L5', 'Export events'], ['K-L6', 'Downloads'], ['K-A4', 'Anil, read-only'], ['K-A5', 'Home, Anil'],
]
export const APPROVER_SCREENS: [string, string][] = [
  ['A-Q1', 'Home, Arjun'], ['A-Q2', 'Queue of 15'], ['A-Q3', 'Row preview'], ['A-Q4', 'Flagged only'], ['A-Q5', 'No results'], ['A-Q6', '6 selected'], ['A-Q7', 'Loading'], ['A-Q8', 'All caught up'], ['A-Q9', 'Can’t load'], ['A-Q10', 'Queue, Mr. Sharma'], ['A-Q11', 'View only, Priya'],
  ['A-D1', 'Payment detail'], ['A-D2', 'Salary file detail'], ['A-D3', 'Salary amounts hidden'],
  ['A-F1', 'Flagged payment'], ['A-F2', 'Why it was flagged'], ['A-F3', 'Dismiss the hint'], ['A-F4', 'Reject'], ['A-F5', 'Reported to the bank'], ['A-F6', 'Possible duplicate'], ['A-F8', 'AI check unavailable'], ['A-F9', 'Mr. Sharma sees Arjun’s review'],
  ['A-J1', 'Home, Mr. Sharma'], ['A-J2', '₹40 lakh RTGS'], ['A-J3', 'Signed, sent to the bank'], ['A-J4', 'Credited, UTR shown'],
  ['A-S1', 'Soft token'], ['A-S4', 'Next approvers asked'], ['A-S5', 'DSC, waiting for token'], ['A-S6', 'DSC, signing'], ['A-S8', 'DSC, token not found'], ['A-S8b', 'DSC, certificate expired'], ['A-S8c', 'DSC, not registered'],
  ['A-R1', 'Reject a payment'], ['A-R3', 'Send back'], ['A-R7', 'Withdrawn by Meena'],
  ['A-B1', 'Select all, flagged left out'], ['A-B2', 'Sign 12'], ['A-B3', 'Mr. Sharma, 2 batches'], ['A-B4', '11 approved, 1 not sent'],
  ['A-E1', 'Approved by Neha'], ['A-E2', 'Expired'], ['A-E3', 'Your own payment'], ['A-E4', 'No eligible approver'], ['A-E5', 'Payee blocked'], ['A-E6', 'Approvals reset'], ['A-K6', 'Approve a beneficiary'],
]
const FILE = 'BLK-2026-1231-04', SILK = 'PAY-2026-12-31-00031', KAVERI = 'PAY-2026-12-31-00027', PATEL = 'PAY-2026-12-31-00038', GANESH = 'PAY-2026-12-31-00042', GUPTA = 'PAY-2026-12-31-00019'

export function openWorkScreen(id: string): string {
  const as = (userId: string) => startSession(bank.users.find((u) => u.userId === userId)!)
  const pay = (patch: Partial<PayDraft>) => W.startPayment({ step: 2, payeeId: 'patel', amount: '462500', method: 'RTGS', invoice: 'INV-2412-091', ...patch })
  const later = (open: string) => W.setWork({ open })
  const at = (h: number, m = 0) => Date.parse(`${TODAY}T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00+05:30`) - CLOCK_SHIFT
  const [area, code] = id.split('-')

  if (area === 'M') {
    as('MEENA.P')
    const challan = (step: 1 | 2 | 3, ref = '24122600018745') => W.setWork({ tax: { ...W.emptyTax(), step, ref, fetchedAt: at(14, 30) } })
    const payee = (step: 1 | 2, account: string) => W.setWork({ newPayee: { ...W.emptyPayee(), step, name: 'Navsari Weaving Mills', about: 'Weaving', account, again: account, ifsc: 'BARB0NAVSAR' } })
    const upload = (phase: 'uploading' | 'checking' | 'error' | 'duplicate', done: number, total: number) => W.setWork({ upload: { name: 'Salary_Dec_2026.csv', size: 412 * 1024, phase, done, total, rows: phase === 'error' ? [] : sampleRows(), valueDate: '2027-01-01', account: 'main', ...(phase === 'duplicate' ? { twin: { id: FILE, itemId: 'BLK-2026-1230-07' } } : {}), ...(phase === 'error' ? { name: 'salary_dec.pdf', error: { short: 'Upload a CSV or XLSX file.', text: 'It isn’t a CSV or XLSX file. Export it from Excel as CSV, or use the salary template.' } } : {}) } })
    switch (code) {
      case 'N1': later('notifications'); return '/home'
      case 'A1': return '/files/new'
      case 'A2': upload('uploading', 64, 100); return '/files/new'
      case 'A3': upload('checking', 540, 812); return '/files/new'
      case 'A4': upload('error', 0, 0); return '/files/new'
      case 'A5': upload('duplicate', 0, 812); return '/files/new'
      case 'B1': return `/files/${FILE}/fix`
      case 'B2': later('fix-112'); return `/files/${FILE}/fix`
      case 'B3': return `/files/${FILE}/later`
      case 'B4': return '/files'
      case 'C1': W.patchFile(FILE, { valueDate: '2027-01-04' }); return `/files/${FILE}/review`
      case 'C2': W.setWork({ accounts: W.getWork().accounts.map((a) => (a.id === 'main' ? { ...a, balance: 12_000_000 } : a)) }); return `/files/${FILE}/review`
      case 'C3': return `/files/${FILE}/review`
      case 'C4': later('submit'); return `/files/${FILE}/review`
      case 'D1': W.submitFile(FILE, true); return `/files/${FILE}/submitted`
      case 'D2': case 'D3':
        W.submitFile(FILE, true)
        W.patchItem(FILE, { status: 'sending', step: 1, approvals: [{ who: 'arjun', step: 0, at: at(15, 10), by: 'token' }, { who: 'rakesh', step: 1, at: at(16, 20), by: 'dsc' }, { who: 'sunita', step: 1, at: at(16, 32), by: 'dsc' }] })
        W.settle(FILE); return code === 'D2' ? `/files/${FILE}` : `/files/${FILE}/resend`
      case 'E1': W.startPayment(); return '/payments/new'
      case 'E2': pay({ invoice: 'INV-2412-088' }); return '/payments/new'
      case 'E3': W.startPayment(); W.setWork({ payees: [] }); return '/payments/new'
      case 'E4': pay({ payeeId: W.getWork().payees.find((p) => p.status === 'cooling')?.id, amount: '80000', method: 'NEFT' }); return '/payments/new'
      case 'E5': pay({ account: 'vapi' }); return '/payments/new'
      case 'E6': W.setWork({ sentToday: W.getWork().dailyLimit - 200_000 }); pay({}); return '/payments/new'
      case 'E7': W.setWork({ dailyLimit: 1_000_000_000, lei: null }); pay({ payeeId: 'gupta', amount: '500000000' }); return '/payments/new'
      case 'F1': pay({ step: 3 }); return '/payments/new'
      case 'F2': pay({ step: 3, invoice: 'INV-2412-088' }); return '/payments/new'
      case 'F3': pay({ step: 3 }); W.submitPayment(462500); return '/payments/new'
      case 'P2': pay({ step: 3, payeeId: 'ganesh', amount: '320000' }); return '/payments/new'
      case 'P3': pay({ step: 3, payeeId: 'gupta', amount: '4000000', account: 'capex', invoice: 'GM-INV-1130' }); return '/payments/new'
      case 'G1': pay({ step: 3 }); later('submit'); return '/payments/new'
      case 'H1': return '/payments'
      case 'H2': W.setWork({ view: 'empty' }); return '/payments'
      case 'H3': W.setWork({ view: 'loading' }); return '/payments'
      case 'H4': return '/payments?q=Zenith'
      case 'H5': W.setWork({ view: 'error' }); return '/payments'
      case 'H6': return '/payments?tab=scheduled'
      case 'H7': return '/payments?tab=templates'
      case 'H8': return `/payments/${PATEL}`
      case 'H9': return '/payments/PAY-2026-12-28-00311'
      case 'H10': case 'R4': return '/payments/PAY-2026-12-29-00389'
      case 'H11': return '/payments/PAY-2026-12-27-00290'
      case 'I1': return `/payments/${PATEL}?tab=history`
      case 'I2': return '/beneficiaries/silk?tab=history'
      case 'J1': W.setWork({ tax: W.emptyTax() }); return '/tax/pay'
      case 'J2': challan(2); return '/tax/pay'
      case 'J3': W.setWork({ tax: { ...W.emptyTax(), ref: W.EXPIRED_CPIN } }); W.lookUpChallan('GST', W.EXPIRED_CPIN); return '/tax/pay'
      case 'J4': challan(3); return '/tax/pay'
      case 'J5': challan(3); later('submit'); return '/tax/pay'
      case 'J6': return `/tax/${W.getWork().items.find((i) => i.kind === 'tax' && i.status === 'paid')!.id}`
      case 'J7': return '/tax'
      case 'K1': return '/beneficiaries'
      case 'K2': W.setWork({ newPayee: W.emptyPayee() }); return '/beneficiaries/new'
      case 'K3': W.setWork({ newPayee: { ...W.emptyPayee(), name: 'Navsari Weaving Mills', about: 'Weaving', account: '39840200016652', again: '39840200016652', branch: 'Navsari' } }); return '/beneficiaries/new'
      case 'K4': payee(2, '39840200016652'); return '/beneficiaries/new'
      case 'K5': payee(2, '39840200016659'); return '/beneficiaries/new'
      case 'R5': as('ARJUN.M'); W.sendBack(GANESH, 'Wrong amount', 'Invoice INV-SGT-1184 says ₹3,02,000.'); as('MEENA.P'); return `/payments/${GANESH}`
      case 'R6': later('withdraw'); return `/payments/${GANESH}`
      default: return '/home'
    }
  }

  if (area === 'T') {
    as('PRIYA.N')
    const scene = ({ R3: 'healthy', C1: 'healthy', C7: 'healthy', C3: 'many', C4: 'stale', C5: 'frozen' } as Record<string, Scene>)[code] ?? 'short'
    W.setWork({ cash: seedCash(scene, scene === 'stale' ? at(10, 42) : Date.now()) })
    const sent = () => W.submitSweep('surat', 'ho', 15_240_000, 'Cover tomorrow’s payments')
    switch (code) {
      case 'C1': case 'C2': case 'C3': case 'C4': case 'C5': return '/cash'
      case 'C6': W.setWork({ view: 'loading' }); return '/cash'
      case 'C7': later('help-Available'); return '/cash'
      case 'S2': return '/cash/shortfall/ho'
      case 'S3': return '/sweeps/new?from=surat&to=ho'
      case 'S4': later('sweep-review'); return '/sweeps/new?from=surat&to=ho'
      case 'S5': later('submit'); return '/sweeps/new?from=surat&to=ho'
      case 'S6': return `/sweeps/${sent()}`
      case 'S7': case 'S8': case 'S9': { const id = sent(); as('RAKESH.S'); if (code === 'S7') return `/approvals/${id}`; W.approve([id], 'token'); as('PRIYA.N'); return code === 'S8' ? `/sweeps/${id}` : '/sweeps' }
      default: return '/home'
    }
  }

  if (area === 'K') {
    as('KIRAN.D')
    const draft = (step: number, patch: Partial<NewUser> = {}) => { A.setAdmin({ draft: { ...A.sampleUser(), ...patch, step } }); return '/admin/users/new' }
    const drop = (id: string) => A.setAdmin({ changes: A.admin().changes.filter((c) => c.id !== id) })
    const enable = (id: string) => { drop('ADM-2612-0045'); A.setAdmin({ users: A.admin().users.map((u) => (u.id === id ? { ...u, status: 'active' as const, since: undefined, why: undefined } : u)) }) }
    const added = () => A.submitUser(A.sampleUser(), at(11, 5))
    switch (code) {
      case 'R5': added(); as('RAKESH.S'); return '/home'
      case 'A1': return '/admin/users'
      case 'A2': W.setWork({ view: 'loading' }); return '/admin/users'
      case 'A3': return '/admin/users?q=Neha'
      case 'B1': return draft(1)
      case 'B2': return draft(2)
      case 'B3': return draft(3)
      case 'B4': return draft(4)
      case 'B5': return draft(5)
      case 'B6': return draft(1, { userId: 'MEENA.P' })
      case 'B7': return draft(1, { mobile: '98250 15563' })
      case 'B8': return draft(2, { alsoAdmin: true })
      case 'B9': later('submit'); return draft(5)
      case 'B10': later('sent'); return draft(5)
      case 'C1': added(); as('RAKESH.S'); return '/admin/changes'
      case 'C2': case 'C3': case 'C4': case 'C8': { const id = added(); as('RAKESH.S'); if (code === 'C8') A.decide(id, true); else if (code !== 'C2') later(code === 'C3' ? 'approve' : 'reject'); return `/admin/changes/${id}` }
      case 'C5': return `/admin/changes/${added()}`
      case 'C6': A.setAdmin({ changes: A.admin().changes.map((c) => (c.id === 'ADM-2612-0039' ? { ...c, expires: at(14, 30) } : c)) }); return '/admin/changes/ADM-2612-0039'
      case 'C7': as('RAKESH.S'); return '/admin/changes/ADM-2612-0043'
      case 'D1': return '/admin/rules'
      case 'D2': return '/admin/rules/4'
      case 'D3': later('rule:20,00,000.01'); return '/admin/rules/4'
      case 'D4': later('rule:|3'); return '/admin/rules/4'
      case 'D5': later('rule:|1'); return '/admin/rules/4'
      case 'D6': case 'D7': enable('VIKRAM.S'); later('rule:|3|ask'); return '/admin/rules/4'
      case 'E1': return '/admin/groups'
      case 'E2': return '/admin/groups/directors'
      case 'E3': later('used'); return '/admin/groups/directors'
      case 'E4': later('remove:PRIYA.N'); return '/admin/groups/treasury'
      case 'E5': later('remove:VIKRAM.S'); return '/admin/groups/directors'
      case 'F1': case 'F7': drop('ADM-2612-0045'); if (code === 'F7') later('unlock'); return '/admin/users/VIKRAM.S'
      case 'F2': later('lock'); return '/admin/users/DEEPAK.I'
      case 'F3': return '/admin/users/VIKRAM.S'
      case 'F4': later('disable'); return '/admin/users/DEEPAK.I'
      case 'F5': case 'F8': W.setWork({ submitLocks: { ...W.getWork().submitLocks, 'MEENA.P': Date.now() + 1_500_000 } }); if (code === 'F8') later('txn'); return '/admin/users/MEENA.P'
      case 'F6': case 'F9': drop('ADM-2612-0045'); { const id = X.proposeDisable(A.userOf('VIKRAM.S')!); as('RAKESH.S'); A.decide(id, true); as('KIRAN.D') } if (code === 'F9') later('enable'); return '/admin/users/VIKRAM.S'
      case 'G1': return '/admin/roles'
      case 'G2': return '/admin/roles/auditor'
      case 'G3': later('clash'); return '/admin/roles/new?from=admin'
      case 'G8': later('role-send'); return '/admin/roles/auditor'
      case 'G4': later('access'); return '/admin/access'
      case 'G9': later('access-send'); return '/admin/access'
      case 'G5': case 'G6': drop('ADM-2612-0043'); if (code === 'G6') later('step-off'); return '/admin/security'
      case 'G7': return '/admin/security'
      case 'H1': return '/admin/who-can'
      case 'H2': return '/admin/who-can?by=person&u=ARJUN.M'
      case 'H3': later('export'); return '/admin/who-can'
      case 'H4': return '/admin/who-can?f=start-eefc'
      case 'L1': case 'L5': if (code === 'L5') later('export'); return '/audit?month=2026-11&action=approve&amount=2500000'
      case 'L2': return '/audit/AUD-2811261612-77812'
      case 'L3': W.setWork({ view: 'loading' }); return '/audit'
      case 'L4': return '/audit?q=Zenith&month=2026-11'
      case 'L6': return '/audit?tab=downloads'
      case 'A4': as('ANIL.K'); return '/admin/users'
      case 'A5': as('ANIL.K'); return '/home'
      default: return '/home'
    }
  }

  const director = ['Q10', 'F9', 'J1', 'J2', 'J3', 'J4', 'S5', 'S6', 'S8', 'S8b', 'S8c', 'B3'].includes(code)
  as(code === 'Q11' ? 'PRIYA.N' : code === 'D3' ? 'VIKRAM.S' : director ? 'RAKESH.S' : 'ARJUN.M')
  const see = (item: string, open?: string) => { if (open) later(open); return `/approvals/${item}` }
  switch (code) {
    case 'Q2': case 'Q10': case 'Q11': return '/approvals'
    case 'Q3': later('preview'); return '/approvals'
    case 'Q4': return '/approvals?flag=1'
    case 'Q5': return '/approvals?q=Zenith'
    case 'Q6': later('select'); return '/approvals'
    case 'Q7': W.setWork({ view: 'loading' }); return '/approvals'
    case 'Q8': W.setWork({ items: W.getWork().items.filter((i) => i.status !== 'waiting') }); return '/approvals'
    case 'Q9': W.setWork({ view: 'error' }); return '/approvals'
    case 'D1': return see(GANESH)
    case 'D2': case 'D3': return see('BLK-2026-1230-07')
    case 'F1': return see(SILK)
    case 'F2': return see(SILK, 'why')
    case 'F3': return see(SILK, 'dismiss')
    case 'F4': return see(SILK, 'reject')
    case 'F5': W.reportToBank(SILK); return see(SILK)
    case 'F6': return see(PATEL)
    case 'F8': W.setWork({ aiOff: true }); return see(SILK)
    case 'F9': as('ARJUN.M'); W.dismissHint(KAVERI, 'I confirmed with the payee by phone'); W.approve([KAVERI], 'token'); as('RAKESH.S'); return see(KAVERI)
    case 'J2': return see(GUPTA)
    case 'J3': case 'J4': W.approve([GUPTA], 'dsc'); if (code === 'J4') W.settle(GUPTA); return see(GUPTA)
    case 'S1': return see(GANESH, 'sign')
    case 'S4': W.approve([KAVERI], 'token'); return see(KAVERI)
    case 'S5': return see(GUPTA, 'dsc-wait')
    case 'S6': return see(GUPTA, 'dsc-signing')
    case 'S8': return see(GUPTA, 'dsc-missing')
    case 'S8b': return see(GUPTA, 'dsc-expired')
    case 'S8c': return see(GUPTA, 'dsc-unregistered')
    case 'R1': return see(GANESH, 'reject')
    case 'R3': return see(GANESH, 'back')
    case 'R7': as('MEENA.P'); W.withdraw(GANESH); as('ARJUN.M'); return see(GANESH)
    case 'B1': later('select-all'); return '/approvals'
    case 'B2': case 'B3': case 'B4': later('sign-all'); return '/approvals'
    case 'E1': W.patchItem(GANESH, { status: 'scheduled', approvals: [{ who: 'neha', step: 0, at: at(14, 58), by: 'token' }] }, { kind: 'approved', title: 'Approved by Neha Joshi', who: 'neha' }); return see(GANESH)
    case 'E2': W.patchItem(GANESH, { status: 'expired', valueDate: '2026-12-30' }); return see(GANESH)
    case 'E3': W.patchItem(GANESH, { maker: 'arjun' }); return see(GANESH)
    case 'E4': as('MEENA.P'); W.patchItem(GANESH, { awayUntil: '2 Jan' }); return `/payments/${GANESH}`
    case 'E5': W.patchItem(GANESH, { blocked: true }); return see(GANESH)
    case 'E6': W.patchItem(GANESH, { reset: { from: 302_000, to: 320_000, at: at(11, 5) } }); return see(GANESH)
    case 'K6': return see('BEN-2026-1231-01')
    default: return '/home'
  }
}
/** A real salary file to try the upload with. */
export const sampleFile = () => new File([toCsv(sampleRows())], 'Salary_Dec_2026.csv', { type: 'text/csv' })
