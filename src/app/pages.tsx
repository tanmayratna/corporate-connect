import { useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowClockwiseIcon, DeviceMobileIcon, DownloadSimpleIcon, LaptopIcon, SignOutIcon, SortAscendingIcon, SortDescendingIcon } from '@phosphor-icons/react'
import { canDownload, download as save, LinkButton, PageHead } from '../components/parts'
import { Badge, Button } from '../components/ui'
import { bank, setFlow, signOut, useStore } from '../auth/store'
import type { LogEntry } from '../auth/mockBank'
import { formatDate, formatTime } from '../auth/format'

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
    save('login-history.csv', csv)
  }
  return (
    <>
      <PageHead crumbs={[['Home', '/home'], ['Login history']]} title="Login history" meta="Last 20 sign-ins · times in IST" actions={<>
        <button type="button" className="icon-btn icon-btn--outlined" aria-label="Refresh" onClick={() => refresh((n) => n + 1)}><ArrowClockwiseIcon size={20} /></button>
        {canDownload && <button type="button" className="icon-btn icon-btn--outlined" aria-label="Download as CSV" onClick={download}><DownloadSimpleIcon size={20} /></button>}
      </>} />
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
    </>
  )
}

/** Menu entries that lead to parts of the product still to be designed or built. */
export function Later({ title, children }: { title: string; children: string }) {
  return <><PageHead title={title} /><section className="card"><p>{children}</p><div><LinkButton to="/home">Back to Home</LinkButton></div></section></>
}
