import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { BankIcon, CaretDownIcon, CheckCircleIcon, ClockIcon, FileCsvIcon, ArrowsLeftRightIcon, QuestionIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, NoteButton } from '../components/ui'
import type { Tone } from '../components/ui'
import { canDownload, Cell, DataTable, download, Empty, LinkButton, Loading, Modal, OptionCards, PageHead, Rows, TwoLine } from '../components/parts'
import { Hero, Tile } from '../app/widgets'
import { LoadError, Missing } from '../maker/Payments'
import { formatTime } from '../auth/format'
import { TODAY, weekDay } from '../work/dates'
import { inr, inrShort, inWords } from '../work/money'
import { csvCell } from '../work/salary'
import { setWork, sweepWaiting, toast, useWork } from '../work/store'
import { available, cashAccount, creditUsed, currentAccounts, moveName, nextSweep, shortfalls, totals, usable, waitingFrom, waysToCover } from './cash'
import type { Cash, CashAccount, CashId, Shortfall } from './cash'

export const NEXT_SWEEP = 'Fri, 7:00 pm'
/** The one line that says what is wrong with tomorrow, shared by Home and Cash position. */
export function ShortfallAlert({ cash, home }: { cash: Cash; home?: boolean }) {
  const list = shortfalls(cash)
  if (!list.length) return null
  const [s] = list, cause = s.causes[0], coming = sweepWaiting((x) => x.to === s.account.id), link = (text: string, to = `/cash/shortfall/${s.account.id}`) => <Link className="btn btn--link btn--sm" to={to}>{text}</Link>
  if (list.length > 1) return <InlineAlert tone="warning" title={`${list.length} accounts will be short tomorrow, 1 Jan`} action={link('See both shortfalls')}>{list.map((x) => `${x.account.name} needs ${inrShort(x.amount)} more for ${x.causes[0].purpose}.`).join(' ')}</InlineAlert>
  if (coming && coming.amount >= s.amount) return <InlineAlert tone="info" title={`${inrShort(coming.amount)} for ${s.account.name} is waiting for Mr. Sharma`} action={link(`See the ${coming.sweep!.how}`, `/sweeps/${coming.id}`)}>{s.account.name} is still short by {inrShort(s.amount)} for tomorrow’s {cause.purpose.replace('the ', '')} until it’s approved.</InlineAlert>
  return <InlineAlert tone="warning" title={`${s.account.name} is short by ${inrShort(s.amount)} for tomorrow’s ${cause.purpose.replace('the ', '')}`} action={link('Fix the shortfall')}>{home ? 'Salaries are due tomorrow, Fri 1 Jan. Friday’s sweep runs at 7 pm, after salaries have left.' : `${cause.needs} needs ${inrShort(cause.amount)} on 1 Jan. ${s.account.name} has ${inrShort(available(s.account))} available.`}</InlineAlert>
}
export const waitingNote = (c: Cash) => { const [a, b] = c.outgoing; return !a ? 'Nothing is waiting' : b ? `${a.kind} and ${b.kind}, both due 1 Jan` : `${a.title} with ${a.with}` }
export const holdsText = (c: Cash) => { const t = totals(c), frozen = currentAccounts(c).find((a) => a.frozen); return frozen ? `${inrShort(frozen.ledger)} in ${frozen.name} can’t be used while it is frozen` : `Ledger ${inrShort(t.ledger)} · ${inrShort(t.ledger - t.available)} in uncleared cheques and holds` }

const HELP = (c: Cash): Record<string, string> => { const list = currentAccounts(c), sum = (k: 'cheques' | 'held') => inrShort(list.reduce((n, a) => n + a[k], 0)); return {
  Ledger: 'Ledger is every entry the bank has posted, including cheques that haven’t cleared.', Available: `Available is what you can pay out now: ledger minus uncleared cheques (${sum('cheques')}) and money the bank holds (${sum('held')}).`,
  'Waiting for approval': 'Payments someone has started that nobody has approved yet.', 'Usable after pending': 'Available minus everything that is waiting for approval.' } }
const noteOf = (a: CashAccount) => `•••• ${a.last4} · ${a.group === 'credit' ? `used ${inrShort(-a.ledger)}` : a.note}`

function AccountsTable({ cash }: { cash: Cash }) {
  const { open } = useWork(), help = HELP(cash), t = totals(cash)
  const col = (name: string, width?: string) => ({ name, right: true, width, node: <span className="th-help">{name}<NoteButton className="icon-btn icon-btn--tiny" start={open === `help-${name}`} label={`What ${name.toLowerCase()} means`} note={help[name]}><QuestionIcon size={14} /></NoteButton></span> })
  const status = (a: CashAccount): [Tone, string] => { const s = sweepWaiting((x) => x.from === a.id); return a.group === 'credit' ? ['neutral', `${creditUsed(cash)}% used`] : a.group === 'other' ? ['neutral', 'Display only'] : a.frozen ? ['danger', 'Frozen: debits blocked'] : usable(cash, a) < 0 ? ['warning', 'Short'] : s ? ['info', 'Sweep waiting'] : ['success', 'Healthy'] }
  const row = (a: CashAccount) => { const u = usable(cash, a), other = a.group === 'other', [tone, text] = status(a); return (
    <tr key={a.id}><Cell><TwoLine title={a.name} sub={noteOf(a)} /></Cell><Cell label="Ledger" right>{inr(a.ledger)}</Cell><Cell label="Available" right>{inr(available(a))}</Cell><Cell label="Waiting for approval" right>{other ? '—' : inr(waitingFrom(cash, a.id))}</Cell><Cell label="Usable after pending" right className={u < 0 ? 'is-warn' : ''}>{other ? '—' : inr(u)}</Cell><Cell label="Status"><Badge tone={tone}>{text}</Badge></Cell></tr>) }
  return (
    <section className="card" id="cash-accounts" tabIndex={-1}>
      <div><h2>Accounts</h2><p>Usable after pending is what you can still pay out today once everything waiting for approval goes through.</p></div>
      <DataTable className="grid-wrap--tips" label="Accounts" columns={[{ name: 'Account', width: '19.5%' }, col('Ledger', '14%'), col('Available', '13.5%'), col('Waiting for approval', '18%'), col('Usable after pending', '18.5%'), { name: 'Status', width: '16.5%' }]}>
        {([['current', 'Current accounts'], ['credit', 'Working capital'], ['other', 'Other banks · display only']] as const).map(([group, name]) => <tbody key={group}>
          <tr className="grid__group"><th colSpan={6} scope="colgroup">{name}</th></tr>{cash.accounts.filter((a) => a.group === group).map(row)}
          {group === 'current' && <tr className="grid__total"><Cell>Total, current accounts</Cell><Cell label="Ledger" right>{inr(t.ledger)}</Cell><Cell label="Available" right>{inr(t.available)}</Cell><Cell label="Waiting for approval" right>{inr(t.waiting)}</Cell><Cell label="Usable after pending" right>{inr(t.usable)}</Cell><td /></tr>}
        </tbody>)}
      </DataTable>
    </section>
  )
}

const TreeRow = ({ a, note, children }: { a: CashAccount; note: string; children?: ReactNode }) => <div className="tree__row">{children}<span className="tree__icon"><BankIcon size={14} /></span><TwoLine title={a.name} sub={`•••• ${a.last4} · ${note}`} /><b>{inr(available(a))}</b></div>
function Funding({ cash }: { cash: Cash }) {
  const [open, setOpen] = useState(true), ho = cashAccount(cash, 'ho')
  return (
    <section className="card"><div><h2>Which account funds which</h2><p>Collections sweep into HO Current every Friday at 7 pm.</p></div>
      <div className="tree"><TreeRow a={ho} note="pays salaries and vendors"><button type="button" className="icon-btn" aria-expanded={open} aria-controls="tree-kids" aria-label={`${open ? 'Hide' : 'Show'} the accounts that fund HO Current`} onClick={() => setOpen(!open)}><CaretDownIcon size={16} className={open ? '' : 'is-turned'} /></button></TreeRow>
        <ul id="tree-kids" hidden={!open}>{([['surat', 'all to HO, Fri 7 pm'], ['ahmedabad', 'all to HO, Fri 7 pm'], ['credit', 'HO surplus at 8 pm']] as [CashId, string][]).map(([id, note]) => { const a = cashAccount(cash, id); return <li key={id}><TreeRow a={a} note={a.frozen ? 'sweep paused, frozen by the bank' : note} /></li> })}</ul></div>
    </section>
  )
}

export function CashPosition() {
  const { cash, view, open } = useWork(), t = totals(cash), credit = cashAccount(cash, 'credit'), frozen = currentAccounts(cash).find((a) => a.frozen), [letter, setLetter] = useState(open === 'freeze')
  const when = `${weekDay(TODAY).replace(',', '')}, ${formatTime(cash.at)}`
  const xls = () => download('cash-position-31-dec-2026.csv', [['Cash position', `As of ${when} IST`], ['Account', 'Number ends', 'Ledger', 'Available', 'Waiting for approval', 'Usable after pending'], ...cash.accounts.map((a) => [a.name, a.last4, String(a.ledger), String(available(a)), a.group === 'other' ? '' : String(waitingFrom(cash, a.id)), a.group === 'other' ? '' : String(usable(cash, a))])].map((r) => r.map(csvCell).join(',')).join('\r\n'))
  const toTable = () => { const el = document.getElementById('cash-accounts'); el?.scrollIntoView({ block: 'start' }); el?.focus({ preventScroll: true }) }
  const head = <PageHead small title="Cash position" meta={view === 'loading' ? 'Getting today’s balances…' : <><ClockIcon size={14} className="meta-icon" />{cash.stale ? `Balances may be out of date (last updated ${formatTime(cash.at)})` : `Balances as of ${when}`}</>} actions={canDownload && <Button size="md" hierarchy="secondary" disabled={view !== 'ok'} onClick={xls}>Export to Excel</Button>} />
  if (view === 'loading') return <>{head}<section className="card"><Loading label="Getting today’s balances" rows={9} /></section></>
  if (view === 'error') return <>{head}<section className="card"><LoadError what="your balances" /></section></>
  const plan = nextSweep(cash), names = plan.from.map((a) => a.name.split(' ')[0])
  return (
    <>
      {head}
      {cash.stale && <InlineAlert tone="warning" title="We can’t reach the bank’s records right now" action={<button type="button" className="btn btn--link btn--sm" onClick={() => { setWork({ cash: { ...cash, at: Date.now(), stale: undefined } }); toast('Balances are up to date.') }}>Refresh</button>}>You’re seeing balances from {formatTime(cash.at)}. Payments you start still go for approval as usual.</InlineAlert>}
      {frozen && <InlineAlert tone="danger" title={`${frozen.name} is frozen by the bank`} action={<button type="button" className="btn btn--link btn--sm" onClick={() => setLetter(true)}>Read the bank’s message</button>}>Money can come in, but nothing can go out of it, so Friday’s sweep from it is paused too.</InlineAlert>}
      <ShortfallAlert cash={cash} />
      <div className="grid-2">
        <Hero title="Usable after pending" value={inrShort(t.usable)} note="today" foot={`Available ${inrShort(t.available)} minus ${inrShort(t.waiting)} waiting for approval`} to="" onView={toTable} />
        <Hero title="Available balance" value={inrShort(t.available)} note={`${currentAccounts(cash).filter((a) => !a.frozen).length} accounts`} foot={holdsText(cash)} to="" onView={toTable} />
      </div>
      <div className="grid-3"><Tile title="Waiting for approval" value={inrShort(t.waiting)} note={waitingNote(cash)} /><Tile title="Cash credit you can draw" value={inrShort(available(credit))} note={`of ${inrShort(credit.limit!)} drawing power`} /><Tile title="Next sweep" value={NEXT_SWEEP} note={frozen ? `${names.join(' and ')} only. ${frozen.name.split(' ')[0]} is paused` : `${names.join(' and ')} into HO Current`} /></div>
      <AccountsTable cash={cash} />
      <div className="grid-2 grid-2--top"><Funding cash={cash} />
        <section className="card"><div><h2>What each balance means</h2><p>The same words are used on every screen.</p></div><Rows items={[['Ledger', 'All posted entries'], ['Available', 'Ledger less cheques and holds'], ['Waiting for approval', 'Started, not yet approved'], ['Usable after pending', 'Available less what waits']]} /></section></div>
      {letter && frozen && <Modal title={`Message about ${frozen.name}`} sub="From Lumen Bank · 31 Dec 2026" onClose={() => setLetter(false)} footer={<Button size="md" onClick={() => setLetter(false)}>Close</Button>}>
        <p>We’ve stopped debits from account •••• {frozen.last4}. Deposits still arrive as usual. Payments, sweeps and standing instructions out of this account won’t run until the freeze is lifted.</p><p>Call your relationship manager to find out what the bank needs from you.</p></Modal>}
    </>
  )
}

export function ShortfallPage() {
  const { id } = useParams(), { cash } = useWork(), list = shortfalls(cash), s = list.find((x) => x.account.id === id), account = cash.accounts.find((a) => a.id === id)
  if (!account) return <Missing what="account" to="/cash" />
  const crumbs: [string, string?][] = [['Cash position', '/cash'], [`${account.name} shortfall`]]
  if (!s) return <><PageHead small crumbs={crumbs} title={`${account.name} has enough for tomorrow`} /><section className="card"><Empty tone="success" icon={<CheckCircleIcon size={24} />} title="Nothing to cover" action={<LinkButton to="/cash">Back to cash position</LinkButton>}>{account.name} has {inr(available(account))} available, and {inr(waitingFrom(cash, account.id))} is waiting for approval.</Empty></section></>
  return <Shortage key={s.account.id} s={s} all={list} cash={cash} crumbs={crumbs} />
}
function Shortage({ s, all, cash, crumbs }: { s: Shortfall; all: Shortfall[]; cash: Cash; crumbs: [string, string?][] }) {
  const ways = waysToCover(cash, s), go = useNavigate(), [pick, setPick] = useState<CashId | undefined>(ways[0]?.id), coming = sweepWaiting((x) => x.to === s.account.id), way = ways.find((w) => w.id === pick), { account } = s
  const friday = cashAccount(cash, 'surat'), sweepIn = account.id === 'ho' && !friday.frozen && available(friday) > 0
  return (
    <>
      <PageHead small crumbs={crumbs} title={`${account.name} is short for tomorrow`} meta={<><ClockIcon size={14} className="meta-icon" />Worked out at {formatTime(cash.at)} from today’s balance and what is waiting for approval</>} />
      {all.length > 1 && <nav className="linktabs" aria-label="Accounts that are short">{all.map((x) => <Link key={x.account.id} to={`/cash/shortfall/${x.account.id}`} aria-current={x === s ? 'page' : undefined}>{x.account.name}, {inrShort(x.amount)}</Link>)}</nav>}
      <div className="grid-2">
        <section className="card"><div><h2>The gap</h2><p>{account.name} · •••• {account.last4}</p></div>
          <div className="total total--big"><small>Short on Fri 1 Jan</small><strong>{inrShort(s.amount)}</strong><p>{inWords(s.amount)}</p></div>
          <Rows items={[[`Available in ${account.name} now`, inr(available(account))], ['Needed by 9:00 am on 1 Jan', inr(s.needed)], ['Short by', inr(s.amount)]]} /></section>
        <section className="card"><div><h2>What causes it</h2><p>Payments going out of {account.name} before money comes in.</p></div>
          <ul className="feed feed--plain feed--open">{s.causes.map((o) => <li key={o.id}><FileCsvIcon size={16} /><TwoLine title={`${o.title}${o.rows ? ` · ${o.rows}` : ''}`} sub={`Goes Fri 1 Jan, 9:00 am · with ${o.with}`} /><b className="is-warn">{inr(-o.amount)}</b></li>)}
            {sweepIn && <li><ArrowsLeftRightIcon size={16} /><TwoLine title={`Friday’s sweep from ${friday.name}`} sub={`Fri 1 Jan, 7:00 pm · arrives after ${s.causes[0].purpose} leave`} /><b className="is-good">+{inr(available(friday))}</b></li>}</ul>
          <p className="body-sm">Nothing else is due in or out of {account.name} before 9:00 am tomorrow.</p></section>
      </div>
      {coming ? <InlineAlert tone="info" title={`${coming.name}, ${inr(coming.amount)}, is waiting for Mr. Sharma`} action={<Link className="btn btn--link btn--sm" to={`/sweeps/${coming.id}`}>Open it</Link>}>{coming.amount >= s.amount ? 'It covers the gap once it’s approved.' : `It covers part of the gap. ${inr(s.amount - coming.amount)} is still short after it.`}</InlineAlert> : null}
      {!(coming && coming.amount >= s.amount) && <>
        <section className="card"><div><h2>How to cover it</h2><p>Pick one. Whatever you pick goes to Rakesh Sharma for approval before any money moves.</p></div>
          {ways.length ? <Fragment><OptionCards label="Ways to cover the gap" hideLabel name="way" value={pick} onPick={setPick} options={ways.map((w, k) => { const busy = !!sweepWaiting((x) => x.from === w.id); return { id: w.id, title: w.title, note: w.note, off: busy, foot: busy ? 'Already waiting for Mr. Sharma' : w.enough ? (k === 0 ? 'Suggested' : 'Enough on its own') : 'Not enough alone' } })} />
            {way && !way.enough && <p className="body-sm">This leaves {inr(s.amount - way.max)} still short, so you’ll need a second one too.</p>}</Fragment> : <p>None of your other accounts has money to move right now. Ask Rakesh Sharma to hold a payment, or bring money in from outside.</p>}</section>
        <div className="page__foot"><p>Lumen Bank only suggests. Nothing moves until it is approved.</p><div className="row-actions"><LinkButton size="lg" to="/cash">Back</LinkButton>{way && <Button onClick={() => go(`/sweeps/new?from=${way.id}&to=${account.id}`)}>{moveName(cashAccount(cash, way.id), account.id)}</Button>}</div></div>
      </>}
    </>
  )
}
