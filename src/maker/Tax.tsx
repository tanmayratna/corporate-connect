import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { CheckCircleIcon, ClockIcon, MagnifyingGlassIcon, ReceiptIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Input, StatusIcon, Tabs } from '../components/ui'
import { canDownload, Cell, DataTable, download, Empty, LinkButton, Loading, Modal, OptionCards, PageHead, Pager, Rows, SearchBox, Select, StepLayout, Timeline, TwoLine, usePages } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { formatDate, formatStamp, formatTime } from '../auth/format'
import { fullDay, TODAY } from '../work/dates'
import { inr, inWords } from '../work/money'
import { first } from '../work/matrix'
import { account, accountText, challan, emptyTax, findItem, itemRule, lookUpChallan, setWork, statusOf, submitChallan, toast, useMe, useWork, withdraw } from '../work/store'
import type { AccountId, Item, TaxType } from '../work/types'
import { SubmitModal } from './SubmitModal'
import { byDate, LoadError, Missing } from './Payments'

const TYPES: { id: TaxType; note: string; label: string; place: string; hint: string }[] = [
  { id: 'GST', note: 'CPIN from the GST portal', label: 'CPIN', place: 'Enter the 14-digit CPIN', hint: 'On your challan from the GST portal' },
  { id: 'Income tax', note: 'Challan 280, 281 or ITNS', label: 'Challan reference (CRN)', place: 'Enter the 14-digit CRN', hint: 'On your challan from the income tax portal' },
  { id: 'Customs', note: 'ICEGATE challan', label: 'ICEGATE challan number', place: 'Enter the challan number', hint: 'On your challan from ICEGATE' },
  { id: 'EPF and ESIC', note: 'TRRN or challan number', label: 'TRRN', place: 'Enter the TRRN', hint: 'On your challan from the EPFO portal' },
]
export const receipt = (i: Item) => download(`${i.id}-receipt.txt`, ['Challan receipt', `CIN: ${i.tax?.cin}`, `Challan: ${i.tax?.ref}`, `Paid on: ${formatStamp(i.settledAt!)}`, `Period: ${i.tax?.period}`, `Total: ${inr(i.amount)}`, '', 'Sample data. Not a real payment.'].join('\r\n'), 'text/plain')

export function TaxHistory() {
  const { items, view } = useWork()
  const [tab, setTab] = useState<'all' | TaxType>('all'), [q, setQ] = useState(''), [status, setStatus] = useState('')
  const all = view === 'empty' ? [] : items.filter((i) => i.kind === 'tax').sort(byDate), text = q.trim().toLowerCase()
  const list = all.filter((i) => (tab === 'all' || i.tax?.type === tab) && (!status || i.status === status) && [i.name, i.tax?.ref, i.tax?.cin, i.tax?.period].some((v) => v?.toLowerCase().includes(text)))
  const { rows, pager } = usePages(list, 8)
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Tax and challans']]} title="Tax and challans" meta="GST, income tax, customs, EPF and ESIC paid from Sharma Textiles’ accounts" actions={<LinkButton to="/tax/pay" hierarchy="primary" onClick={() => setWork({ tax: emptyTax() })}>Pay a challan</LinkButton>} />
      <section className="card">
        <div className="toolbar"><Tabs label="Tax type" panelId="tax-panel" value={tab} onChange={(t) => { setTab(t); pager.onPage(1) }} tabs={[['all', 'All', all.length], ...(['GST', 'Income tax', 'EPF and ESIC', 'Customs'] as TaxType[]).map((t): [TaxType, string, number] => [t, t, all.filter((i) => i.tax?.type === t).length])]} />
          <div className="toolbar__right"><SearchBox label="Search CPIN, CIN or period" value={q} onChange={(v) => { setQ(v); pager.onPage(1) }} /><Select label="Status" hideLabel value={status} onPick={setStatus} options={[['', 'Any status'], ['waiting', 'Waiting'], ['scheduled', 'Scheduled'], ['paid', 'Paid'], ['expired', 'Expired'], ['rejected', 'Rejected']]} /></div></div>
        <div id="tax-panel" role="tabpanel" className="stack">
          {view === 'loading' ? <Loading label="Loading challans" /> : view === 'error' ? <LoadError what="your challans" />
            : !list.length ? <Empty icon={all.length ? <MagnifyingGlassIcon size={24} /> : <ReceiptIcon size={24} />} title={all.length ? 'No challans match these filters' : 'No challans yet'} action={all.length ? <Button size="md" hierarchy="secondary" onClick={() => { setQ(''); setStatus(''); setTab('all') }}>Clear filters</Button> : undefined}>{all.length ? 'Try another tax, status or number.' : 'Challans you pay show up here, with their receipts.'}</Empty>
              : <><DataTable label="Challans" columns={[{ name: 'Challan', width: '32%' }, { name: 'Amount', right: true }, { name: 'Period' }, { name: 'Paid on' }, { name: 'Status' }, { name: 'Action', hide: true, width: '80px' }]}>
                <tbody>{rows.map((i) => { const s = statusOf(i); return <tr key={i.id}><Cell><TwoLine title={i.name} sub={i.tax?.ref} /></Cell><Cell label="Amount" right>{inr(i.amount)}</Cell><Cell label="Period">{i.tax?.period}</Cell><Cell label="Paid on">{i.status === 'paid' ? formatDate(i.settledAt!) : '—'}</Cell><Cell label="Status"><Badge tone={i.status === 'expired' ? 'danger' : s.tone}>{i.status === 'expired' ? 'Expired' : s.text}</Badge></Cell><Cell right><Link className="btn btn--link btn--sm" to={`/tax/${i.id}`} aria-label={`View ${i.name}, ${i.tax?.ref}`}>View</Link></Cell></tr> })}</tbody>
              </DataTable><Pager {...pager} /></>}
        </div>
      </section>
    </>
  )
}

export function PayChallan() {
  const { tax, open, submitLock } = useWork()
  const go = useNavigate()
  const [busy, setBusy] = useState(false), [ask, setAsk] = useState(open === 'submit')
  const c = challan(tax.type), kind = TYPES.find((t) => t.id === tax.type)!, from = account(tax.account), done = tax.step === 4 ? findItem(tax.doneId) : undefined
  const set = (patch: Partial<typeof tax>) => setWork({ tax: { ...tax, ...patch } })
  const fetchIt = () => {
    if (busy || !tax.ref.trim()) return
    setBusy(true)
    setTimeout(() => { const error = lookUpChallan(tax.type, tax.ref); setBusy(false); set(error ? { error } : { error: undefined, step: 2, fetchedAt: Date.now() }) }, 800)
  }
  const draft: Item = { id: '', kind: 'tax', name: c.form, amount: c.total, maker: 'meena', status: 'waiting', step: 0, approvals: [], createdAt: 0, submittedAt: 0, valueDate: TODAY, method: 'NEFT', account: tax.account, events: [] }
  if (done) return <ChallanDetail item={done} fresh />
  return (
    <>
      <PageHead crumbs={[['Tax and challans', '/tax'], [tax.step === 3 ? 'Review' : 'Pay a challan']]} title={tax.step === 3 ? 'Review challan payment' : 'Pay a challan'} meta={tax.step === 3 ? `${c.form} for ${c.period} · ${c.refName} ${tax.ref}` : 'GST, income tax, customs, EPF and ESIC'} />
      <StepLayout steps={['Challan', 'Check details', 'Review']} step={tax.step}>
        {tax.step === 1 && (
          <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); fetchIt() }}>
            <div><h2>Which challan are you paying?</h2><p>Pick the tax, then enter the challan number. We fetch the rest from the {c.portal}.</p></div>
            <OptionCards label="Tax type" name="tax" value={tax.type} onPick={(type) => set({ type, ref: '', error: undefined })} options={TYPES.map((t) => ({ id: t.id, title: t.id, note: t.note }))} />
            <Input label={kind.label} placeholder={kind.place} hint={kind.hint} error={tax.error} inputMode="numeric" autoComplete="off" maxLength={18} value={tax.ref} onChange={(e) => set({ ref: e.target.value, error: undefined })} />
            <div className="card__foot"><Button hierarchy="secondary" onClick={() => go('/tax')}>Back</Button><Button type="submit" disabled={busy || !tax.ref.trim()}>{busy ? <><span className="spinner" />Fetching</> : 'Fetch challan'}</Button></div>
          </form>
        )}
        {tax.step === 2 && (
          <section className="card">
            <div><h2>Check the challan</h2><p>These details come from the {c.portal} and can’t be changed here.</p></div>
            <Input label={kind.label} value={tax.ref} readOnly hint={`Fetched from the ${c.portal} at ${formatTime(tax.fetchedAt ?? Date.now())}`} />
            <Rows items={[...c.payer, [c.type === 'GST' ? 'Return period' : 'Period', c.period], ['Valid till', fullDay(c.validTill)], ...c.lines.map(([n, a]): [string, string] => [n, inr(a)]), ['Total', inr(c.total)]]} />
            <Select label="Pay from" value={tax.account} onPick={(v) => set({ account: v as AccountId })} options={(['main', 'salary', 'capex', 'vapi'] as AccountId[]).map((a): [string, string] => [a, accountText(a)])} hint={`${inr(from.balance)} available`} error={from.frozenSince ? `Debit freeze since ${from.frozenSince}. Pick another account or call your relationship manager.` : undefined} />
            <div className="card__foot"><Button hierarchy="secondary" onClick={() => set({ step: 1 })}>Back</Button><Button disabled={!!from.frozenSince} onClick={() => set({ step: 3 })}>Continue to review</Button></div>
          </section>
        )}
        {tax.step === 3 && <>
          <section className="card">
            <div><h2>Review</h2><p>Arjun sees exactly what you see here.</p></div>
            <div className="total"><small>You’re paying {c.title} to the government</small><strong>{inr(c.total)}</strong><p>{inWords(c.total)}</p></div>
            <Rows items={[['Challan', `${c.form} · ${c.refName} ${tax.ref}`], c.payer[0], ['Tax period', c.period], ['Split', c.lines.filter(([, a]) => a).map(([n, a]) => `${n} ${inr(a)}`).join(' · ')], ['Pay from', accountText(tax.account)], ['Challan valid till', fullDay(c.validTill)]]} />
          </section>
          <div className="stepper__wide"><ApprovalPath item={draft} me="meena" draft /><div className="page__foot"><p>You’ll confirm with your transaction password and an OTP.</p><div className="row-actions"><Button hierarchy="secondary" onClick={() => set({ step: 2 })}>Back</Button><Button onClick={() => setAsk(true)}>Submit for approval</Button></div></div></div>
          {ask && <SubmitModal title={`Pay ${inr(c.total)} ${c.title} for ${c.period.split(' ')[0]}?`} sub={`${c.refName} ${tax.ref}  ·  from ${accountText(tax.account).replace('  ', ' ')}`} saved="Nothing was sent. The challan is still here." rows={[['Goes to', itemRule(draft).steps.length > 1 ? 'Arjun Mehta, then Rakesh Sharma' : 'Arjun Mehta, Checker'], [`Reaches ${c.type === 'GST' ? 'GSTN' : `the ${c.portal}`}`, 'Within minutes of the last approval']]} onClose={() => { setAsk(false); if (submitLock > Date.now()) go('/tax') }} onOk={() => { submitChallan() }} />}
        </>}
      </StepLayout>
    </>
  )
}

function ChallanDetail({ item: i, fresh }: { item: Item; fresh?: boolean }) {
  const { me } = useMe()
  const [ask, setAsk] = useState(false)
  const s = statusOf(i), paid = i.status === 'paid', by = i.approvals.at(-1), d = i.decision, month = i.tax?.period
  const head: [string, string] = paid ? [`${i.tax?.type} paid for ${month}`, `${inr(i.amount)} from ${accountText(i.account).replace('  ', ' ')}. ${by ? `${first(by.who)} approved it at ${formatTime(by.at)}.` : ''}`]
    : i.status === 'waiting' ? [i.step === 0 ? 'Sent to Arjun for approval' : 'With Mr. Sharma for approval', `${inr(i.amount)} for ${month}. We’ll tell you when it’s paid.`]
      : i.status === 'scheduled' ? ['Approved', `${inr(i.amount)} goes out on ${fullDay(i.valueDate!)}.`] : i.status === 'sending' ? ['Approved. The bank is sending it now', 'Your receipt appears here in a few seconds.']
        : i.status === 'expired' ? ['This challan expired', 'Nobody approved it in time, so nothing was sent. Create a new one on the tax portal.'] : i.status === 'withdrawn' ? ['Withdrawn', 'Nothing left your account.'] : [`${d ? first(d.by) : 'Arjun'} ${i.status === 'sentback' ? 'sent this back' : 'rejected this challan'}`, `${d?.reason ?? ''}${d?.note ? `. “${d.note}”` : ''}`]
  return (
    <>
      <PageHead crumbs={[['Tax and challans', '/tax'], [fresh ? 'Pay a challan' : i.name]]} title={paid ? 'Challan paid' : fresh ? 'Challan submitted' : i.name} meta={<>{i.id} · <Badge tone={s.tone}>{s.text}</Badge></>} />
      <section className="card">
        <div className="done"><StatusIcon tone={paid ? 'success' : ['rejected', 'expired'].includes(i.status) ? 'danger' : i.status === 'sentback' ? 'warning' : 'neutral'}>{paid ? <CheckCircleIcon size={24} /> : <ClockIcon size={24} />}</StatusIcon><h2>{head[0]}</h2><p>{head[1]}</p></div>
        <Rows items={[i.tax?.cin && paid && ['CIN', i.tax.cin], ['Challan', i.tax?.ref], paid && ['Paid on', `${formatDate(i.settledAt!)}, ${formatTime(i.settledAt!)}`], i.tax?.gstin && [i.tax.type === 'GST' ? 'GSTIN' : 'Paid for', i.tax.gstin], ['Period', month], i.tax?.split && ['Tax head', i.tax.split], ['Pay from', accountText(i.account)], ['Total', inr(i.amount)]]} />
        <div className="card__foot"><LinkButton size="lg" to="/tax">Tax payment history</LinkButton>{paid && canDownload && <Button onClick={() => receipt(i)}>Download receipt</Button>}{(i.status === 'waiting' || i.status === 'sentback') && i.maker === me && <Button hierarchy="secondary" onClick={() => setAsk(true)}>Withdraw</Button>}</div>
      </section>
      <ApprovalPath item={i} me={me} title="Approval" />
      <section className="card"><h2>History</h2><Timeline events={i.events} /></section>
      {i.status === 'sentback' && <InlineAlert tone="info" title="Challan details come from the tax portal">To change anything, withdraw this and fetch the challan again.</InlineAlert>}
      {ask && <Modal title={`Withdraw ${i.name}?`} sub={`${inr(i.amount)} won’t be sent. You can pay the same challan again later.`} onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Keep it</Button><Button size="md" className="btn--danger" onClick={() => { withdraw(i.id); setAsk(false); toast(`${i.name} withdrawn.`) }}>Withdraw</Button></>} />}
    </>
  )
}
export function TaxDetail() {
  const { id } = useParams()
  useWork()
  const i = findItem(id)
  return i?.kind === 'tax' ? <ChallanDetail item={i} /> : <Missing what="challan" to="/tax" />
}
