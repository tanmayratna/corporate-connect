import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ArrowsLeftRightIcon, ClockIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, StatusIcon } from '../components/ui'
import { Cell, DataTable, Empty, LinkButton, PageHead, Rows, Select, StepLayout, TwoLine } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { SubmitModal } from '../maker/SubmitModal'
import { formatShortDate, formatTime } from '../auth/format'
import { TODAY } from '../work/dates'
import { inr, inrShort, inWords, parseAmount } from '../work/money'
import { findItem, statusOf, submitSweep, sweepWaiting, useMe, useWork } from '../work/store'
import type { Item } from '../work/types'
import { available, cashAccount, cashText, CREDIT_RATE, howOf, moveCash, moveName, nextSweep, shortfalls, usable } from './cash'
import type { Cash, CashId } from './cash'

export function Sweeps() {
  const { cash, items } = useWork(), go = useNavigate(), plan = nextSweep(cash), list = items.filter((i) => i.sweep), paused = cash.accounts.find((a) => a.id !== 'ho' && a.frozen)
  return (
    <>
      <PageHead small title="Sweeps and pooling" meta="Money that moves between your own accounts" actions={<Button size="md" onClick={() => go('/sweeps/new')}><ArrowsLeftRightIcon size={16} />Plan a sweep</Button>} />
      <section className="card"><div className="row-between"><div><h2>Friday’s sweep</h2><p>Runs on its own every week.</p></div><Badge tone="success">On</Badge></div>
        <Rows items={[['From', plan.from.map(cashText).join('  ·  ')], ['Into', cashText(cashAccount(cash, 'ho'))], ['How much', 'Everything that is available'], ['Next one', `Fri 1 Jan 2027, 7:00 pm  ·  about ${inrShort(plan.amount)}`], paused && ['Paused', `${paused.name}, frozen by the bank`]]} />
        <p className="body-sm">To change the schedule, ask Lumen Bank. You can always run a one-off sweep from here.</p></section>
      <section className="card"><h2>One-off sweeps</h2>
        {list.length ? <DataTable label="One-off sweeps" columns={[{ name: 'Sweep', width: '36%' }, { name: 'Asked' }, { name: 'Status' }, { name: 'Amount', right: true }]}><tbody>{list.map((i) => { const s = statusOf(i); return <tr key={i.id}><Cell><Link className="grid__link" to={`/sweeps/${i.id}`}><TwoLine title={i.name} sub={`Into ${i.to} · ${i.id}`} /></Link></Cell><Cell label="Asked">{formatShortDate(i.submittedAt)}, {formatTime(i.submittedAt)}</Cell><Cell label="Status"><Badge tone={s.tone} dot>{s.text}</Badge></Cell><Cell label="Amount" right>{inr(i.amount)}</Cell></tr> })}</tbody></DataTable>
          : <Empty icon={<ArrowsLeftRightIcon size={24} />} title="No one-off sweeps yet">Plan one when an account needs money before Friday.</Empty>}</section>
    </>
  )
}

type Draft = { from: CashId; to: CashId; amount: string; why: string }
const WHY = ['Cover tomorrow’s payments', 'Pay down cash credit', 'Keep money in one place', 'Other']
/** What both accounts look like once the money has moved. */
function After({ cash, d, amount }: { cash: Cash; d: Draft; amount: number }) {
  const next = moveCash(cash, d.from, d.to, amount), short = shortfalls(next).find((s) => s.account.id === d.to), was = shortfalls(cash).some((s) => s.account.id === d.to), line = (id: CashId) => `${inr(available(cashAccount(cash, id)))}  →  ${inr(available(cashAccount(next, id)))}`
  return <><Rows compact items={[[`${cashAccount(cash, d.from).name}, available`, line(d.from)], [`${cashAccount(cash, d.to).name}, available`, line(d.to)], d.from === 'credit' && ['Interest', `About ${inrShort(Math.round((amount * CREDIT_RATE) / 100 / 365))} a day at ${CREDIT_RATE}% a year`]]} />
    {short ? <InlineAlert tone="warning" title={`${short.account.name} would still be short by ${inr(short.amount)}`}>Move more, or plan a second one from another account.</InlineAlert> : was && <InlineAlert tone="success" title={`This covers ${cashAccount(cash, d.to).name} for tomorrow`}>It has enough for everything that is waiting for approval.</InlineAlert>}</>
}

export function NewSweep() {
  const { cash, open } = useWork(), { me } = useMe(), [params] = useSearchParams(), go = useNavigate()
  const gapOf = (to: CashId) => shortfalls(cash).find((s) => s.account.id === to)?.amount
  const sources = cash.accounts.filter((a) => a.group !== 'other' && !a.frozen && usable(cash, a) > 0), targets = cash.accounts.filter((a) => a.group === 'current')
  const [d, setD] = useState<Draft>(() => {
    const to = targets.find((a) => a.id === params.get('to'))?.id ?? 'ho', from = sources.find((a) => a.id === params.get('from') && a.id !== to)?.id ?? sources.find((a) => a.id !== to)?.id ?? 'surat'
    return { from, to, amount: inr(Math.max(0, usable(cash, cashAccount(cash, from)))).slice(1), why: gapOf(to) ? WHY[0] : WHY[2] }
  })
  const [step, setStep] = useState(open === 'sweep-review' || open === 'submit' ? 2 : 1), [ask, setAsk] = useState(open === 'submit'), [tried, setTried] = useState(false), [done, setDone] = useState<string>()
  const item = findItem(done), from = cashAccount(cash, d.from), to = cashAccount(cash, d.to), amount = parseAmount(d.amount), has = Number.isFinite(amount) && amount > 0, max = Math.max(0, usable(cash, from)), gap = gapOf(d.to), busy = sweepWaiting((s) => s.from === d.from), name = moveName(from, d.to)
  const set = (patch: Partial<Draft>) => { const next = { ...d, ...patch }; if (patch.to && patch.to === next.from) next.from = sources.find((a) => a.id !== patch.to)?.id ?? next.from; if (next.from !== d.from) next.amount = inr(Math.max(0, usable(cash, cashAccount(cash, next.from)))).slice(1); setD(next) }
  const error = has && amount > max ? `${from.name} can release up to ${inr(max)}.` : tried && !has ? 'Enter an amount, like 1,24,10,400.00' : undefined
  const preview: Item = { id: '', kind: 'sweep', name, amount: has ? amount : 0, maker: me, status: 'waiting', step: 0, approvals: [], createdAt: 0, submittedAt: 0, valueDate: TODAY, method: 'RTGS', account: 'main', sweep: { from: d.from, to: d.to, how: howOf(d.from, d.to) }, events: [] }
  const review = () => { if (!has || amount > max || busy) { setTried(true); return } setStep(2); window.scrollTo(0, 0) }
  return (
    <>
      <PageHead crumbs={[['Sweeps and pooling', '/sweeps'], [item ? 'Submitted' : step === 2 ? 'Review' : 'Plan a sweep']]} title={item ? 'Sent for approval' : step === 2 ? 'Review' : 'Plan a sweep'} meta={item ? item.id : step === 2 ? 'Check the details before it goes to Mr. Sharma' : 'Move money between your own accounts, once'} />
      <StepLayout steps={['Accounts and amount', 'Review', 'Submitted']} step={item ? 3 : step}>
        {item ? <><section className="card"><div className="done"><StatusIcon tone="success"><ClockIcon size={24} /></StatusIcon><h2>Sent to Mr. Sharma for approval</h2><p>{inr(item.amount)} moves into {to.name} as soon as it’s approved. Nothing has moved yet.</p></div><Rows items={[['From', cashText(from)], ['Into', cashText(to)], ['Why', item.purpose]]} /></section>
          <div className="stepper__wide"><ApprovalPath item={item} me={me} title="Where it is now" /><div className="page__foot"><p>You’ll get a notification when Mr. Sharma decides.</p><div className="row-actions"><LinkButton size="lg" to="/cash">Back to cash position</LinkButton><LinkButton size="lg" hierarchy="primary" to={`/sweeps/${item.id}`}>View it</LinkButton></div></div></div></>
          : step === 2 ? <><section className="card"><div><h2>Review</h2><p>Mr. Sharma sees exactly what you see here.</p></div><div className="total"><small>{name}</small><strong>{inr(amount)}</strong><p>{inWords(amount)}</p></div>
            <Rows items={[['From', cashText(from)], ['Into', cashText(to)], ['When', 'As soon as Mr. Sharma approves'], ['Why', d.why]]} /><After cash={cash} d={d} amount={amount} /></section>
            <div className="stepper__wide"><ApprovalPath item={preview} me={me} draft /><div className="page__foot"><p>You’ll confirm with your transaction password and an OTP.</p><div className="row-actions"><Button hierarchy="secondary" onClick={() => setStep(1)}>Back</Button><Button onClick={() => setAsk(true)}>Submit for approval</Button></div></div></div></>
            : <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); review() }}>
              <div><h2>Accounts and amount</h2><p>Money only moves between Sharma Textiles’ own accounts.</p></div>
              <div className="cols">
                <Select label="From" value={d.from} onPick={(v) => set({ from: v as CashId })} options={sources.filter((a) => a.id !== d.to).map((a): [string, string] => [a.id, cashText(a)])} hint={`${inr(max)} ${d.from === 'credit' ? 'you can draw' : 'you can move'}`} />
                <Select label="Into" value={d.to} onPick={(v) => set({ to: v as CashId })} options={targets.map((a): [string, string] => [a.id, cashText(a)])} hint={gap ? `Short by ${inr(gap)} for tomorrow` : `${inr(available(to))} available`} />
              </div>
              <div className={`field${error ? ' field--error' : ''}`}><label className="field__label" htmlFor="sweep-amount">Amount</label>
                <div className="field__box"><span className="field__prefix">₹</span><input id="sweep-amount" className="field__input" inputMode="decimal" autoComplete="off" aria-invalid={error ? true : undefined} aria-describedby="sweep-note" value={d.amount} onChange={(e) => set({ amount: e.target.value })} onBlur={() => { if (has) set({ amount: inr(amount).slice(1) }) }} /></div>
                <p id="sweep-note" className="field__hint" aria-live="polite">{error ?? (has ? inWords(amount) : 'How much to move')}</p></div>
              <div className="picks"><button type="button" className="pick" onClick={() => set({ amount: inr(max).slice(1) })}><strong>{inr(max)}</strong><small>Everything {d.from === 'credit' ? 'you can draw' : `in ${from.name}`}</small></button>{gap && gap < max && <button type="button" className="pick" onClick={() => set({ amount: inr(gap).slice(1) })}><strong>{inr(gap)}</strong><small>Just the gap</small></button>}</div>
              <Select label="Why" value={d.why} onPick={(why) => set({ why })} options={WHY} />
              {busy && <InlineAlert tone="warning" title={`${from.name} already has one waiting for Mr. Sharma`} action={<Link className="btn btn--link btn--sm" to={`/sweeps/${busy.id}`}>Open it</Link>}>Withdraw that one first, or pick another account.</InlineAlert>}
              {has && amount <= max && !busy && <After cash={cash} d={d} amount={amount} />}
              <div className="card__foot"><Button hierarchy="secondary" onClick={() => go(-1)}>Back</Button><Button type="submit" disabled={!!busy}>Continue to review</Button></div>
            </form>}
      </StepLayout>
      {ask && !item && <SubmitModal title={`Submit ${inr(amount)} for approval?`} sub={`${name} into ${cashText(to)}`} saved="No money has moved." rows={[['Goes to', 'Rakesh Sharma, Director'], ['Money moves', 'As soon as Mr. Sharma approves']]} onClose={() => setAsk(false)} onOk={() => { setDone(submitSweep(d.from, d.to, amount, d.why)); setAsk(false); window.scrollTo(0, 0) }} />}
    </>
  )
}
