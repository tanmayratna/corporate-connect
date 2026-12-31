import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { CaretDownIcon, CaretUpIcon, PaperPlaneTiltIcon, SparkleIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert } from '../components/ui'
import type { Tone } from '../components/ui'
import { AuditCard, Cell, DataTable, LinkButton, Modal, PageHead, Pager, ReasonForm, Rows, SearchBox, Timeline, TwoLine, usePages } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { Missing } from '../maker/Payments'
import { formatShortDate, formatTime } from '../auth/format'
import { daysFrom, dueText, fullDay, shortDay, TODAY, valueDay } from '../work/dates'
import { inr, inWords } from '../work/money'
import { first, NEW_PAYEE_LIMIT, PEOPLE } from '../work/matrix'
import { bankOf } from '../work/banks'
import { rowAmount } from '../work/salary'
import { accountText, checked, debit, dismissHint, findItem, findPayee, itemRule, needsDsc, payeeBank, reportToBank, sendBack, sentRows, statusOf, toast, useMe, useWork, waitsFor, withdraw } from '../work/store'
import type { Item, WorkEvent } from '../work/types'
import { cashAccount, cashText, moveName } from '../treasury/cash'
import { outcomeText, reaches, SignFlow } from './SignFlow'
import { RejectModal } from './Queue'

type PayRow = { row: number; name: string; note: string; method: string; amount: number; check?: string }
const SAMPLE: PayRow[] = [
  { row: 37, name: 'Farida Shaikh', note: 'Finishing · HDFC ···· 8812', method: 'IMPS', amount: 96000, check: '3 times last salary' }, { row: 212, name: 'Mahesh Rathod', note: 'Weaving · SBI ···· 3391', method: 'NEFT', amount: 22500, check: 'Same account as row 640' }, { row: 405, name: 'Kavita Joshi', note: 'Accounts · ICICI ···· 1185', method: 'NEFT', amount: 105000, check: '3 times last salary' }, { row: 640, name: 'Dinesh Rathod', note: 'Packing · SBI ···· 3391', method: 'NEFT', amount: 21000, check: 'Same account as row 212' }, { row: 781, name: 'Anil Vasava', note: 'Stores · PNB ···· 6024', method: 'NEFT', amount: 78000, check: '3 times last salary' },
  { row: 1, name: 'Ramesh Chauhan', note: 'Weaving · SBI ···· 4410', method: 'NEFT', amount: 28500 }, { row: 2, name: 'Sunil Patil', note: 'Dyeing · BoB ···· 2207', method: 'NEFT', amount: 24000 }, { row: 3, name: 'Geeta Parmar', note: 'Stitching · Union ···· 7740', method: 'NEFT', amount: 19500 },
]
function SalaryRows({ item }: { item: Item }) {
  const { files } = useWork(), { me } = useMe(), [q, setQ] = useState(''), f = files.find((x) => x.id === item.id)
  const c = f && checked(f), hidden = me === 'vikram'
  const all: PayRow[] = f?.rows.length ? sentRows(f).map((r) => ({ row: r.row, name: r.name, note: `${r.id} · ${bankOf(r.ifsc)[0]} ···· ${r.account.slice(-4)}`, method: 'NEFT', amount: rowAmount(r), check: c!.warnings.get(r.row) })).sort((a, b) => Number(!!b.check) - Number(!!a.check) || a.row - b.row) : SAMPLE
  const list = all.filter((r) => `${r.name} ${r.row}`.toLowerCase().includes(q.trim().toLowerCase())), { rows, pager } = usePages(list, 8), warned = all.filter((r) => r.check).length
  return (
    <section className="card">
      <div className="toolbar"><div><h2>Rows in this file</h2><p>{warned ? `${warned} rows have warnings and are shown first. ` : ''}You can search rows, but not edit them.</p></div><SearchBox label="Search employee or row" value={q} onChange={(v) => { setQ(v); pager.onPage(1) }} /></div>
      {hidden && <InlineAlert tone="info" title="Hidden: salary details">You see the file total, not each person’s pay. Your admin, Kiran, can give you View salary files.</InlineAlert>}
      {rows.length ? <DataTable label="Salary rows" columns={[{ name: 'Row', width: '64px' }, { name: 'Employee', width: '34%' }, { name: 'Method' }, { name: 'Amount', right: true }, { name: 'Check' }]}><tbody>{rows.map((r) => <tr key={r.row}><Cell label="Row">{r.row}</Cell><Cell label="Employee"><TwoLine title={r.name} sub={r.note} /></Cell><Cell label="Method">{r.method}</Cell><Cell label="Amount" right>{hidden ? <><span aria-hidden="true">•••••</span><span className="sr-only">Hidden</span></> : inr(r.amount)}</Cell><Cell label="Check"><Badge tone={r.check ? 'warning' : 'success'} dot>{r.check ?? 'Ready'}</Badge></Cell></tr>)}</tbody></DataTable> : <p className="body-sm">No rows match.</p>}
      {f?.rows.length ? <Pager {...pager} /> : <p className="body-sm">Showing 8 sample rows of {item.file!.rows}.</p>}
    </section>
  )
}

const DISMISS = ['I confirmed with the payee by phone', 'Expected change (we were told in writing)', 'Amount is correct (one-off order)', 'Other reason']
function HintCard({ item, active }: { item: Item; active: boolean }) {
  const { open } = useWork(), h = item.hint!
  const [show, setShow] = useState(open === 'why' || open === 'dismiss'), [ask, setAsk] = useState(open === 'dismiss'), [report, setReport] = useState(false), [reason, setReason] = useState(''), [note, setNote] = useState(''), [error, setError] = useState<string>()
  if (h.reported) return <InlineAlert tone="warning" title="Held: reported to Lumen Bank">Lumen Bank’s fraud team will call Sharma Textiles. This payment stays on hold until you approve or reject it. Report {h.reported.ref}.</InlineAlert>
  if (h.dismissed) return <InlineAlert tone="info" title={`${first(h.dismissed.by)} reviewed the AI hint`}>“{h.dismissed.reason}” {PEOPLE[h.dismissed.by].name}, {formatTime(h.dismissed.at)}. The hint said: “{h.reasons[0]}”</InlineAlert>
  const go = () => {
    if (!reason) { setError('Choose a reason.'); return }
    if (reason === 'Other reason' && !note.trim()) { setError('Add a short note.'); return }
    dismissHint(item.id, reason === 'Other reason' ? note.trim() : note.trim() ? `${reason}. ${note.trim()}` : reason); setAsk(false); toast('Hint dismissed. Your reason is in the history.')
  }
  return (
    <section className="hint" aria-label="AI risk check">
      <h2><SparkleIcon size={18} />AI risk check <Badge tone="warning">Review carefully</Badge></h2><p>{h.lead}</p>
      {show && <div id="why"><ul>{h.reasons.map((r) => <li key={r}><WarningCircleIcon size={16} />{r}</li>)}</ul><p className="body-sm">{h.basis} The AI only suggests. You decide, and your choice is saved in the history.</p>{active && <div className="row-actions"><Button size="md" hierarchy="secondary" onClick={() => setAsk(true)}>Dismiss with reason</Button>{item.kind === 'payment' && <Button size="md" hierarchy="link" onClick={() => setReport(true)}>Report to bank</Button>}</div>}</div>}
      <button type="button" className="btn btn--link btn--sm" aria-expanded={show} aria-controls="why" onClick={() => setShow(!show)}>{show ? 'Hide details' : 'Why was this flagged?'}{show ? <CaretUpIcon size={14} /> : <CaretDownIcon size={14} />}</button>
      {ask && <Modal title="Dismiss the AI hint?" sub="Say why this is safe. Rakesh Sharma and the audit trail will see your reason." onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Cancel</Button><Button size="md" onClick={go}>Dismiss hint</Button></>}><ReasonForm reasons={DISMISS} reason={reason} onReason={(r) => { setReason(r); setError(undefined) }} note={note} onNote={setNote} max={200} error={error} /></Modal>}
      {report && <Modal title="Report this payment to Lumen Bank?" sub={`The bank’s fraud team will call Sharma Textiles about ${item.name}. The payment stays on hold until you approve or reject it.`} onClose={() => setReport(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setReport(false)}>Cancel</Button><Button size="md" onClick={() => { reportToBank(item.id); setReport(false); toast('Reported. The bank will call you.') }}>Report to bank</Button></>} />}
    </section>
  )
}

const SEND_BACK = ['Wrong amount', 'Wrong debit account', 'Wrong payment method or date', 'Missing invoice or reference', 'Other reason']
function SendBackModal({ item, onClose, onDone }: { item: Item; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState(''), [note, setNote] = useState(''), [error, setError] = useState<string>(), who = first(item.maker)
  const go = () => {
    if (!reason) { setError('Choose a reason before you send it back.'); return }
    if (reason === 'Other reason' && !note.trim()) { setError(`Add a short note, so ${who} knows what to change.`); return }
    sendBack(item.id, reason, note.trim()); toast(`Sent back to ${who}.`); onDone()
  }
  return <Modal title={`Send back to ${who}?`} sub={`${who} can edit and resubmit. Every approval starts again.`} onClose={onClose} footer={<><Button size="md" hierarchy="secondary" onClick={onClose}>Cancel</Button><Button size="md" onClick={go}>Send back</Button></>}><ReasonForm reasons={SEND_BACK} reason={reason} onReason={(r) => { setReason(r); setError(undefined) }} note={note} onNote={setNote} error={error} /></Modal>
}

const ago = (day: string) => { const m = Math.round(-daysFrom(day) / 30.44); return m < 1 ? (day === TODAY ? 'today' : 'this month') : m < 24 ? `${m} ${m === 1 ? 'month' : 'months'} ago` : `${Math.round(m / 12)} years ago` }

export function ApprovalDetail() {
  const { id } = useParams(), [params, setParams] = useSearchParams(), { open, aiOff, items, cash } = useWork(), { me, access } = useMe(), go = useNavigate()
  const i = findItem(id)
  const [sign, setSign] = useState(open === 'sign' || !!open?.startsWith('dsc-')), [no, setNo] = useState(open === 'reject'), [back, setBack] = useState(open === 'back'), [undo, setUndo] = useState(open === 'withdraw')
  if (!i) return <Missing what="item" to="/approvals" />
  const payee = findPayee(i.payeeId), active = access === 'approver' && waitsFor(i, me), own = i.maker === me, s = statusOf(i), mine = i.approvals.find((a) => a.who === me), rule = itemRule(i), maker = first(i.maker), d = i.decision
  const isPay = i.kind === 'payment' || i.kind === 'tax', from = i.amount ? debit(i) : null, short = !!from && active && from.balance < i.amount, held = !!i.hint?.reported
  const status = i.status === 'waiting' || i.status === 'scheduled' ? '' : ` · ${s.text.toLowerCase()}`, dsc = needsDsc(i)
  const to = i.sweep && cashAccount(cash, i.sweep.to), move = i.sweep && moveName(cashAccount(cash, i.sweep.from), i.sweep.to), mover = own && !!i.sweep
  const title = move ?? (i.kind === 'salary' ? 'Salary file · December 2026' : i.kind === 'payee' || i.kind === 'admin' ? (payee?.was ? `${payee.name} · account change` : (payee?.name ?? i.name)) : i.kind === 'tax' ? i.name : `Payment to ${payee?.name ?? i.name}`)
  const made = `${own ? 'you' : PEOPLE[i.maker].name} ${formatShortDate(i.createdAt) === shortDay(TODAY) ? 'today' : formatShortDate(i.createdAt)}, ${formatTime(i.createdAt)}`
  const history: WorkEvent[] = [...i.events].reverse()
  if (i.status === 'waiting') history.push({ kind: 'waiting', at: 0, title: active ? 'Waiting for you' : `Waiting for ${s.text.replace(/^(Waiting for|With) /, '')}`, note: `Since ${formatTime(i.askedAt ?? i.submittedAt)}` })
  const twin = i.duplicate && items.find((x) => x.id === i.duplicate!.ref)

  let banner: ReactNode = null
  if (mover && i.status !== 'rejected') banner = i.status === 'waiting' ? <InlineAlert tone="info" title="Waiting for Mr. Sharma">Nothing moves until it’s approved. You can withdraw it until then.</InlineAlert> : i.status === 'withdrawn' ? <InlineAlert tone="info" title="You withdrew this">No money moved.</InlineAlert> : <InlineAlert tone="success" title={`${inr(i.amount)} is in ${to!.name}`}>Mr. Sharma approved it at {formatTime(i.settledAt!)}, and it moved right away.</InlineAlert>
  else if (i.sweep && i.status === 'paid' && !mine) banner = <InlineAlert tone="success" title={`${inr(i.amount)} moved into ${to!.name}`}>At {formatTime(i.settledAt!)}.</InlineAlert>
  else if (i.status === 'withdrawn') banner = <InlineAlert tone="info" title="Withdrawn">{maker} withdrew this at {formatTime(i.settledAt ?? i.submittedAt)}. There’s nothing for you to approve.</InlineAlert>
  else if (i.status === 'expired') banner = <InlineAlert tone="warning" title="Expired">Its value date was {shortDay(i.valueDate!)}, and it wasn’t approved in time.</InlineAlert>
  else if (i.status === 'rejected' || i.status === 'sentback') banner = <InlineAlert tone={i.status === 'rejected' ? 'danger' : 'warning'} title={`${d?.by === me ? 'You' : first(d!.by)} ${i.status === 'rejected' ? 'rejected this' : `sent this back to ${maker}`}: ${d!.reason}`}>{d!.note ? `“${d!.note}”` : `${formatShortDate(d!.at)}, ${formatTime(d!.at)}`}</InlineAlert>
  else if (own) banner = <InlineAlert tone="info" title="Your own payment">You created this payment, so Neha Joshi approves it. The person who makes a payment can’t approve it.</InlineAlert>
  else if (i.blocked) banner = <InlineAlert tone="danger" title="Paused by the bank">Lumen Bank has paused payments to this payee’s account while it checks a fraud report. You can reject it or leave it here.</InlineAlert>
  else if (i.notSent) banner = <InlineAlert tone="danger" title="Not sent">{i.notSent} Ask Priya to move funds, then approve it again.</InlineAlert>
  else if (i.reset && active) banner = <InlineAlert tone="warning" title="Changed since you approved it">{maker} changed the amount from {inr(i.reset.from)} to {inr(i.reset.to)} at {formatTime(i.reset.at)}, so your earlier approval was cleared. Please review it again.</InlineAlert>
  else if (i.status === 'paid' && i.amount) banner = <InlineAlert tone="success" title={i.kind === 'salary' ? `The bank ran this file at ${formatTime(i.settledAt!)}` : `Credited to ${payee?.name ?? i.name} at ${formatTime(i.settledAt!)}`}>UTR {i.utr}. {maker} has been told.</InlineAlert>
  else if (mine) banner = <InlineAlert tone="success" title={`You ${mine.by === 'dsc' ? 'signed this with your DSC' : 'approved this with your soft token'} at ${formatTime(mine.at)}`}>{i.sweep ? `The money is in ${to!.name}, and ${maker} has been told.` : i.kind === 'admin' ? 'The change is live.' : i.status === 'waiting' ? 'It’s with the next approver now.' : i.status === 'sending' ? 'The bank is sending it now. The UTR will appear here.' : i.status === 'scheduled' ? `It goes out on ${shortDay(i.valueDate!)}.` : 'Nothing more is needed from you.'}</InlineAlert>
  else if (i.approvals.some((a) => a.step === 0) && !active && access === 'approver') { const a = i.approvals.at(-1)!; banner = <InlineAlert tone="success" title={`${PEOPLE[a.who].name} approved this at ${formatTime(a.at)}`}>Nothing more is needed from you.</InlineAlert> }
  else if (access === 'approver' && i.status === 'waiting' && !active) banner = <InlineAlert tone="info" title={`With ${first(rule.steps[i.step].who[0])} now`}>{rule.steps.length > 1 ? 'It comes to you after Arjun approves.' : 'Nothing is needed from you.'}</InlineAlert>
  else if (access !== 'approver' && i.status === 'waiting') banner = <InlineAlert tone="info" title="You can view this item">Your role can’t approve or reject.</InlineAlert>

  const due: [Tone, string] | null = i.valueDate ? (i.status === 'waiting' ? [daysFrom(i.valueDate) <= 1 ? 'warning' : 'neutral', dueText(i.valueDate)] : [s.tone, s.text]) : null
  const amountHead = i.amount > 0 && <div className="total total--row"><div><small>{active ? (i.kind === 'salary' ? `You’re approving salaries for ${i.file!.rows} employees` : i.sweep ? `You’re approving a ${i.sweep.how === 'draw' ? 'cash credit draw' : i.sweep.how} into ${to!.name}` : `You’re approving a payment to ${payee?.name ?? i.name}`) : `${i.kind === 'salary' ? 'Salary file' : move ? `${move} into ${to!.name}` : `Payment to ${payee?.name ?? i.name}`}${status}`}</small><strong>{inr(i.amount)}</strong><p>{inWords(i.amount)} only</p></div><div className="row-actions">{due && <Badge tone={due[0]}>{due[1]}</Badge>}<Badge tone="neutral">{i.kind === 'salary' ? 'Bulk salary' : i.kind === 'tax' ? i.tax!.type : i.sweep ? 'Own accounts' : i.method}</Badge></div></div>
  const balance: [string, ReactNode] | null = active && from ? ['Balance before and after', <>{inr(from.balance)}  →  {inr(from.balance - i.amount)}</>] : null
  const note = i.note || i.attachments
  return (
    <>
      <PageHead small crumbs={mover ? [['Sweeps and pooling', '/sweeps'], [title]] : [['Approvals', '/approvals'], active ? ['Waiting for me', '/approvals'] : mine ? ['Approved by me', '/approvals/approved'] : ['Item'], [move ?? payee?.name ?? i.name]]} title={title} meta={i.kind === 'salary' ? `${i.name} · ${i.id} · uploaded by ${made}` : i.kind === 'payee' ? `${payee?.was ? 'Bank details changed' : 'New beneficiary added'} by ${made}` : i.kind === 'admin' ? `Requested by ${made}` : `${i.id} · created by ${made}`} />
      {banner}
      {params.get('tab') === 'history' ? <><AuditCard events={i.events} name={i.id} /><div><Button hierarchy="secondary" size="md" onClick={() => setParams({})}>Back to details</Button></div></> : <>
        {i.kind === 'payee' && payee ? <section className="card">
          <div><h2>{payee.was ? 'What’s changing' : 'What’s being added'}</h2><p>Check it against the supplier’s letter before you approve.</p></div>
          <DataTable label="Changes" columns={[{ name: 'Detail' }, { name: 'Before' }, { name: 'After' }, { name: 'Change' }]}><tbody>{([['Name', payee.was ? payee.name : '—', payee.name], ['Account', payee.was ? `${payee.was.bank} ···· ${payee.was.last4}` : '—', payeeBank(payee)], ['IFSC', payee.was?.ifsc ?? '—', payee.ifsc], ['Name check', payee.was ? 'Strong match' : '—', payee.match === 'strong' ? 'Strong match' : `No match: ${payee.nameAtBank}`]] as const).map(([k, a, b]) => <tr key={k}><Cell><strong>{k}</strong></Cell><Cell label="Before">{a}</Cell><Cell label="After">{b}</Cell><Cell label="Change"><Badge tone={a === '—' ? 'success' : a === b ? 'neutral' : 'warning'}>{a === '—' ? 'Added' : a === b ? 'Same' : 'Changed'}</Badge></Cell></tr>)}</tbody></DataTable>
          <InlineAlert tone="info" title="Cooling period after approval">For 24 hours, Meena can pay {payee.name} up to {inr(NEW_PAYEE_LIMIT)} at a time.</InlineAlert>
        </section> : i.kind === 'admin' ? <section className="card"><h2>What’s being changed</h2><Rows items={[['Change', 'Add a user'], ['Name', 'Meena Pillai'], ['Role', i.purpose], ['Can do', 'Make payments and upload files. Can’t approve.'], ['Approve by', '7 Jan 2027']]} /></section>
          : <section className="card card--roomy">{amountHead}
            {i.kind === 'salary' ? <Rows items={[['Rows', `${i.file!.rows} to pay${i.file!.toFix ? ` · ${i.file!.toFix} still with Meena to fix` : ''}`], ['From', accountText(i.account)], balance, i.file!.compared && ['Compared with November', i.file!.compared], ['Value date', valueDay(i.valueDate!)], ['Methods', i.file!.methods], i.file!.replaces && ['Replaces', i.file!.replaces]]} />
              : i.sweep ? <Rows items={[['From', from!.text], balance, ['Into', cashText(to!)], ['When', i.settledAt && i.status === 'paid' ? `Moved at ${formatTime(i.settledAt)}` : 'As soon as Mr. Sharma approves'], ['Why', i.purpose]]} />
              : <Rows items={[['To', i.to?.includes('·') || !payee ? (i.to ?? (i.kind === 'tax' ? 'Government of India' : i.name)) : `${i.to ?? payee.name}  ·  ${payeeBank(payee)}`, i.toBadge && <Badge tone="neutral">{i.toBadge}</Badge>], ['From', accountText(i.account)], balance, i.kind === 'payment' && ['Method', reaches(i)], ['Value date', valueDay(i.valueDate!)], ['Purpose', i.purpose], i.invoice && ['Invoice', i.invoice], i.remarks && ['Remarks for the payee', i.remarks], i.tax && ['Challan', i.tax.ref], i.tax && ['Period', i.tax.period], i.tax?.split && ['Split', i.tax.split], i.tax?.validTill && ['Valid till', fullDay(i.tax.validTill)], i.utr && ['UTR', i.utr]]} />}
            {short && <InlineAlert tone="warning" title="Not enough balance">{from!.text} has {inr(from!.balance)}. {i.sweep ? 'Reject it, so Priya can plan a smaller one.' : 'Ask Priya to move funds before you approve.'}</InlineAlert>}
            <div className="cols cols--top">
              {payee && isPay && <div className="stack"><h3>Payee</h3><Rows items={[['Added', `${fullDay(payee.added)} · ${ago(payee.added)}`], payee.pastBank && ['Bank account changed', payee.id === 'silk' ? '29 Dec 2026 · by Meena, approved by Neha' : `Was ${payee.pastBank}`], ['Name check', payee.nameAtBank, <Badge key="n" tone={i.blocked ? 'danger' : payee.match === 'strong' ? 'success' : 'danger'}>{i.blocked ? 'Paused by bank' : payee.match === 'strong' ? 'Strong match' : 'No match'}</Badge>]]} />
                {payee.past.length > 0 ? <><h4>Last {payee.past.length} payments{payee.pastBank ? `, all to ${payee.pastBank}` : ''}</h4><ul className="feed feed--plain">{payee.past.map((p) => <li key={p.day}><PaperPlaneTiltIcon size={16} /><span className="two"><span>{fullDay(p.day)}</span><small>{p.method} · paid</small></span><b>{inr(p.amount)}</b></li>)}</ul></> : <p className="body-sm">No earlier payments.</p>}</div>}
              <div className="stack">{note && <><h3>{own ? 'Your note' : `From ${maker}`}</h3>{i.note && <p>“{i.note}”</p>}{i.attachments && <Rows items={[[i.attachments.length > 1 ? 'Attachments' : 'Attachment', i.attachments.join(', ')]]} />}</>}
                <h3>History</h3><Timeline events={history} /><button type="button" className="btn btn--link btn--sm" onClick={() => setParams({ tab: 'history' })}>View full history</button></div>
            </div>
          </section>}
        {i.kind === 'salary' && <SalaryRows key={i.id} item={i} />}
        <ApprovalPath item={i} me={me} rule={i.kind === 'salary' ? `Salary files go by the file total. ${rule.text}` : i.approvals.some((a) => a.who === 'neha') || (own && rule.no) ? 'Up to ₹5,00,000: Arjun or Neha approves (rule 2).' : undefined} />
        {i.hint && !aiOff && <HintCard key={i.id} item={i} active={active} />}
        {aiOff && active && <InlineAlert tone="info" title="The AI risk check isn’t available right now">Check the payee, amount and invoice yourself. You can still approve.</InlineAlert>}
        {i.duplicate && <section className="hint" aria-label="Possible duplicate"><h2><WarningCircleIcon size={18} />Looks like a payment made on {shortDay(i.duplicate.day)}</h2><p>Same payee, amount and invoice as {i.duplicate.ref}. Compare before you decide.</p>
          <div className="cols">{([['This payment', active ? 'Waiting for you' : s.text, 'warning', i], [`Earlier payment · ${fullDay(i.duplicate.day)}`, twin ? statusOf(twin).text : 'Paid', 'success', twin ?? i]] as const).map(([h, st, tone, x]) => <div key={h} className="mini"><small>{h}</small><strong>{x.name}</strong><b className="amount">{inr(x.amount)}</b><small>{payee && payeeBank(payee)} · {x.method} · {x.invoice}</small><Badge tone={tone} dot>{st}</Badge></div>)}</div>
          {twin && <Link className="btn btn--link btn--sm" to={`/approvals/${twin.id}`}>Open earlier payment</Link>}</section>}
        <div className="page__foot">
          <p>{active ? (i.blocked ? 'Approve is off until Lumen Bank lifts the pause.' : short ? 'Approve is off until there’s enough balance.' : held ? 'Approving releases the hold.' : dsc ? 'This rule needs your DSC token. Keep it plugged in before you sign.' : `${i.hint && !i.hint.dismissed ? 'The hint never blocks you. ' : ''}You’ll confirm with your soft token.`) : mover ? '' : own ? 'Approve is off because you made this payment.' : i.status === 'expired' ? `${maker} can copy it as a new payment with a new value date.` : ''}</p>
          <div className="row-actions">{active ? <><Button hierarchy="secondary" onClick={() => setNo(true)}>Reject{i.kind === 'salary' ? ' file' : ''}</Button>{(i.kind === 'payment' || i.kind === 'salary') && !i.blocked && <Button hierarchy="secondary" onClick={() => setBack(true)}>Send back</Button>}<Button disabled={i.blocked || short} onClick={() => setSign(true)}>{dsc ? 'Sign and approve' : i.kind === 'salary' ? 'Approve file' : 'Approve'}</Button></>
            : mover ? <><LinkButton size="lg" to="/sweeps">Back to sweeps</LinkButton>{i.status === 'waiting' ? <Button hierarchy="secondary" onClick={() => setUndo(true)}>Withdraw</Button> : i.status !== 'paid' && <LinkButton size="lg" hierarchy="primary" to="/sweeps/new">Plan another sweep</LinkButton>}</> : <LinkButton size="lg" to="/approvals">Back to approvals</LinkButton>}</div>
        </div>
      </>}
      {sign && !i.blocked && <SignFlow items={[i]} onClose={() => setSign(false)} onDone={(o) => { setSign(false); toast(o.notSent.length ? 'Not sent. There isn’t enough balance.' : outcomeText(o)); window.scrollTo({ top: 0 }) }} />}
      {undo && mover && i.status === 'waiting' && <Modal title={`Withdraw this ${i.sweep!.how}?`} sub={`${inr(i.amount)} stays in ${from!.text}. Mr. Sharma won’t see it any more.`} onClose={() => setUndo(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setUndo(false)}>Keep it</Button><Button size="md" className="btn--danger" onClick={() => { withdraw(i.id); setUndo(false); toast('Withdrawn. No money moved.') }}>Withdraw</Button></>} />}
      {no && active && <RejectModal items={[i]} onClose={() => setNo(false)} onDone={() => { setNo(false); go('/approvals') }} />}
      {back && active && <SendBackModal item={i} onClose={() => setBack(false)} onDone={() => { setBack(false); go('/approvals') }} />}
    </>
  )
}
