import { Link } from 'react-router'
import { Badge } from '../components/ui'
import type { Tone } from '../components/ui'

const MONTHS: [string, number][] = [['Jul', 180], ['Aug', 240], ['Sep', 208], ['Oct', 320], ['Nov', 272], ['Dec', 360]]
/** One series of six monthly bars. The axis always has five lines, from `max` down to 0. */
export function BarCard({ title, unit, stats, by = 'by count', data = MONTHS, max = 400 }: { title: string; unit: string; stats: [string, string][]; by?: string; data?: [string, number][]; max?: number }) {
  return (
    <section className="card chart">
      <div className="row-between"><h2>{title}</h2><p className="body-sm">Last 6 months</p></div>
      <p className="body-sm">{unit}, {by}</p>
      <div className="bars" role="img" aria-label={`${unit} by month: ${data.map(([m, n]) => `${m} ${n}`).join(', ')}`}>
        <div className="bars__grid" aria-hidden="true">{[4, 3, 2, 1, 0].map((k) => (max / 4) * k).map((n) => <span key={n}>{n}</span>)}</div>
        <div className="bars__plot" aria-hidden="true">{data.map(([m, n]) => <div key={m} className="bars__col"><div className="bars__hit"><i style={{ height: `${(n / max) * 100}%` }}><b>{m} · {n}</b></i></div><span>{m}</span></div>)}</div>
      </div>
      <dl className="chart__stats">{stats.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    </section>
  )
}
export const Hero = ({ title, value, note, foot, to, onView }: { title: string; value: string; note: string; foot: string; to: string; onView?: () => void }) => <section className="hero"><div><h2>{title}</h2><p><strong>{value}</strong> {note}</p></div><footer><span>{foot}</span>{onView ? <button type="button" aria-label={`View ${title.toLowerCase()}`} onClick={onView}>View</button> : <Link to={to} aria-label={`View ${title.toLowerCase()}`}>View</Link>}</footer></section>
export const Tile = ({ title, value, note }: { title: string; value: string; note: string }) => <section className="card tile"><h2>{title}</h2><strong>{value}</strong><p>{note}</p></section>
export type Line = { id: string; name: string; note: string; tone: Tone; tag: string; amount: string; to: string }
export const List = ({ title, all, to, lines }: { title: string; all: string; to: string; lines: Line[] }) => (
  <section className="card"><div className="row-between"><h2>{title}</h2><Link className="btn btn--link btn--sm" to={to}>{all}</Link></div>
    <ul className="feed">{lines.map((l) => <li key={l.id}><Link to={l.to}><span className="two"><span>{l.name}</span><small>{l.note}</small></span><Badge tone={l.tone} dot>{l.tag}</Badge><b>{l.amount}</b></Link></li>)}</ul></section>
)
