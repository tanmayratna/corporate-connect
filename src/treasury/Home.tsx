import { Link } from 'react-router'
import { ArrowsLeftRightIcon } from '@phosphor-icons/react'
import { LinkButton, Loading } from '../components/parts'
import { BarCard, Hero, List, Tile } from '../app/widgets'
import { formatTime, partOfDay } from '../auth/format'
import { inr, inrShort } from '../work/money'
import { LoadError } from '../maker/Payments'
import { useWork } from '../work/store'
import { available, cashAccount, creditUsed, nextSweep, totals } from './cash'
import { holdsText, NEXT_SWEEP, ShortfallAlert } from './CashPosition'

/** Collections by month, in ₹ lakh. December is the ₹4,12,10,500 shown under the chart. */
const COLLECTED: [string, number][] = [['Jul', 206], ['Aug', 275], ['Sep', 238], ['Oct', 366], ['Nov', 311], ['Dec', 412]]

export function TreasuryHome() {
  const { cash, view } = useWork(), t = totals(cash), credit = cashAccount(cash, 'credit'), plan = nextSweep(cash), time = formatTime(cash.at), salary = cash.outgoing.find((o) => o.rows)
  const from = plan.from.filter((a) => available(a) > 0)
  return (
    <>
      <div className="page__head"><div><p className="page__meta">Thursday, 31 December</p><h1 className="heading-3">Good {partOfDay()}, Priya</h1></div><div className="page__actions"><LinkButton to="/sweeps/new" hierarchy="primary"><ArrowsLeftRightIcon size={16} />Plan a sweep</LinkButton></div></div>
      <nav className="linktabs" aria-label="Home sections"><Link to="/home" aria-current="page">Overview</Link><Link to="/cash">Accounts</Link><Link to="/sweeps">Sweeps</Link><Link to="/collections">Collections</Link></nav>
      {view === 'loading' ? <section className="card"><Loading label="Loading your home page" rows={8} /></section> : view === 'error' ? <section className="card"><LoadError what="your home page" /></section> : <>
        <ShortfallAlert cash={cash} home />
        <div className="grid-2"><Hero title="Available balance" value={inrShort(t.available)} note="today" foot={holdsText(cash)} to="/cash" /><Hero title="Usable after pending" value={inrShort(t.usable)} note="after approvals" foot={`${inrShort(t.waiting)} waiting for approval · updated ${time}`} to="/cash" /></div>
        <div className="grid-3"><Tile title="Collections today" value="₹18,40,000" note={`42 receipts by ${time}`} /><Tile title="Next sweep" value={NEXT_SWEEP} note={from.length ? `From ${from.map((a) => a.name.split(' ')[0]).join(' and ')}, ${inrShort(plan.amount)}` : 'Nothing left to sweep'} /><Tile title="Cash credit used" value={`${creditUsed(cash)}%`} note={`${inrShort(-credit.ledger)} of ${inrShort(credit.limit!)}`} /></div>
        <div className="split"><BarCard title="Collections" unit="Collections" by="in ₹ lakh" data={COLLECTED} max={500} stats={[['Collected in December', '₹4,12,10,500'], ['Receipts', '1,214'], ['Overdue invoices', '9'], ['Days to collect', '21']]} />
          <section className="card"><div className="row-between"><h2>Accounts by balance</h2><p className="body-sm">Available now</p></div><ul className="feed feed--plain">{cash.accounts.filter((a) => a.group !== 'credit').sort((a, b) => available(b) - available(a)).map((a) => <li key={a.id}><span className="two"><span>{a.name}</span><small>•••• {a.last4}{a.group === 'other' ? ' · another bank' : ''}</small></span><b>{inrShort(available(a))}</b></li>)}</ul><Link className="btn btn--link btn--sm" to="/cash">See cash position</Link></section></div>
        <List title="Coming up" all="View all" to="/cash" lines={[
          ...(salary ? [{ id: salary.id, name: salary.title, note: `798 salaries · waiting for ${salary.with}`, tone: 'info' as const, tag: 'Due 1 Jan', amount: inr(salary.amount), to: '/cash/shortfall/ho' }] : []),
          ...from.map((a) => ({ id: a.id, name: `Sweep · ${a.name}`, note: 'Into HO Current · Fri 1 Jan, 7:00 pm', tone: 'neutral' as const, tag: 'Scheduled', amount: inr(available(a)), to: '/sweeps' })),
          { id: 'lc', name: 'LC 0042 · Toyo Looms', note: 'Import LC · expires 12 Jan', tone: 'warning', tag: 'Expiring', amount: '₹48,00,000.00', to: '/trade' }, { id: 'bg', name: 'BG 0117 · GIDC', note: 'Performance guarantee · expires 24 Jan', tone: 'neutral', tag: 'In 24 days', amount: '₹10,00,000.00', to: '/trade' }]} />
      </>}
    </>
  )
}
