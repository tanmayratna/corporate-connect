import { Fragment, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { CheckIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Input } from '../components/ui'
import { Cell, DataTable, LinkButton, Modal, PageHead, Select, TwoLine } from '../components/parts'
import { Missing } from '../maker/Payments'
import { plural } from '../work/money'
import { toast, useWork } from '../work/store'
import { AREAS, conflict, proposeRole } from './actions'
import type { AreaId, Right, Rights } from './data'
import { userOf, users, waitingOn } from './store'
import { second, SendModal, ViewChange } from './shared'
import { listOf } from './Users'

const RIGHTS: Right[] = ['view', 'create', 'approve', 'release'], word = (r: string) => r[0].toUpperCase() + r.slice(1)
/** What the bank allows any role to hold. Releasing money is always the bank's own step. */
const CAP: Record<AreaId, Right[]> = { balances: ['view'], statements: ['view'], payments: ['view', 'create', 'approve'], payees: ['view', 'create', 'approve'], admin: ['view', 'create', 'approve'] }
const holders = (id: string) => users().filter((u) => (u.roles as string[]).includes(id))

export function Roles() {
  const { admin: a, open } = useWork(), go = useNavigate(), own = a.roles.filter((r) => !r.template).length, [clone, setClone] = useState(open === 'clone'), [name, setName] = useState('Admin (copy)'), [from, setFrom] = useState('admin'), [error, setError] = useState<string>()
  const next = () => { if (!name.trim()) return setError('Give the role a name.'); if (a.roles.some((r) => r.name.toLowerCase() === name.trim().toLowerCase())) return setError('There’s already a role with this name.'); go(`/admin/roles/new?from=${from}&name=${encodeURIComponent(name.trim())}`) }
  return (
    <>
      <PageHead small crumbs={[['Admin', '/admin/users'], ['Roles and entitlements']]} title="Roles and entitlements" meta={`${plural(a.roles.length - own, 'bank template')} and ${plural(own, 'role')} of your own`} actions={<Button size="md" onClick={() => setClone(true)}>Clone a role</Button>} />
      <DataTable label="Roles" className="grid-wrap--box" columns={[{ name: 'Role', width: '34%' }, { name: 'Based on' }, { name: 'People' }, { name: 'Can transact' }, { name: 'Status', width: '14%' }]}><tbody>{a.roles.map((r) => (
        <tr key={r.id}><Cell><Link className="grid__link" to={`/admin/roles/${r.id}`}><TwoLine title={r.name} sub={r.about} /></Link></Cell><Cell label="Based on">{r.based}</Cell><Cell label="People">{holders(r.id).length}</Cell><Cell label="Can transact">{r.transact}</Cell><Cell label="Status"><Badge tone={r.template ? 'neutral' : 'success'}>{r.template ? 'Template' : 'Active'}</Badge></Cell></tr>))}</tbody></DataTable>
      {clone && <Modal title="Clone a role" sub="Start from a copy, then switch rights on or off. Bank templates themselves can’t be changed." onClose={() => setClone(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setClone(false)}>Cancel</Button><Button size="md" onClick={next}>Continue</Button></>}>
        <Select label="Copy from" value={from} onPick={(v) => { setFrom(v); if (/ \(copy\)$/.test(name)) setName(`${a.roles.find((r) => r.id === v)!.name} (copy)`) }} options={a.roles.map((r): [string, string] => [r.id, r.name])} /><Input label="Role name" value={name} maxLength={40} error={error} onChange={(e) => { setName(e.target.value); setError(undefined) }} /></Modal>}
    </>
  )
}

function Tick({ label, on, mixed, off, bad, onChange }: { label: string; on: boolean; mixed?: boolean; off?: boolean; bad?: boolean; onChange: (v: boolean) => void }) {
  return <label className="tick"><span className={`check__control${bad ? ' is-bad' : ''}`}><input type="checkbox" aria-label={label} aria-invalid={bad || undefined} checked={on} disabled={off} ref={(el) => { if (el) el.indeterminate = !!mixed }} onChange={(e) => onChange(e.target.checked)} /><CheckIcon size={12} weight="bold" /></span></label>
}

export function RolePage() {
  const { id } = useParams(), [params] = useSearchParams(), { admin: a, open } = useWork(), go = useNavigate(), fresh = id === 'new'
  const base = a.roles.find((r) => r.id === (fresh ? params.get('from') : id)), [rights, setRights] = useState<Rights | undefined>(() => base && (open === 'clash' ? { ...base.rights, payments: ['view', 'create'] } : open === 'role-send' ? { ...base.rights, statements: [] } : base.rights)), [ask, setAsk] = useState(open === 'role-send')
  if (!base || !rights) return <Missing what="role" to="/admin/roles" />
  const name = fresh ? params.get('name') || `${base.name} (copy)` : base.name, locked = !fresh && base.template, clash = conflict({ rights }), people = holders(base.id), waiting = !fresh && waitingOn(base.id, 'role')
  const dirty = fresh || JSON.stringify(rights) !== JSON.stringify(base.rights), empty = Object.values(rights).every((r) => !r.length)
  /** Nobody can act on what they can't see, so View comes with the rest and goes with them. */
  const flip = (areas: AreaId[], r: Right, on: boolean) => setRights((old) => { const next = { ...old! }; for (const k of areas) { if (!CAP[k].includes(r)) continue; const want = on ? new Set<Right>([...next[k], r, 'view']) : new Set(r === 'view' ? [] : next[k].filter((x) => x !== r)); next[k] = RIGHTS.filter((x) => want.has(x)) } return next })
  const transact = rights.payments.includes('create') ? 'Initiate only' : rights.payments.includes('approve') ? 'Approve only' : 'Never'
  const send = () => { proposeRole({ ...base, id: fresh ? `role-${a.seq}` : base.id, name, based: fresh ? base.name : base.based, about: fresh ? `Copy of ${base.name}` : base.about, template: false, status: 'active', transact, rights, lastChanged: '31 Dec 2026' }, fresh ? undefined : base); setAsk(false); toast(`Sent to ${second()} for approval.`); go('/admin/changes') }
  return (
    <>
      <PageHead small crumbs={[['Roles', '/admin/roles'], [name]]} title={name} meta={fresh ? `Draft · cloned from the ${base.name} template` : base.template ? `Bank template · ${plural(people.length, 'person', 'people')}` : `Copy of ${base.based}, made by Kiran Desai${base.lastChanged ? ` on ${base.lastChanged}` : ''}`} />
      {clash ? <InlineAlert tone="danger" title="A role can’t both manage users and make payments. Remove one of these.">Turn off Create under Single and bulk payments, or remove Users, roles and rules. The bank never lets one person set up users and move money.</InlineAlert>
        : waiting ? <InlineAlert tone="warning" title="A change to this role is waiting for a second admin" action={<ViewChange id={waiting.id} />}>You can change it again once that is decided.</InlineAlert>
          : locked ? <InlineAlert tone="info" title="Bank templates can’t be changed">Clone this role to make your own version.</InlineAlert> : null}
      <section className="card card--roomy"><div><h2>Rights</h2><p>{locked ? 'What everyone with this role can do.' : 'Switch rights on or off by area. The bank caps what any role can hold.'}</p></div>
        <div className="grid-wrap grid-wrap--box rights" role="region" aria-label="Rights" tabIndex={0}><table className="grid"><thead><tr><th scope="col">Module</th>{RIGHTS.map((r) => <th key={r} scope="col">{word(r)}</th>)}</tr></thead><tbody>{AREAS.map(([area, rows]) => <Fragment key={area}>
          <tr className="grid__group"><th scope="row">{area}</th>{RIGHTS.map((r) => { const can = rows.filter(([k]) => CAP[k].includes(r)), n = can.filter(([k]) => rights[k].includes(r)).length; return <td key={r}><Tick label={`${area}, all: ${word(r)}`} on={!!n && n === can.length} mixed={!!n && n < can.length} off={locked || !can.length} bad={clash && area === 'Payments' && r === 'create'} onChange={(v) => flip(can.map(([k]) => k), r, v)} /></td> })}</tr>
          {rows.map(([k, label]) => <tr key={k}><th scope="row">{label}</th>{RIGHTS.map((r) => <td key={r}><Tick label={`${label}: ${word(r)}`} on={rights[k].includes(r)} off={locked || !CAP[k].includes(r)} bad={clash && k === 'payments' && r === 'create'} onChange={(v) => flip([k], r, v)} /></td>)}</tr>)}</Fragment>)}</tbody></table></div>
        <div className="page__foot"><p>{clash ? 'Fix the highlighted right to continue.' : people.length && !fresh ? `${listOf(people.map((u) => u.name))} ${people.length === 1 ? 'has' : 'have'} this role.${locked ? '' : ' Changes reach them after a second admin approves.'}` : 'Nobody has this role yet.'}</p>
          <div className="row-actions"><LinkButton size="lg" to="/admin/roles">{locked ? 'Back to roles' : 'Cancel'}</LinkButton>{!locked && <Button disabled={clash || !dirty || empty || !!waiting} onClick={() => setAsk(true)}>Send for approval</Button>}</div></div>
      </section>
      {ask && dirty && !clash && <SendModal title={`Send ${name} for approval?`} sub={fresh ? 'The new role is added once a second admin agrees.' : `${people.length ? listOf(people.map((u) => userOf(u.id)!.name)) : 'Nobody'} ${people.length === 1 ? 'has' : 'have'} this role today.`} onClose={() => setAsk(false)} onSend={send} />}
    </>
  )
}
