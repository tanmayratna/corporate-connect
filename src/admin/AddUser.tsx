import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { CheckCircleIcon } from '@phosphor-icons/react'
import { Button, InlineAlert, Input, StatusIcon } from '../components/ui'
import { CheckCards, LinkButton, OptionCards, PageHead, Rows, Select, StepLayout, Timeline } from '../components/parts'
import { formatDate, formatTime } from '../auth/format'
import { SubmitModal } from '../maker/SubmitModal'
import { first, PEOPLE } from '../work/matrix'
import { inr, inWords, parseAmount } from '../work/money'
import { useMe, useWork } from '../work/store'
import { accountName, ACCOUNTS, ROLE_NAMES, WEEK } from './data'
import type { AccountKey, GroupId, NewUser, PayType } from './data'
import { admin, checkGroups, checkLimits, checkPerson, checkRole, cleanId, emptyUser, formMobile, givenName, groupNames, isMaker, levelFor, otherAdmin, roleName, sampleUser, setAdmin, submitUser, suggestId, users } from './store'
import type { UserErrors } from './store'

const STEPS = ['Person', 'Role and access', 'Limits', 'Groups and signing', 'Review']
const PICK: AccountKey[] = ['main', 'salary', 'coll', 'fd']
const ROLES: { id: NewUser['role']; title: string; note: string }[] = [
  { id: 'maker', title: 'Maker', note: 'Creates payments and salary files' }, { id: 'approver', title: 'Approver', note: 'Approves payments within limits' },
  { id: 'viewer', title: 'Viewer', note: 'Sees balances, statements and reports' }, { id: 'auditor', title: 'Auditor', note: 'Reads the audit log, changes nothing' }]
const TYPES: { id: PayType; title: string; note: string }[] = [{ id: 'NEFT', title: 'NEFT', note: 'Any amount' }, { id: 'RTGS', title: 'RTGS', note: '₹2,00,000 and above' }, { id: 'IMPS', title: 'IMPS', note: 'Up to ₹5,00,000, instant' }, { id: 'Salary files', title: 'Salary files', note: 'Bulk payouts from the salary account' }]
const words = (v: string) => { const n = parseAmount(v); return n > 0 ? inWords(n) : undefined }
const tidy = (v: string) => { const n = parseAmount(v); return n > 0 ? inr(n).slice(1) : v }

export function AddUser() {
  const { admin: a, open } = useWork(), { me } = useMe(), go = useNavigate()
  const d = a.draft ?? { ...emptyUser(), step: 1 }, step = d.step
  const [tried, setTried] = useState(open === 'tried'), [ask, setAsk] = useState(open === 'submit'), [sent, setSent] = useState<string | null>(null)
  useEffect(() => { if (open === 'sent' && !users().some((u) => u.id === 'MEENA.P2')) setSent(submitUser(sampleUser())) }, [open])
  const set = (patch: Partial<NewUser>) => setAdmin({ draft: { ...d, ...patch } })
  const to = (n: number) => { setTried(false); setAdmin({ draft: { ...d, step: n } }); window.scrollTo({ top: 0 }) }
  const who = givenName(d.name.trim()) || 'They', other = otherAdmin(me), otherName = PEOPLE[other].name
  const money = d.role === 'maker' || d.role === 'approver'
  const check = [checkPerson, checkRole, checkLimits, checkGroups][step - 1], problems: UserErrors = check?.(d) ?? {}
  // A clash with someone else's ID or number shows as soon as it's typed. Empty fields wait for Continue.
  const e: UserErrors = tried ? problems : step === 1 ? { userId: problems.userId?.includes('taken') ? problems.userId : undefined, mobile: problems.mobile?.includes('already') ? problems.mobile : undefined } : step === 2 && problems.role ? { role: problems.role } : {}
  const next = () => { if (Object.keys(problems).length) { setTried(true); return } to(step + 1) }

  const change = sent ? a.changes.find((c) => c.id === sent) : undefined
  if (change) return <Sent id={change.id} onAgain={() => { setSent(null); setTried(false); setAdmin({ draft: undefined }) }} />

  const foot = (label = 'Continue') => <div className="card__foot">{step === 1 ? <Button hierarchy="secondary" onClick={() => { setAdmin({ draft: undefined }); go('/admin/users') }}>Cancel</Button> : <Button hierarchy="secondary" onClick={() => to(step - 1)}>Back</Button>}<Button type="submit">{label}</Button></div>
  let body: ReactNode
  if (step === 1) body = <>
    <div><h2>Who is this person?</h2><p>{d.name.trim() ? `${who}’s details and how they sign in.` : 'Their details and how they sign in.'}</p></div>
    <div className="cols">
      <Input label="Full name" value={d.name} autoComplete="off" autoFocus={!d.name} maxLength={60} error={e.name} onChange={(x) => set({ name: x.target.value })} onBlur={() => { if (!d.userId) { const id = suggestId(d.name); if (id) set({ userId: id }) } }} />
      <Input label="User ID" value={d.userId} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={20} error={e.userId} hint={`${who === 'They' ? 'They sign' : `${who} signs`} in with this. Letters, numbers and dots only.`} onChange={(x) => set({ userId: x.target.value.toUpperCase().replace(/\s/g, '') })} />
      <Input label="Work email" type="email" value={d.email} autoComplete="off" error={e.email} hint="Sign-in details are sent here." onChange={(x) => set({ email: x.target.value })} />
      <Input label="Mobile number" inputMode="tel" value={d.mobile} autoComplete="off" maxLength={16} error={e.mobile} hint="One-time codes go to this number." onChange={(x) => set({ mobile: x.target.value })} />
      <Input label="Designation" value={d.designation} autoComplete="off" maxLength={60} error={e.designation} onChange={(x) => set({ designation: x.target.value })} />
      <Select label="Reports to" value={d.reportsTo} onPick={(reportsTo) => set({ reportsTo })} options={['Rakesh Sharma, Director', 'Sunita Rao, Director', 'Vikram Shah, Director', 'Arjun Mehta, Accounts manager', 'Deepak Iyer, Accounts manager']} />
    </div>{foot()}</>
  else if (step === 2) body = <>
    <div><h2>What can {who} do?</h2><p>Pick one role and the accounts it covers.</p></div>
    {e.role && <InlineAlert tone="danger" title={e.role}>{d.role === 'maker' ? `Remove one of these. Kiran stays the admin, and ${who} can be a maker.` : 'Remove one of these.'}</InlineAlert>}
    <OptionCards label={`Role: what ${who} can do in the portal`} name="role" two value={d.role} onPick={(role) => set({ role, groups: role === 'maker' ? ['makers'] : role === 'approver' ? ['managers'] : [] })} options={ROLES} />
    <CheckCards label="Admin rights" value={d.alsoAdmin ? ['admin'] : []} onChange={(v) => set({ alsoAdmin: v.length > 0 })} options={[{ id: 'admin', title: 'Also an admin', note: 'Manages users, roles and rules' }]} />
    <CheckCards label="Accounts" note={`${who === 'They' ? 'They work' : `${who} works`} only on the accounts you pick.`} error={e.accounts} value={d.accounts} onChange={(accounts) => set({ accounts: PICK.filter((k) => accounts.includes(k)) })} options={PICK.map((k) => ({ id: k, title: accountName(k), note: d.accounts.includes(k) ? (d.role === 'maker' ? ACCOUNTS[k].note : levelFor(d) === 'approve' ? 'Approve payments' : 'View only') : 'Not included' }))} />
    {foot()}</>
  else if (step === 3) body = money ? <>
    <div><h2>How much can {who} {d.role === 'maker' ? 'send' : 'approve'}?</h2><p>{d.role === 'maker' ? `Limits cap what ${who} can create. Approval rules still apply above them.` : `Limits cap what ${who} can approve. Larger payments need the directors too.`}</p></div>
    <div className="cols">{([['perPayment', 'Per payment'], ['daily', 'Daily total']] as const).map(([k, label]) => <Input key={k} label={label} inputMode="decimal" autoComplete="off" value={d[k]} placeholder="0.00" error={e[k]} hint={words(d[k])} onChange={(x) => set({ [k]: x.target.value })} onBlur={() => set({ [k]: tidy(d[k]) })} />)}</div>
    {d.role === 'maker' && <CheckCards label="Payment types" note={`${who} can only start the types you pick.`} error={e.types} value={d.types} onChange={(types) => set({ types: TYPES.map((t) => t.id).filter((t) => types.includes(t)) })} options={TYPES} />}
    <InlineAlert tone="info" title="Payments above ₹25 lakh still need two directors">Rule 4 sends them to Arjun or Deepak, then any 2 of Rakesh, Sunita and Vikram.</InlineAlert>{foot()}</>
    : <><div><h2>No limits needed</h2><p>{who} can’t create or approve payments, so there’s nothing to cap.</p></div>
      {d.role === 'auditor' && <Select label="Access ends" value={d.ends} hint="Auditor access always has an end date." onPick={(ends) => set({ ends })} options={['31 Jan 2027', '31 Mar 2027', '30 Jun 2027']} />}{foot()}</>
  else if (step === 4) {
    const all = users(), count = (g: GroupId) => all.filter((u) => u.groups.includes(g) && u.status !== 'disabled').length, m = (g: GroupId) => `${count(g)} ${count(g) === 1 ? 'member' : 'members'}`, maker = d.role === 'maker', approver = d.role === 'approver'
    body = <>
      <div><h2>Which groups is {who} in?</h2><p>Groups decide which approval rules pick {who === 'They' ? 'their' : `${who}’s`} work up.</p></div>
      <CheckCards label="Groups" error={e.groups} value={d.groups} onChange={(groups) => set({ groups })} options={[
        { id: 'makers', title: 'Payment makers', note: maker ? `${m('makers')} · used in rules 2 to 4` : 'Makers only', off: !maker }, { id: 'salary', title: 'Salary team', note: maker ? `${m('salary')} · used in the salary file rule` : 'Makers only', off: !maker },
        { id: 'managers', title: 'Accounts Managers', note: approver ? `${m('managers')} · first step of every rule` : 'Approvers only', off: !approver }, { id: 'directors', title: 'Directors', note: 'Set by your board resolution. Ask the bank to add one.', off: true }]} />
      <div className="stack"><div><h3>How {who} confirms</h3><p className="body-sm">Set for everyone in Security settings, so it can’t be changed here.</p></div>
        <Rows items={[[approver ? 'Soft token' : 'Transaction password and one-time code', approver ? 'On every approval' : !maker ? 'Not needed' : a.settings.stepUp ? 'On every submit' : 'Turned off'], ['One-time code goes to', formMobile(d.mobile)], ['First sign-in', `${who === 'They' ? 'They set' : `${who} sets`} a new password`]]} /></div>
      {foot('Continue to review')}</>
  } else body = <>
    <div><h2>Check before you send</h2><p>{otherName} approves this as second admin. {who} can’t sign in until then.</p></div>
    {([['Person', 1, [['Full name', d.name.trim()], ['User ID', cleanId(d.userId)], ['Work email', d.email.trim()], ['Mobile number', formMobile(d.mobile)], ['Designation', d.designation], ['Reports to', d.reportsTo]]],
      ['Role and access', 2, [['Role', roleName(d)], ['Accounts', d.accounts.map(accountName).join(', ')]]],
      ['Limits', 3, money ? [['Per payment', inr(parseAmount(d.perPayment))], ['Daily total', inr(parseAmount(d.daily))], ...(d.role === 'maker' ? [['Payment types', d.types.join(', ')]] : [])] : [['Limits', 'Not needed'], ...(d.role === 'auditor' ? [['Access ends', d.ends]] : [])]],
      ['Groups and signing', 4, [['Groups', groupNames(d.groups) || 'None'], ['Signing', d.role === 'approver' ? 'Soft token' : d.role === 'maker' ? (a.settings.stepUp ? 'Transaction password and one-time code' : 'Turned off for makers') : 'Not needed']]]] as [string, number, [string, string][]][])
      .map(([title, n, rows]) => <div key={title} className="stack stack--tight"><div className="row-between"><h3>{title}</h3><Button hierarchy="link" size="sm" aria-label={`Edit ${title.toLowerCase()}`} onClick={() => to(n)}>Edit</Button></div><Rows items={rows} /></div>)}
    <InlineAlert tone="info" title="Needs a second admin">{otherName} gets this in Pending changes. It expires if nobody acts by {formatDate(Date.now() + WEEK)}.</InlineAlert>
    {foot('Send for approval')}</>
  return (
    <>
      <PageHead small crumbs={[['Users', '/admin/users'], ['Add a user']]} title="Add a user" meta={`${who === 'They' ? 'They get' : `${who} gets`} sign-in details once a second admin approves.`} />
      <StepLayout steps={STEPS} step={step}><form className="card card--roomy" noValidate onSubmit={(x) => { x.preventDefault(); if (step === 5) setAsk(true); else next() }}>{body}</form></StepLayout>
      {ask && <SubmitModal title={`Send ${d.name.trim()} for approval?`} sub={`${roleName(d)} on ${d.accounts.map((k) => ACCOUNTS[k].name).join(' and ')}${money ? `, up to ${inr(parseAmount(d.perPayment))} a payment` : ''}`} saved="Your form is still here." cta="Send for approval" busyText="Sending" rows={[['Goes to', `${otherName}, second admin`], ['Expires', formatDate(Date.now() + WEEK)]]} onClose={() => setAsk(false)} onOk={() => { setAsk(false); setSent(submitUser(d)); window.scrollTo({ top: 0 }) }} />}
    </>
  )
}

/** After sending. It also shows the outcome if the other admin acts while this is open. */
export function Sent({ id, onAgain }: { id: string; onAgain: () => void }) {
  const c = admin().changes.find((x) => x.id === id)!, u = users().find((x) => x.id === c.target), to = PEOPLE[otherAdmin(c.by)].name
  if (!u) return <section className="card"><div className="done"><h1 className="heading-3">This request is closed</h1><LinkButton to="/admin/changes">See pending changes</LinkButton></div></section>
  return (
    <>
      <PageHead small crumbs={[['Users', '/admin/users'], ['Add a user']]} title="Add a user" />
      <section className="card"><div className="done"><StatusIcon tone="success"><CheckCircleIcon size={24} /></StatusIcon><h2>Sent to {to} for approval</h2><p>{u.name} shows as Pending activation in Users until then.</p></div></section>
      <div className="grid-2 grid-2--top">
        <section className="card"><h2>What happens next</h2><Timeline events={[{ kind: 'created', title: `Created by ${PEOPLE[c.by].name}`, at: c.at }, { kind: 'waiting', title: 'Waiting for second approver', at: 0, note: `Expires ${formatDate(c.expires)}, ${formatTime(c.expires)}` }, { kind: 'waiting', title: `${givenName(u.name)} gets a user ID by email and a temporary password by SMS`, at: 0, note: 'After approval' }]} /></section>
        <section className="card"><h2>Summary</h2><Rows items={[['User', `${u.name} · ${u.id}`], ['Role', u.roles.map((r) => ROLE_NAMES[r]).join(' + ')], isMaker(u) && ['Limits', `${inr(u.perPayment!)} a payment, ${inr(u.daily!)} a day`], ['Change reference', c.id]]} /></section>
      </div>
      <div className="page__foot"><Button hierarchy="secondary" onClick={onAgain}>Add another user</Button><div className="row-actions"><LinkButton size="lg" to={`/admin/changes/${c.id}`}>View change</LinkButton><LinkButton size="lg" hierarchy="primary" to="/admin/users">Back to users</LinkButton></div></div>
      <p className="sr-only" role="status">Sent to {first(otherAdmin(c.by))}.</p>
    </>
  )
}
