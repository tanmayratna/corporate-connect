import { Link, useNavigate } from 'react-router'
import type { ReactNode } from 'react'
import { CheckCircleIcon, PaperPlaneTiltIcon, PlusIcon, ReceiptIcon, StorefrontIcon, UploadSimpleIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert } from '../components/ui'
import type { Tone } from '../components/ui'
import { Empty, LinkButton, Loading } from '../components/parts'
import { LoadError } from '../maker/Payments'
import { formatTime } from '../auth/format'
import { daysFrom, dueText, shortDay, TODAY } from '../work/dates'
import { count, inr, inrShort, plural } from '../work/money'
import { first } from '../work/matrix'
import type { PersonId } from '../work/matrix'
import { emptyTax, flagged, linkFor, problemRows, queueFor, setWork, startPayment, statusOf, useMe, useWork } from '../work/store'
import type { Item } from '../work/types'

const MONTHS: [string, number][] = [['Jul', 180], ['Aug', 240], ['Sep', 208], ['Oct', 320], ['Nov', 272], ['Dec', 360]]
const TOP: [string, string, number][] = [['Patel Yarns', 'Yarn supplier', 4850000], ['Gupta Machinery', 'Capital equipment', 4000000], ['Gujarat Silk Mills', 'Silk', 2310000], ['Vasant Fabrics', 'Grey cloth', 1250000], ['Kaveri Cotton Traders', 'Raw cotton', 980000]]

function BarCard({ title, unit, stats }: { title: string; unit: string; stats: [string, string][] }) {
  return (
    <section className="card chart">
      <div className="row-between"><h2>{title}</h2><p className="body-sm">Last 6 months</p></div>
      <p className="body-sm">{unit}, by count</p>
      <div className="bars" role="img" aria-label={`${unit} by month: ${MONTHS.map(([m, n]) => `${m} ${n}`).join(', ')}`}>
        <div className="bars__grid" aria-hidden="true">{[400, 300, 200, 100, 0].map((n) => <span key={n}>{n}</span>)}</div>
        <div className="bars__plot" aria-hidden="true">{MONTHS.map(([m, n]) => <div key={m} className="bars__col"><div className="bars__hit"><i style={{ height: `${n / 4}%` }}><b>{m} · {n}</b></i></div><span>{m}</span></div>)}</div>
      </div>
      <dl className="chart__stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  )
}
const Hero = ({ title, value, note, foot, to }: { title: string; value: string; note: string; foot: string; to: string }) => <section className="hero"><div><h2>{title}</h2><p><strong>{value}</strong> {note}</p></div><footer><span>{foot}</span><Link to={to} aria-label={`View ${title.toLowerCase()}`}>View</Link></footer></section>
const Tile = ({ title, value, note }: { title: string; value: string; note: string }) => <section className="card tile"><h2>{title}</h2><strong>{value}</strong><p>{note}</p></section>
type Line = { id: string; name: string; note: string; tone: Tone; tag: string; amount: string; to: string }
const List = ({ title, all, to, lines }: { title: string; all: string; to: string; lines: Line[] }) => (
  <section className="card"><div className="row-between"><h2>{title}</h2><Link className="btn btn--link btn--sm" to={to}>{all}</Link></div>
    <ul className="feed">{lines.map((l) => <li key={l.id}><Link to={l.to}><span className="two"><span>{l.name}</span><small>{l.note}</small></span><Badge tone={l.tone} dot>{l.tag}</Badge><b>{l.amount}</b></Link></li>)}</ul></section>
)
export const kindText = (i: Item) => (i.kind === 'salary' ? `Bulk salary · ${i.file!.rows} rows` : i.kind === 'tax' ? 'Tax' : i.kind === 'payee' ? 'Payee' : i.kind === 'admin' ? 'Admin change' : i.method)

export function Home() {
  const { user, me, access } = useMe(), work = useWork(), { items, files, accounts, view } = work, go = useNavigate()
  const hour = Number(formatTime(Date.now()).split(':')[0]) % 12 + (formatTime(Date.now()).endsWith('pm') ? 12 : 0)
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  const available = accounts.reduce((n, a) => n + a.balance, 0), upd = `Across ${accounts.length} current accounts · updated ${formatTime(Date.now())}`
  const queue = queueFor(access === 'viewer' ? 'arjun' as PersonId : me), queueSum = queue.reduce((n, i) => n + i.amount, 0)
  const maker = access === 'maker'
  const tabs: [string, string][] = maker ? [['My payments', '/payments'], ['Files', '/files'], ['Beneficiaries', '/beneficiaries']] : access === 'approver' ? [['Waiting for me', '/approvals'], ['Approved by me', '/approvals/approved'], ['Rejected by me', '/approvals/rejected']] : [['Approvals', '/approvals'], ['Payment history', '/payments']]
  const sum = (list: Item[]) => list.reduce((n, i) => n + i.amount, 0)
  const scheduled = items.filter((i) => i.status === 'scheduled'), returned = items.filter((i) => i.status === 'returned'), waiting = items.filter((i) => i.status === 'waiting' && i.amount > 0)
  let body: ReactNode
  if (view === 'loading') body = <section className="card"><Loading label="Loading your home page" rows={8} /></section>
  else if (view === 'error') body = <section className="card"><LoadError what="your home page" /></section>
  else if (maker) {
    const toFix = files.find((f) => !f.past && problemRows(f).length > 0), bad = toFix ? problemRows(toFix).length : 0, back = items.find((i) => i.status === 'sentback' && i.maker === me)
    const recent = [...items].filter((i) => i.kind !== 'payee' && i.kind !== 'admin' && i.maker === 'meena').sort((a, b) => b.events[0].at - a.events[0].at).slice(0, 5)
    body = <>
      {back ? <InlineAlert tone="warning" title={`${back.name} was sent back to you`} action={<Link className="btn btn--link btn--sm" to={linkFor(back)}>Open payment</Link>}>{first(back.decision!.by)}: {back.decision!.reason}{back.decision!.note ? `. “${back.decision!.note}”` : '.'}</InlineAlert>
        : toFix && <InlineAlert tone="warning" title={`${plural(bad, 'row')} in ${toFix.name} ${bad === 1 ? 'needs' : 'need'} fixing`} action={<Link className="btn btn--link btn--sm" to={`/files/${toFix.id}/fix`}>Fix rows</Link>}>Salaries are due {daysFrom(toFix.valueDate) === 1 ? 'tomorrow, ' : ''}{shortDay(toFix.valueDate)}. {toFix.stage === 'draft' ? 'The other rows are ready; send them for approval without waiting for these.' : `${toFix.sent!.length} rows went for approval; fix the rest and send them as a new file.`}</InlineAlert>}
      <div className="grid-2"><Hero title="Available balance" value={inrShort(available)} note="today" foot={upd} to="/accounts" /><Hero title="Sent this month" value="₹3,86,40,000" note="in 214 payments" foot="Includes supplier payments and salaries" to="/payments" /></div>
      <div className="grid-3"><Tile title="Waiting for approval" value={inrShort(sum(waiting))} note={plural(waiting.length, 'item')} /><Tile title="Scheduled" value={inrShort(sum(scheduled))} note={plural(scheduled.length, 'payment')} /><Tile title="Returned this month" value={inrShort(sum(returned))} note={returned.length ? `${plural(returned.length, 'payment')} · ${returned[0].name}` : 'No payments came back'} /></div>
      <Charts title="Payments sent" unit="Payments sent" stats={[['Sent in December', '₹3,86,40,000'], ['Received in December', '₹4,12,10,500'], ['Payments', '214'], ['Returned', '3']]} />
      <List title="My recent payments" all="View all" to="/payments" lines={recent.map((i) => { const s = statusOf(i); return { id: i.id, name: i.name, note: `${kindText(i)} · ${i.valueDate ? shortDay(i.valueDate) : ''}`, tone: s.tone, tag: s.text, amount: inr(i.amount), to: linkFor(i) } })} />
    </>
  } else {
    const flags = queue.filter((i) => i.hint && !i.hint.dismissed), hot = flags[0], dsc = queue.find((i) => i.approvals.length > 1 && i.valueDate === TODAY), soon = queue.filter((i) => i.valueDate && daysFrom(i.valueDate) === 1)
    const salary = items.find((i) => i.kind === 'salary' && i.status === 'waiting' && i.step === 0), director = me === 'rakesh' || me === 'vikram', money = queue.filter((i) => i.amount > 0), admin = queue.filter((i) => i.kind === 'admin')
    const mine = items.filter((i) => i.approvals.some((a) => a.who === me) && i.settledAt === undefined)
    const word = director ? 'Released' : 'Approved'
    body = <>
      {access === 'viewer' && <InlineAlert tone="info" title="You can view, not approve">Your role can’t make or approve payments. Ask Kiran Desai if that should change.</InlineAlert>}
      {access === 'approver' && (dsc && director ? <InlineAlert tone="warning" title={`${dsc.name}’s ${inrShort(dsc.amount)} ${dsc.method} is due today`} action={<Link className="btn btn--link btn--sm" to={`/approvals/${dsc.id}`}>Review payment</Link>}>{dsc.approvals.map((a) => (a.who === 'arjun' ? 'Arjun' : a.who === 'sunita' ? 'Sunita Rao' : first(a.who))).join(' and ')} have approved. It needs one more director, signed with your DSC.</InlineAlert>
        : hot ? <InlineAlert tone="warning" title={`${plural(flags.length, 'payment')} ${flags.length === 1 ? 'was' : 'were'} flagged by the risk check`} action={<Link className="btn btn--link btn--sm" to={`/approvals/${hot.id}`}>Review payment</Link>}>{hot.name}, {inr(hot.amount)}: {hot.hint!.reasons[0]}</InlineAlert>
          : director && salary && <InlineAlert tone="info" title={`Salaries of ${inrShort(salary.amount)} are due ${daysFrom(salary.valueDate!) === 1 ? 'tomorrow, ' : ''}${shortDay(salary.valueDate!)}`} action={<Link className="btn btn--link btn--sm" to={`/approvals/${salary.id}`}>Track the file</Link>}>The salary file is with Arjun now. It comes to you next.</InlineAlert>)}
      <div className="grid-2"><Hero title={access === 'viewer' ? 'Waiting for approval' : 'Waiting for your approval'} value={inrShort(queueSum)} note={`in ${plural(queue.length, 'item')}`} foot={queue[0]?.valueDate ? `${queue[0].name}: ${dueText(queue[0].valueDate).toLowerCase()}` : queue.length ? 'No value date' : 'You’re all caught up'} to="/approvals" />
        {admin.length > 0 ? <Hero title="Admin changes for you" value={count(admin.length)} note="from Kiran" foot="As second admin" to="/approvals?kind=admin" /> : <Hero title="Available balance" value={inrShort(available)} note="today" foot={upd} to="/accounts" />}</div>
      {director ? <div className="grid-3"><Tile title="Usable after pending" value={inrShort(available - sum(waiting))} note={`Available ${inrShort(available)}`} /><Tile title="Collections today" value="₹18,40,000" note="42 receipts" /><Tile title="Approved by you today" value={inrShort(sum(mine))} note={plural(mine.length, 'item')} /></div>
        : <div className="grid-3"><Tile title="Due tomorrow, 1 Jan" value={inrShort(sum(soon))} note={soon.length ? plural(soon.length, 'item') : 'Nothing due'} /><Tile title="Being sent now" value={count(items.filter((i) => i.status === 'sending').length)} note="At the bank" /><Tile title="Scheduled" value={inrShort(sum(scheduled))} note={plural(scheduled.length, 'payment')} /></div>}
      {!queue.length && access === 'approver' && <section className="card"><Empty tone="success" icon={<CheckCircleIcon size={24} />} title="You’re all caught up" action={<LinkButton to="/approvals/approved">See approval history</LinkButton>}>Nothing is waiting for your approval right now.</Empty></section>}
      <Charts title={access === 'viewer' ? 'Payments sent' : `${word} by you`} unit={access === 'viewer' ? 'Payments sent' : director ? 'Payments released' : 'Items approved'} stats={director ? [['Released in December', '₹2,14,60,000'], ['Payments', '38'], ['Sent back', '1'], ['Rejected', '0']] : access === 'viewer' ? [['Sent in December', '₹3,86,40,000'], ['Payments', '214'], ['Returned', '3']] : [['Approved in December', '₹3,62,10,000'], ['Items', '182'], ['Sent back', '6'], ['Rejected', '2']]} />
      {queue.length > 0 && <List title={access === 'viewer' ? 'Waiting for approval' : 'Waiting for your approval'} all={`View all ${queue.length}`} to="/approvals" lines={[...queue].sort((a, b) => b.amount - a.amount).slice(0, 5).map((i) => ({ id: i.id, name: i.name, note: `${kindText(i)} · ${i.kind === 'admin' ? 'requested by Kiran' : i.step ? 'approved by Arjun' : `from ${first(i.maker)}`}`, tone: flagged(i) ? 'danger' : i.valueDate && daysFrom(i.valueDate) <= 1 ? 'warning' : 'neutral', tag: flagged(i) ? (i.duplicate ? 'Possible duplicate' : 'Risk flag') : i.valueDate ? dueText(i.valueDate).replace('tomorrow, ', '') : kindText(i), amount: money.includes(i) ? inr(i.amount) : '—', to: `/approvals/${i.id}` }))} />}
    </>
  }
  return (
    <>
      <div className="page__head"><div><p className="page__meta">Thursday, 31 December</p><h1 className="heading-3">Good {part}, {user && first(me)}</h1></div>
        <div className="page__actions">{maker ? <Button size="md" onClick={() => { startPayment(); go('/payments/new') }}><PlusIcon size={16} />New payment</Button> : access === 'approver' && <LinkButton to="/approvals" hierarchy="primary"><CheckCircleIcon size={16} />Review approvals</LinkButton>}</div></div>
      {maker && <div className="row-actions quick"><Button size="sm" hierarchy="secondary" onClick={() => { setWork({ upload: null }); go('/files/new') }}><UploadSimpleIcon size={16} />Upload salary file</Button><Button size="sm" hierarchy="secondary" onClick={() => { startPayment(); go('/payments/new') }}><StorefrontIcon size={16} />Pay a supplier</Button><Button size="sm" hierarchy="secondary" onClick={() => { setWork({ tax: emptyTax() }); go('/tax/pay') }}><ReceiptIcon size={16} />Pay GST</Button></div>}
      <nav className="linktabs" aria-label="Home sections"><Link to="/home" aria-current="page">Overview</Link>{tabs.map(([t, to]) => <Link key={to} to={to}>{t}</Link>)}</nav>
      {body}
    </>
  )
}
function Charts(p: { title: string; unit: string; stats: [string, string][] }) {
  return <div className="split"><BarCard {...p} /><section className="card"><div className="row-between"><h2>Top beneficiaries</h2><p className="body-sm">December</p></div><ol className="feed feed--plain">{TOP.map(([n, about, a]) => <li key={n}><PaperPlaneTiltIcon size={16} /><span className="two"><span>{n}</span><small>{about}</small></span><b>{inrShort(a)}</b></li>)}</ol></section></div>
}

