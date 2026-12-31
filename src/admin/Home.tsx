import { Link } from 'react-router'
import { UserPlusIcon } from '@phosphor-icons/react'
import { InlineAlert } from '../components/ui'
import { LinkButton, Loading } from '../components/parts'
import { Hero, List, Tile } from '../app/widgets'
import type { Line } from '../app/widgets'
import { formatShortDate, partOfDay } from '../auth/format'
import { LoadError } from '../maker/Payments'
import { first } from '../work/matrix'
import { plural } from '../work/money'
import { useMe, useWork } from '../work/store'
import { auditLog, exact } from './audit'
import { admin, changesFor, otherAdmin, users, waitingChanges, waitingOn } from './store'

export function AdminHome() {
  const { me } = useMe(), { view } = useWork(), all = users(), waiting = waitingChanges(), forMe = changesFor(me), other = first(otherAdmin(me))
  const active = all.filter((u) => u.status === 'active').length, locked = all.filter((u) => u.status === 'locked'), expiring = all.filter((u) => u.expires && u.status === 'active')
  const attention: Line[] = [
    ...locked.map((u): Line => ({ id: u.id, name: u.name, note: `Locked: ${u.why}`, tone: 'danger', tag: waitingOn(u.id, 'unlock') ? 'Unlock waiting' : 'Locked', amount: formatShortDate(u.since!), to: `/admin/users/${u.id}` })),
    ...expiring.map((u): Line => ({ id: u.id, name: u.name, note: 'Password expires soon. They change it themselves.', tone: 'warning', tag: 'Expiring', amount: u.expires!, to: `/admin/users/${u.id}` })),
    ...all.filter((u) => u.status === 'pending' && !waitingOn(u.id, 'user')).map((u): Line => ({ id: u.id, name: u.name, note: 'Hasn’t signed in for the first time yet', tone: 'info', tag: 'Pending activation', amount: '', to: `/admin/users/${u.id}` })),
  ]
  return (
    <>
      <div className="page__head"><div><p className="page__meta">Thursday, 31 December</p><h1 className="heading-3">Good {partOfDay()}, {first(me)}</h1></div><div className="page__actions"><LinkButton to="/admin/users/new" hierarchy="primary"><UserPlusIcon size={16} />Add user</LinkButton></div></div>
      <nav className="linktabs" aria-label="Home sections"><Link to="/home" aria-current="page">Overview</Link><Link to="/admin/users">Users</Link><Link to="/admin/roles">Roles</Link><Link to="/admin/changes">Pending changes</Link></nav>
      {view === 'loading' ? <section className="card"><Loading label="Loading your home page" rows={8} /></section> : view === 'error' ? <section className="card"><LoadError what="your home page" /></section> : <>
        <InlineAlert tone="info" title="The quarterly access review is due by 15 Jan" action={<Link className="btn btn--link btn--sm" to="/admin/users">Start review</Link>}>{`${plural(all.length, 'user')} and ${admin().roles.length} roles to confirm. ${other} signs off as second admin.`}</InlineAlert>
        <div className="grid-2"><Hero title="Waiting for second admin" value={String(waiting.length)} note={waiting.length === 1 ? 'change' : 'changes'} foot={forMe.length ? `${plural(forMe.length, 'change')} for you to decide` : `${other} approves admin changes`} to="/admin/changes" /><Hero title="Active users" value={String(active)} note={`of ${all.length}`} foot={`${locked.length} locked · ${plural(expiring.length, 'password')} ${expiring.length === 1 ? 'expires' : 'expire'} this week`} to="/admin/users" /></div>
        <div className="grid-3"><Tile title="Locked users" value={String(locked.length)} note="Unlocking needs a second admin" /><Tile title="Passwords expiring" value={String(expiring.length)} note="In the next 7 days" /><Tile title="Roles" value={String(admin().roles.length)} note="Last changed 18 Dec" /></div>
        {waiting.length > 0 && <List title="Pending admin changes" all="View all" to="/admin/changes" lines={waiting.map((c) => ({ id: c.id, name: c.title, note: `${c.sub} · ${c.by === me ? 'by you' : `by ${first(c.by)}`}`, tone: 'warning', tag: c.by === me ? `Waiting for ${other}` : 'Waiting for you', amount: formatShortDate(c.at), to: `/admin/changes/${c.id}` }))} />}
        {attention.length > 0 && <List title="Users needing attention" all="View all users" to="/admin/users" lines={attention} />}
      </>}
    </>
  )
}

/** The auditor's home: what they can read, and what happened last. */
export function AuditorHome() {
  const { me } = useMe(); useWork()
  const log = auditLog(), all = users()
  return (
    <>
      <div className="page__head"><div><p className="page__meta">Thursday, 31 December</p><h1 className="heading-3">Good {partOfDay()}, {first(me)}</h1></div><div className="page__actions"><LinkButton to="/audit" hierarchy="primary">Search the audit log</LinkButton></div></div>
      <InlineAlert tone="info" title="You have read-only access">You can see users, approval rules, who can do what and the audit log until 31 Mar 2027. To change anything, ask Kiran Desai.</InlineAlert>
      <div className="grid-2"><Hero title="Audit events today" value={String(log.filter((e) => formatShortDate(e.at) === formatShortDate(Date.now())).length)} note="recorded" foot="Kept for 10 years, never edited" to="/audit" /><Hero title="Users" value={String(all.length)} note={`${all.filter((u) => u.status === 'active').length} active`} foot="See what each of them can do" to="/admin/who-can?by=person" /></div>
      <List title="Latest activity" all="View the audit log" to="/audit" lines={log.slice(0, 6).map((e) => ({ id: e.id, name: `${e.name}: ${e.action[0].toLowerCase()}${e.action.slice(1)}`, note: `${e.object} · ${e.about}`, tone: 'neutral', tag: e.role, amount: exact(e.at).split(', ')[1].replace(/:\d\d /, ' '), to: `/audit/${e.id}` }))} />
    </>
  )
}
