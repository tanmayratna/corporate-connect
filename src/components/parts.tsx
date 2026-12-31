import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, SelectHTMLAttributes } from 'react'
import { Link } from 'react-router'
import { ArrowRightIcon, CaretDownIcon, CaretLeftIcon, CaretRightIcon, CheckCircleIcon, CheckIcon, ClockIcon, MagnifyingGlassIcon, PaperPlaneTiltIcon, PencilSimpleIcon, ShieldCheckIcon, SparkleIcon, UserIcon, XCircleIcon, XIcon, ArrowUUpLeftIcon } from '@phosphor-icons/react'
import { Badge, Button, StatusIcon } from './ui'
import { formatDate, formatTime } from '../auth/format'
import type { EventKind, WorkEvent } from '../work/types'

export type Crumb = [text: string, to?: string]
export function PageHead({ crumbs, title, meta, actions }: { crumbs?: Crumb[]; title: ReactNode; meta?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page__head">
      <div>
        {crumbs && <nav className="crumbs" aria-label="Breadcrumb">{crumbs.map(([text, to], i) => <span key={text}>{i > 0 && <CaretRightIcon size={12} />}{to ? <Link to={to}>{text}</Link> : <span aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{text}</span>}</span>)}</nav>}
        <h1 className="heading-1">{title}</h1>
        {meta && <p className="page__meta">{meta}</p>}
      </div>
      {actions && <div className="page__actions">{actions}</div>}
    </div>
  )
}

export function LinkButton({ to, hierarchy = 'secondary', size = 'md', children, onClick }: { to: string; hierarchy?: 'primary' | 'secondary' | 'link'; size?: 'lg' | 'xl' | 'md' | 'sm'; children: ReactNode; onClick?: () => void }) {
  return <Link to={to} onClick={onClick} className={`btn btn--${hierarchy} btn--${size}`}>{children}</Link>
}

/** Steps as a bar above the form, in one centred column. `step` past the last one means everything is done. */
export function StepLayout({ steps, step, children }: { steps: string[]; step: number; children: ReactNode }) {
  return (
    <div className="stepper">
      <div className="steps-wrap">
        <ol className="steps" aria-label="Steps" style={{ gridTemplateColumns: `repeat(${steps.length}, minmax(0, 1fr))` }}>
          {steps.map((name, i) => {
            const n = i + 1, done = n < step
            return <li key={name} className={n === step ? 'is-now' : done ? 'is-done' : ''} aria-current={n === step ? 'step' : undefined}><i aria-hidden="true" /><p>{done ? <CheckIcon size={14} /> : <span>{n}</span>}{name}{done && <span className="sr-only">, done</span>}</p></li>
          })}
        </ol>
      </div>
      {children}
    </div>
  )
}

export function Rows({ items, compact }: { items: ([string, ReactNode] | [string, ReactNode, ReactNode] | null | undefined | false | '')[]; compact?: boolean }) {
  return <dl className={`rows${compact ? ' rows--compact' : ''}`}>{items.map((r) => r && <div key={r[0]}><dt>{r[0]}</dt><dd>{r[1]}{r[2] && <> {r[2]}</>}</dd></div>)}</dl>
}

export function Select({ label, hint, error, options, value, onPick, hideLabel, ...rest }: Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> & { label: string; hint?: ReactNode; error?: ReactNode; options: ([string, string] | string)[]; value: string; onPick: (v: string) => void; hideLabel?: boolean }) {
  const id = useId(), note = error ?? hint
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <label className={hideLabel ? 'sr-only' : 'field__label'} htmlFor={id}>{label}</label>
      <div className="field__box select">
        <select id={id} className="field__input" value={value} aria-invalid={error ? true : undefined} aria-describedby={note ? `${id}-note` : undefined} onChange={(e) => onPick(e.target.value)} {...rest}>
          {options.map((o) => (typeof o === 'string' ? <option key={o}>{o}</option> : <option key={o[0]} value={o[0]}>{o[1]}</option>))}
        </select>
        <CaretDownIcon size={16} />
      </div>
      <p id={`${id}-note`} className="field__hint" aria-live="polite" hidden={!note}>{note}</p>
    </div>
  )
}

export function OptionCards<T extends string>({ label, options, value, onPick, name, hideLabel, two }: { label: string; hideLabel?: boolean; two?: boolean; name: string; options: { id: T; title: string; note: string; off?: boolean; foot?: string }[]; value?: T; onPick: (v: T) => void }) {
  return (
    <fieldset className={`options${two ? ' options--two' : ''}`}>
      <legend className={hideLabel ? 'sr-only' : 'field__label'}>{label}</legend>
      {options.map((o) => (
        <label key={o.id} className="option">
          <input type="radio" name={name} value={o.id} checked={o.id === value} disabled={o.off} onChange={() => onPick(o.id)} />
          <span><strong>{o.title}</strong><small>{o.note}</small>{o.foot && <small className="option__foot">{o.foot}</small>}</span>
          <CheckCircleIcon size={20} weight="fill" />
        </label>
      ))}
    </fieldset>
  )
}

/** The same cards, but any number can be picked. */
export function CheckCards<T extends string>({ label, note, options, value, onChange, error }: { label: string; note?: string; error?: string; options: { id: T; title: string; note: string; off?: boolean }[]; value: T[]; onChange: (v: T[]) => void }) {
  const id = useId()
  return (
    <fieldset className="options options--two" aria-describedby={error ? id : undefined}>
      <legend className="field__label">{label}{note && <small>{note}</small>}</legend>
      {options.map((o) => (
        <label key={o.id} className="option">
          <input type="checkbox" checked={value.includes(o.id)} disabled={o.off} onChange={(e) => onChange(e.target.checked ? [...value, o.id] : value.filter((v) => v !== o.id))} />
          <span><strong>{o.title}</strong><small>{o.note}</small></span>
          <CheckCircleIcon size={20} weight="fill" />
        </label>
      ))}
      <p id={id} role="alert" className="form-error">{error}</p>
    </fieldset>
  )
}

export function SearchBox({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="field__box search"><MagnifyingGlassIcon size={16} />
      <input type="search" className="field__input" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />
      {value && <button type="button" className="field__eye" aria-label="Clear search" onClick={() => onChange('')}><XIcon size={14} /></button>}
    </div>
  )
}

/** Tables stay real tables. Under 600px each row turns into a card and every cell shows its column name. */
export function DataTable({ label, columns, children, foot, className = '' }: { label: string; columns: { name: string; right?: boolean; hide?: boolean; node?: ReactNode; width?: string }[]; children: ReactNode; foot?: ReactNode; className?: string }) {
  return (
    <div className={`grid-wrap ${className}`} role="region" aria-label={label} tabIndex={0}>
      <table className="grid">
        <colgroup>{columns.map((c) => <col key={c.name} style={{ width: c.width }} />)}</colgroup>
        <thead><tr>{columns.map((c) => <th key={c.name} scope="col" className={c.right ? 'is-right' : ''}>{c.node ?? (c.hide ? <span className="sr-only">{c.name}</span> : c.name)}</th>)}</tr></thead>
        {children}
        {foot && <tfoot>{foot}</tfoot>}
      </table>
    </div>
  )
}
export const Cell = ({ label, right, children, className = '' }: { label?: string; right?: boolean; children: ReactNode; className?: string }) => <td data-label={label} className={`${right ? 'is-right ' : ''}${className}`}>{children}</td>
export const TwoLine = ({ title, sub }: { title: ReactNode; sub?: ReactNode }) => <span className="two"><span>{title}</span>{sub && <small>{sub}</small>}</span>

export function Pager({ total, page, size, onPage, onSize }: { total: number; page: number; size: number; onPage: (p: number) => void; onSize: (n: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  const shown = [...new Set([1, page - 1, page, page + 1, pages])].filter((p) => p >= 1 && p <= pages)
  return (
    <div className="pager">
      <p className="body-sm" aria-live="polite">Showing {total ? (page - 1) * size + 1 : 0} to {Math.min(total, page * size)} of {total} results</p>
      <div className="pager__right">
        <label className="body-sm">Rows per page <span className="select select--mini"><select value={size} onChange={(e) => onSize(Number(e.target.value))}>{[8, 10, 25, 50].map((n) => <option key={n}>{n}</option>)}</select><CaretDownIcon size={12} /></span></label>
        <nav aria-label="Pages">
          <button type="button" className="icon-btn" aria-label="Previous page" disabled={page === 1} onClick={() => onPage(page - 1)}><CaretLeftIcon size={16} /></button>
          {shown.map((p, i) => <span key={p}>{i > 0 && p - shown[i - 1] > 1 && '…'}<button type="button" className="pager__page" aria-label={`Page ${p}`} aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>{p}</button></span>)}
          <button type="button" className="icon-btn" aria-label="Next page" disabled={page === pages} onClick={() => onPage(page + 1)}><CaretRightIcon size={16} /></button>
        </nav>
      </div>
    </div>
  )
}
export function usePages<T>(list: T[], start = 10) {
  const [page, setPage] = useState(1), [size, setSize] = useState(start)
  const current = Math.min(page, Math.max(1, Math.ceil(list.length / size)))
  return { rows: list.slice((current - 1) * size, current * size), pager: { total: list.length, page: current, size, onPage: setPage, onSize: (n: number) => { setSize(n); setPage(1) } } }
}

export function Empty({ icon, tone = 'neutral', title, children, action }: { icon: ReactNode; tone?: 'neutral' | 'success' | 'danger'; title: string; children: ReactNode; action?: ReactNode }) {
  return <div className="empty"><StatusIcon tone={tone}>{icon}</StatusIcon><h2>{title}</h2><p>{children}</p>{action && <div className="empty__actions">{action}</div>}</div>
}
export const Loading = ({ label, rows = 6 }: { label: string; rows?: number }) => <div className="skeleton" role="status"><span className="sr-only">{label}</span>{Array.from({ length: rows }, (_, i) => <span key={i} aria-hidden="true"><i /><i /><i /></span>)}</div>

/** Native dialog: focus stays inside, the page behind is inert and Escape closes it. */
export function Modal({ title, sub, onClose, children, footer, busy }: { title: string; sub?: ReactNode; onClose: () => void; children?: ReactNode; footer: ReactNode; busy?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId()
  useEffect(() => { const el = ref.current; if (el && !el.open) el.showModal(); return () => el?.close() }, [])
  return (
    <dialog ref={ref} className="modal" aria-labelledby={`${id}-t`} aria-describedby={sub ? `${id}-s` : undefined} onCancel={(e) => { e.preventDefault(); if (!busy) onClose() }}>
      <div className="modal__header"><div><h1 id={`${id}-t`}>{title}</h1>{sub && <p id={`${id}-s`}>{sub}</p>}</div><button type="button" className="icon-btn" aria-label="Close" disabled={busy} onClick={onClose}><XIcon size={20} /></button></div>
      {children && <div className="modal__body">{children}</div>}
      <div className="modal__footer">{footer}</div>
    </dialog>
  )
}

export function ReasonForm({ reasons, reason, onReason, note, onNote, error, max = 500, noteHint }: { reasons: string[]; reason: string; onReason: (r: string) => void; note: string; onNote: (n: string) => void; error?: string; max?: number; noteHint?: string }) {
  const id = useId()
  return (
    <>
      <fieldset className="radios"><legend className="field__label">Reason</legend>{reasons.map((r) => <label key={r}><input type="radio" name={id} checked={reason === r} onChange={() => onReason(r)} />{r}</label>)}</fieldset>
      <div className="field"><label className="field__label" htmlFor={id}>Note (required for Other reason)</label>
        <textarea id={id} className="textarea" rows={3} maxLength={max} placeholder="Add a short note" value={note} aria-describedby={`${id}-n`} onChange={(e) => onNote(e.target.value)} />
        <p id={`${id}-n`} className="field__hint row-between"><span>{noteHint}</span><span>{note.length}/{max}</span></p></div>
      <p role="alert" className="form-error">{error}</p>
    </>
  )
}

const EVENT: Record<EventKind, [tone: string, icon: typeof UserIcon]> = {
  created: ['info', UserIcon], edited: ['neutral', PencilSimpleIcon], submitted: ['success', CheckCircleIcon], approved: ['success', CheckCircleIcon], rejected: ['danger', XCircleIcon], sentback: ['warning', ArrowUUpLeftIcon],
  withdrawn: ['neutral', ArrowUUpLeftIcon], risk: ['warning', SparkleIcon], dismissed: ['info', ShieldCheckIcon], reported: ['warning', ShieldCheckIcon], paid: ['success', PaperPlaneTiltIcon], returned: ['warning', ArrowUUpLeftIcon], waiting: ['warning', ClockIcon], note: ['info', CheckIcon],
}
export function Timeline({ events, audit }: { events: WorkEvent[]; audit?: boolean }) {
  return (
    <ol className="timeline">
      {events.map((e, i) => {
        const [tone, Icon] = EVENT[e.kind]
        return (
          <li key={`${e.title}${i}`}>
            <span className={`timeline__icon tone--${tone}`}><Icon size={16} /></span>
            <div>
              <p>{e.title}</p><small>{e.kind === 'waiting' ? e.note : `${formatDate(e.at)}, ${formatTime(e.at)}`}</small>
              {e.kind !== 'waiting' && e.note && <p className="timeline__note">{e.note}</p>}
              {audit && e.who && <p className="timeline__note">IP 49.36.112.{e.who === 'meena' ? 40 : 18}  ·  Chrome on {e.who === 'meena' ? 'macOS' : 'Windows'}  ·  Surat</p>}
              {e.changes?.map((c) => <p key={c.what} className="change"><strong>{c.what}</strong><s>{c.from}</s><span><ArrowRightIcon size={14} aria-label="to" />{c.to}</span><Badge tone={c.from === '—' ? 'success' : 'warning'}>{c.from === '—' ? 'Added' : 'Changed'}</Badge></p>)}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
/** History tab: newest first, filters, export. */
export function AuditCard({ events, name }: { events: WorkEvent[]; name: string }) {
  const [kind, setKind] = useState('all'), [who, setWho] = useState('all')
  const groups: Record<string, EventKind[]> = { approvals: ['approved', 'rejected', 'sentback'], edits: ['created', 'edited', 'submitted', 'withdrawn', 'note'], risk: ['risk', 'dismissed', 'reported'], bank: ['paid', 'returned'] }
  const people = [...new Set(events.map((e) => e.who).filter((w) => !!w))] as string[]
  const list = events.filter((e) => (kind === 'all' || groups[kind].includes(e.kind)) && (who === 'all' || e.who === who))
  return (
    <section className="card">
      <div className="row-between audit__bar"><p className="body-sm">{list.length} {list.length === 1 ? 'event' : 'events'}  ·  newest first  ·  can’t be edited</p>
        <div className="audit__filters">
          <Select label="Events" hideLabel value={kind} onPick={setKind} options={[['all', 'All events'], ['approvals', 'Approvals'], ['edits', 'Edits'], ['risk', 'Risk checks'], ['bank', 'Bank']]} />
          <Select label="Person" hideLabel value={who} onPick={setWho} options={[['all', 'Anyone'], ...people.map((p): [string, string] => [p, p[0].toUpperCase() + p.slice(1)])]} />
          {canDownload && <Button hierarchy="secondary" onClick={() => download(`${name}-history.csv`, [['Event', 'When (IST)', 'Note'], ...list.map((e) => [e.title, `${formatDate(e.at)}, ${formatTime(e.at)}`, e.note ?? ''])].map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\r\n'))}>Export</Button>}
        </div></div>
      {list.length ? <Timeline events={list} audit /> : <p className="body-sm">No events match. Choose All events and Anyone to see everything.</p>}
    </section>
  )
}

/** A page shown inside another site's frame can't start downloads, so those buttons are left out there. */
export const canDownload = (() => { try { return window.self === window.top } catch { return false } })()
export function download(name: string, text: string, type = 'text/csv') {
  const url = URL.createObjectURL(new Blob([type === 'text/csv' ? `\uFEFF${text}` : text], { type }))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
