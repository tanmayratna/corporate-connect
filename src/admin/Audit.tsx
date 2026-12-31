import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { DownloadSimpleIcon, MagnifyingGlassIcon } from '@phosphor-icons/react'
import { formatDate, formatShortDate } from '../auth/format'
import { Badge, Button, InlineAlert, Tabs } from '../components/ui'
import { canDownload, Cell, DataTable, download, Empty, Loading, Modal, PageHead, Pager, Rows, SearchBox, Select, Timeline, TwoLine, usePages } from '../components/parts'
import { LoadError, Missing } from '../maker/Payments'
import { PEOPLE } from '../work/matrix'
import { inr, plural } from '../work/money'
import { toast, useMe, useWork } from '../work/store'
import { startExport } from './actions'
import { auditCsv, auditLog, exact, search, usersCsv } from './audit'
import type { AuditEvent, Filters } from './audit'
import type { Export } from './data'
import { stamp } from './store'
import { whoCanCsv } from './whoCan'

const MONTHS: [string, string][] = [['2026-12', 'December 2026'], ['2026-11', 'November 2026'], ['', 'Any month']]
const ACTIONS: [string, string][] = [['', 'Any action'], ['approve', 'Approvals of payments and files'], ['submit', 'Created, edited or submitted'], ['return', 'Rejected, sent back or withdrawn'], ['admin', 'Admin changes'], ['export', 'Exports']]
const AMOUNTS: [string, string][] = [['', 'Any amount'], ['500000', 'Above ₹5,00,000'], ['2500000', 'Above ₹25,00,000']]
const nameOf = (list: [string, string][], v: string) => list.find((x) => x[0] === v)?.[1] ?? ''
const csvOf = (e: Export) => e.csv ?? (e.id === 'e4' ? auditCsv(search(auditLog(), { month: '2026-11', action: 'approve', amount: '2500000', user: '', q: '' })) : e.id === 'e3' ? whoCanCsv() : usersCsv())

export function Audit() {
  const { access } = useMe(), { view, open, admin: a } = useWork(), [params, setParams] = useSearchParams(), go = useNavigate(), [ask, setAsk] = useState(open === 'export')
  const get = (k: string) => params.get(k) ?? '', f: Filters = { month: params.get('month') ?? '2026-12', action: get('action'), amount: get('amount'), user: get('user'), q: get('q') }, tab = params.get('tab') === 'downloads' ? 'downloads' : 'search'
  const put = (k: string) => (v: string) => { const p = new URLSearchParams(params); if (v || k === 'month') p.set(k, v); else p.delete(k); setParams(p, { replace: true }) }
  const log = auditLog(), list = search(log, f), { rows, pager } = usePages(list), people = [...new Map(log.filter((e) => e.userId !== '—').map((e) => [e.userId, e.name]))].sort((x, y) => x[1].localeCompare(y[1]))
  const month = nameOf(MONTHS, f.month), about = [f.action && nameOf(ACTIONS, f.action).toLowerCase(), f.amount && nameOf(AMOUNTS, f.amount).toLowerCase(), f.month && `in ${month}`].filter(Boolean).join(' '), clear = () => setParams({ month: '' })
  const title = `${f.action ? nameOf(ACTIONS, f.action).replace(' of payments and files', '') : 'Audit events'}${f.amount ? ` above ${f.amount === '500000' ? '₹5 lakh' : '₹25 lakh'}` : ''}${f.month ? `, ${month.slice(0, 3)} ${month.slice(-4)}` : ''}`
  return (
    <>
      <PageHead small title="Audit log" meta="Every action anyone takes, kept for 10 years and never edited" actions={tab === 'search' && <Button size="md" hierarchy="secondary" disabled={!list.length} onClick={() => setAsk(true)}>Export</Button>} />
      {access === 'auditor' && <InlineAlert tone="info" title="You have read-only access">You can search the log and export it. Each export is recorded with your name.</InlineAlert>}
      <Tabs label="Audit log" panelId="audit-panel" value={tab} onChange={(t) => setParams(t === 'downloads' ? { tab: t } : {})} tabs={[['search', 'Search'], ['downloads', 'Downloads', a.exports.length]]} />
      <div id="audit-panel" role="tabpanel" className="page__stack">{tab === 'downloads' ? <Downloads list={a.exports} /> : <>
        <div className="filters"><SearchBox label="Reference, payee or user ID" value={f.q} onChange={put('q')} /><Select label="Month" hideLabel value={f.month} onPick={put('month')} options={MONTHS} /><Select label="Action" hideLabel value={f.action} onPick={put('action')} options={ACTIONS} /><Select label="Amount" hideLabel value={f.amount} onPick={put('amount')} options={AMOUNTS} /><Select label="User" hideLabel value={f.user} onPick={put('user')} options={[['', 'Anyone'], ...people]} /></div>
        {view === 'loading' ? <Loading label="Loading the audit log" rows={8} /> : view === 'error' ? <section className="card"><LoadError what="the audit log" /></section>
          : !list.length ? <section className="card"><Empty icon={<MagnifyingGlassIcon size={24} />} title="No events match these filters" action={<Button size="md" hierarchy="secondary" onClick={clear}>Clear filters</Button>}>Try a wider date range or remove a filter. Searches look at references, payees and user IDs.</Empty></section>
            : <><p className="body-sm" role="status">{plural(list.length, 'event')}{about && ` · ${about}`}</p>
              <DataTable label="Audit log" className="grid-wrap--box" columns={[{ name: 'Date and time', width: '19%' }, { name: 'User', width: '16%' }, { name: 'Action', width: '18%' }, { name: 'Object' }, { name: 'Amount', right: true, width: '14%' }, { name: 'Outcome', width: '10%' }]}><tbody>{rows.map((e) => { const [d, t] = exact(e.at).split(', '); return (
                <tr key={e.id}><Cell><Link className="grid__link" to={`/audit/${e.id}`}><TwoLine title={d} sub={t} /></Link></Cell><Cell label="User"><TwoLine title={e.name} sub={e.role} /></Cell><Cell label="Action">{e.action}</Cell><Cell label="Object"><TwoLine title={e.object} sub={e.about} /></Cell><Cell label="Amount" right>{e.amount ? inr(e.amount) : '—'}</Cell><Cell label="Outcome"><Badge tone="success">Success</Badge></Cell></tr>) })}</tbody></DataTable>
              {list.length > 10 && <Pager {...pager} />}</>}</>}</div>
      {ask && list.length > 0 && <Modal title={`Export ${plural(list.length, 'event')}?`} sub={`You’ll get a CSV file${about ? ` of the ${about}` : ''}, with date, user, action, object and amount. It opens in Excel, is stamped with your name and the time, and stays in Downloads for 7 days.`} onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Cancel</Button><Button size="md" onClick={() => { startExport(title, `CSV · ${plural(list.length, 'event')}`, auditCsv(list)); setAsk(false); toast('Preparing your export.'); go('/audit?tab=downloads') }}>Prepare export</Button></>} />}
    </>
  )
}

function Downloads({ list }: { list: Export[] }) {
  const now = Date.now(), state = (e: Export) => (!e.ready ? 'Preparing' : e.until <= now ? 'Expired' : 'Ready'), n = (s: string) => list.filter((e) => state(e) === s).length
  const save = (e: Export) => download(`${e.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.csv`, `Prepared by ${PEOPLE[e.by].name}, ${exact(e.at)}\r\n${csvOf(e)}`)
  return (
    <><p className="body-sm">Exports wait here for 7 days. Each file is stamped with who made it and when.</p><p className="body-sm" role="status">{`${plural(list.length, 'file')} · ${[[n('Preparing'), 'preparing'], [n('Ready'), 'ready'], [n('Expired'), 'expired']].filter(([k]) => k).map((x) => x.join(' ')).join(', ')}`}</p>
      <DataTable label="Downloads" className="grid-wrap--box" columns={[{ name: 'File', width: '34%' }, { name: 'Requested by' }, { name: 'Requested' }, { name: 'Available until' }, { name: 'Status' }, { name: 'Download', hide: true, width: '130px' }]}><tbody>{list.map((e) => { const s = state(e); return (
        <tr key={e.id}><Cell><TwoLine title={e.name} sub={e.about} /></Cell><Cell label="Requested by">{PEOPLE[e.by].name}</Cell><Cell label="Requested">{stamp(e.at)}</Cell><Cell label="Available until">{s === 'Preparing' ? '—' : s === 'Expired' ? `Ended ${formatShortDate(e.until)}` : formatDate(e.until)}</Cell><Cell label="Status"><Badge tone={s === 'Ready' ? 'success' : s === 'Expired' ? 'neutral' : 'info'}>{s}</Badge></Cell>
          <Cell right>{s === 'Ready' && canDownload && <Button size="sm" hierarchy="secondary" aria-label={`Download ${e.name}`} onClick={() => save(e)}><DownloadSimpleIcon size={16} />Download</Button>}</Cell></tr>) })}</tbody></DataTable></>
  )
}

const WHOSE: Record<AuditEvent['kind'], string> = { approve: 'This payment’s history', submit: 'What happened to it', return: 'What happened to it', admin: 'This change’s history', export: '' }
export function AuditRecord() {
  const { id } = useParams(); useWork()
  const e = auditLog().find((x) => x.id === id)
  if (!e) return <Missing what="record" to="/audit" />
  const items: [string, string][] = [['Event ID', e.id], ['Date and time', `${exact(e.at)} IST`], ['Corporate and user', `SHARMATEX · ${e.userId} · ${e.name}`], ['Role at the time', e.roleLong], ['Action', e.action], ['Object', [e.object, e.about, e.amount && inr(e.amount)].filter(Boolean).join(' · ')], ['Authentication', e.auth], ['Device and place', 'Chrome on Windows · 103.xx.xx.12 · Surat'], ['Session', `Hashed · ${e.id.slice(-5)}…91ab`], ['Outcome', 'Success'], ['Comment', e.comment || '—']]
  return (
    <>
      <PageHead small crumbs={[['Audit log', '/audit'], [e.id]]} title={e.id} meta={`${e.action} · ${exact(e.at)}`} actions={canDownload && <Button size="md" hierarchy="secondary" onClick={() => download(`${e.id}.csv`, auditCsv([e]))}>Export record</Button>} />
      <div className={e.history?.length ? 'split' : ''}><section className="card"><h2>What was recorded</h2><Rows items={items} /></section>{!!e.history?.length && <section className="card"><h2>{WHOSE[e.kind]}</h2><Timeline events={[...e.history].sort((x, y) => x.at - y.at)} /></section>}</div>
    </>
  )
}
