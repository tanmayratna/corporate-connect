import { Fragment, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { ArrowRightIcon, CheckCircleIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import type { Tone } from '../components/ui'
import { Cell, DataTable, Empty, LinkButton, Loading, Modal, PageHead, ReasonForm, Rows, TwoLine } from '../components/parts'
import { formatDate, formatShortDate, formatTime } from '../auth/format'
import { SubmitModal } from '../maker/SubmitModal'
import { LoadError, Missing } from '../maker/Payments'
import { first, PEOPLE } from '../work/matrix'
import { shortDay, TODAY } from '../work/dates'
import { toast, useMe, useWork } from '../work/store'
import type { Change, Field } from './data'
import { decide, givenName, otherAdmin, stamp, statusNow, withdrawChange } from './store'

const TAG: Record<Change['status'], [Tone, string]> = { waiting: ['warning', 'Waiting'], approved: ['success', 'Approved'], rejected: ['danger', 'Rejected'], withdrawn: ['neutral', 'Withdrawn'], expired: ['neutral', 'Expired'] }
const isToday = (ts: number) => formatShortDate(ts) === shortDay(TODAY)
const PEOPLE_KINDS: Change['kind'][] = ['user', 'limit', 'unlock', 'enable', 'disable', 'reset', 'member']
const REASONS: Partial<Record<Change['kind'], string[]>> = { user: ['Wrong account access', 'Limit is too high', 'Person shouldn’t have access'], limit: ['Limit is too high', 'Not agreed with the directors'], rule: ['Not in the board resolution', 'Wrong amount band', 'Too few approvers'], setting: ['Weakens our controls', 'Not agreed with the directors'], access: ['Wrong account access', 'Person shouldn’t have access'] }
const what = (c: Change) => `${c.title[0].toLowerCase()}${c.title.slice(1)}`.replace(' · ', ' ')

type Tab = 'you' | 'yours' | 'decided'
export function Changes() {
  const { me } = useMe(), { admin: a, view } = useWork(), [params, setParams] = useSearchParams()
  const by: Record<Tab, Change[]> = { you: a.changes.filter((c) => statusNow(c) === 'waiting' && c.by !== me), yours: a.changes.filter((c) => statusNow(c) === 'waiting' && c.by === me), decided: a.changes.filter((c) => statusNow(c) !== 'waiting').sort((x, y) => (y.decided?.at ?? y.expires) - (x.decided?.at ?? x.expires)) }
  const tab = (params.get('tab') as Tab) ?? (by.you.length || !by.yours.length ? 'you' : 'yours'), list = by[tab]
  const groups = tab === 'decided' ? [['', list] as const] : ([['Users', list.filter((c) => PEOPLE_KINDS.includes(c.kind))], ['Rules and settings', list.filter((c) => !PEOPLE_KINDS.includes(c.kind))]] as const).filter(([, l]) => l.length)
  return (
    <>
      <PageHead small crumbs={[['Admin', '/admin/users'], ['Pending changes']]} title="Pending changes" meta="Changes that need a second admin before they take effect" />
      <Tabs label="Changes" panelId="changes-panel" value={tab} onChange={(t) => setParams({ tab: t })} tabs={[['you', 'Waiting for you', by.you.length], ['yours', 'Proposed by you', by.yours.length], ['decided', 'Decided', by.decided.length]]} />
      <div id="changes-panel" role="tabpanel" className="page__stack">
        {view === 'loading' ? <Loading label="Loading changes" /> : view === 'error' ? <section className="card"><LoadError what="pending changes" /></section>
          : !list.length ? <section className="card"><Empty tone="success" icon={<CheckCircleIcon size={24} />} title={tab === 'you' ? 'Nothing is waiting for you' : 'You have nothing waiting'}>{tab === 'you' ? `Changes ${first(otherAdmin(me))} proposes show up here for you to approve.` : `Changes you make wait here until ${first(otherAdmin(me))} approves them.`}</Empty></section>
            : <DataTable label="Changes" className="grid-wrap--box" columns={[{ name: 'Change', width: '40%' }, { name: 'Proposed by' }, { name: 'Proposed on' }, { name: tab === 'decided' ? 'Decided' : 'Expires' }, { name: 'Status' }]}>
              <tbody>{groups.map(([g, l]) => <Fragment key={g}>{g && <tr className="grid__group"><th colSpan={5} scope="colgroup">{g}</th></tr>}{l.map((c) => { const s = statusNow(c), soon = s === 'waiting' && isToday(c.expires); return (
                <tr key={c.id}><Cell><Link className="grid__link" to={`/admin/changes/${c.id}`}><TwoLine title={c.title} sub={c.sub} /></Link></Cell><Cell label="Proposed by">{PEOPLE[c.by].name}</Cell><Cell label="Proposed on">{stamp(c.at)}</Cell>
                  <Cell label={tab === 'decided' ? 'Decided' : 'Expires'}>{tab === 'decided' ? (c.decided ? `${stamp(c.decided.at)}` : formatDate(c.expires)) : soon ? `Today, ${formatTime(c.expires)}` : formatDate(c.expires)}</Cell><Cell label="Status"><Badge tone={soon ? 'danger' : TAG[s][0]}>{soon ? 'Expires today' : TAG[s][1]}</Badge></Cell></tr>) })}</Fragment>)}</tbody>
            </DataTable>}
      </div>
    </>
  )
}

/** Before and after, one row per field. */
export function BeforeAfter({ fields }: { fields: Field[] }) {
  return <DataTable label="Before and after" className="grid-wrap--diff" columns={[{ name: 'Field', width: '30%' }, { name: 'Before' }, { name: 'After' }, { name: 'Change', width: '104px' }]}>
    <tbody>{fields.map(([k, from, to]) => { const added = from === '—', same = from === to; return <tr key={k + to}><Cell><strong>{k}</strong></Cell><Cell label="Before">{added || same ? from : <s>{from}</s>}</Cell><Cell label="After"><span className="diff__to"><ArrowRightIcon size={16} aria-hidden="true" />{to}</span></Cell><Cell label="Change"><Badge tone={added ? 'success' : same ? 'neutral' : 'warning'}>{added ? 'Added' : same ? 'No change' : 'Changed'}</Badge></Cell></tr> })}</tbody>
  </DataTable>
}

export function ChangeDetail() {
  const { id } = useParams(), { me } = useMe(), { admin: a, open } = useWork(), go = useNavigate()
  const [yes, setYes] = useState(open === 'approve'), [no, setNo] = useState(open === 'reject'), [undo, setUndo] = useState(open === 'withdraw')
  const [reason, setReason] = useState(''), [note, setNote] = useState(''), [error, setError] = useState<string>()
  const c = a.changes.find((x) => x.id === id)
  if (!c) return <Missing what="change" to="/admin/changes" />
  const s = statusNow(c), own = c.by === me, active = s === 'waiting' && !own, by = PEOPLE[c.by].name, other = PEOPLE[otherAdmin(c.by)].name, name = c.title.split(' · ')[1] ?? c.title
  const when = `${isToday(c.at) ? 'today' : `on ${formatDate(c.at)}`} at ${formatTime(c.at)}`, back = () => go('/admin/changes')
  const reject = () => {
    if (!reason) { setError('Choose a reason before you reject.'); return }
    if (reason === 'Other reason' && !note.trim()) { setError('Add a short note, so they know what’s wrong.'); return }
    if (decide(c.id, false, reason, note.trim())) toast(`${c.title} rejected. ${by} has been told.`)
    setNo(false); back()
  }
  const banner = s === 'approved' ? <InlineAlert tone="success" title={c.done.title}>{c.done.text}</InlineAlert>
    : s === 'rejected' ? <InlineAlert tone="danger" title={`${c.decided!.by === me ? 'You' : PEOPLE[c.decided!.by].name} rejected this: ${c.decided!.reason}`}>{c.decided!.note ? `“${c.decided!.note}” ` : ''}Nothing changed.</InlineAlert>
      : s === 'withdrawn' ? <InlineAlert tone="info" title={`${own ? 'You' : by} withdrew this change`}>Nothing changed.</InlineAlert>
        : s === 'expired' ? <InlineAlert tone="warning" title={`This change expired on ${formatDate(c.expires)}`}>No second admin acted within 7 days, so nothing changed. {c.kind === 'rule' ? 'Payments keep the current rule. ' : ''}{own ? 'You' : givenName(by)} can propose it again.</InlineAlert>
          : own ? <InlineAlert tone="info" title="You proposed this change">A second admin must approve it. {other} has been told. You can withdraw it until then.</InlineAlert>
            : c.warn ? <InlineAlert tone="warning" title={c.warn.title}>{c.warn.text}</InlineAlert>
              : <InlineAlert tone="warning" title="Waiting for a second admin">{c.kind === 'user' ? `Nothing has changed yet. ${name} gets no access and no credentials until you approve.` : 'Nothing has changed yet. It takes effect as soon as you approve.'}</InlineAlert>
  return (
    <>
      <PageHead small crumbs={[['Pending changes', '/admin/changes'], [c.crumb]]} title={c.title} meta={`Proposed by ${own ? 'you' : by} ${when} · ${s === 'waiting' ? `expires ${isToday(c.expires) ? `today at ${formatTime(c.expires)}` : formatDate(c.expires)}` : TAG[s][1].toLowerCase()}`} />
      {banner}
      <div className="split">
        <section className="card card--roomy"><div><h2>What changes</h2><p>{c.kind === 'setting' ? 'One company setting, before and after.' : 'Every field and right, before and after.'}</p></div>
          <BeforeAfter fields={c.fields} />
          <div className="page__foot"><p>{s === 'expired' ? 'Expired changes can’t be approved.' : s !== 'waiting' ? '' : own ? 'Only another admin can approve a change you made.' : c.warn ? 'The change is written to the audit log with both admins’ names.' : 'You’ll confirm with a one-time code sent to your mobile.'}</p>
            <div className="row-actions">{active ? <><Button hierarchy="secondary" onClick={() => setNo(true)}>Reject</Button><Button onClick={() => setYes(true)}>Approve with OTP</Button></>
              : <>{s === 'waiting' ? <Button hierarchy="secondary" onClick={() => setUndo(true)}>Withdraw change</Button> : <LinkButton size="lg" to="/admin/changes">{s === 'expired' ? 'Close' : 'Back to changes'}</LinkButton>}{(s === 'waiting' || s === 'expired') && <Button disabled>Approve</Button>}</>}</div></div>
        </section>
        <div className="page__stack">
          {c.decided?.audit && s !== 'withdrawn' && <section className="card"><h2>Recorded in the audit log</h2><Rows items={[['Proposed by', `${by} · ${stamp(c.at)}`], [s === 'approved' ? 'Approved by' : 'Rejected by', `${PEOPLE[c.decided.by].name} with OTP · ${stamp(c.decided.at)}`], ['Audit reference', c.decided.audit]]} /></section>}
          {c.plain && <section className="card"><h2>In plain words</h2><p>{c.plain}</p></section>}
          {c.affects && <section className="card"><h2>Who this affects</h2><Rows items={c.affects} /></section>}
          {c.reason && <section className="card"><h2>Reason {givenName(by)} gave</h2><p>“{c.reason}”</p></section>}
          {!c.decided && !c.affects && <section className="card"><h2>Who and when</h2><Rows items={[['Proposed by', `${by}, Admin`], ['Proposed on', `${formatDate(c.at)}, ${formatTime(c.at)}`], ['From', 'Chrome on Windows · Surat'], [s === 'expired' ? 'Expired' : 'Expires', `${formatDate(c.expires)}, ${formatTime(c.expires)}`]]} /></section>}
        </div>
      </div>
      {yes && active && <SubmitModal title={`Approve ${what(c)}?`} sub={`${by} proposed this ${when}. Nothing changes until you approve.`} saved="Nothing changed." cta="Approve change" busyText="Approving" rows={[['Takes effect', 'As soon as you approve'], ['Then', c.then ?? `${givenName(by)} is told`]]} onClose={() => setYes(false)} onOk={() => { setYes(false); toast(decide(c.id, true) ? `Approved. ${by} has been told.` : 'This change is no longer waiting, so nothing changed.'); window.scrollTo({ top: 0 }) }} />}
      {no && active && <Modal title={`Reject ${what(c)}?`} sub={`${by} will see your reason. Nothing changes${c.kind === 'user' ? ' and no credentials go out' : ''}.`} onClose={() => setNo(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setNo(false)}>Cancel</Button><Button size="md" className="btn--danger" onClick={reject}>Reject change</Button></>}>
        <ReasonForm reasons={[...(REASONS[c.kind] ?? ['Not needed now', 'Needs more detail']), 'Other reason']} reason={reason} onReason={(r) => { setReason(r); setError(undefined) }} note={note} onNote={(n) => { setNote(n); setError(undefined) }} error={error} max={200} /></Modal>}
      {undo && own && s === 'waiting' && <Modal title="Withdraw this change?" sub={`${c.title}. ${other} won’t see it any more, and nothing changes.`} onClose={() => setUndo(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setUndo(false)}>Keep it</Button><Button size="md" className="btn--danger" onClick={() => { withdrawChange(c.id); setUndo(false); toast('Withdrawn. Nothing changed.') }}>Withdraw change</Button></>} />}
    </>
  )
}
