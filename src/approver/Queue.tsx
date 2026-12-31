import { Fragment, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { CaretDownIcon, CaretRightIcon, CheckCircleIcon, DownloadSimpleIcon, MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import type { Tone } from '../components/ui'
import { canDownload, Cell, DataTable, download, Empty, LinkButton, Loading, Modal, PageHead, Pager, ReasonForm, SearchBox, Select, TwoLine, usePages } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { LoadError } from '../maker/Payments'
import { formatShortDate, formatTime } from '../auth/format'
import { shortDay, TODAY, daysFrom, addDays } from '../work/dates'
import { inr, inrShort, plural } from '../work/money'
import { csvCell } from '../work/salary'
import { first, PEOPLE } from '../work/matrix'
import type { PersonId } from '../work/matrix'
import { debit, flagged, itemRule, needsDsc, queueFor, reject, statusOf, toast, useMe, useWork } from '../work/store'
import type { ApproveOutcome } from '../work/store'
import type { Item, Kind } from '../work/types'
import { outcomeText, SignFlow } from './SignFlow'

export const REJECT_REASONS = ['Wrong amount', 'Wrong beneficiary', 'Not authorised', 'Suspected fraud', 'Duplicate payment', 'Other reason']
const flagOf = (i: Item, me: PersonId): [Tone, string] | null => (i.notSent ? ['danger', 'Not sent'] : i.blocked ? ['danger', 'Paused by bank'] : i.hint?.reported ? ['warning', 'On hold'] : i.hint && !i.hint.dismissed ? ['warning', 'Review carefully'] : i.duplicate ? ['warning', 'Possible duplicate'] : needsDsc(i) && me !== 'arjun' ? ['info', 'Needs DSC'] : i.kind === 'payee' ? ['neutral', 'New payee'] : i.kind === 'admin' ? ['neutral', 'Admin'] : null)
const by = (i: Item) => { const a = i.approvals.at(-1), when = (ts: number) => { const d = formatShortDate(ts); return d === shortDay(TODAY) ? formatTime(ts) : d }; return a ? `${first(a.who)} approved, ${when(a.at)}` : i.standing ? 'standing instruction' : `${first(i.maker)}, ${when(i.submittedAt)}` }
const noteOf = (i: Item) => { const from = i.amount ? debit(i).text : ''; return i.kind === 'salary' ? `Bulk salary · ${i.file!.rows} rows · ${from} · ${by(i)}` : i.kind === 'payee' ? `Payee · added by ${by(i)}` : i.kind === 'admin' ? `${i.purpose} · requested by ${PEOPLE[i.maker].name}, ${formatTime(i.submittedAt)}` : `${i.kind === 'tax' ? 'Tax' : i.kind === 'sweep' ? 'Own accounts' : i.method} · ${from} · ${by(i)}` }
const group = (i: Item) => (i.kind === 'admin' ? 'Admin changes' : !i.valueDate ? 'No value date' : daysFrom(i.valueDate) <= 0 ? 'Due today' : daysFrom(i.valueDate) === 1 ? `Due tomorrow, ${shortDay(i.valueDate)}` : daysFrom(i.valueDate) <= 7 ? `Due 2 to ${shortDay(addDays(TODAY, 7))}` : 'Later')
const AMOUNTS: Record<string, [string, (n: number) => boolean]> = { low: ['Up to ₹5,00,000', (n) => n <= 500_000], mid: ['₹5,00,000 to ₹25,00,000', (n) => n > 500_000 && n <= 2_500_000], high: ['Above ₹25,00,000', (n) => n > 2_500_000] }
const sum = (l: Item[]) => l.reduce((n, i) => n + i.amount, 0)

export function Queue() {
  const { me, access } = useMe(), { view, open } = useWork(), [params] = useSearchParams(), go = useNavigate()
  const viewer = access !== 'approver', all = queueFor(viewer ? 'arjun' : me)
  const [tab, setTab] = useState<'all' | Kind>(params.get('kind') === 'admin' ? 'admin' : 'all'), [q, setQ] = useState(params.get('q') ?? ''), [flag, setFlag] = useState(params.get('flag') ?? ''), [amount, setAmount] = useState(params.get('amount') ?? ''), [maker, setMaker] = useState('')
  const [picked, setPicked] = useState<string[]>(() => (open === 'select' ? ['PAY-2026-12-30-00012', 'PAY-2026-12-30-00014', 'PAY-2026-12-31-00018', 'PAY-2026-12-31-00042', 'PAY-2026-12-31-00044', 'PAY-2026-12-31-00048'] : open === 'select-all' || open === 'sign-all' ? all.filter((i) => !flagged(i)).map((i) => i.id) : []))
  const [preview, setPreview] = useState<string | null>(open === 'preview' ? 'PAY-2026-12-31-00027' : null), [signing, setSigning] = useState(open === 'sign-all'), [ask, setAsk] = useState(false), [result, setResult] = useState<ApproveOutcome | null>(null)
  const list = all.filter((i) => (tab === 'all' || i.kind === tab) && (!q.trim() || [i.name, i.id, i.invoice, String(i.amount), inr(i.amount)].some((v) => v?.toLowerCase().includes(q.trim().toLowerCase()))) && (!flag || !!i.hint || !!i.duplicate || !!i.notSent) && (!amount || AMOUNTS[amount][1](i.amount)) && (!maker || i.maker === maker))
  const filtered = !!(q || flag || amount || maker), clear = () => { setQ(''); setFlag(''); setAmount(''); setMaker('') }
  // A filter only hides rows, so anything ticked earlier but now out of view is dropped: nobody signs what they can't see.
  const chosen = list.filter((i) => picked.includes(i.id) && !flagged(i)), free = list.filter((i) => !flagged(i)), left = all.filter(flagged), allOn = free.length > 0 && chosen.length === free.length
  const n = (k: Kind) => all.filter((i) => i.kind === k).length, director = me !== 'arjun' && !viewer
  const tabs: ['all' | Kind, string, number][] = [['all', 'All', all.length], ['payment', 'Payments', n('payment')], ['salary', 'Salary files', n('salary')], ...(director ? [...(n('sweep') ? [['sweep', 'Sweeps', n('sweep')]] : []), ['admin', 'Admin changes', n('admin')]] : [['tax', 'Tax', n('tax')], ['payee', 'Payees', n('payee')]]) as ['all' | Kind, string, number][]]
  const cols = viewer ? 6 : 7
  const exportCsv = () => download('waiting-for-me.csv', [['Item', 'Reference', 'Due', 'Amount', 'Flag'], ...list.map((i) => [i.name, i.id, i.valueDate ?? '', String(i.amount), flagOf(i, me)?.[1] ?? ''])].map((r) => r.map(csvCell).join(',')).join('\r\n'))
  return (
    <>
      <PageHead small crumbs={[['Approvals', '/approvals'], ['Waiting for me']]} title={viewer ? 'Waiting for approval' : 'Waiting for me'} meta={!all.length ? 'Nothing waiting for you' : filtered ? `${list.length} of ${all.length} items · filtered` : viewer ? `${plural(all.length, 'item')} · you can view, not approve` : `${plural(all.length, 'item')} · ${inr(sum(all))} · nearest due date first`} />
      <Tabs label="Kind" panelId="queue-panel" value={tab} onChange={setTab} tabs={tabs} />
      <div id="queue-panel" role="tabpanel" className="page__stack">
        {viewer && <InlineAlert tone="info" title="You can view these items">Your role can’t approve or reject. Ask Kiran Desai if that should change.</InlineAlert>}
        {result && result.notSent.length > 0 && <InlineAlert tone="danger" title={`${result.sent.length + result.next.length} approved, ${result.notSent.length} not sent`}>{result.notSent.map((i) => `${i.name}, ${inr(i.amount)}: ${i.notSent}`).join(' ')} Ask Priya to move funds, then approve it again.</InlineAlert>}
        {view === 'loading' ? <Loading label="Loading items…" rows={9} /> : view === 'error' ? <section className="card"><LoadError what="your approvals" /></section>
          : !all.length ? <section className="card"><Empty tone="success" icon={<CheckCircleIcon size={24} />} title="You’re all caught up" action={<LinkButton to="/approvals/approved">See approval history</LinkButton>}>Nothing is waiting for your approval. We’ll let you know when {director ? 'Arjun approves' : 'Meena sends'} something.</Empty></section> : <>
            <div className="filters"><SearchBox label="Search payee, reference or amount" value={q} onChange={setQ} />
              <Select label="Amount" hideLabel value={amount} onPick={setAmount} options={[['', 'Any amount'], ...Object.entries(AMOUNTS).map(([k, [t]]): [string, string] => [k, t])]} />
              <Select label="Maker" hideLabel value={maker} onPick={setMaker} options={[['', 'Any maker'], ['meena', 'Meena Patel'], ['neha', 'Neha Joshi'], ['priya', 'Priya Nair'], ['kiran', 'Kiran Desai']]} />
              <Select label="Flag" hideLabel value={flag} onPick={setFlag} options={[['', 'All items'], ['1', 'Flagged only']]} />
              {filtered && <Button hierarchy="link" size="sm" onClick={clear}>Clear all</Button>}
              {canDownload && <button type="button" className="icon-btn icon-btn--outlined" aria-label="Download this list as CSV" onClick={exportCsv}><DownloadSimpleIcon size={18} /></button>}</div>
            {chosen.length > 0 && left.length > 0 && <InlineAlert tone="info" title={`${plural(left.length, 'flagged item')} ${left.length === 1 ? 'is' : 'are'} left out`}>{left.map((i) => i.name).join(', ').replace(/, ([^,]*)$/, ' and $1')} {left.length === 1 ? 'needs' : 'need'} to be opened and approved one by one.</InlineAlert>}
            {chosen.length > 0 && <div className="pickbar"><button type="button" className="icon-btn" aria-label="Clear selection" onClick={() => setPicked([])}><XIcon size={16} /></button><p role="status">{chosen.length} selected · {inr(sum(chosen))}</p><div className="row-actions"><Button size="md" hierarchy="secondary" onClick={() => setAsk(true)}>Reject</Button><Button size="md" onClick={() => setSigning(true)}>Approve {chosen.length} ({inrShort(sum(chosen))})</Button></div></div>}
            {!list.length ? <section className="card"><Empty icon={<MagnifyingGlassIcon size={24} />} title="No items match these filters" action={<Button size="md" hierarchy="secondary" onClick={() => { clear(); setTab('all') }}>Clear filters</Button>}>Try removing a filter, or clear all to see your {plural(all.length, 'item')}.</Empty></section>
              : <DataTable className="grid-wrap--box" label="Items waiting" columns={[...(viewer ? [] : [{ name: 'Select', width: '48px', node: <input type="checkbox" className="tick" aria-label={`Select all ${free.length} unflagged items`} checked={allOn} ref={(el) => { if (el) el.indeterminate = chosen.length > 0 && !allOn }} onChange={() => setPicked(allOn ? [] : free.map((i) => i.id))} /> }]), { name: 'Item', width: '38%' }, { name: 'Due', width: '90px' }, { name: 'Step', width: '80px' }, { name: 'Flags' }, { name: 'Amount', right: true }, { name: 'Path', hide: true, width: '52px' }]}
                foot={<tr>{!viewer && <td />}<td colSpan={4}>Total · {plural(list.length, 'item')}</td><td className="is-right">{inr(sum(list))}</td><td /></tr>}>
                <tbody>{list.map((i, k) => { const g = group(i), f = flagOf(i, me), on = chosen.includes(i), show = preview === i.id, rule = itemRule(i); return (
                  <Fragment key={i.id}>{(k === 0 || group(list[k - 1]) !== g) && <tr className="grid__group"><th colSpan={cols} scope="colgroup">{g}</th></tr>}
                    <tr className={on || show ? 'is-selected' : ''}>{!viewer && <Cell><input type="checkbox" className="tick" aria-label={flagged(i) ? `${i.name} is flagged. Open it to approve.` : `Select ${i.name}, ${inr(i.amount)}`} disabled={flagged(i)} checked={on} onChange={() => setPicked(on ? picked.filter((p) => p !== i.id) : [...picked, i.id])} /></Cell>}
                      <Cell><Link className="grid__link" to={`/approvals/${i.id}`}><TwoLine title={i.name} sub={noteOf(i)} /></Link></Cell><Cell label="Due">{i.valueDate ? <Badge tone={i.valueDate <= TODAY ? 'warning' : 'neutral'}>{i.valueDate <= TODAY ? 'Today' : shortDay(i.valueDate)}</Badge> : '—'}</Cell><Cell label="Step">{i.step + 1} of {rule.steps.length}</Cell><Cell label="Flags">{f ? <Badge tone={f[0]}>{f[1]}</Badge> : <span className="sr-only">None</span>}</Cell><Cell label="Amount" right>{i.amount ? inr(i.amount) : '—'}</Cell>
                      <Cell><button type="button" className="icon-btn" aria-label={`${show ? 'Hide' : 'Show'} who approves ${i.name}`} aria-expanded={show} onClick={() => setPreview(show ? null : i.id)}>{show ? <CaretDownIcon size={16} /> : <CaretRightIcon size={16} />}</button></Cell></tr>
                    {show && <tr className="grid__open"><td colSpan={cols}><ApprovalPath item={i} me={me} rule={`${rule.text}${i.hint ? ` ${i.hint.lead}` : ''}`}><div><Button size="md" hierarchy="secondary" onClick={() => go(`/approvals/${i.id}`)}>Open {i.kind === 'salary' ? 'file' : i.kind === 'payee' ? 'payee' : i.kind === 'admin' ? 'change' : i.kind === 'sweep' ? 'sweep' : 'payment'}</Button></div></ApprovalPath></td></tr>}</Fragment>) })}</tbody>
              </DataTable>}
            {!viewer && <p className="body-sm">{director ? 'Payments above ₹25,00,000 are signed with your DSC.' : left.length ? 'Flagged items need to be opened one by one.' : ''}{filtered ? ` Showing ${list.length} of ${all.length}. Clear the filter to see everything.` : ''}</p>}
          </>}
      </div>
      {signing && <SignFlow items={chosen} onClose={() => setSigning(false)} onDone={(o) => { setSigning(false); setPicked([]); setResult(o); const t = outcomeText(o); if (t && !o.notSent.length) toast(t) }} />}
      {ask && <RejectModal items={chosen} onClose={() => setAsk(false)} onDone={() => { setAsk(false); setPicked([]) }} />}
    </>
  )
}

export function RejectModal({ items, onClose, onDone }: { items: Item[]; onClose: () => void; onDone: () => void }) {
  const [reason, setReason] = useState(''), [note, setNote] = useState(''), [error, setError] = useState<string>()
  const one = items.length === 1 ? items[0] : null, what = one ? (one.kind === 'salary' ? 'file' : one.kind === 'payee' ? 'beneficiary' : one.kind === 'admin' ? 'change' : one.kind === 'sweep' ? one.sweep!.how : 'payment') : `${items.length} items`
  const submit = () => {
    if (!reason) { setError('Choose a reason before you reject.'); return }
    if (reason === 'Other reason' && !note.trim()) { setError('Add a short note, so they know what’s wrong.'); return }
    reject(items.map((i) => i.id), reason, note.trim()); toast(one ? `${one.name} rejected. ${first(one.maker)} has been told.` : `${items.length} items rejected. Their makers have been told.`); onDone()
  }
  return (
    <Modal title={one ? `Reject this ${what}?` : `Reject ${what}?`} sub={one ? `${one.name}${one.amount ? ` · ${inr(one.amount)}` : ''}. ${first(one.maker)} sees your reason${one.kind === 'payment' ? ' and can start a new payment' : ''}.` : `${inr(sum(items))} in total. The same reason goes to everyone who made them.`} onClose={onClose}
      footer={<><Button size="md" hierarchy="secondary" onClick={onClose}>Cancel</Button><Button size="md" className="btn--danger" onClick={submit}>Reject {one ? what : items.length}</Button></>}>
      <ReasonForm reasons={REJECT_REASONS} reason={reason} onReason={(r) => { setReason(r); setError(undefined) }} note={note} onNote={(v) => { setNote(v); setError(undefined) }} error={error} />
    </Modal>
  )
}

/** "Approved by me" and "Rejected by me". */
export function Decided({ mode }: { mode: 'approved' | 'rejected' }) {
  const { me, access } = useMe(), { items, view } = useWork(), [q, setQ] = useState('')
  const viewer = access !== 'approver', ok = mode === 'approved'
  const whenOf = (i: Item) => (ok ? i.approvals.find((a) => viewer || a.who === me)?.at : i.decision?.at) ?? i.settledAt ?? 0
  const list = items.filter((i) => (ok ? i.approvals.some((a) => viewer || a.who === me) : (viewer || i.decision?.by === me) && !!i.decision)).filter((i) => [i.name, i.id].some((v) => v.toLowerCase().includes(q.trim().toLowerCase()))).sort((a, b) => whenOf(b) - whenOf(a))
  const { rows, pager } = usePages(list), title = ok ? 'Approved by me' : 'Rejected by me'
  return (
    <>
      <PageHead small crumbs={[['Approvals', '/approvals'], [title]]} title={title} meta={ok ? 'Everything you approved in the last 90 days, newest first' : 'Everything you rejected or sent back in the last 90 days, newest first'} />
      <section className="card">
        <div className="toolbar"><p className="body-sm">{plural(list.length, 'item')}</p><div className="toolbar__right"><SearchBox label="Search payee or reference" value={q} onChange={(v) => { setQ(v); pager.onPage(1) }} /></div></div>
        {view === 'loading' ? <Loading label="Loading items" /> : view === 'error' ? <LoadError what="your approvals" /> : !list.length ? <Empty icon={<CheckCircleIcon size={24} />} title={q ? 'No items match' : ok ? 'Nothing approved yet' : 'Nothing rejected'}>{q ? 'Try another payee or reference.' : ok ? 'Items you approve show up here, with their status at the bank.' : 'Items you reject or send back show up here, with your reason.'}</Empty>
          : <><DataTable label={title} columns={[{ name: 'Item', width: '32%' }, { name: 'Amount', right: true }, { name: ok ? 'Approved' : 'Decided' }, ...(ok ? [] : [{ name: 'Reason' }]), { name: 'Status now' }, { name: 'Action', hide: true, width: '80px' }]}>
            <tbody>{rows.map((i) => { const s = statusOf(i), w = whenOf(i); return <tr key={i.id}><Cell><TwoLine title={i.name} sub={i.id} /></Cell><Cell label="Amount" right>{i.amount ? inr(i.amount) : '—'}</Cell><Cell label={ok ? 'Approved' : 'Decided'}>{formatShortDate(w)}, {formatTime(w)}</Cell>{!ok && <Cell label="Reason">{i.decision?.reason}</Cell>}<Cell label="Status now"><Badge tone={s.tone}>{s.text}</Badge></Cell><Cell right><Link className="btn btn--link btn--sm" to={`/approvals/${i.id}`} aria-label={`View ${i.name}`}>View</Link></Cell></tr> })}</tbody>
          </DataTable><Pager {...pager} /></>}
      </section>
    </>
  )
}
