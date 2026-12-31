import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowClockwiseIcon, CaretRightIcon, DeviceMobileIcon, DownloadSimpleIcon, LaptopIcon, SignOutIcon, SortAscendingIcon, SortDescendingIcon } from '@phosphor-icons/react'
import { AppShell } from './AppShell'
import { Badge, Button } from '../components/ui'
import { bank, setFlow, signOut, useStore } from '../auth/store'
import type { LogEntry } from '../auth/mockBank'
import { formatDate, formatTime } from '../auth/format'

export function Home() {
  const { session } = useStore()
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: 'numeric', hour12: false }).format(Date.now()))
  const part = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'
  return (
    <AppShell title="Home" current="home">
      <h1 className="heading-1">Good {part}, {session?.user.name.split(' ')[0]}</h1>
      <section className="card"><h2>You’re signed in</h2><p className="body-sm">The dashboard, salary files and payments come next, with Meena’s flow.</p><div><Link to="/login-history" className="btn btn--secondary btn--md" style={{ textDecoration: 'none' }}>See login history</Link></div></section>
    </AppShell>
  )
}

// The hosted preview runs in a frame that blocks downloads.
const canDownload = import.meta.env.VITE_PREVIEW !== 'true'

const TONES = { 'Signed in': 'success', 'Wrong password': 'danger', 'Signed out after idle': 'neutral', 'New device, confirmed': 'warning' } as const
const stamp = (e: LogEntry) => `${formatDate(e.at)}, ${formatTime(e.at)}`

export function LoginHistory() {
  const { session } = useStore()
  const go = useNavigate()
  const [newestFirst, setNewestFirst] = useState(true)
  const [all, setAll] = useState(false)
  const [phone, setPhone] = useState(true)
  const [, refresh] = useState(0)
  const log = session ? bank.history(session.user) : []
  const sorted = [...log].sort((a, b) => (newestFirst ? b.at - a.at : a.at - b.at))
  const rows = all ? sorted : sorted.slice(0, 6)
  const download = () => {
    const csv = [['Date and time (IST)', 'Device', 'Approximate place', 'Result'], ...sorted.map((e) => [stamp(e), e.device, e.place, e.result])].map((r) => r.map((c) => `"${c}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }))
    const a = document.createElement('a'); a.href = url; a.download = 'login-history.csv'; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
  return (
    <AppShell title="Login history">
      <div className="page__head">
        <div>
          <nav className="crumbs" aria-label="Breadcrumb"><Link to="/home">Home</Link><CaretRightIcon size={12} /><span>My profile</span><CaretRightIcon size={12} /><span aria-current="page">Login history</span></nav>
          <h1 className="heading-1">Login history</h1>
          <p className="page__meta">Last 20 sign-ins · times in IST</p>
        </div>
        <div className="row row--tight">
          <button type="button" className="icon-btn icon-btn--outlined" aria-label="Refresh" onClick={() => refresh((n) => n + 1)}><ArrowClockwiseIcon size={20} /></button>
          {canDownload && <button type="button" className="icon-btn icon-btn--outlined" aria-label="Download as CSV" onClick={download}><DownloadSimpleIcon size={20} /></button>}
        </div>
      </div>
      <section className="card">
        <h2>Where you’re signed in</h2>
        <div className="session"><span className="icon-well"><LaptopIcon size={18} /></span><div><strong>Chrome on Windows</strong><p className="body-sm">Surat, Gujarat · since {formatTime(session?.startedAt ?? 0)} today</p></div><Badge tone="success">This device</Badge></div>
        {phone && <div className="session"><span className="icon-well"><DeviceMobileIcon size={18} /></span><div><strong>Corporate Connect app on iPhone</strong><p className="body-sm">Surat, Gujarat · since {formatTime((session?.startedAt ?? 0) - 72 * 60_000)} today</p></div><Button size="sm" hierarchy="secondary" onClick={() => setPhone(false)}><SignOutIcon size={16} />End session</Button></div>}
      </section>
      <section className="card">
        <h2>Recent sign-ins</h2>
        <div className="table-wrap">
          <table className="table">
            <thead><tr>
              <th scope="col" aria-sort={newestFirst ? 'descending' : 'ascending'}><button type="button" onClick={() => setNewestFirst(!newestFirst)}>Date and time {newestFirst ? <SortDescendingIcon size={14} /> : <SortAscendingIcon size={14} />}</button></th>
              <th scope="col">Device</th><th scope="col">Approximate place</th><th scope="col">Result</th>
            </tr></thead>
            <tbody>{rows.map((e) => <tr key={`${e.at}${e.result}`}><td>{stamp(e)}</td><td>{e.device}</td><td>{e.place}</td><td><Badge tone={TONES[e.result]}>{e.result}</Badge></td></tr>)}</tbody>
          </table>
        </div>
        <div className="row-between">
          <p className="body-sm">1 to {rows.length} of {log.length} · sign-ins older than 90 days are in Reports {!all && <Button hierarchy="link" size="sm" onClick={() => setAll(true)}>Show all</Button>}</p>
          <Button hierarchy="link" onClick={() => { const u = session!.user; signOut(); setFlow({ corporateId: u.corporateId, userId: u.userId }); go('/reset') }}>Not you? Reset your password</Button>
        </div>
      </section>
    </AppShell>
  )
}
