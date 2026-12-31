import { useEffect, useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { CaretDownIcon, ClockIcon, PlusIcon, StorefrontIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Input, StatusIcon } from '../components/ui'
import { Empty, LinkButton, OptionCards, PageHead, Rows, Select, StepLayout } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { formatShortDate, formatTime } from '../auth/format'
import { addDays, fullDay, shortDay, TODAY, valueDay } from '../work/dates'
import { inr, inWords, parseAmount } from '../work/money'
import { afterArjun, LEI_FROM, METHODS, NEW_PAYEE_LIMIT, suggestMethod } from '../work/matrix'
import type { Method } from '../work/matrix'
import { confirmText, submitLock, actor, account, accountText, dailyLeft, findDuplicate, findItem, findPayee, itemRule, payeeBank, savePayDraft, setPayDraft, submitPayment, toast, useWork } from '../work/store'
import { myAccounts, myLimits, startPayment } from '../work/store'
import type { AccountId, Item, Payee } from '../work/types'
import { SubmitModal } from './SubmitModal'

const STEPS = ['Payee', 'Amount and method', 'Review']
const PURPOSES = ['Supplier payment', 'Freight', 'Warehouse rent', 'Capital equipment', 'Raw cotton, first order', 'Maintenance', 'Professional fees', 'Property tax', 'Monthly retainer']
export const DAYS = Array.from({ length: 15 }, (_, i) => addDays(TODAY, i))
const cooling = (p: Payee) => p.status === 'cooling' && (p.coolingUntil ?? 0) > Date.now()

function PayeePicker({ payees, onPick }: { payees: Payee[]; onPick: (p: Payee) => void }) {
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0)
  const id = useId(), q = text.trim().toLowerCase()
  const list = payees.filter((p) => [p.name, p.last4, p.ifsc].some((v) => v.toLowerCase().includes(q))).slice(0, 6)
  const keys = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); if (list.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length) }
    else if (e.key === 'Enter' && open && list[at]) { e.preventDefault(); onPick(list[at]) } else if (e.key === 'Escape') setOpen(false)
  }
  return (
    <div className="combo" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}>
      <Input label="Pay to" placeholder="Search beneficiaries" role="combobox" autoComplete="off" aria-expanded={open} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={open && list[at] ? `${id}-${at}` : undefined}
        value={text} onFocus={() => setOpen(true)} onClick={() => setOpen(true)} onKeyDown={keys} onChange={(e) => { setText(e.target.value); setOpen(true); setAt(0) }} trailing={<CaretDownIcon size={16} />} />
      <div id={`${id}-l`} role="listbox" aria-label="Beneficiaries" className="combo__list" hidden={!open}>
        {list.map((p, i) => <button key={p.id} id={`${id}-${i}`} type="button" role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onPointerDown={(e) => e.preventDefault()} onClick={() => onPick(p)}><strong>{p.name}</strong><small>{payeeBank(p)}{p.status === 'cooling' ? ' · new, up to ₹50,000 a payment' : ''}</small></button>)}
        {!list.length && <p>No approved beneficiary matches “{text.trim()}”. <Link to="/beneficiaries/new">Add beneficiary</Link></p>}
      </div>
    </div>
  )
}

function PayeeStep() {
  const { payees, pay, view } = useWork()
  const go = useNavigate()
  const ok = view === 'empty' ? [] : payees.filter((p) => p.status === 'active' || p.status === 'cooling')
  const recent = ['patel', 'guj-dyes', 'surat-pack'].map((id) => ok.find((p) => p.id === id)).filter((p) => !!p)
  const pick = (p: Payee) => setPayDraft({ payeeId: p.id, step: 2 })
  if (!ok.length) return (
    <section className="card"><Empty icon={<StorefrontIcon size={24} />} title="No approved beneficiaries yet" action={<><Button size="md" hierarchy="secondary" onClick={() => go('/payments')}>Back</Button><LinkButton to="/beneficiaries/new" hierarchy="primary">Add beneficiary</LinkButton></>}>Add a supplier with their bank details. Arjun approves them, then you can pay.</Empty></section>
  )
  return (
    <section className="card">
      <div><h2>Who are you paying?</h2><p>Pick an approved beneficiary. New ones need Arjun’s approval first.</p></div>
      <PayeePicker payees={ok} onPick={pick} />
      <div><h3 className="field__label">Recent</h3><div className="picks">{recent.map((p) => <button key={p.id} type="button" className="pick" onClick={() => pick(p)}><strong>{p.name}</strong><small>{payeeBank(p)} · {p.added === TODAY ? 'added today' : p.lastPaid ? `last paid ${shortDay(p.lastPaid.day)}` : 'not paid yet'}</small></button>)}</div></div>
      <div className="card__foot"><Button hierarchy="secondary" onClick={() => go('/payments')}>Back</Button><Button disabled={!pay.payeeId} onClick={() => setPayDraft({ step: 2 })}>Continue</Button></div>
    </section>
  )
}

function AmountStep({ payee }: { payee: Payee }) {
  const work = useWork(), { pay } = work
  const go = useNavigate()
  const [tried, setTried] = useState(false)
  const amount = parseAmount(pay.amount), has = Number.isFinite(amount) && amount > 0
  const from = account(pay.account), left = dailyLeft() + (findItem(pay.editId)?.status === 'sentback' ? findItem(pay.editId)!.amount : 0)
  const best = has ? suggestMethod(amount) : undefined, allowed = myLimits()?.types, method = pay.method ?? (best && allowed && !allowed.includes(best) ? (Object.keys(METHODS) as Method[]).find((m) => allowed.includes(m) && METHODS[m].fits(amount)) : best)
  const mine = myLimits(), okType = (m: Method) => !mine || mine.types.includes(m), overOne = has && !!mine && amount > mine.per
  const isNew = cooling(payee), overNew = has && isNew && amount > NEW_PAYEE_LIMIT, overDay = has && amount > left
  const needsLei = has && amount >= LEI_FROM && !work.lei
  const until = isNew ? `${formatShortDate(payee.coolingUntil!)}, ${formatTime(payee.coolingUntil!)}` : ''
  const amountError = overNew ? `New beneficiary: up to ${inr(NEW_PAYEE_LIMIT)} at a time until ${until}` : overOne ? `Your limit is ${inr(mine!.per)} a payment. Kiran can raise it.` : overDay ? `${inr(amount - left)} over your daily limit. ${inr(left)} left today; Kiran can raise it.` : tried && !has ? 'Enter an amount, like 4,62,500.00' : undefined
  const invoiceError = tried && !pay.invoice.trim() ? 'Enter the invoice number. Arjun checks it, and it helps us spot duplicates.' : undefined
  const stop = !has || overNew || overOne || overDay || !!from.frozenSince || needsLei || !method || !METHODS[method].fits(amount) || !pay.invoice.trim()
  const next = () => { if (stop) { setTried(true); return } setPayDraft({ step: 3, method }) }
  const setAmount = (text: string) => { const n = parseAmount(text); setPayDraft({ amount: text, method: pay.method && Number.isFinite(n) && !METHODS[pay.method].fits(n) ? undefined : pay.method }) }
  return (
    <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); next() }}>
      <div><h2>Amount and method</h2><p>How much to send to {payee.name}, and which way it goes.</p></div>
      <div className="row-between"><div className="pair"><small>Pay to</small><strong>{payee.name}  ·  {payeeBank(payee)}</strong></div>{!pay.editId && <Button hierarchy="link" onClick={() => setPayDraft({ step: 1 })}>Change</Button>}</div>
      <div className={`field${amountError ? ' field--error' : ''}`}>
        <label className="field__label" htmlFor="amount">Amount</label>
        <div className="field__box"><span className="field__prefix">₹</span><input id="amount" className="field__input" inputMode="decimal" autoComplete="off" autoFocus={!pay.amount} aria-invalid={amountError ? true : undefined} aria-describedby="amount-note" value={pay.amount} onChange={(e) => setAmount(e.target.value)} onBlur={() => { if (has) setPayDraft({ amount: inr(amount).slice(1) }) }} /></div>
        <p id="amount-note" className="field__hint" aria-live="polite">{amountError ?? (has ? inWords(amount) : isNew ? `New beneficiary: up to ${inr(NEW_PAYEE_LIMIT)} at a time until ${until}` : `${inr(left)} left of your daily limit`)}</p>
      </div>
      <OptionCards label="Method" name="method" value={method} onPick={(m: Method) => setPayDraft({ method: m })} options={(Object.keys(METHODS) as Method[]).map((m) => ({ id: m, title: m, note: METHODS[m].note, off: !okType(m) || (has && !METHODS[m].fits(amount)) }))} />
      <div className="cols">
        <Select label="From account" value={pay.account} onPick={(v) => setPayDraft({ account: v as AccountId })} options={myAccounts().map((a): [string, string] => [a.id, accountText(a.id)])}
          error={from.frozenSince ? `Debit freeze since ${from.frozenSince}. Pick another account or call your relationship manager.` : undefined} hint={`${inr(from.balance)} available${has && amount > from.balance ? '. Short for this payment; Arjun can’t approve until it’s topped up.' : ''}`} />
        <Select label="Value date" value={pay.date} onPick={(date) => setPayDraft({ date })} options={DAYS.map((d): [string, string] => [d, valueDay(d)])} />
      </div>
      {needsLei && <Input label="Sharma Textiles’ LEI" value="Not on file" readOnly error="Payments of ₹50 crore and above need an LEI. Kiran can add it in Company settings." />}
      <div className="cols">
        <Select label="Purpose" value={pay.purpose} onPick={(purpose) => setPayDraft({ purpose })} options={PURPOSES.includes(pay.purpose) ? PURPOSES : [pay.purpose, ...PURPOSES]} />
        <Input label="Invoice number" value={pay.invoice} maxLength={40} autoComplete="off" error={invoiceError} onChange={(e) => setPayDraft({ invoice: e.target.value })} />
      </div>
      <div className="cols">
        <Input label={`Remarks for ${payee.name}`} placeholder="Optional" maxLength={60} value={pay.remarks} onChange={(e) => setPayDraft({ remarks: e.target.value })} />
        <Input label="Note for Arjun" placeholder="Optional" maxLength={120} value={pay.note} onChange={(e) => setPayDraft({ note: e.target.value })} />
      </div>
      <div className="card__foot">
        <Button hierarchy="secondary" onClick={() => (pay.editId ? go(`/payments/${pay.editId}`) : setPayDraft({ step: 1 }))}>Back</Button>
        <div className="row-actions">
          {overNew ? <Button onClick={() => setPayDraft({ amount: inr(NEW_PAYEE_LIMIT).slice(1), method: undefined })}>Pay {inr(NEW_PAYEE_LIMIT)} instead</Button>
            : <>{!pay.editId && <Button hierarchy={overDay ? 'primary' : 'secondary'} onClick={() => { savePayDraft(); toast(`Payment to ${payee.name} is saved in Drafts.`); go('/payments?tab=drafts') }}>Save as draft</Button>}{!overDay && <Button type="submit" disabled={!!from.frozenSince || needsLei}>Continue to review</Button>}</>}
        </div>
      </div>
    </form>
  )
}

/** The payment as it will look to the approver, before it exists. */
const preview = (payee: Payee, amount: number, method: Method, date: string): Item => ({ id: '', kind: 'payment', name: payee.name, amount, maker: actor(), status: 'waiting', step: 0, approvals: [], createdAt: 0, submittedAt: 0, valueDate: date, method, account: 'main', events: [] })

function ReviewStep({ payee }: { payee: Payee }) {
  const { pay, open } = useWork()
  const go = useNavigate()
  const [ask, setAsk] = useState(open === 'submit')
  const amount = parseAmount(pay.amount), method = pay.method ?? suggestMethod(amount)
  const twin = findDuplicate(pay, amount), item = preview(payee, amount, method, pay.date), rule = itemRule(item)
  const from = account(pay.account), last = rule.steps.length > 1
  const leave = () => { savePayDraft(); toast(`Payment to ${payee.name} is saved in Drafts. Nothing was sent.`); go('/payments?tab=drafts') }
  return (
    <>
      <section className="card">
        <div><h2>Review</h2><p>Arjun sees exactly what you see here.</p></div>
        {twin && <>
          <InlineAlert tone="warning" title={`This looks like a payment you made on ${shortDay(twin.valueDate!)}`}>Same beneficiary, amount and invoice as <Link to={`/payments/${twin.id}`}>{twin.id}</Link>, within the last 30 days.</InlineAlert>
          <div className="cols">{([['This payment', 'Not sent yet', 'neutral'], [`Earlier payment  ·  ${fullDay(twin.valueDate!)}`, twin.status === 'paid' ? 'Paid' : 'Waiting', twin.status === 'paid' ? 'success' : 'warning']] as const).map(([head, status, tone], i) => <div key={head} className="mini"><small>{head}</small><strong>{payee.name}</strong><b className="amount">{inr(amount)}</b><small>{payeeBank(payee)}  ·  {i ? twin.method : method}  ·  {i ? twin.invoice : pay.invoice}</small><Badge tone={tone} dot>{status}</Badge></div>)}</div>
        </>}
        <div className="total"><small>You’re paying {payee.name}</small><strong>{inr(amount)}</strong><p>{inWords(amount)}</p></div>
        <Rows items={[['To', `${payee.name}  ·  ${payeeBank(payee)}`], ['From', accountText(pay.account), amount > from.balance && <Badge tone="warning" dot>Short</Badge>], ['Method', method], ['Value date', valueDay(pay.date)], ['Purpose', pay.purpose], ['Invoice', pay.invoice], pay.remarks.trim() && [`Remarks for ${payee.name}`, pay.remarks], pay.note.trim() && ['Note for Arjun', pay.note]]} />
      </section>
      <div className="stepper__wide">
        <ApprovalPath item={item} me={actor()} draft />
        <div className="page__foot"><p>{confirmText()}</p><div className="row-actions">
          {twin ? <><Button hierarchy="secondary" onClick={() => setAsk(true)}>Submit anyway</Button><Button onClick={leave}>Cancel this payment</Button></> : <><Button hierarchy="secondary" onClick={() => setPayDraft({ step: 2 })}>Back</Button><Button onClick={() => setAsk(true)}>Submit for approval</Button></>}
        </div></div>
      </div>
      {ask && <SubmitModal title={`Submit ${inr(amount)} for approval?`} sub={`To ${payee.name} · ${payeeBank(payee)} by ${method}`} saved="Your payment is saved as a draft."
        rows={[['Goes to', last ? `Arjun Mehta, then ${afterArjun(rule)}` : 'Arjun Mehta, Checker'], [`Reaches ${payee.name}`, pay.date > TODAY ? `On ${shortDay(pay.date)}` : METHODS[method].arrives]]}
        onClose={() => { setAsk(false); if (submitLock() > Date.now()) leave() }} onOk={() => submitPayment(amount)} />}
    </>
  )
}

function Done({ item }: { item: Item }) {
  const payee = findPayee(item.payeeId)!, more = itemRule(item).steps.length > 1
  return (
    <>
      <section className="card">
        <div className="done"><StatusIcon tone="success"><ClockIcon size={24} /></StatusIcon><h2>Sent to Arjun for approval</h2><p>{inr(item.amount)} to {payee.name} by {item.method}. {item.valueDate! > TODAY ? `It goes out on ${shortDay(item.valueDate!)}.` : more ? 'It goes out after the last approval.' : item.method === 'NEFT' ? 'It goes in the next batch after Arjun’s approval.' : `It reaches them within ${item.method === 'IMPS' ? 'seconds' : 'minutes'} of Arjun’s approval.`}</p></div>
        <Rows items={[['To', `${payee.name}  ·  ${payeeBank(payee)}`], ['From', accountText(item.account)], ['Method', item.method], ['Value date', valueDay(item.valueDate!)], ['Purpose', item.purpose], ['Invoice', item.invoice]]} />
      </section>
      <div className="stepper__wide"><ApprovalPath item={item} me={actor()} title="Where it is now" />
        <div className="page__foot"><p>You’ll get a notification when Arjun approves.</p><div className="row-actions"><LinkButton size="lg" to="/home">Back to Home</LinkButton><LinkButton size="lg" hierarchy="primary" to={`/payments/${item.id}`}>View payment</LinkButton></div></div></div>
    </>
  )
}

/** Someone Kiran gave no payment account to, or only salary files, can't start a payment. */
const NoAccess = () => <><PageHead title="New payment" /><section className="card"><Empty icon={<StorefrontIcon size={24} />} title="You can’t start payments yet" action={<LinkButton to="/payments">Back to payments</LinkButton>}>Your access doesn’t include a payment account or a payment type. Ask Kiran Desai to add one.</Empty></section></>

export function NewPayment() {
  const mine = myLimits(), { pay, draftBy } = useWork(), allowed = myAccounts()
  // A payment someone else started in this browser isn't theirs to finish, nor is one from an account they can't use.
  const stale = (!!draftBy && draftBy !== actor()) || (allowed.length > 0 && !allowed.some((a) => a.id === pay.account))
  useEffect(() => { if (stale) startPayment() }, [stale])
  if (stale) return null
  return mine && (!myAccounts().length || !mine.types.some((t) => t !== 'Salary files')) ? <NoAccess /> : <PaymentForm />
}
function PaymentForm() {
  const { pay } = useWork()
  const payee = findPayee(pay.payeeId), done = pay.step === 4 ? findItem(pay.doneId) : undefined
  const step = done ? 4 : payee ? Math.min(pay.step, 3) : 1
  const crumbs: [string, string?][] = [['Payments', '/payments'], [step === 3 ? 'Review' : done ? 'Submitted' : pay.editId ? 'Edit payment' : 'New payment']]
  return (
    <>
      <PageHead crumbs={crumbs} title={done ? 'Payment submitted' : step === 3 ? 'Review payment' : pay.editId ? 'Edit payment' : 'New payment'}
        meta={done ? done.id : step === 3 ? 'Check the details before it goes for approval' : pay.editId ? `${pay.editId}. Arjun sees what you changed.` : 'Pay one approved beneficiary'}
        actions={done && <Button size="md" hierarchy="secondary" onClick={() => startPayment()}><PlusIcon size={16} />New payment</Button>} />
      <StepLayout steps={STEPS} step={step}>{done ? <Done item={done} /> : step === 1 || !payee ? <PayeeStep /> : step === 2 ? <AmountStep payee={payee} /> : <ReviewStep payee={payee} />}</StepLayout>
    </>
  )
}
