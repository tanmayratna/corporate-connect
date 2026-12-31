import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import type { Tone } from '../components/ui'
import { Cell, DataTable, Modal, PageHead, Select, Timeline, TwoLine } from '../components/parts'
import { Missing } from '../maker/Payments'
import { bandsAt, bandText } from '../work/matrix'
import { inrShort, plural } from '../work/money'
import { toast, useWork } from '../work/store'
import { activeIn, blocker, eligible, isLast, membersOf, proposeMember } from './actions'
import { auditLog, waitingUnder } from './audit'
import type { AdminUser, Group } from './data'
import { givenName, USER_STATUS, waitingOn } from './store'
import { second, SendModal, StopModal } from './shared'
import { listOf } from './Users'

const rulesFor = (g: Group) => (g.id === 'managers' ? bandsAt() : g.id === 'directors' ? bandsAt().filter((b) => b.directors) : [])
const usedIn = (g: Group) => { const r = rulesFor(g); return r.length ? `Rules ${listOf(r.map((b) => String(b.no)))}` : g.id === 'treasury' ? 'Sweep requests' : g.id === 'salary' ? 'Salary files' : 'New payments and challans' }
const state = (g: Group): [Tone, string] => { const m = membersOf(g.id), bad = m.filter((u) => u.status === 'locked').length; return bad ? ['danger', `${bad} locked`] : g.approves && activeIn(g.id).length === 1 ? ['warning', 'Last member'] : ['success', `${activeIn(g.id).length} active`] }

export function Groups() {
  const { admin: a } = useWork(), n = a.groups.filter((g) => rulesFor(g).length).length
  return (
    <>
      <PageHead small crumbs={[['Admin', '/admin/users'], ['Groups']]} title="Groups" meta={`${plural(a.groups.length, 'group')} · ${n} used by approval rules`} />
      <DataTable label="Groups" className="grid-wrap--box" columns={[{ name: 'Group', width: '32%' }, { name: 'Members' }, { name: 'Used in' }, { name: 'Status', width: '14%' }]}><tbody>{a.groups.map((g) => { const [tone, word] = state(g); return (
        <tr key={g.id}><Cell><Link className="grid__link" to={`/admin/groups/${g.id}`}><TwoLine title={g.name} sub={g.about} /></Link></Cell><Cell label="Members">{membersOf(g.id).map((u) => u.name).join(', ')}</Cell><Cell label="Used in">{usedIn(g)}</Cell><Cell label="Status"><Badge tone={tone}>{word}</Badge></Cell></tr>) })}</tbody></DataTable>
    </>
  )
}

export function GroupPage() {
  const { id } = useParams(), { admin: a, open } = useWork(), g = a.groups.find((x) => x.id === id)
  const [tab, setTab] = useState<'members' | 'used' | 'history'>(open === 'used' ? 'used' : 'members'), [adding, setAdding] = useState(false), [pick, setPick] = useState(''), [send, setSend] = useState<[AdminUser, boolean] | null>(null)
  const [out, setOut] = useState<AdminUser | null>(() => (open?.startsWith('remove:') ? a.users.find((u) => u.id === open.slice(7)) ?? null : null))
  if (!g) return <Missing what="group" to="/admin/groups" />
  const members = membersOf(g.id), free = eligible(g.id), why = out && blocker(out, g), rules = rulesFor(g), stay = out ? activeIn(g.id).filter((x) => x.id !== out.id).map((x) => x.name) : []
  const add = () => { setOut(null); setPick(free[0]?.id ?? ''); setAdding(true) }
  const rule4 = bandsAt().find((b) => b.no === 4)!, sentence = g.id === 'directors' ? `Rule 4 still has ${listOf(stay)} for its ${rule4.directors} approvals.` : stay.length ? `${listOf(stay)} ${stay.length === 1 ? 'stays' : 'stay'} in the group.` : 'Nobody will be left in the group.'
  const done = () => { const [u, on] = send!; proposeMember(u, g, on); setSend(null); toast(`Sent to ${second()} for approval.`) }
  const events = auditLog().filter((e) => e.kind === 'admin' && e.about.includes(g.name)).map((e) => ({ at: e.at, kind: 'note' as const, title: `${e.name}: ${e.action[0].toLowerCase()}${e.action.slice(1)}`, note: e.about }))
  return (
    <>
      <PageHead small crumbs={[['Groups', '/admin/groups'], [g.name]]} title={g.name} meta={`${g.about} · ${plural(members.length, 'member')}`} actions={<Button size="md" onClick={add}>Add member</Button>} />
      <InlineAlert tone="info" title="Member changes need a second admin">{g.approves ? `Adding or removing someone changes who can act for ${g.name}, so ${second()} must approve it first.` : `${second()} approves each change before it takes effect.`}</InlineAlert>
      <Tabs label="Group" panelId="group-panel" value={tab} onChange={setTab} tabs={[['members', 'Members', members.length], ['used', 'Where used', rules.length || 1], ['history', 'History']]} />
      <div id="group-panel" role="tabpanel">
        {tab === 'members' && <DataTable label="Members" className="grid-wrap--box" columns={[{ name: 'Member' }, { name: 'Role' }, { name: g.approves ? 'Can approve up to' : 'Limit per payment' }, { name: 'Status' }, { name: 'Action', hide: true, width: '110px' }]}><tbody>{members.map((u) => { const [tone, word] = USER_STATUS[u.status], w = waitingOn(u.id, 'member'), cap = g.approves ? u.approveUpTo : u.perPayment; return (
          <tr key={u.id}><Cell><Link className="grid__link" to={`/admin/users/${u.id}`}><TwoLine title={u.name} sub={u.id} /></Link></Cell><Cell label="Role">{u.designation}</Cell><Cell label={g.approves ? 'Can approve up to' : 'Limit per payment'}>{cap === null ? 'No limit' : cap ? inrShort(cap) : '—'}</Cell><Cell label="Status"><Badge tone={tone}>{word}</Badge></Cell>
            <Cell right>{w ? <Link to={`/admin/changes/${w.id}`}><Badge tone="warning">Change waiting</Badge></Link> : <Button size="sm" hierarchy="link" aria-label={`Remove ${u.name}`} onClick={() => setOut(u)}>Remove</Button>}</Cell></tr>) })}</tbody></DataTable>}
        {tab === 'used' && <DataTable label="Where used" className="grid-wrap--box" columns={[{ name: 'Used in' }, { name: 'Step' }, { name: 'Waiting now' }]}><tbody>{rules.length ? rules.map((b) => { const step = g.id === 'managers' ? 0 : 1, steps = b.directors ? 2 : 1, wait = waitingUnder(b.no).filter((i) => i.step === step).length; return (
          <tr key={b.no}><Cell><Link className="grid__link" to={`/admin/rules/${b.no}`}><TwoLine title={`Rule ${b.no}`} sub={bandText(b)} /></Link></Cell><Cell label="Step">{`Step ${step + 1} of ${steps}, ${step ? (b.directors === 1 ? 'Rakesh Sharma' : `any ${b.directors} of ${members.length}`) : `any 1 of ${members.length}`}`}</Cell><Cell label="Waiting now">{wait ? plural(wait, 'payment') : 'None'}</Cell></tr>) }) : <tr><Cell>{usedIn(g)}</Cell><Cell label="Step">{g.about}</Cell><Cell label="Waiting now">—</Cell></tr>}</tbody></DataTable>}
        {tab === 'history' && <section className="card"><h2>History</h2>{events.length ? <Timeline events={events} /> : <p>No member changes yet.</p>}</section>}
      </div>
      {out && why && <StopModal title={isLast(out, g.id) ? 'You can’t remove the last member' : `You can’t remove ${out.name} yet`} onClose={() => setOut(null)} action={<Button size="md" onClick={add}>Add a member</Button>}>{why}</StopModal>}
      {out && !why && <SendModal danger title={`Remove ${out.name} from ${g.name}?`} sub={`${sentence} A second admin approves this first.`} onClose={() => setOut(null)} onSend={() => { proposeMember(out, g, false); setOut(null); toast(`Sent to ${second()} for approval.`) }} />}
      {adding && <Modal title={`Add a member to ${g.name}`} sub={free.length ? 'You can add active people whose role fits this group.' : 'Nobody else has a role that fits this group. Add a user with the right role first.'} onClose={() => setAdding(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAdding(false)}>{free.length ? 'Cancel' : 'Close'}</Button>{free.length > 0 && <Button size="md" onClick={() => { setAdding(false); setSend([free.find((u) => u.id === pick) ?? free[0], true]) }}>Continue</Button>}</>}>{free.length > 0 && <Select label="Person" value={pick} onPick={setPick} options={free.map((u): [string, string] => [u.id, `${u.name} · ${u.designation}`])} />}</Modal>}
      {send && <SendModal title={`Add ${send[0].name} to ${g.name}?`} sub={`${givenName(send[0].name)} joins the group once a second admin agrees.`} onClose={() => setSend(null)} onSend={done} />}
    </>
  )
}
