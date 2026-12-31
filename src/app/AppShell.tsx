import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, useNavigate } from 'react-router'
import { BankIcon, CaretDownIcon, ChartBarIcon, ClockIcon, HouseIcon, PaperPlaneTiltIcon, QuestionIcon, ReceiptIcon, SignOutIcon, ClockCounterClockwiseIcon } from '@phosphor-icons/react'
import { BankLogo } from '../brand/BankLogo'
import { NoteButton } from '../components/ui'
import { RULES } from '../auth/rules'
import { formatShortDate, formatTime } from '../auth/format'
import { isSessionOver, signOut, signOutIdle, touch, useBank, useNow, useStore } from '../auth/store'
import { TimeoutModal } from './TimeoutModal'

const Soon = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => <span className="side__item side__item--soon" title="Comes with Meena’s flow">{icon}{children}</span>

export function AppShell({ title, current, children }: { title: string; current?: 'home'; children: ReactNode }) {
  const { session, flow } = useStore()
  const bank = useBank()
  const go = useNavigate()
  const now = useNow()
  const [menu, setMenu] = useState(false)
  const profile = useRef<HTMLDivElement>(null)
  const warning = !!session && now - session.lastActivity >= RULES.idleWarnMs

  useEffect(() => { document.title = `${title} · Corporate Connect` }, [title])
  useEffect(() => { if (session && isSessionOver(session, now)) signOutIdle() }, [session, now])
  useEffect(() => {
    if (warning) return // Once the warning shows, only the buttons keep the session alive.
    const active = () => touch()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, active, { passive: true, capture: true }))
    return () => events.forEach((e) => window.removeEventListener(e, active, { capture: true }))
  }, [warning])
  useEffect(() => {
    if (!menu) return
    const close = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !profile.current?.contains(e.target as Node)) setMenu(false) }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [menu])

  if (!session) return <Navigate to={flow.stage === 'ended' ? (flow.step === 2 ? '/signed-in-elsewhere' : '/signed-out') : '/sign-in'} replace />
  const { user } = session
  const initials = user.name.split(' ').map((n) => n[0]).join('')
  const leave = () => { signOut(); go('/sign-in') }
  return (
    <div className="shell">
      <aside className="side">
        <div className="side__logo"><BankLogo bank={bank} /></div>
        <nav aria-label="Main">
          <Link className="side__item" to="/home" aria-current={current === 'home' ? 'page' : undefined}><HouseIcon size={16} weight={current === 'home' ? 'fill' : 'regular'} />Home</Link>
          <Soon icon={<PaperPlaneTiltIcon size={16} />}>Payments</Soon>
          <div className="side__sub"><Soon>Single payment</Soon><Soon>Bulk salary files</Soon><Soon>Beneficiaries</Soon><Soon>Payment history</Soon></div>
          <Soon icon={<ReceiptIcon size={16} />}>Tax and challans</Soon>
          <Soon icon={<BankIcon size={16} />}>Accounts</Soon>
          <Soon icon={<ChartBarIcon size={16} />}>Reports</Soon>
        </nav>
        <div className="side__entity"><span className="side__mark" aria-hidden="true">ST</span><div><strong>{user.company}</strong><small>Corporate ID {user.corporateId}</small></div></div>
        <div className="side__utils">
          <NoteButton className="icon-btn" align="start" up label="Help" note={<>Call the helpdesk on {bank.helpdesk}.</>}><QuestionIcon size={16} /></NoteButton>
          <button type="button" className="icon-btn" aria-label="Sign out" onClick={leave}><SignOutIcon size={16} /></button>
        </div>
      </aside>
      <div className="main">
        <header className="top">
          <span className="top__title">{title}</span>
          <div className="top__right">
            <span className="top__last"><ClockIcon size={14} />Last sign-in {formatShortDate(session.previousSignIn)}, {formatTime(session.previousSignIn)}</span>
            <div className="profile" ref={profile}>
              <button type="button" className="profile__btn" aria-expanded={menu} onClick={() => setMenu(!menu)}><span className="avatar" aria-hidden="true">{initials}</span><span>{user.name}<small>{user.role}</small></span><CaretDownIcon size={14} /></button>
              {menu && <div className="profile__menu"><button type="button" onClick={() => { setMenu(false); go('/login-history') }}><ClockCounterClockwiseIcon size={16} />Login history</button><button type="button" onClick={leave}><SignOutIcon size={16} />Sign out</button></div>}
            </div>
          </div>
        </header>
        <main className="page">{children}</main>
      </div>
      {warning && <TimeoutModal msLeft={session.lastActivity + RULES.idleSignOutMs - now} draft={user.draft} onStay={() => touch()} onSignOut={leave} />}
    </div>
  )
}
