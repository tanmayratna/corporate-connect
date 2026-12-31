import { useState } from 'react'
import type { ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { formatDate, formatTime } from '../auth/format'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import { Cell, DataTable, PageHead, Rows, Timeline } from '../components/parts'
import { Missing } from '../maker/Payments'
import { inrShort } from '../work/money'
import { toast, useMe, useWork } from '../work/store'
import type { WorkEvent } from '../work/types'
import { activeIn, blockedIn, blocker, LEVEL, lockNow, proposeDisable, proposeEnable, proposeMember, proposePassword, proposeTxnReset, proposeUnlock, txnLocked } from './actions'
import { auditLog, waitingUnder } from './audit'
import { ACCOUNTS, accountName, ROLE_NAMES } from './data'
import type { AccountKey, Group } from './data'
import { approves, givenName, groupNames, isMaker, personId, roleText, stamp, USER_STATUS, users, waitingChanges } from './store'
import { second, SendModal, StopModal, ViewChange } from './shared'
import { listOf } from './Users'

type Act = 'unlock' | 'enable' | 'password' | 'lock' | 'disable' | 'txn' | 'member'
export function UserPage() {
  const { id } = useParams(), { me, access } = useMe(), { admin: a, open } = useWork()
  const [tab, setTab] = useState<'overview' | 'access' | 'limits' | 'history'>('overview'), [act, setAct] = useState<Act | null>((['unlock', 'enable', 'password', 'lock', 'disable', 'txn', 'member'] as const).find((x) => x === open) ?? null)
  const u = users().find((x) => x.id === id)
  if (!u) return <Missing what="user" to="/admin/users" />
  const n = givenName(u.name), readOnly = access === 'auditor', self = personId(me) === u.id, isAdminUser = u.roles.includes('admin'), waiting = waitingChanges().filter((c) => c.target === u.id), asked = (k: string) => waiting.find((c) => c.kind === k), [tone, word] = USER_STATUS[u.status], txn = txnLocked(u)
  const groups = a.groups.filter((g) => u.groups.includes(g.id)), leave: Group | undefined = groups.find((g) => g.approves), since = u.since ? `${formatDate(u.since)}, ${formatTime(u.since)}` : '', wrongPw = !!u.why?.includes('wrong password'), stop = act === 'disable' ? blockedIn(u) : act === 'member' && leave ? blocker(u, leave) : null
  const sent = (f: () => string) => () => { f(); setAct(null); toast(`Sent to ${second()} for approval.`) }
  const directors = activeIn('directors').map((x) => x.name), stuck = [2, 3, 4].flatMap(waitingUnder).filter((i) => i.step === 1).length
  const unlock = asked('unlock'), enable = asked('enable'), pendingUser = asked('user')
  const banner = pendingUser ? <InlineAlert tone="info" title="Waiting for a second admin" action={!readOnly && <ViewChange id={pendingUser.id} />}>{`${n} gets a user ID and a temporary password once the new user is approved.`}</InlineAlert>
    : u.status === 'locked' ? unlock ? <InlineAlert tone="warning" title="Unlock is waiting for a second admin" action={!readOnly && <ViewChange id={unlock.id} />}>{`The unlock was asked for on ${stamp(unlock.at).replace('Today', 'today').replace(',', ' at')}. ${n} can’t sign in until it is approved.`}</InlineAlert>
      : <InlineAlert tone="danger" title={wrongPw ? 'Locked after 5 wrong passwords' : `Account ${u.why}`}>{`${wrongPw ? `${n} tried to sign in 5 times on ${since.replace(',', ' at')}. ` : ''}${n} can’t sign in${approves(u) ? ' or approve' : ''} until an admin unlocks the account, with a second admin’s approval.`}</InlineAlert>
      : u.status === 'disabled' ? <InlineAlert tone="warning" title={u.groups.includes('directors') ? `${n} is no longer an active approver` : `${n}’s access is off`} action={enable && !readOnly && <ViewChange id={enable.id} />}>{u.groups.includes('directors') ? `${stuck ? `${stuck} ${stuck === 1 ? 'payment that was' : 'payments that were'} waiting for Directors now ${stuck === 1 ? 'needs' : 'need'}` : 'Payments for Directors now need'} ${listOf(directors)}.` : enable ? 'Turning it back on is waiting for a second admin.' : `${n} can’t sign in. Turn the account back on to bring back the same role, groups and limits.`}</InlineAlert>
        : txn ? <InlineAlert tone="danger" title={`${n}’s transaction password is locked`}>{`3 wrong tries while submitting. What they were submitting is saved. Reset the transaction password so ${n} can submit again; a second admin approves the reset.`}</InlineAlert> : null
  const row = (title: string, text: string, k: Act, label: string, kind?: string, look?: 'primary' | 'danger'): ReactNode => { const w = kind && asked(kind); return <li key={k}><div><strong>{title}</strong><small>{text}</small></div><Button size="sm" hierarchy={look ? 'primary' : 'secondary'} className={look === 'danger' ? 'btn--danger' : ''} disabled={!!w} aria-label={`${w ? 'Requested: ' : ''}${title}`} onClick={() => setAct(k)}>{w ? 'Requested' : label}</Button></li> }
  const events: WorkEvent[] = auditLog().filter((e) => e.userId === u.id || (e.kind === 'admin' && e.about.includes(u.name))).slice(0, 20).map((e) => ({ at: e.at, kind: e.kind === 'approve' ? 'approved' : e.kind === 'return' ? 'rejected' : 'note', title: `${e.name}: ${e.action[0].toLowerCase()}${e.action.slice(1)}`, note: e.about }))
  return (
    <>
      <PageHead small crumbs={[['Users', '/admin/users'], [u.name]]} title={u.name} meta={`${u.id} · ${roleText(u)}`} />
      {banner}
      <Tabs label="User" panelId="user-panel" value={tab} onChange={setTab} tabs={[['overview', 'Overview'], ['access', 'Access'], ['limits', 'Limits'], ['history', 'History']]} />
      <div id="user-panel" role="tabpanel">
        {tab === 'overview' && <div className={readOnly ? '' : 'split'}>
          <section className="card"><h2 className="row-tight">Details <Badge dot tone={tone}>{word}</Badge></h2>
            <Rows items={[['User ID', u.id], ['Designation', u.designation], ['Mobile', `+91 ••••• •${u.mobile.slice(-4)}`], ['Email', u.email], ['Role', u.roles.map((r) => ROLE_NAMES[r]).join(' + ')], ['Groups', groups.length ? groups.map((g) => g.name).join(', ') : 'None'], ['Signing method', u.signing], ['Last sign-in', u.lastSignIn ? `${formatDate(u.lastSignIn)}, ${formatTime(u.lastSignIn)}` : 'Not signed in yet'], u.status === 'locked' && ['Locked', `${since} · ${u.why}`], u.status === 'disabled' && ['Disabled', `${since} · ${u.why}`], u.ends && ['Access ends', u.ends]]} /></section>
          {!readOnly && <section className="card"><h2>Access actions</h2>
            {self ? <p>You can’t change your own access. Ask {second()}.</p> : isAdminUser ? <p>{n} is your second admin. The bank locks, resets or disables an admin, so there are always two of you.</p> : pendingUser ? <p>Nothing to do until this user is approved.</p> : <ul className="acts">
              {u.status === 'locked' && row('Unlock', `Lets ${n} sign in again. Needs a second admin.`, 'unlock', 'Unlock', 'unlock', 'primary')}
              {u.status === 'disabled' && row('Enable user', 'Turns the account back on. Needs a second admin.', 'enable', 'Enable', 'enable', 'primary')}
              {txn && row('Reset transaction password', `${n} gets a temporary one. Needs a second admin.`, 'txn', 'Reset', 'reset', 'primary')}
              {u.status !== 'disabled' && row('Reset password', 'Sends a new temporary password. Needs a second admin.', 'password', 'Reset', 'reset')}
              {u.status === 'active' && row('Lock now', `Signs ${n} out at once. Takes effect straight away.`, 'lock', 'Lock')}
              {leave && u.status !== 'disabled' && row(`Remove from ${leave.name}`, `${n} is no longer asked to act for this group.`, 'member', 'Remove', 'member')}
              {u.status !== 'disabled' && row('Disable user', 'Ends access until enabled again. Needs a second admin.', 'disable', 'Disable', 'disable', 'danger')}</ul>}</section>}
        </div>}
        {tab === 'access' && <DataTable label="Account access" className="grid-wrap--box" columns={[{ name: 'Account' }, { name: `What ${n} can do` }]}><tbody>{(Object.keys(ACCOUNTS) as AccountKey[]).map((k) => <tr key={k}><Cell>{accountName(k)}</Cell><Cell label="Access">{LEVEL[u.access[k] ?? 'none']}</Cell></tr>)}</tbody></DataTable>}
        {tab === 'limits' && <section className="card"><h2>Limits</h2><Rows items={isMaker(u) ? [['Limit per payment', u.perPayment ? inrShort(u.perPayment) : '—'], ['Daily total', u.daily ? inrShort(u.daily) : '—'], ['Payment types', u.types?.join(', ') ?? '—']] : approves(u) || u.roles.includes('treasury') ? [['Can approve up to', u.approveUpTo === null ? 'No limit' : u.approveUpTo ? `${inrShort(u.approveUpTo)} a day` : '—'], ['Groups', groupNames(u.groups) || 'None']] : [['Limits', `${n} can’t start or approve payments`]]} />{asked('limit') && !readOnly && <p>{asked('limit')!.sub} is waiting. <Link to={`/admin/changes/${asked('limit')!.id}`}>View change</Link></p>}</section>}
        {tab === 'history' && <section className="card"><h2>History</h2>{events.length ? <Timeline events={events} /> : <p>Nothing recorded for {n} yet.</p>}</section>}
      </div>
      {act && stop && <StopModal title={act === 'disable' ? `You can’t disable ${u.name} yet` : 'You can’t remove this member'} onClose={() => setAct(null)}>{stop}</StopModal>}
      {act === 'unlock' && <SendModal title={`Ask to unlock ${u.name}?`} sub={`${n} can sign in${approves(u) ? ' and approve' : ''} again once a second admin agrees.`} cta="Send for approval" onClose={() => setAct(null)} onSend={sent(() => proposeUnlock(u))} />}
      {act === 'enable' && <SendModal title={`Turn ${u.name}’s account back on?`} sub={`${n}’s groups and rules come back as they were before it was disabled.`} onClose={() => setAct(null)} onSend={sent(() => proposeEnable(u))} />}
      {act === 'password' && <SendModal title={`Reset ${u.name}’s password?`} sub={`${n} gets a temporary password by SMS and sets a new one at the next sign-in.`} onClose={() => setAct(null)} onSend={sent(() => proposePassword(u))} />}
      {act === 'txn' && <SendModal title={`Reset ${u.name}’s transaction password?`} sub={`${n} gets a temporary one by SMS and can submit again.`} onClose={() => setAct(null)} onSend={sent(() => proposeTxnReset(u))} />}
      {act === 'lock' && <SendModal now danger cta="Lock now" title={`Lock ${u.name} now?`} sub={`${n} is signed out at once${approves(u) ? ' and can’t approve' : ''}. Unlocking needs a second admin.`} rows={approves(u) && leave ? [['Waiting approvals', `Go to ${listOf(activeIn(leave.id).filter((x) => x.id !== u.id).map((x) => x.name)) || 'nobody until it’s unlocked'}`]] : []} onClose={() => setAct(null)} onSend={() => { lockNow(u); setAct(null); toast(`${u.name} is locked.`) }} />}
      {act === 'disable' && !stop && <SendModal danger title={`Disable ${u.name}?`} sub={`${n} loses access until a second admin turns the account back on.`} onClose={() => setAct(null)} onSend={sent(() => proposeDisable(u))} />}
      {act === 'member' && leave && !stop && <SendModal danger title={`Remove ${u.name} from ${leave.name}?`} sub={`${listOf(activeIn(leave.id).filter((x) => x.id !== u.id).map((x) => x.name))} stay in the group. A second admin approves this first.`} onClose={() => setAct(null)} onSend={sent(() => proposeMember(u, leave, false))} />}
    </>
  )
}
