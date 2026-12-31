import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import { canDownload, Cell, DataTable, download, Empty, LinkButton, Loading, PageHead, SearchBox, Select, TwoLine } from '../components/parts'
import { LoadError } from '../maker/Payments'
import { PEOPLE } from '../work/matrix'
import { plural } from '../work/money'
import { csvCell } from '../work/salary'
import { useMe, useWork } from '../work/store'
import { ROLE_NAMES, WEEK } from './data'
import type { AdminUser, Change, RoleId } from './data'
import { accountsText, changesFor, digits, otherAdmin, roleText, stamp, USER_STATUS, users, waitingChanges, waitingOn } from './store'

type Tab = 'all' | AdminUser['status']
const NOUN: Partial<Record<Change['kind'], string>> = { user: 'access', limit: 'limit change', unlock: 'unlock', enable: 'account', disable: 'account change', reset: 'reset', member: 'group change' }
export const listOf = (x: string[]) => (x.length > 1 ? `${x.slice(0, -1).join(', ')} and ${x.at(-1)}` : x[0] ?? '')

export function Users() {
  const { me, access } = useMe(), { view } = useWork(), [params] = useSearchParams()
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab) ?? 'all'), [q, setQ] = useState(params.get('q') ?? ''), [role, setRole] = useState(''), [accounts, setAccounts] = useState(''), [seen, setSeen] = useState('')
  const all = users(), readOnly = access === 'auditor'
  const text = q.trim().toLowerCase(), number = digits(q)
  const match = (u: AdminUser) => (!text || [u.name, u.id].some((v) => v.toLowerCase().includes(text)) || (number.length > 2 && u.mobile.includes(number))) && (!role || u.roles.includes(role as RoleId))
    && (!accounts || (accounts === 'none') === !Object.values(u.access).some((l) => l !== 'none')) && (!seen || (seen === 'never' ? !u.lastSignIn : seen === 'week' ? (u.lastSignIn ?? 0) > Date.now() - WEEK : !!u.lastSignIn && u.lastSignIn <= Date.now() - WEEK))
  const list = all.filter((u) => (tab === 'all' || u.status === tab) && match(u)), n = (s: AdminUser['status']) => all.filter((u) => u.status === s).length
  const about = waitingChanges().filter((c) => c.target && NOUN[c.kind] && all.some((u) => u.id === c.target)), mine = changesFor(me), forMe = about.filter((c) => mine.includes(c))
  const clear = () => { setQ(''); setRole(''); setAccounts(''); setSeen(''); setTab('all') }
  const exportCsv = () => download('users.csv', [['Name', 'User ID', 'Role', 'Accounts', 'Last sign-in', 'Status'], ...list.map((u) => [u.name, u.id, roleText(u), accountsText(u), u.lastSignIn ? stamp(u.lastSignIn) : 'Not signed in yet', USER_STATUS[u.status][1]])].map((r) => r.map(csvCell).join(',')).join('\r\n'))
  return (
    <>
      <PageHead small crumbs={[['Admin', readOnly ? undefined : '/admin/users'], ['Users']]} title="Users" meta={readOnly ? 'Read-only · your access ends 31 Mar 2027' : `${plural(all.length, 'user')} for Sharma Textiles`} actions={<>{canDownload && <Button size="md" hierarchy="secondary" onClick={exportCsv}>Export</Button>}{!readOnly && <LinkButton hierarchy="primary" to="/admin/users/new">Add user</LinkButton>}</>} />
      {readOnly ? <InlineAlert tone="info" title="You have read-only access">You can see users, approval rules, who can do what and the audit log. To change anything, ask Kiran Desai.</InlineAlert>
        : about.length > 0 && <InlineAlert tone="info" title={forMe.length ? `${plural(forMe.length, 'change')} ${forMe.length === 1 ? 'is' : 'are'} waiting for you` : `${plural(about.length, 'change')} ${about.length === 1 ? 'is' : 'are'} waiting for a second admin`} action={<Link className="btn btn--link btn--sm" to="/admin/changes">Review changes</Link>}>{`${listOf((forMe.length ? forMe : about).map((c) => `${all.find((u) => u.id === c.target)!.name}’s ${NOUN[c.kind]}`))} ${(forMe.length || about.length) === 1 ? 'takes' : 'take'} effect after ${forMe.length ? 'you approve' : `${PEOPLE[otherAdmin(me)].name} approves`}.`}</InlineAlert>}
      <Tabs label="Status" panelId="users-panel" value={tab} onChange={setTab} tabs={[['all', 'All', all.length], ['active', 'Active', n('active')], ['pending', 'Pending activation', n('pending')], ['locked', 'Locked', n('locked')], ['disabled', 'Disabled', n('disabled')]]} />
      <div id="users-panel" role="tabpanel" className="page__stack">
        <div className="filters"><SearchBox label="Search by name, user ID or mobile" value={q} onChange={setQ} />
          <Select label="Role" hideLabel value={role} onPick={setRole} options={[['', 'Any role'], ...Object.entries(ROLE_NAMES)]} />
          <Select label="Accounts" hideLabel value={accounts} onPick={setAccounts} options={[['', 'Any accounts'], ['some', 'Has accounts'], ['none', 'No accounts']]} />
          <Select label="Last sign-in" hideLabel value={seen} onPick={setSeen} options={[['', 'Any sign-in'], ['week', 'In the last 7 days'], ['old', 'Over 7 days ago'], ['never', 'Never signed in']]} /></div>
        {view === 'loading' ? <Loading label="Loading users…" rows={8} /> : view === 'error' ? <section className="card"><LoadError what="users" /></section>
          : !list.length ? <section className="card"><Empty icon={<MagnifyingGlassIcon size={24} />} title={text ? `No users match “${q.trim()}”` : 'No users match these filters'} action={<Button size="md" hierarchy="secondary" onClick={clear}>{text ? 'Clear search' : 'Clear filters'}</Button>}>Check the spelling, or search by user ID or mobile number. Disabled users show under the Disabled tab.</Empty></section>
            : <DataTable label="Users" className="grid-wrap--box" columns={[{ name: 'Name', width: '27%' }, { name: 'Role', width: '22%' }, { name: 'Accounts', width: '13%' }, { name: 'Last sign-in', width: '16%' }, { name: 'Status' }]}>
              <tbody>{list.map((u) => { const [tone, word] = USER_STATUS[u.status], c = waitingOn(u.id); return (
                <tr key={u.id}><Cell><Link className="grid__link" to={`/admin/users/${u.id}`}><UserLink u={u} you={PEOPLE[me].userId === u.id} /></Link></Cell><Cell label="Role">{roleText(u)}</Cell><Cell label="Accounts">{accountsText(u)}</Cell><Cell label="Last sign-in">{u.lastSignIn ? stamp(u.lastSignIn) : 'Not signed in yet'}</Cell>
                  <Cell label="Status"><span className="badges"><Badge tone={tone}>{word}</Badge>{c?.badge && !readOnly && <Link to={`/admin/changes/${c.id}`}><Badge tone="warning">{c.badge}</Badge></Link>}</span></Cell></tr>) })}</tbody>
            </DataTable>}
      </div>
    </>
  )
}
const UserLink = ({ u, you }: { u: AdminUser; you: boolean }) => <TwoLine title={u.name} sub={`${u.id}${you ? ' · you' : u.ends ? ` · access ends ${u.ends}` : ''}`} />
