import { Fragment, useEffect, useId, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router'
import { CheckCircleIcon, CloudArrowUpIcon, FileTextIcon, FolderOpenIcon, TrashIcon } from '@phosphor-icons/react'
import { Badge, Button, Checkbox, InlineAlert, Input, ProgressBar, StatusIcon, Tabs } from '../components/ui'
import type { Tone } from '../components/ui'
import { AuditCard, canDownload, Cell, DataTable, download, Empty, LinkButton, Loading, Modal, PageHead, Pager, Rows, Select, StepLayout, TwoLine, usePages } from '../components/parts'
import { ApprovalPath } from '../components/ApprovalPath'
import { formatDate, formatShortDate, formatTime } from '../auth/format'
import { addDays, daysFrom, fullDay, paddedDay, shortDay, TODAY } from '../work/dates'
import { count, inr, plural } from '../work/money'
import { afterArjun, first, ruleFor } from '../work/matrix'
import { bankOf } from '../work/banks'
import { COLUMNS, csvCell, MAX_BYTES, parseCsv, parseXlsx, readTable, rowAmount, toCsv } from '../work/salary'
import type { Problem, Row } from '../work/salary'
import { myAccounts, myLimits, confirmText, submitLock, actor, account, accountText, checked, checkFile, checkUpload, findItem, fixRow, getWork, linkedFile, openRows, patchFile, problemRows, readyRows, replacedBy, rowResult, sentRows, setWork, startUpload, statusOf, submitFile, sumRows, toast, undoFix, useMe, useWork, withdraw } from '../work/store'
import type { AccountId, Item, SalaryFile } from '../work/types'
import { SubmitModal } from './SubmitModal'
import { LoadError, Missing } from './Payments'

const STEPS = ['Upload', 'Fix rows', 'Review']
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
const template = () => download('Salary_template.csv', COLUMNS.map(csvCell).join(',') + '\r\n')
const DAYS = Array.from({ length: 15 }, (_, i) => addDays(TODAY, i))
const crumbs = (id: string): [string, string?][] => [['Payments', '/payments'], ['Bulk salary files', '/files'], [id]]
const useFile = () => { const { id } = useParams(); const { files } = useWork(); return files.find((f) => f.id === id) }
const today = (ts: number) => (formatShortDate(ts) === shortDay(TODAY) ? `Today, ${formatTime(ts)}` : `${formatShortDate(ts)}, ${formatTime(ts)}`)

export function DropZone({ title, note, error, onFile }: { title: string; note: string; error?: string; onFile: (f: File) => void }) {
  const id = useId(), [over, setOver] = useState(false)
  return (
    <div className={`drop${over ? ' is-over' : ''}${error ? ' is-bad' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files[0]; if (f) onFile(f) }}>
      <input id={id} type="file" className="sr-only" accept=".csv,.xlsx" aria-describedby={`${id}-n`} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f) }} />
      <label htmlFor={id}><span className="drop__icon"><CloudArrowUpIcon size={20} /></span><strong>{title}</strong></label>
      <p id={`${id}-n`} role={error ? 'alert' : undefined}>{error ?? note}</p>
    </div>
  )
}

/* ---- List ---- */
type Line = { id: string; name: string; rows: number; total: number; tone: Tone; status: string; at: number; group: 'draft' | 'waiting' | 'done'; to: string }
export function FileList() {
  const { files, items, view } = useWork()
  const go = useNavigate()
  const [tab, setTab] = useState<'all' | Line['group']>('all')
  const lines: Line[] = view === 'empty' ? [] : [
    ...files.map((f): Line => {
      const item = findItem(f.id)
      if (f.stage === 'draft') { const bad = problemRows(f).length; return { id: f.id, name: f.name, rows: f.rows.length, total: sumRows(f.rows), tone: 'neutral', status: bad ? `Draft · ${bad} to fix` : 'Draft · ready', at: f.updatedAt, group: 'draft', to: `/files/${f.id}/${bad ? 'fix' : 'review'}` } }
      if (f.past || !item) return { id: f.id, name: f.name, rows: f.past?.rows ?? 0, total: f.past?.total ?? 0, tone: f.past?.tone ?? 'success', status: f.past?.status ?? 'Paid', at: f.updatedAt, group: 'done', to: `/files/${f.id}` }
      const s = statusOf(item), back = f.result ? f.result.failed + f.result.returned : 0
      return { id: f.id, name: f.name, rows: item.file!.rows, total: item.amount, tone: back ? 'warning' : s.tone, status: back ? `Paid · ${back} came back` : s.text, at: f.updatedAt, group: ['waiting', 'sentback', 'scheduled', 'sending'].includes(item.status) ? 'waiting' : 'done', to: `/files/${f.id}` }
    }),
    ...items.filter((i) => i.kind === 'salary' && !files.some((f) => f.id === i.id)).map((i): Line => ({ id: i.id, name: i.name, rows: i.file!.rows, total: i.amount, tone: statusOf(i).tone, status: statusOf(i).text, at: i.submittedAt, group: ['waiting', 'scheduled', 'sending'].includes(i.status) ? 'waiting' : 'done', to: `/files/${i.id}` })),
  ].sort((a, b) => b.at - a.at)
  const list = lines.filter((l) => tab === 'all' || l.group === tab), n = (g: Line['group']) => lines.filter((l) => l.group === g).length
  const newFile = () => { setWork({ upload: null }); go('/files/new') }
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Bulk salary files']]} title="Bulk salary files" meta="Salary and other bulk files for Sharma Textiles" actions={<Button size="md" onClick={newFile}>New salary file</Button>} />
      <section className="card">
        <div className="toolbar"><Tabs label="Files" panelId="files-panel" value={tab} onChange={setTab} tabs={[['all', 'All', lines.length], ['draft', 'Drafts', n('draft')], ['waiting', 'Waiting for approval', n('waiting')], ['done', 'Completed', n('done')]]} /><p className="body-sm">Last 90 days</p></div>
        <div id="files-panel" role="tabpanel" className="stack">
          {view === 'loading' ? <Loading label="Loading files" /> : view === 'error' ? <LoadError what="your files" />
            : !list.length ? <Empty icon={<FolderOpenIcon size={24} />} title={tab === 'all' ? 'No salary files yet' : 'Nothing here'} action={tab === 'all' ? <Button size="md" onClick={newFile}>New salary file</Button> : undefined}>Files you upload show up here, with their status.</Empty>
              : <DataTable label="Salary files" columns={[{ name: 'File', width: '34%' }, { name: 'Rows', right: true, width: '90px' }, { name: 'Total', right: true }, { name: 'Status' }, { name: 'Updated' }, { name: 'Action', hide: true, width: '80px' }]}>
                <tbody>{list.map((l) => <tr key={l.id}><Cell><TwoLine title={l.name} sub={l.id} /></Cell><Cell label="Rows" right>{count(l.rows)}</Cell><Cell label="Total" right>{inr(l.total)}</Cell><Cell label="Status"><Badge tone={l.tone} dot>{l.status}</Badge></Cell><Cell label="Updated">{today(l.at)}</Cell><Cell right><Link className="btn btn--link btn--sm" to={l.to} aria-label={`${l.group === 'draft' ? 'Open' : 'View'} ${l.name}, ${l.id}`}>{l.group === 'draft' ? 'Open' : 'View'}</Link></Cell></tr>)}</tbody>
              </DataTable>}
        </div>
      </section>
    </>
  )
}

/* ---- Step 1: upload ---- */
export function NewFile() {
  const mine = myLimits()
  if (mine && (!mine.types.includes('Salary files') || !myAccounts().length)) return <><PageHead title="New salary file" /><section className="card"><Empty icon={<FolderOpenIcon size={24} />} title="You can’t upload salary files" action={<LinkButton to="/files">Back to files</LinkButton>}>Your access doesn’t include salary files. Ask Kiran Desai to add them.</Empty></section></>
  return <UploadForm />
}
function UploadForm() {
  const { upload: u, open } = useWork()
  const go = useNavigate()
  const [acc, setAcc] = useState<AccountId>(u?.account ?? myAccounts()[0]?.id ?? 'main'), [date, setDate] = useState(u?.valueDate ?? '2027-01-01')
  const from = account(acc)
  // The check runs in the store. If the person is still here when it ends, take them to the result.
  useEffect(() => { if (open?.startsWith('checked:')) { const f = open.slice(8); go(`/files/${f}/fix`) } }, [open, go])
  const pick = (f: File) => { void startUpload(f, date, acc) }
  const change = (patch: { account?: AccountId; valueDate?: string }) => { if (patch.account) setAcc(patch.account); if (patch.valueDate) setDate(patch.valueDate); if (u) setWork({ upload: { ...u, ...patch } }) }
  const busy = u?.phase === 'uploading' || u?.phase === 'checking', picked = u && u.phase !== 'error'
  const twin = u?.phase === 'duplicate' ? findItem(u.twin!.itemId) : undefined
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Bulk salary files', '/files'], ['New salary file']]} title="New salary file" meta="The portal checks every row before anything goes for approval." actions={canDownload && <Button size="md" hierarchy="secondary" onClick={template}>Download template</Button>} />
      <StepLayout steps={STEPS} step={1}>
        <section className="card">
          <h2>Upload the salary file</h2>
          <div className="cols cols--3">
            <Select label="File type" value="Salary" onPick={() => {}} options={['Salary']} />
            <Select label="Debit account" value={acc} disabled={busy} onPick={(v) => change({ account: v as AccountId })} options={myAccounts().map(({ id: a }): [string, string] => [a, accountText(a)])} hint={`${inr(from.balance)} available`} error={from.frozenSince ? `Debit freeze since ${from.frozenSince}. Pick another account.` : undefined} />
            <Select label="Value date" value={date} disabled={busy} onPick={(v) => change({ valueDate: v })} options={DAYS.map((d): [string, string] => [d, paddedDay(d)])} />
          </div>
          {!picked ? <DropZone title="Drop your salary file here, or browse" note="CSV or XLSX, up to 10,000 rows and 5 MB" error={u?.error?.short} onFile={pick} />
            : <div className="filecard"><FileTextIcon size={20} /><div><strong>{u.name}</strong><small className={u.phase === 'uploading' ? '' : 'is-good'}>{u.phase === 'uploading' ? `Uploading · ${u.done}%` : u.phase === 'checking' ? 'Uploaded  ·  checking rows' : `Uploaded  ·  ${plural(u.rows.length, 'row')} read`}</small></div><small>{size(u.size)}</small><button type="button" className="icon-btn" aria-label={`Remove ${u.name}`} onClick={() => setWork({ upload: null })}><TrashIcon size={16} /></button></div>}
          {u?.phase === 'error' && <InlineAlert tone="danger" title="We can’t read this file" action={canDownload && <Button hierarchy="link" onClick={template}>Download template</Button>}>{u.error!.text}</InlineAlert>}
          {u?.phase === 'checking' && <div className="checking"><p><span className="spinner" />Checking {plural(u.total, 'row')}</p><ProgressBar label="Rows checked" value={`${count(u.done)} of ${count(u.total)}`} percent={Math.round((u.done / u.total) * 100)} /><p className="body-sm">You can leave this page. The file stays in Bulk salary files and you’ll get a notification when the check is done.</p></div>}
          <p className="body-sm">Columns: {COLUMNS.join(', ')}</p>
          <Rows items={[['Last salary file', 'Salary_Nov_2026.csv  ·  806 rows  ·  ₹1,34,92,150.00, paid 1 Dec']]} />
          <div className="card__foot"><Button hierarchy="link" onClick={() => { if (u?.phase !== 'checking') setWork({ upload: null }); go('/files') }}>{u?.phase === 'checking' ? 'Leave this page' : 'Cancel'}</Button><Button disabled={!u || (u.phase !== 'ready' && u.phase !== 'duplicate') || !!from.frozenSince} onClick={checkFile}>{u?.phase === 'checking' ? <><span className="spinner" />Checking</> : 'Check file'}</Button></div>
        </section>
      </StepLayout>
      {u?.phase === 'duplicate' && twin && <Modal title="This file was uploaded before" sub={`${u.name} has the same ${plural(u.rows.length, 'row')} and the same total, ${inr(sumRows(u.rows))}, as ${twin.id}. That file went for approval on ${formatShortDate(twin.submittedAt)} at ${formatTime(twin.submittedAt)} and is ${twin.status === 'waiting' ? 'waiting for approval' : statusOf(twin).text.toLowerCase()}. Paying both would pay these salaries twice.`} onClose={() => setWork({ upload: { ...u, phase: 'ready' } })}
        footer={<><Button size="md" hierarchy="secondary" onClick={() => checkUpload(u)}>Upload anyway</Button><Button size="md" onClick={() => { setWork({ upload: null }); go(`/files/${twin.id}`) }}>Open earlier file</Button></>} />}
    </>
  )
}

/* ---- Step 2: fix rows ---- */
export const Stats = ({ items }: { items: [string, string, ReactNode, boolean?][] }) => <section className="card stats"><dl>{items.map(([k, v, note, warn]) => <div key={k}><dt>{k}</dt><dd><strong>{v}</strong><small className={warn ? 'is-warn' : ''}>{note}</small></dd></div>)}</dl></section>

function FixForm({ file, row, problem, onDone }: { file: SalaryFile; row: Row; problem: Problem; onDone: () => void }) {
  const [v, setV] = useState(row), [error, setError] = useState<string | null>(null)
  const f = problem.field, bank = bankOf(v.ifsc)[0]
  const set = (patch: Partial<Row>) => { setV({ ...v, ...patch }); setError(null) }
  const save = () => {
    const still = fixRow(file.id, row.row, { id: v.id.trim(), name: v.name.trim(), account: v.account.trim(), ifsc: v.ifsc.trim().toUpperCase(), amount: v.amount.trim() })
    if (still) { setError(still); return }
    onDone(); toast(`Row ${row.row} fixed and checked. ${plural(problemRows(getWork().files.find((x) => x.id === file.id)!).length, 'row')} left.`)
  }
  return (
    <form className="fixform" noValidate onSubmit={(e) => { e.preventDefault(); save() }}>
      {(f === 'IFSC' || f === 'Account number') && <><Input label="Account number" inputMode="numeric" autoFocus={f === 'Account number'} value={v.account} onChange={(e) => set({ account: e.target.value })} hint="As printed on the cheque or passbook" /><Input label="IFSC" autoFocus={f === 'IFSC'} value={v.ifsc} maxLength={11} onChange={(e) => set({ ifsc: e.target.value.toUpperCase() })} hint={`11 characters${bank ? `, ${bank}` : ''}`} /></>}
      {f === 'Employee ID' && <Input label="Employee ID" autoFocus value={v.id} onChange={(e) => set({ id: e.target.value })} hint="Each employee can be in the file once" />}
      {f === 'Name' && <Input label="Name" autoFocus value={v.name} onChange={(e) => set({ name: e.target.value })} />}
      {f === 'Amount' && <Input label="Amount" inputMode="decimal" autoFocus value={v.amount} onChange={(e) => set({ amount: e.target.value })} hint="In rupees, like 19,600.00" />}
      <div className="row-actions"><Button size="sm" hierarchy="link" onClick={onDone}>Cancel</Button><Button size="sm" type="submit">Save and check</Button></div>
      <p role="alert" className="form-error">{error}</p>
    </form>
  )
}

export function FixRows() {
  const f = useFile(), { open } = useWork()
  const go = useNavigate()
  const [tab, setTab] = useState<'fix' | 'warn' | 'ready'>('fix'), [all, setAll] = useState(false), [editing, setEditing] = useState<number | null>(open === 'fix-112' ? 112 : null)
  const ready = f ? readyRows(f) : [], { rows: readyPage, pager } = usePages(ready, 8)
  if (!f) return <Missing what="file" to="/files" />
  if (f.past) return <Navigate to={`/files/${f.id}`} replace />
  const c = checked(f), rows = openRows(f), bad = problemRows(f), sent = f.stage === 'submitted'
  const listed = rows.filter((r) => c.problems.has(r.row) || f.fixes[r.row]), shown = all ? listed : listed.slice(0, 8)
  const warned = rows.filter((r) => c.warnings.has(r.row))
  const saveRows = () => { download(f.name.replace(/\.\w+$/, '_rows_to_fix.csv'), toCsv(bad)); toast(`${plural(bad.length, 'row')} downloaded as ${f.name.replace(/\.\w+$/, '_rows_to_fix.csv')}`); go(`/files/${f.id}/later`) }
  const next = () => {
    if (!sent) { go(`/files/${f.id}/review`); return }
    const id = linkedFile(f, ready, f.name.replace(/(\.\w+)$/, '_correction$1')); go(`/files/${id}/review`)
  }
  return (
    <>
      <PageHead crumbs={crumbs(f.id)} title={f.name} meta={sent ? `Left out when the file went for approval  ·  Value date ${paddedDay(f.valueDate)}` : `Step 2 of 3  ·  Checked at ${formatTime(f.checkedAt)}  ·  Value date ${paddedDay(f.valueDate)}`}
        actions={<>{bad.length > 0 && (canDownload ? <Button size="md" hierarchy="secondary" onClick={saveRows}>Download {plural(bad.length, 'row')} to fix</Button> : <LinkButton to={`/files/${f.id}/later`}>Upload corrected rows</LinkButton>)}<Button size="md" disabled={!ready.length} onClick={next}>{sent ? `Send ${plural(ready.length, 'fixed row')}` : `Continue with ${plural(ready.length, 'row')}`}</Button></>} />
      <Stats items={[[sent ? 'Rows left out' : 'Rows in file', count(rows.length), f.name], ['Ready to pay', inr(sumRows(ready)), plural(ready.length, 'row')], ['Need fixing', inr(sumRows(bad)), plural(bad.length, 'row'), bad.length > 0], ['Warnings', count(warned.length), 'Won’t stop the file']]} />
      {bad.length > 0 && !sent && <InlineAlert tone="info" title="Ready rows don’t wait for the rest">{plural(ready.length, 'row')} can go for approval now. The {plural(bad.length, 'row')} below stay in Needs fixing; fix them here or pay them <Link to={`/files/${f.id}/later`}>later as a linked correction file</Link>.</InlineAlert>}
      <section className="card">
        <div className="toolbar"><Tabs label="Rows" panelId="rows-panel" value={tab} onChange={setTab} tabs={[['fix', 'Needs fixing', bad.length], ['warn', 'Warnings', warned.length], ['ready', 'Ready', ready.length]]} />{tab === 'fix' && listed.length > 0 && <p className="body-sm">Showing {shown.length} of {listed.length}</p>}</div>
        <div id="rows-panel" role="tabpanel" className="stack">
          {tab === 'fix' && (!listed.length ? <Empty tone="success" icon={<CheckCircleIcon size={24} />} title="Every row is ready">There’s nothing left to fix in this file.</Empty> : <>
            <DataTable label="Rows that need fixing" columns={[{ name: 'Row', width: '64px' }, { name: 'Employee', width: '22%' }, { name: 'Field', width: '150px' }, { name: 'What’s wrong' }, { name: 'Amount', right: true, width: '120px' }, { name: 'Action', hide: true, width: '96px' }]}>
              <tbody>{shown.map((r) => { const p = c.problems.get(r.row), fix = f.fixes[r.row], on = editing === r.row && p, amount = rowAmount(r); return (
                <Fragment key={r.row}><tr className={on ? 'is-selected' : ''}><Cell label="Row">{r.row}</Cell><Cell label="Employee"><TwoLine title={r.name || '—'} sub={r.id || 'No ID'} /></Cell><Cell label="Field"><Badge tone={p ? 'danger' : 'success'} dot>{p?.field ?? 'Fixed'}</Badge></Cell><Cell label="What’s wrong">{p?.text ?? fix?.text}</Cell><Cell label="Amount" right>{Number.isNaN(amount) ? '—' : inr(amount)}</Cell>
                  <Cell right>{p ? <Button hierarchy="link" size="sm" aria-label={`Fix row ${r.row}, ${r.name}`} aria-expanded={!!on} onClick={() => setEditing(on ? null : r.row)}>Fix row</Button> : <Button hierarchy="link" size="sm" aria-label={`Undo the fix to row ${r.row}`} onClick={() => undoFix(f.id, r.row)}>Undo</Button>}</Cell></tr>
                {on && <tr className="grid__open"><td colSpan={6}><FixForm key={r.row} file={f} row={r} problem={p} onDone={() => setEditing(null)} /></td></tr>}</Fragment>) })}</tbody>
            </DataTable>
            <div className="row-between"><p className="body-sm">Fixed rows are checked again straight away. Changes are saved as you go.</p>{listed.length > 8 && <Button hierarchy="link" size="sm" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${listed.length}`}</Button>}</div></>)}
          {tab === 'warn' && (!warned.length ? <Empty tone="success" icon={<CheckCircleIcon size={24} />} title="No warnings">Nothing in this file looks unusual.</Empty> : <DataTable label="Rows with warnings" columns={[{ name: 'Row', width: '64px' }, { name: 'Employee' }, { name: 'Check' }, { name: 'Amount', right: true }]}><tbody>{warned.map((r) => <tr key={r.row}><Cell label="Row">{r.row}</Cell><Cell label="Employee"><TwoLine title={r.name} sub={r.id} /></Cell><Cell label="Check"><Badge tone="warning" dot>{c.warnings.get(r.row)}</Badge></Cell><Cell label="Amount" right>{inr(rowAmount(r))}</Cell></tr>)}</tbody></DataTable>)}
          {tab === 'ready' && <><DataTable label="Ready rows" columns={[{ name: 'Row', width: '64px' }, { name: 'Employee' }, { name: 'Account' }, { name: 'Amount', right: true }]}><tbody>{readyPage.map((r) => <tr key={r.row}><Cell label="Row">{r.row}</Cell><Cell label="Employee"><TwoLine title={r.name} sub={r.id} /></Cell><Cell label="Account">{bankOf(r.ifsc)[0]} ···· {r.account.trim().slice(-4)}</Cell><Cell label="Amount" right>{inr(rowAmount(r))}</Cell></tr>)}</tbody></DataTable><Pager {...pager} /></>}
        </div>
      </section>
    </>
  )
}

/** "Arjun, then 2 of 3 directors" and so on, for a total. */
const pathText = (total: number) => { const r = ruleFor(total); return r.steps.length === 1 ? 'Arjun only' : `Arjun, then ${afterArjun(r).replace('Rakesh Sharma', 'Mr. Sharma')}` }

export function PayLater() {
  const f = useFile(), go = useNavigate()
  const [error, setError] = useState<string>()
  if (!f) return <Missing what="file" to="/files" />
  const bad = problemRows(f), ready = readyRows(f), name = f.name.replace(/\.\w+$/, '_rows_to_fix.csv')
  const take = async (file: File) => {
    if (!/\.(csv|xlsx)$/i.test(file.name) || file.size > MAX_BYTES) { setError('Drop a CSV or XLSX file, up to 5 MB.'); return }
    let table: string[][]
    try { table = /\.csv$/i.test(file.name) ? parseCsv(await file.text()) : await parseXlsx(file) } catch { setError('This file can’t be opened. Save it again and drop it here.'); return }
    const read = readTable(table, file.name)
    if (!read.ok) { setError(read.short); return }
    // Match by employee, so rows can come back in any order. Rows that aren't part of the leftovers are refused.
    const keys = new Set(bad.map((r) => r.id.trim().toUpperCase())), extra = read.rows.filter((r) => !keys.has(r.id.trim().toUpperCase()) && !bad.some((b) => b.name === r.name))
    if (extra.length) { setError(`${extra[0].name || extra[0].id} isn’t one of the ${plural(bad.length, 'row')} to fix. Paying them here could pay them twice.`); return }
    const back = bad.filter((b) => read.rows.some((r) => r.id.trim().toUpperCase() === b.id.trim().toUpperCase() || r.name === b.name)).map((b) => b.row)
    const id = linkedFile(f, read.rows, file.name, back)
    go(`/files/${id}/fix`)
  }
  return (
    <>
      <PageHead crumbs={crumbs(f.id)} title={f.name} meta={`Checked at ${formatTime(f.checkedAt)}  ·  Value date ${paddedDay(f.valueDate)}`} actions={<><LinkButton to={`/files/${f.id}/fix`}>Back to rows</LinkButton>{f.stage === 'draft' && <LinkButton hierarchy="primary" to={`/files/${f.id}/review`}>Continue with {plural(ready.length, 'row')}</LinkButton>}</>} />
      <div className="split">
        <section className="card">
          <div><h2>Pay {bad.length === 1 ? 'this row' : `these ${bad.length} rows`} later</h2><p>Fix the rows in Excel, then upload them here. They go as a correction file linked to this salary file, with their own approval.</p></div>
          {bad.length > 0 && <div className="filecard"><FileTextIcon size={20} /><div><strong>{name}</strong><small>{plural(bad.length, 'row')}</small></div>{canDownload && <Button size="sm" hierarchy="secondary" onClick={() => download(name, toCsv(bad))}>Download</Button>}</div>}
          {bad.length > 0 ? <DropZone title="Drop the corrected rows here, or browse" note="Same columns as the salary template" error={error} onFile={(x) => void take(x)} /> : <Empty tone="success" icon={<CheckCircleIcon size={24} />} title="No rows left to fix">Every row is ready or already in a correction file.</Empty>}
        </section>
        <section className="card"><h2>Linked to</h2><Rows items={[['Salary file', f.id], [f.stage === 'draft' ? 'Rows going now' : 'Rows sent', count(f.stage === 'draft' ? ready.length : f.sent!.length)], ['Rows in correction', count(bad.length)], ['Approval path', pathText(sumRows(bad))]]} /></section>
      </div>
    </>
  )
}

/* ---- Step 3: review ---- */
export function ReviewFile() {
  const f = useFile(), { items, open, admin: { settings } } = useWork(), go = useNavigate()
  const [ask, setAsk] = useState(open === 'submit'), [remind, setRemind] = useState(true)
  if (!f) return <Missing what="file" to="/files" />
  if (f.stage === 'submitted') return <Navigate to={`/files/${f.id}`} replace />
  const ready = readyRows(f), bad = problemRows(f), total = sumRows(ready), old = replacedBy(f), from = account(f.account)
  const strict = bad.length > 0 && settings.badRows.startsWith('Fix every row')
  const waiting = items.filter((i) => (i.status === 'waiting') && i.account === f.account && i.id !== old?.id).reduce((n, i) => n + i.amount, 0)
  const after = from.balance - waiting - total, short = after < 0, soon = daysFrom(f.valueDate), warnings = ready.filter((r) => checked(f).warnings.has(r.row)).length
  if (!ready.length) return <Navigate to={`/files/${f.id}/fix`} replace />
  const item: Item = { id: '', kind: 'salary', name: f.name, amount: total, maker: actor(), status: 'waiting', step: 0, approvals: [], createdAt: 0, submittedAt: 0, valueDate: f.valueDate, method: 'NEFT', account: f.account, events: [] }
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(addDays(f.valueDate, -10))).toUpperCase()
  return (
    <>
      <PageHead crumbs={crumbs(f.id)} title="Review and submit" meta={f.linkedTo ? `${f.name}  ·  linked to ${f.linkedTo}` : f.name} />
      <StepLayout steps={STEPS} step={3}>
        {strict && <InlineAlert tone="danger" title="Fix every row before you submit">Your admins turned off sending part of a file. {plural(bad.length, 'row')} still {bad.length === 1 ? 'needs' : 'need'} fixing.</InlineAlert>}
        {short && <InlineAlert tone="warning" title="Not enough balance for this file">{accountText(f.account).replace('  ', ' ')} will be short by {inr(-after)} once the payments already waiting are approved. You can still submit, but Arjun can’t approve until the balance is topped up.</InlineAlert>}
        {!short && soon <= 1 && !f.linkedTo && <InlineAlert tone="warning" title={soon <= 0 ? 'Salaries are due today' : `Salaries are due tomorrow, ${shortDay(f.valueDate)}`} action={<Checkbox checked={remind} onChange={setRemind}>Remind them when I submit</Checkbox>}>{ruleFor(total).no === 2 ? 'Arjun needs' : `${pathText(total).replace(', then', ' and')} need`} to approve today so {plural(ready.length, 'person', 'people')} are paid on {shortDay(f.valueDate)}. They’ll see the due date on their list.</InlineAlert>}
        <section className="card">
          <div className="total"><small>Total to pay</small><strong>{inr(total)}</strong><p>{plural(ready.length, 'row')}{bad.length ? `  ·  ${plural(bad.length, 'row')} ${bad.length === 1 ? 'stays' : 'stay'} in Needs fixing` : ''}</p></div>
          {short && <Select label="Choose another account" value={f.account} onPick={(v) => patchFile(f.id, { account: v as AccountId })} options={(['main', 'salary', 'capex'] as AccountId[]).map((a): [string, string] => [a, `${accountText(a)}  ·  ${inr(account(a).balance)}`])} />}
          <Rows items={[['Debit account', accountText(f.account)], ['Available balance', inr(from.balance)], ['Already waiting for approval', inr(waiting)], ['Balance after this file', inr(after), short && <Badge tone="danger" dot>Short</Badge>], ['Value date', paddedDay(f.valueDate), soon <= 1 && <Badge tone="warning" dot>{soon <= 0 ? 'Due today' : 'Due tomorrow'}</Badge>], ['Method', 'NEFT, all rows under ₹2,00,000'], ['Narration', `SALARY ${month} SHARMA TEXTILES`], old && ['Replaces', `${old.id}, sent ${formatShortDate(old.submittedAt)}`],
            ['Duplicate file', <Badge key="d" tone="success" dot>No match</Badge>], ['Balance', <Badge key="b" tone={short ? 'danger' : 'success'} dot>{short ? 'Short' : 'Enough'}</Badge>], ['Warnings', <Badge key="w" tone="neutral" dot>{warnings} noted</Badge>]]} />
          {old && <InlineAlert tone="info" title={`This replaces ${old.id}`}>You sent an earlier version of {f.name} on {formatShortDate(old.submittedAt)}, and nobody has approved it yet. Submitting this one withdraws it, so salaries aren’t paid twice.</InlineAlert>}
        </section>
        <div className="stepper__wide"><ApprovalPath item={item} me={actor()} draft /><div className="page__foot"><p>{confirmText()}</p><div className="row-actions"><LinkButton size="lg" to={`/files/${f.id}/fix`}>Back to rows</LinkButton><Button disabled={strict} onClick={() => setAsk(true)}>Submit for approval</Button></div></div></div>
      </StepLayout>
      {ask && !strict && <SubmitModal title={`Submit ${inr(total)} for approval?`} sub={`${f.name}  ·  ${plural(ready.length, 'row')}`} saved="Your file is saved as a draft." rows={[['Goes to', pathText(total)], ['Pays salaries', `On ${fullDay(f.valueDate)}`]]} onClose={() => { setAsk(false); if (submitLock() > Date.now()) go('/files') }} onOk={() => { submitFile(f.id, remind); go(`/files/${f.id}/submitted`) }} />}
    </>
  )
}

export function FileSubmitted() {
  const f = useFile(), i = findItem(f?.id)
  useWork()
  if (!f || !i) return <Missing what="file" to="/files" />
  const bad = problemRows(f), rule = ruleFor(i.amount)
  return (
    <>
      <section className="card"><div className="done done--tall"><StatusIcon tone="success"><CheckCircleIcon size={24} /></StatusIcon><h1 className="heading-3">Sent to Arjun for approval</h1><p>{i.id}  ·  {plural(i.file!.rows, 'row')}  ·  {inr(i.amount)}. {rule.no === 2 ? '' : rule.no === 3 ? 'Mr. Sharma approves after Arjun. ' : 'Two directors approve after Arjun. '}You’ll get a notification when the bank runs the file.</p><div className="row-actions"><LinkButton to="/home">Back to Home</LinkButton><LinkButton hierarchy="primary" to={`/files/${f.id}`}>View file</LinkButton></div></div></section>
      <ApprovalPath item={i} me={actor()} title="Approval path" />
      {bad.length > 0 && <section className="card"><div><h2>Still to fix</h2><p>{plural(bad.length, 'row')}, {inr(sumRows(bad))}, stay in Needs fixing. Pay them as a correction file when they’re ready.</p></div><div><LinkButton to={`/files/${f.id}/fix`}>Fix {plural(bad.length, 'row')}</LinkButton></div></section>}
    </>
  )
}

/* ---- After submitting: status and bank result ---- */
export function FileDetail() {
  const { id } = useParams(), [params, setParams] = useSearchParams(), { files } = useWork(), { me } = useMe(), go = useNavigate()
  const f = files.find((x) => x.id === id), i = findItem(id), tab = params.get('tab') ?? 'rows'
  const [filter, setFilter] = useState<'all' | 'Paid' | 'Failed at bank' | 'Returned'>('all'), [ask, setAsk] = useState(false)
  const sent = f?.rows.length ? sentRows(f) : [], res = f?.result
  const status = (r: Row) => (f?.linkedTo ? { ...rowResult(r), status: 'Paid' as const, text: rowResult({ ...r, id: '' }).text } : rowResult(r))
  const { rows, pager } = usePages(res ? sent.filter((r) => filter === 'all' || status(r).status === filter) : sent, 8)
  if (f?.stage === 'draft') return <Navigate to={`/files/${f.id}/${problemRows(f).length ? 'fix' : 'review'}`} replace />
  if (f?.past) return (
    <><PageHead crumbs={crumbs(f.id)} title={f.name} meta={`${f.id}  ·  Run by the bank ${formatDate(f.updatedAt)}, ${formatTime(f.updatedAt)}`} actions={<LinkButton to="/files">Back to files</LinkButton>} />
      <Stats items={[['Total', inr(f.past.total), f.past.status], ['Rows', count(f.past.rows), f.name]]} /><section className="card"><p className="body-sm">Row details older than 7 days are in Reports.</p></section></>
  )
  if (!i || i.kind !== 'salary') return <Missing what="file" to="/files" />
  const s = statusOf(i), last = i.approvals.at(-1), back = res ? sent.filter((r) => status(r).status !== 'Paid') : [], bad = f ? problemRows(f) : [], again = files.find((x) => x.linkedTo === i.id && x.name.includes('_again'))
  const response = () => download(f!.name.replace(/\.\w+$/, '_response.csv'), [['Row', 'Employee ID', 'Name', 'Amount', 'Status', 'UTR or reason'], ...sent.map((r) => [String(r.row), r.id, r.name, r.amount, status(r).status, status(r).text])].map((r) => r.map(csvCell).join(',')).join('\r\n'))
  return (
    <>
      <PageHead crumbs={crumbs(i.id)} title={i.name} meta={<>{i.id}{f?.linkedTo && <>  ·  Linked to <Link to={`/files/${f.linkedTo}`}>{f.linkedTo}</Link></>}{res && last ? `  ·  Approved by ${first(last.who)} ${formatShortDate(last.at)}, ${formatTime(last.at)}  ·  Run by the bank ${formatShortDate(res.at)}, ${formatTime(res.at)}` : <>  ·  <Badge tone={s.tone}>{s.text}</Badge></>}</>}
        actions={<>{res && canDownload && <Button size="md" hierarchy="secondary" onClick={response}>Download response file</Button>}{back.length > 0 && (again ? <LinkButton to={`/files/${again.id}`}>Open the new file</LinkButton> : <LinkButton hierarchy="primary" to={`/files/${i.id}/resend`}>Send {plural(back.length, 'row')} again</LinkButton>)}{(i.status === 'waiting' || i.status === 'sentback') && <Button size="md" hierarchy="secondary" onClick={() => setAsk(true)}>Withdraw file</Button>}{i.status === 'sentback' && f && <Button size="md" onClick={() => { withdraw(i.id); go(`/files/${f.id}/fix`) }}>Edit file</Button>}</>} />
      <Tabs label="File" panelId="file-panel" tabs={[['rows', 'Rows'], ['approvals', 'Approvals'], ['history', 'History']]} value={tab} onChange={(t) => setParams(t === 'rows' ? {} : { tab: t })} />
      <div id="file-panel" role="tabpanel" className="page__stack">
        {tab === 'approvals' ? <ApprovalPath item={i} me={me} title="Approval" /> : tab === 'history' ? <AuditCard events={i.events} name={i.id} /> : <>
          {i.decision && ['rejected', 'sentback'].includes(i.status) && <InlineAlert tone={i.status === 'rejected' ? 'danger' : 'warning'} title={`${first(i.decision.by)} ${i.status === 'rejected' ? 'rejected' : 'sent back'} this file: ${i.decision.reason}`}>{i.decision.note ? `“${i.decision.note}”` : 'No note was added.'}</InlineAlert>}
          {bad.length > 0 && <InlineAlert tone="warning" title={`${plural(bad.length, 'row')} still to fix`} action={<Link className="btn btn--link btn--sm" to={`/files/${i.id}/fix`}>Fix rows</Link>}>They weren’t part of this approval. Pay them as a linked correction file.</InlineAlert>}
          {res ? <><Stats items={[['Paid', inr(res.paidTotal), plural(res.paid, 'row')], ['Failed at bank', inr(res.failedTotal), plural(res.failed, 'row'), res.failed > 0], ['Returned', inr(res.returnedTotal), plural(res.returned, 'row'), res.returned > 0], ['Total', inr(i.amount), plural(sent.length, 'row')]]} />
            <section className="card"><div className="split-bar" aria-hidden="true"><i style={{ flex: res.paid }} className="is-paid" />{res.failed > 0 && <i style={{ flex: res.failed }} className="is-failed" />}{res.returned > 0 && <i style={{ flex: res.returned }} className="is-returned" />}</div><div className="row-actions"><Badge tone="success" dot>Paid {res.paid}</Badge><Badge tone="danger" dot>Failed at bank {res.failed}</Badge><Badge tone="warning" dot>Returned {res.returned}</Badge></div></section></>
            : <Stats items={[['Total to pay', inr(i.amount), plural(i.file!.rows, 'row')], ['Value date', paddedDay(i.valueDate!), accountText(i.account)], ['Status', s.text, i.status === 'scheduled' ? `The bank runs it on ${shortDay(i.valueDate!)}` : i.status === 'waiting' ? `Since ${today(i.askedAt ?? i.submittedAt)}` : ' ']]} />}
          {sent.length > 0 ? <section className="card">
            <div className="toolbar">{res ? <Tabs label="Results" panelId="result-panel" value={filter} onChange={(t) => { setFilter(t); pager.onPage(1) }} tabs={[['all', 'All', sent.length], ['Paid', 'Paid', res.paid], ['Failed at bank', 'Failed at bank', res.failed], ['Returned', 'Returned', res.returned]]} /> : <h2>Rows in this file</h2>}</div>
            <div id="result-panel" className="stack"><DataTable label="Rows" columns={[{ name: 'Row', width: '64px' }, { name: 'Employee', width: '24%' }, { name: 'Amount', right: true }, { name: 'Status' }, { name: res ? 'UTR or reason' : 'Account', width: '30%' }]}><tbody>{rows.map((r) => { const x = status(r); return <tr key={r.row}><Cell label="Row">{r.row}</Cell><Cell label="Employee"><TwoLine title={r.name} sub={r.id} /></Cell><Cell label="Amount" right>{inr(rowAmount(r))}</Cell><Cell label="Status">{res ? <Badge dot tone={x.status === 'Paid' ? 'success' : x.status === 'Returned' ? 'warning' : 'danger'}>{x.status}</Badge> : <Badge dot tone={i.status === 'waiting' ? 'neutral' : s.tone}>{i.status === 'waiting' ? 'Not paid yet' : s.text}</Badge>}</Cell><Cell label={res ? 'UTR or reason' : 'Account'}>{res ? x.text : `${bankOf(r.ifsc)[0]} ···· ${r.account.slice(-4)}`}</Cell></tr> })}</tbody></DataTable><Pager {...pager} /></div>
          </section> : <section className="card"><p className="body-sm">{i.file!.rows} rows. The rows of this version aren’t part of the sample data.</p></section>}
        </>}
      </div>
      {ask && <Modal title={`Withdraw ${i.name}?`} sub={`${plural(i.file!.rows, 'salary', 'salaries')} won’t be paid on ${fullDay(i.valueDate!)}. ${f ? 'The file goes back to your drafts, and' : ''} Arjun is told.`} onClose={() => setAsk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setAsk(false)}>Keep file</Button><Button size="md" className="btn--danger" onClick={() => { withdraw(i.id); setAsk(false); toast(`${i.name} withdrawn.`); go('/files') }}>Withdraw file</Button></>} />}
    </>
  )
}

/* ---- Rows the bank sent back ---- */
export function Resend() {
  const f = useFile(), go = useNavigate()
  const back = f?.result ? sentRows(f).filter((r) => rowResult(r).status !== 'Paid') : []
  const [fixed, setFixed] = useState<Record<string, Partial<Row>>>({}), [ticked, setTicked] = useState<string[]>(() => back.filter((r) => !rowResult(r).needsAccount).map((r) => r.id)), [editing, setEditing] = useState<string | null>(null)
  const first3 = useRef<HTMLButtonElement>(null)
  if (!f || !back.length) return <Missing what="file" to="/files" />
  const rows = back.map((r) => ({ ...r, ...fixed[r.id] })), needs = (r: Row) => rowResult(r).needsAccount && !fixed[r.id]
  const blocked = rows.filter(needs), chosen = rows.filter((r) => ticked.includes(r.id) && !needs(r)), total = sumRows(chosen), rule = ruleFor(total)
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Bulk salary files', '/files'], [f.id, `/files/${f.id}`], ['Send again']]} title={`Send ${plural(back.length, 'row')} again`} meta="A new small file, linked to the December salary file. Rows that need new bank details stay unticked until they’re updated." />
      {blocked.length > 0 && <InlineAlert tone="info" title={`${plural(blocked.length, 'row')} ${blocked.length === 1 ? 'needs' : 'need'} new bank details first`} action={<Button hierarchy="link" onClick={() => { setEditing(blocked[0].id); first3.current?.focus() }}>Update details</Button>}>{blocked.map((r) => r.name).join(', ')}: their accounts are closed or frozen. Update the account, or leave them out and pay them later.</InlineAlert>}
      <div className="split">
        <section className="card">
          <DataTable label="Rows to send again" columns={[{ name: 'Pick', hide: true, width: '44px' }, { name: 'Employee' }, { name: 'Amount', right: true }, { name: 'Last result' }, { name: 'Now', width: '200px' }]} foot={<tr><td /><td>Selected to send · {plural(chosen.length, 'row')}</td><td className="is-right">{inr(total)}</td><td colSpan={2} /></tr>}>
            <tbody>{rows.map((r) => { const x = rowResult(r), off = needs(r), on = !off && ticked.includes(r.id); return (
              <Fragment key={r.id}><tr className={on ? 'is-selected' : ''}><Cell><input type="checkbox" className="tick" aria-label={`Send ${r.name} again`} checked={on} disabled={off} onChange={() => setTicked(on ? ticked.filter((t) => t !== r.id) : [...ticked, r.id])} /></Cell><Cell label="Employee"><TwoLine title={r.name} sub={r.id} /></Cell><Cell label="Amount" right>{inr(rowAmount(r))}</Cell><Cell label="Last result"><Badge dot tone={x.status === 'Returned' ? 'warning' : 'danger'}>{x.status}</Badge></Cell>
                <Cell label="Now">{off ? <span className="row-actions"><Badge dot tone="neutral">Needs new account</Badge><Button ref={r.id === blocked[0]?.id ? first3 : undefined} hierarchy="link" size="sm" aria-label={`Update ${r.name}’s account`} aria-expanded={editing === r.id} onClick={() => setEditing(editing === r.id ? null : r.id)}>Update</Button></span> : <Badge dot tone="success">{fixed[r.id] ? 'New account added' : 'Ready'}</Badge>}</Cell></tr>
                {editing === r.id && off && <tr className="grid__open"><td colSpan={5}><AccountForm row={r} onSave={(p) => { setFixed({ ...fixed, [r.id]: p }); setTicked([...ticked, r.id]); setEditing(null) }} onCancel={() => setEditing(null)} /></td></tr>}</Fragment>) })}</tbody>
          </DataTable>
        </section>
        <section className="card"><h2>New file</h2><div className="total"><small>Total to pay</small><strong>{inr(total)}</strong><p>{chosen.length} of {plural(back.length, 'row')} ticked</p></div><Rows items={[['Debit account', accountText(f.account)], ['Linked to', f.id], ['Approval', pathText(total)]]} /><p className="body-sm">{rule.text}</p></section>
      </div>
      <div className="page__foot"><p /><div className="row-actions"><LinkButton hierarchy="link" to={`/files/${f.id}`}>Cancel</LinkButton><Button size="md" disabled={!chosen.length} onClick={() => { const id = linkedFile(f, chosen, f.name.replace(/(\.\w+)$/, '_again$1')); go(`/files/${id}/review`) }}>Review new file</Button></div></div>
    </>
  )
}
function AccountForm({ row, onSave, onCancel }: { row: Row; onSave: (p: Partial<Row>) => void; onCancel: () => void }) {
  const [acc, setAcc] = useState(''), [ifsc, setIfsc] = useState(row.ifsc), [error, setError] = useState('')
  const save = () => {
    if (acc.trim() === row.account.trim()) { setError('That’s the same account. Enter the new one.'); return }
    const problem = checked({ rows: [{ ...row, account: acc, ifsc }] }).problems.get(row.row)
    if (problem) setError(problem.text); else onSave({ account: acc.trim(), ifsc: ifsc.trim().toUpperCase() })
  }
  return <form className="fixform" noValidate onSubmit={(e) => { e.preventDefault(); save() }}><Input label="New account number" autoFocus inputMode="numeric" value={acc} onChange={(e) => { setAcc(e.target.value); setError('') }} hint="As printed on the cheque or passbook" /><Input label="IFSC" value={ifsc} maxLength={11} onChange={(e) => { setIfsc(e.target.value.toUpperCase()); setError('') }} hint="11 characters" /><div className="row-actions"><Button size="sm" hierarchy="link" onClick={onCancel}>Cancel</Button><Button size="sm" type="submit">Save and check</Button></div><p role="alert" className="form-error">{error}</p></form>
}
