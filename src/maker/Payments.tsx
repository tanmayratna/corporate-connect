import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { MagnifyingGlassIcon, PaperPlaneTiltIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import { AuditCard, Cell, DataTable, download, canDownload, Empty, LinkButton, Loading, Modal, PageHead, Pager, Rows, SearchBox, Select, Timeline, TwoLine, usePages } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { formatDate, formatShortDate, formatStamp, formatTime } from '../auth/format'
import { fullDay, paddedDay, shortDay, TODAY, valueDay } from '../work/dates'
import { inr, parseAmount } from '../work/money'
import { afterArjun, first, PEOPLE } from '../work/matrix'
import { itemRule, accountText, cancelScheduled, copyPayment, editPayment, findItem, findPayee, getWork, linkFor, payeeBank, removeDraft, setWork, startPayment, statusOf, toast, useMe, useWork, withdraw } from '../work/store'
import type { Item, Status } from '../work/types'

type Tab = 'all' | 'waiting' | 'scheduled' | 'templates' | 'drafts'
const FILTERS: [string, string][] = [['', 'Any status'], ['waiting', 'Waiting'], ['sentback', 'Sent back'], ['scheduled', 'Scheduled'], ['paid', 'Paid'], ['rejected', 'Rejected'], ['returned', 'Returned by bank'], ['failed', 'Failed'], ['withdrawn', 'Withdrawn']]
export const TEMPLATES = [
  { payeeId: 'patel', amount: 462500, method: 'RTGS', used: '31 Dec', note: 'Yarn supplier', purpose: 'Supplier payment' }, { payeeId: 'surat-pack', amount: 50000, method: 'NEFT', used: '30 Dec', note: 'Boxes and cartons', purpose: 'Supplier payment' },
  { payeeId: 'kiran-log', amount: 72400, method: 'NEFT', used: '27 Dec', note: 'Freight', purpose: 'Freight' }, { payeeId: 'shree-elec', amount: 215000, method: 'NEFT', used: '26 Dec', note: 'Maintenance', purpose: 'Maintenance' },
] as const
/** Newest first by value date, then by the time it was submitted. */
export const byDate = (a: Item, b: Item) => (b.valueDate ?? '').localeCompare(a.valueDate ?? '') || b.submittedAt - a.submittedAt

export function LoadError({ what }: { what: string }) {
  return <Empty icon={<WarningCircleIcon size={24} />} tone="danger" title={`We couldn’t load ${what}`} action={<Button size="md" onClick={() => { setWork({ view: 'loading' }); setTimeout(() => { if (getWork().view === 'loading') setWork({ view: 'ok' }) }, 900) }}>Try again</Button>}>Check your connection and try again. Nothing has changed.</Empty>
}

export function PaymentHistory() {
  const { items, saved, view } = useWork()
  const { access } = useMe()
  const [params, setParams] = useSearchParams()
  const go = useNavigate()
  const [q, setQ] = useState(params.get('q') ?? ''), [status, setStatus] = useState(params.get('status') ?? '')
  const maker = access === 'maker', tab = (params.get('tab') ?? 'all') as Tab
  const mine = view === 'empty' ? [] : items.filter((i) => (i.kind === 'payment' || i.kind === 'salary') && i.amount > 0).sort(byDate)
  const text = q.trim().toLowerCase()
  const hit = (...v: (string | undefined)[]) => v.some((x) => x?.toLowerCase().includes(text))
  const base = tab === 'waiting' ? mine.filter((i) => i.status === 'waiting' || i.status === 'sentback') : tab === 'scheduled' ? mine.filter((i) => i.status === 'scheduled') : mine.filter((i) => !(i.status === 'scheduled' && i.id.startsWith('PAY-2027')))
  const list = base.filter((i) => hit(i.name, i.id, i.invoice) && (!status || i.status === (status as Status)))
  const { rows, pager } = usePages(list)
  const n = (s: Status[]) => mine.filter((i) => s.includes(i.status)).length
  const templates = view === 'empty' ? [] : TEMPLATES.filter((t) => hit(findPayee(t.payeeId)!.name)), drafts = view === 'empty' ? [] : saved.filter((s) => hit(findPayee(s.draft.payeeId)?.name, s.id))
  const tabs: [Tab, string, number][] = [['all', 'All', mine.length - (view === 'empty' ? 0 : mine.filter((i) => i.id.startsWith('PAY-2027') && i.status === 'scheduled').length)], ['waiting', 'Waiting', n(['waiting', 'sentback'])], ['scheduled', 'Scheduled', n(['scheduled'])]]
  if (maker) tabs.push(['templates', 'Templates', view === 'empty' ? 0 : TEMPLATES.length], ['drafts', 'Drafts', view === 'empty' ? 0 : saved.length])
  const clear = () => { setQ(''); setStatus('') }
  const none = <Empty icon={<MagnifyingGlassIcon size={24} />} title="No payments match these filters" action={<Button size="md" hierarchy="secondary" onClick={clear}>Clear filters</Button>}>Try another status, or clear the filters.</Empty>
  let body: ReactNode
  if (view === 'loading') body = <Loading label="Loading payments" rows={8} />
  else if (view === 'error') body = <LoadError what="your payments" />
  else if (view === 'empty') body = <Empty icon={<PaperPlaneTiltIcon size={24} />} title="No payments yet" action={<LinkButton to="/beneficiaries/new" hierarchy="primary">Add payee</LinkButton>}>Payments you make or start show up here, with their status.</Empty>
  else if (tab === 'templates') body = templates.length ? (
    <DataTable label="Templates" columns={[{ name: 'Payee', width: '34%' }, { name: 'Amount', right: true }, { name: 'Method' }, { name: 'Last used' }, { name: 'Type' }, { name: 'Action', hide: true }]}>
      <tbody>{templates.map((t) => { const p = findPayee(t.payeeId)!; return <tr key={t.payeeId}><Cell><TwoLine title={p.name} sub={`${t.note} · ${t.method}`} /></Cell><Cell label="Amount" right>{inr(t.amount)}</Cell><Cell label="Method">{t.method}</Cell><Cell label="Last used">{t.used}</Cell><Cell label="Type"><Badge tone="neutral">Template</Badge></Cell><Cell right><Button hierarchy="link" size="sm" aria-label={`Use the ${p.name} template`} onClick={() => { startPayment({ payeeId: t.payeeId, amount: inr(t.amount).slice(1), method: t.method, purpose: t.purpose, step: 2 }); go('/payments/new') }}>Use</Button></Cell></tr> })}</tbody>
    </DataTable>) : none
  else if (tab === 'drafts') body = drafts.length ? (
    <DataTable label="Drafts" columns={[{ name: 'Payee', width: '34%' }, { name: 'Amount', right: true }, { name: 'Method' }, { name: 'Saved' }, { name: 'Action', hide: true, width: '160px' }]}>
      <tbody>{drafts.map((s) => { const p = findPayee(s.draft.payeeId), a = parseAmount(s.draft.amount); return <tr key={s.id}><Cell><TwoLine title={p?.name ?? 'No payee yet'} sub={s.draft.invoice || 'No invoice number yet'} /></Cell><Cell label="Amount" right>{a ? inr(a) : '—'}</Cell><Cell label="Method">{s.draft.method ?? '—'}</Cell><Cell label="Saved">{formatShortDate(s.savedAt)}, {formatTime(s.savedAt)}</Cell>
        <Cell right><span className="row-actions"><Button hierarchy="link" size="sm" aria-label={`Continue the payment to ${p?.name}`} onClick={() => { startPayment({ ...s.draft, date: s.draft.date < TODAY ? TODAY : s.draft.date }); go('/payments/new') }}>Continue</Button><Button hierarchy="link" size="sm" aria-label={`Delete the draft to ${p?.name}`} onClick={() => { removeDraft(s.id); toast(`Draft to ${p?.name} deleted.`, () => setWork({ saved: [s, ...getWork().saved], toast: null })) }}>Delete</Button></span></Cell></tr> })}</tbody>
    </DataTable>) : text ? none : <Empty icon={<PaperPlaneTiltIcon size={24} />} title="No drafts">Payments you save before submitting wait here.</Empty>
  else body = !list.length ? (text || status ? none : <Empty icon={<PaperPlaneTiltIcon size={24} />} title={tab === 'waiting' ? 'Nothing is waiting' : 'Nothing is scheduled'}>{tab === 'waiting' ? 'Payments that need an approval show up here.' : 'Approved payments with a later value date show up here.'}</Empty>) : <>
    <DataTable label="Payments" columns={[{ name: 'Payee', width: '34%' }, { name: 'Amount', right: true }, { name: 'Method', width: '90px' }, { name: tab === 'scheduled' ? 'Pays on' : 'Value date' }, { name: 'Status' }, { name: 'Action', hide: true, width: '90px' }]}>
      <tbody>{rows.map((i) => { const s = statusOf(i), to = maker ? linkFor(i) : i.kind === 'payment' ? `/payments/${i.id}` : `/approvals/${i.id}`; return (
        <tr key={i.id}><Cell><TwoLine title={i.name} sub={`${i.kind === 'salary' ? `${i.file!.rows} rows · ` : tab === 'scheduled' && i.purpose ? `${i.purpose} · ` : ''}${i.id}`} /></Cell><Cell label="Amount" right>{inr(i.amount)}</Cell><Cell label="Method">{i.method}</Cell><Cell label={tab === 'scheduled' ? 'Pays on' : 'Value date'}>{paddedDay(i.valueDate!)}</Cell><Cell label="Status"><Badge tone={s.tone}>{s.text}</Badge></Cell>
          <Cell right>{tab === 'scheduled' && maker && i.kind === 'payment' ? <CancelButton item={i} /> : <Link className="btn btn--link btn--sm" to={to} aria-label={`View ${i.name}, ${inr(i.amount)}`}>View</Link>}</Cell></tr>) })}</tbody>
    </DataTable><Pager {...pager} /></>
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Payment history']]} title="Payment history" meta={maker ? 'Payments you made or started for Sharma Textiles' : 'Payments made for Sharma Textiles'} actions={maker && <LinkButton to="/payments/new" hierarchy="primary" onClick={() => startPayment()}>New payment</LinkButton>} />
      <section className="card">
        <div className="toolbar"><Tabs label="Payments" panelId="payments-panel" tabs={tabs} value={tab} onChange={(t) => { setParams(t === 'all' ? {} : { tab: t }); setStatus(''); pager.onPage(1) }} />
          {view !== 'empty' && <div className="toolbar__right"><SearchBox label="Search payee or reference" value={q} onChange={(v) => { setQ(v); pager.onPage(1) }} />{(tab === 'all' || tab === 'waiting') && <Select label="Status" hideLabel value={status} onPick={(v) => { setStatus(v); pager.onPage(1) }} options={FILTERS} />}</div>}</div>
        <div id="payments-panel" role="tabpanel" className="stack">{body}</div>
      </section>
    </>
  )
}
function CancelButton({ item }: { item: Item }) {
  const [ask, setAsk] = useState(false)
  return <><Button hierarchy="link" size="sm" aria-label={`Cancel the payment to ${item.name}`} onClick={() => setAsk(true)}>Cancel</Button>
    {ask && <Modal title={`Cancel the payment to ${item.name}?`} sub={`${inr(item.amount)} won’t go out on ${fullDay(item.valueDate!)}. You’ll need a new approval to pay it later.`} onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Keep payment</Button><Button size="md" className="btn--danger" onClick={() => { setAsk(false); cancelScheduled(item) }}>Cancel payment</Button></>} />}</>
}

export const advice = (i: Item) => download(`${i.id}-advice.txt`, [`Payment advice from ${'Sharma Textiles Pvt Ltd'}`, `Reference: ${i.id}`, `Paid to: ${i.to ?? i.name}`, `Amount: ${inr(i.amount)}`, `Method: ${i.method}`, `UTR: ${i.utr}`, `Credited: ${formatStamp(i.settledAt!)}`, `Purpose: ${i.purpose}`, `Invoice: ${i.invoice ?? '—'}`, '', 'Sample data. Not a real payment.'].join('\r\n'), 'text/plain')

export function PaymentDetail() {
  const { id } = useParams(), [params, setParams] = useSearchParams()
  const { open } = useWork(), { me, access } = useMe()
  const go = useNavigate()
  const [ask, setAsk] = useState(open === 'withdraw')
  const i = findItem(id)
  if (!i || i.kind === 'payee') return <Missing what="payment" to="/payments" />
  if (i.kind !== 'payment') return <Navigate to={access === 'maker' ? linkFor(i) : `/approvals/${i.id}`} replace />
  const payee = findPayee(i.payeeId), s = statusOf(i), mine = i.maker === me, tab = params.get('tab') ?? 'details'
  const name = payee?.name ?? i.name, d = i.decision, waiting = i.approvals.at(-1)
  const when = (ts?: number) => (ts ? `${formatDate(ts)}, ${formatTime(ts)}` : '')
  const next = i.step === 0 ? 'Arjun Mehta' : s.text.startsWith('With directors') ? afterArjun(itemRule(i)) : 'Rakesh Sharma'
  const repeat = (keep = false) => { copyPayment(i, keep); go('/payments/new') }
  const newDraft = getWork().saved[0]?.id
  const banner = {
    waiting: i.hint?.reported ? <InlineAlert tone="warning" title="On hold while the bank checks it">Arjun reported it to Lumen Bank’s fraud team. Report {i.hint.reported.ref}.</InlineAlert>
      : i.awayUntil && i.step === 0 ? <InlineAlert tone="warning" title="No one can approve this payment right now">Arjun Mehta, the only checker for amounts up to ₹5,00,000, is away until {i.awayUntil}. Kiran Desai has been told, and can add another checker with Rakesh Sharma’s approval.</InlineAlert>
      : <InlineAlert tone="info" title={`Waiting for ${next}`}>{waiting ? `${first(waiting.who)} approved it at ${formatTime(waiting.at)}.` : `Arjun was asked at ${formatTime(i.submittedAt)}.`}{mine ? ' You can withdraw it until the last approval.' : ''}</InlineAlert>,
    sentback: <InlineAlert tone="warning" title={`${d ? first(d.by) : 'Arjun'} sent this back: ${d?.reason}`}>{d?.note ? `“${d.note}” ` : ''}{mine ? 'Edit it and submit it again. They see what you changed.' : 'Meena can edit it and submit it again.'}</InlineAlert>,
    rejected: <InlineAlert tone="danger" title={`${d ? first(d.by) : 'Arjun'} rejected this payment: ${d?.reason}`}>{d?.note ? `“${d.note}”` : 'No note was added.'}</InlineAlert>,
    withdrawn: <InlineAlert tone="info" title="Withdrawn">Nothing left your account. {mine ? 'A copy is in your drafts.' : ''}</InlineAlert>,
    cancelled: <InlineAlert tone="info" title="Cancelled">This payment won’t go out. Nothing left your account.</InlineAlert>,
    expired: <InlineAlert tone="info" title="Expired">Nobody approved it in time, so nothing was sent.</InlineAlert>,
    scheduled: <InlineAlert tone="info" title={`Approved. Goes out on ${shortDay(i.valueDate!)}`}>The bank sends it that morning. {mine ? 'You can cancel it until then.' : ''}</InlineAlert>,
    sending: <InlineAlert tone="info" title="Approved. The bank is sending it now">{i.method === 'NEFT' ? 'It goes in the next batch.' : 'This takes a few seconds.'} The status here updates on its own.</InlineAlert>,
    paid: <InlineAlert tone="success" title={`Paid to ${name}`}>{i.method} UTR {i.utr} · credited {when(i.settledAt)}</InlineAlert>,
    returned: <InlineAlert tone="warning" title={`Returned by ${payee?.bank ?? 'the'} Bank`}>The account ···· {payee?.last4} is closed. {inr(i.amount)} came back to {accountText(i.account).split('  ')[0]} on {when(i.settledAt)}.</InlineAlert>,
    failed: <InlineAlert tone="danger" title="This payment failed">{i.returnReason?.replace(/^./, (c) => c.toUpperCase())}. Nothing left your account.</InlineAlert>,
  }[i.status]
  const back = <LinkButton size="lg" to="/payments">Back to payment history</LinkButton>
  const foot: [string, ReactNode] | null = !mine ? ['', back]
    : i.status === 'waiting' ? ['Withdrawing sends it back to your drafts. Arjun is told.', <><Button hierarchy="secondary" onClick={() => setAsk(true)}>Withdraw payment</Button><LinkButton size="lg" hierarchy="primary" to="/payments">Back to payment history</LinkButton></>]
      : i.status === 'sentback' ? ['Submitting again asks Arjun to check it once more.', <><Button hierarchy="secondary" onClick={() => setAsk(true)}>Withdraw payment</Button><Button onClick={() => { editPayment(i); go('/payments/new') }}>Edit and resubmit</Button></>]
        : i.status === 'rejected' ? ['Nothing left your account. A copy starts a fresh approval.', <>{back}<Button onClick={() => repeat(true)}>Copy as new payment</Button></>]
          : i.status === 'paid' ? ['The advice has the UTR, for the payee’s records.', <><Button hierarchy="secondary" onClick={() => repeat()}>Repeat payment</Button>{canDownload && <Button onClick={() => advice(i)}>Download advice</Button>}</>]
            : i.status === 'returned' ? [`Ask ${name} for their new account, then pay again.`, <>{payee && <LinkButton size="lg" to={`/beneficiaries/${payee.id}?edit=1`}>Update beneficiary</LinkButton>}<Button onClick={() => repeat(true)}>Pay again</Button></>]
              : i.status === 'failed' ? ['You can send it again with the same details.', <>{back}<Button onClick={() => repeat(true)}>Pay again</Button></>]
                : i.status === 'withdrawn' ? ['', <>{back}{newDraft && <LinkButton size="lg" hierarchy="primary" to="/payments?tab=drafts">Open drafts</LinkButton>}</>]
                  : i.status === 'scheduled' && payee ? ['', <><CancelButton item={i} />{back}</>] : ['', back]
  return (
    <>
      <PageHead crumbs={[['Payment history', '/payments'], [i.id]]} title={<>{inr(i.amount)} to {name}</>} meta={<>{i.id} · <Badge tone={s.tone}>{s.text}</Badge></>} />
      <Tabs label="Payment" panelId="payment-panel" tabs={[['details', 'Details'], ['history', 'History']]} value={tab} onChange={(t) => setParams(t === 'details' ? {} : { tab: t })} />
      <div id="payment-panel" role="tabpanel" className="page__stack">
        {tab === 'history' ? <AuditCard key={i.id} events={i.events} name={i.id} /> : <>
          <div className="split split--left">
            <section className="card"><h2>Activity</h2><Timeline events={i.events} /></section>
            <section className="card">{banner}
              <Rows items={[['To', i.to?.includes('·') ? i.to : `${payee?.name ?? i.name}${payee ? `  ·  ${payeeBank(payee)}` : ''}`], ['From', accountText(i.account)], ['Method', i.method], ['Value date', valueDay(i.valueDate!)], ['Purpose', i.purpose], i.invoice && ['Invoice', i.invoice], i.remarks && [`Remarks for ${name}`, i.remarks], i.note && [mine ? 'Your note for Arjun' : `Note from ${PEOPLE[i.maker].name.split(' ')[0]}`, i.note]]} /></section>
          </div>
          <ApprovalPath item={i} me={me} title="Approval" />
          {foot && <div className="page__foot"><p>{foot[0]}</p><div className="row-actions">{foot[1]}</div></div>}
        </>}
      </div>
      {ask && <Modal title={`Withdraw the payment to ${name}?`} sub={`${inr(i.amount)} won’t be sent. A copy goes to your drafts, and Arjun is told.`} onClose={() => setAsk(false)}
        footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Keep it</Button><Button size="md" className="btn--danger" onClick={() => { withdraw(i.id); setAsk(false); toast(`Payment to ${name} withdrawn. It’s in your drafts.`) }}>Withdraw payment</Button></>} />}
    </>
  )
}

export function Missing({ what, to }: { what: string; to: string }) {
  return <section className="card"><Empty icon={<MagnifyingGlassIcon size={24} />} title={`We can’t find this ${what}`} action={<LinkButton to={to}>Go back</LinkButton>}>The link may be old, or it may belong to another company.</Empty></section>
}
