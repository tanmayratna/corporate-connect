import { Fragment, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { ProhibitIcon } from '@phosphor-icons/react'
import { Badge, Button } from '../components/ui'
import { Cell, DataTable, Empty, LinkButton, Modal, PageHead, Select, TwoLine } from '../components/parts'
import { plural } from '../work/money'
import { toast, useMe, useWork } from '../work/store'
import { startExport } from './actions'
import { ROLE_NAMES } from './data'
import type { AdminUser } from './data'
import { approves, givenName, isMaker, users } from './store'
import { listOf } from './Users'
import { byPerson, canNow, cap, functions, whoCanCsv } from './whoCan'

const roles = (u: AdminUser) => u.roles.map((r) => ROLE_NAMES[r]).join(' + ')
export function WhoCan() {
  const { access } = useMe(), { open } = useWork(), [params, setParams] = useSearchParams(), go = useNavigate(), [ask, setAsk] = useState(open === 'export'), readOnly = access === 'auditor'
  const person = params.get('by') === 'person', fns = functions(), f = fns.find((x) => x.id === params.get('f')) ?? fns[0], all = users().filter((u) => u.status !== 'disabled'), u = all.find((x) => x.id === params.get('u')) ?? all.find((x) => x.id === 'ARJUN.M') ?? all[0]
  const people = f.steps.flatMap((s) => s.people), mine = byPerson(u), names = (l: AdminUser[], word = 'or') => (l.length > 1 ? `${l.slice(0, -1).map((x) => x.name).join(', ')} ${word} ${l.at(-1)!.name}` : l[0]?.name ?? 'nobody')
  const short = f.steps.flatMap((s) => { const on = s.people.filter((p) => p.status === 'active'), out = s.people.filter((p) => p.status !== 'active'); return out.length ? [`${listOf(out.map((x) => givenName(x.name)))} ${out.length === 1 ? 'isn’t' : 'aren’t'} active, so today it’s ${on.length && on.length > s.need ? `any ${s.need} of ${names(on, 'and')}` : names(on, 'and')}.`] : [] })
  const sentence = f.verb === 'approve' ? `${f.name.replace('Approve payments', 'A payment').replace('Approve new beneficiaries', 'A new beneficiary')} needs ${f.steps.map((s) => (s.need === 1 ? names(s.people) : `any ${s.need} of ${names(s.people, 'and')}`)).join(', then ')}${f.rule ? ` (rule ${f.rule})` : ''}.` : `${names(people, 'and')} can ${f.verb}.`
  const can = isMaker(u) ? 'can create, never approve' : approves(u) ? 'can approve, never create' : u.roles.includes('auditor') ? 'can look, never change anything' : u.roles.includes('admin') ? 'can manage users, never move money' : 'can view, and start sweeps'
  return (
    <>
      <PageHead small crumbs={[['Admin', readOnly ? undefined : '/admin/users'], ['Who can do what']]} title="Who can do what" meta="Live from roles, groups, account access and approval rules" actions={<Button size="md" hierarchy="secondary" onClick={() => setAsk(true)}>Export for auditors</Button>} />
      <div className="who-bar"><div className="seg" role="group" aria-label="Show">{([['', 'By function'], ['person', 'By person']] as const).map(([v, t]) => <button key={t} type="button" aria-pressed={person === (v === 'person')} onClick={() => setParams(v ? { by: v } : {})}>{t}</button>)}</div>
        {person ? <Select label="Person" value={u.id} onPick={(v) => setParams({ by: 'person', u: v })} options={all.map((x): [string, string] => [x.id, `${x.name} · ${roles(x)}`])} /> : <Select label="Function" value={f.id} onPick={(v) => setParams({ f: v })} options={fns.map((x): [string, string] => [x.id, x.name])} />}</div>
      {person ? <><section className="card"><h2>{`${givenName(u.name)} ${can}`}</h2><p>{`${u.id} · ${roles(u)} · ${mine.length ? plural(mine.length, 'function') : 'no functions that move money or change access'}.${u.status === 'active' ? '' : ` Their account is ${u.status}, so they can’t do any of this today.`}`}</p></section>
        {mine.length > 0 && <DataTable label="Functions" className="grid-wrap--box" columns={[{ name: 'Function', width: '40%' }, { name: 'Step' }, { name: 'Limit' }, { name: 'Through' }]}><tbody>{mine.map(({ f: x, s }) => <tr key={x.id + s.name}><Cell><Link className="grid__link" to={`/admin/who-can?f=${x.id}`}>{x.name}</Link></Cell><Cell label="Step">{s.name}</Cell><Cell label="Limit">{cap(x, s, u)}</Cell><Cell label="Through">{s.through}</Cell></tr>)}</tbody></DataTable>}</>
        : !people.length ? <section className="card"><Empty icon={<ProhibitIcon size={24} />} title="Nobody can do this today" action={!readOnly && <LinkButton to="/admin/access">Open account access</LinkButton>}>{`No user has initiate access on ${f.name.replace('Start payments from ', '')}. Give someone access under Account access, and it goes to a second admin.`}</Empty></section>
          : <><section className="card"><h2>{`${plural(people.length, 'person', 'people')} can ${f.verb}${f.steps.length > 1 ? `, in ${f.steps.length} steps` : ''}`}</h2><p>{sentence}{short.map((x) => ` ${x}`).join('')}</p></section>
            <DataTable label="People" className="grid-wrap--box" columns={[{ name: 'Person', width: '28%' }, { name: 'Step' }, { name: 'Through' }, { name: f.verb === 'approve' ? 'Can approve up to' : 'Limit per payment' }, { name: 'Status' }]}><tbody>{f.steps.map((s) => <Fragment key={s.name}>{f.steps.length > 1 && <tr className="grid__group"><th colSpan={5} scope="colgroup">{s.people.length === 1 ? `${s.name} · ${s.people[0].name}` : `${s.name} · any ${s.need} of ${s.people.length}`}</th></tr>}{s.people.map((x) => { const [tone, word] = canNow(x); return (
              <tr key={x.id}><Cell><Link className="grid__link" to={`/admin/who-can?by=person&u=${x.id}`}><TwoLine title={x.name} sub={`${x.id} · ${roles(x)}`} /></Link></Cell><Cell label="Step">{s.name}</Cell><Cell label="Through">{s.through}</Cell><Cell label="Limit">{cap(f, s, x)}</Cell><Cell label="Status"><Badge tone={tone}>{word}</Badge></Cell></tr>) })}</Fragment>)}</tbody></DataTable></>}
      {ask && <Modal title="Export who can do what" sub="We’ll prepare a CSV file with every function, person, limit and approval rule as of now, stamped with your name and the time. It opens in Excel and stays in Downloads for 7 days." onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Cancel</Button><Button size="md" onClick={() => { startExport('Who can do what, 31 Dec 2026', 'CSV · by function', whoCanCsv()); setAsk(false); toast('Preparing your export.'); go('/audit?tab=downloads') }}>Prepare export</Button></>} />}
    </>
  )
}
