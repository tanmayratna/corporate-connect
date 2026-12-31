import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { Link, Navigate, Outlet, useLocation, useNavigate } from 'react-router'
import { ArrowsLeftRightIcon, BankIcon, CaretDownIcon, ChartBarIcon, ChartLineUpIcon, CoinsIcon, GlobeIcon, HandCoinsIcon, CheckCircleIcon, ClockCounterClockwiseIcon, ClockIcon, GearIcon, HouseIcon, ListIcon, PaperPlaneTiltIcon, QuestionIcon, ReceiptIcon, SidebarSimpleIcon, SignOutIcon, UsersThreeIcon, ShieldCheckIcon, XIcon } from '@phosphor-icons/react'
import type { Icon } from '@phosphor-icons/react'
import { BankLogo } from '../brand/BankLogo'
import { NoteButton } from '../components/ui'
import { RULES } from '../auth/rules'
import { formatShortDate, formatTime } from '../auth/format'
import { isSessionOver, signOut, signOutIdle, touch, useBank, useNow, useStore } from '../auth/store'
import { accessOf, personOf, setWork, useWork } from '../work/store'
import type { Access } from '../work/store'
import { initials } from '../work/matrix'
import { isAdmin } from '../admin/store'
import { TimeoutModal } from './TimeoutModal'
import { Notifications } from './Notifications'
import { GlobalSearch } from './GlobalSearch'

type NavItem = { name: string; to: string; icon: Icon; sub?: { name: string; to: string }[] }
const payments = (sub: NavItem['sub']): NavItem => ({ name: 'Payments', to: '/payments', icon: PaperPlaneTiltIcon, sub })
const HOME: NavItem = { name: 'Home', to: '/home', icon: HouseIcon }
const REST: NavItem[] = [{ name: 'Accounts', to: '/accounts', icon: BankIcon }, { name: 'Reports', to: '/reports', icon: ChartBarIcon }]
const APPROVALS: NavItem = { name: 'Approvals', to: '/approvals', icon: CheckCircleIcon, sub: [{ name: 'Waiting for me', to: '/approvals' }, { name: 'Approved by me', to: '/approvals/approved' }, { name: 'Rejected by me', to: '/approvals/rejected' }] }
const ADMIN_PAGES = [['Users', 'users'], ['Groups', 'groups'], ['Roles and entitlements', 'roles'], ['Account access', 'access'], ['Approval rules', 'rules'], ['Who can do what', 'who-can'], ['Pending changes', 'changes'], ['Security settings', 'security']]
const admin = (only?: string[]): NavItem => ({ name: 'Admin', to: '/admin/users', icon: UsersThreeIcon, sub: ADMIN_PAGES.filter(([, p]) => !only || only.includes(p)).map(([name, p]) => ({ name, to: `/admin/${p}` })) })
const AUDIT: NavItem = { name: 'Audit log', to: '/audit', icon: ShieldCheckIcon }
/** What an auditor may open. Nothing here changes anything. */
const READ_ONLY = ['users', 'rules', 'who-can']
/** Menus follow what the role may do. A page someone can't open is never listed. */
const NAV: Record<Access, NavItem[]> = {
  maker: [HOME, payments([{ name: 'Single payment', to: '/payments/new' }, { name: 'Bulk salary files', to: '/files' }, { name: 'Beneficiaries', to: '/beneficiaries' }, { name: 'Payment history', to: '/payments' }]), { name: 'Tax and challans', to: '/tax', icon: ReceiptIcon }, ...REST],
  approver: [HOME, APPROVALS, payments([{ name: 'Payment history', to: '/payments' }]), ...REST],
  treasury: [HOME, { name: 'Cash position', to: '/cash', icon: ChartLineUpIcon }, { ...APPROVALS, sub: undefined }, payments([{ name: 'Payment history', to: '/payments' }]), REST[0], { name: 'Sweeps and pooling', to: '/sweeps', icon: ArrowsLeftRightIcon }, { name: 'Collections', to: '/collections', icon: HandCoinsIcon }, { name: 'Trade finance', to: '/trade', icon: GlobeIcon }, { name: 'Cash credit', to: '/credit', icon: CoinsIcon }, REST[1]],
  admin: [HOME, admin(), AUDIT],
  auditor: [HOME, admin(READ_ONLY), AUDIT],
  viewer: [HOME, { ...APPROVALS, sub: undefined }, payments([{ name: 'Payment history', to: '/payments' }]), ...REST],
}
const TITLES: [string, string][] = [['/cash', 'Cash position'], ['/sweeps', 'Sweeps and pooling'], ['/collections', 'Collections'], ['/trade', 'Trade finance'], ['/credit', 'Cash credit'], ['/payments/new', 'New payment'], ['/payments', 'Payment history'], ['/files', 'Bulk salary files'], ['/beneficiaries', 'Beneficiaries'], ['/tax', 'Tax and challans'], ['/approvals', 'Approvals'], ['/login-history', 'Login history'], ['/accounts', 'Accounts'], ['/reports', 'Reports'], ['/settings', 'Settings'], ['/notifications', 'Notifications'], ['/audit', 'Audit log'], ...ADMIN_PAGES.map(([name, p]): [string, string] => [`/admin/${p}`, name]), ['/home', 'Home']]
/** Pages that belong to some roles only. Everyone else is taken to their own home page. */
const ONLY: [RegExp, Access[]][] = [[/^\/(payments\/new|files|beneficiaries|tax)/, ['maker']], [/^\/(cash|sweeps|collections|trade|credit)/, ['treasury']], [/^\/approvals/, ['approver', 'viewer', 'treasury']], [/^\/(payments|accounts|reports)/, ['maker', 'approver', 'viewer', 'treasury']]]
const under = (path: string, to: string) => path === to || path.startsWith(`${to}/`)
/** The longest menu path that contains the current page wins, so /payments/new isn't also "Payment history". */
const activePath = (nav: NavItem[], path: string) => nav.flatMap((n) => [n.to, ...(n.sub ?? []).map((s) => s.to)]).filter((to) => under(path, to)).sort((a, b) => b.length - a.length)[0]

const narrow = window.matchMedia('(max-width: 1279px)')
const useNarrow = () => useSyncExternalStore((l) => { narrow.addEventListener('change', l); return () => narrow.removeEventListener('change', l) }, () => narrow.matches)
const keyFor = (userId: string) => `cc.sidebar.${userId}`
const savedSide = (userId: string) => { try { return localStorage.getItem(keyFor(userId)) } catch { return null } }

function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const onEvent = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !ref.current?.contains(e.target as Node)) close() }
    document.addEventListener('pointerdown', onEvent); document.addEventListener('keydown', onEvent)
    return () => { document.removeEventListener('pointerdown', onEvent); document.removeEventListener('keydown', onEvent) }
  })
  return ref
}

function FullNav({ nav, active }: { nav: NavItem[]; active?: string }) {
  const [closed, setClosed] = useState<string[]>(() => (nav.filter((n) => (n.sub?.length ?? 0) > 1).length > 1 && !active?.startsWith('/admin') ? ['Admin'] : []))
  return (
    <nav aria-label="Main">
      {nav.map((n) => {
        const on = !n.sub && active === n.to, open = !closed.includes(n.name) && ((n.sub?.length ?? 0) > 1 || n.sub?.some((s) => s.to === active))
        const IconEl = n.icon
        if (!n.sub) return <Link key={n.name} className="side__item" to={n.to} aria-current={on ? 'page' : undefined}><IconEl size={16} weight={on ? 'fill' : 'regular'} />{n.name}</Link>
        return (
          <div key={n.name}>
            {n.sub.length > 1
              ? <button type="button" className="side__item" aria-expanded={open} onClick={() => setClosed(open ? [...closed, n.name] : closed.filter((c) => c !== n.name))}><IconEl size={16} />{n.name}<CaretDownIcon size={16} /></button>
              : <Link className="side__item" to={n.to} aria-current={active === n.to ? 'page' : undefined}><IconEl size={16} weight={active === n.to ? 'fill' : 'regular'} />{n.name}</Link>}
            {open && n.sub.length > 1 && <div className="side__sub">{n.sub.map((s) => <Link key={s.name} className="side__item" to={s.to} aria-current={s.to === active ? 'page' : undefined}>{s.name}</Link>)}</div>}
          </div>
        )
      })}
    </nav>
  )
}

function Toast() {
  const { toast } = useWork()
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !toast) return
    // Re-showing puts it above anything that opened in the top layer since.
    if (el.matches(':popover-open')) el.hidePopover()
    el.showPopover()
  }, [toast])
  return (
    <div role="region" aria-label="Messages">
      <p className="sr-only" role="status">{toast?.text}</p>
      {toast && <div ref={ref} popover="manual" className="toast"><CheckCircleIcon size={16} weight="fill" /><p>{toast.text}</p>{toast.undo && <button type="button" className="btn btn--link btn--sm" onClick={toast.undo}>Undo</button>}<button type="button" className="icon-btn" aria-label="Close message" onClick={() => setWork({ toast: null })}><XIcon size={16} /></button></div>}
    </div>
  )
}

export function AppShell() {
  const { session, flow } = useStore()
  const { pay, open } = useWork()
  const bank = useBank()
  const go = useNavigate()
  const { pathname } = useLocation()
  const now = useNow()
  const isNarrow = useNarrow()
  const [menu, setMenu] = useState(false)
  const [choice, setChoice] = useState(() => (session ? savedSide(session.user.userId) : null))
  const drawer = useRef<HTMLDialogElement>(null)
  const profile = useDismiss(menu, () => setMenu(false))
  const warning = !!session && now - session.lastActivity >= RULES.idleWarnMs
  const title = TITLES.find(([p]) => under(pathname, p))?.[1] ?? 'Home'

  useEffect(() => { document.title = `${title} · Corporate Connect` }, [title])
  useEffect(() => { if (session && isSessionOver(session, now)) signOutIdle() }, [session, now])
  useEffect(() => { drawer.current?.close(); window.scrollTo(0, 0) }, [pathname])
  // `open` tells the page that is about to show which dialog to start with. It is used once.
  useEffect(() => { if (open) { const t = setTimeout(() => setWork({ open: undefined }), 0); return () => clearTimeout(t) } }, [open])
  useEffect(() => {
    if (warning) return // Once the warning shows, only the buttons keep the session alive.
    const active = () => touch()
    const events = ['pointerdown', 'keydown', 'scroll'] as const
    events.forEach((e) => window.addEventListener(e, active, { passive: true, capture: true }))
    return () => events.forEach((e) => window.removeEventListener(e, active, { capture: true }))
  }, [warning])

  if (!session) return <Navigate to={flow.stage === 'ended' ? (flow.step === 2 ? '/signed-in-elsewhere' : '/signed-out') : '/sign-in'} replace />
  const { user } = session
  const access = accessOf(user), me = personOf(user), both = access !== 'admin' && isAdmin(me), nav = both ? [...NAV[access].slice(0, -1), admin(), AUDIT, REST[1]] : NAV[access], active = activePath(nav, pathname)
  const mayAdmin = access === 'admin' || both || (access === 'auditor' && (pathname.startsWith('/audit') || READ_ONLY.some((p) => under(pathname, `/admin/${p}`)) && !pathname.endsWith('/new')))
  if ((/^\/(admin|audit)/.test(pathname) && !mayAdmin) || ONLY.some(([page, roles]) => page.test(pathname) && !roles.includes(access))) return <Navigate to="/home" replace />
  const roleShown = both ? `${user.role} + Admin` : user.role
  const collapsed = choice ? choice === 'collapsed' : isNarrow
  const toggle = () => { const next = collapsed ? 'expanded' : 'collapsed'; setChoice(next); try { localStorage.setItem(keyFor(user.userId), next) } catch { /* storage blocked: it just isn't remembered */ } }
  const leave = () => { signOut(); go('/sign-in') }
  const help = <NoteButton className="icon-btn" align="start" up label="Help" note={<>Call the helpdesk on {bank.helpdesk}.</>}><QuestionIcon size={16} /></NoteButton>
  const foot: ReactNode = (
    <>
      <div className="side__entity"><span className="side__mark" aria-hidden="true">ST</span><div><strong>{user.company}</strong><small>Corporate ID {user.corporateId}</small></div></div>
      <div className="side__utils">
        <Link className="icon-btn" to="/settings" aria-label="Settings"><GearIcon size={16} /></Link>{help}
        <button type="button" className="icon-btn" aria-label="Sign out" onClick={leave}><SignOutIcon size={16} /></button>
      </div>
    </>
  )
  const draft = (pathname === '/payments/new' && pay.step < 4 && pay.payeeId ? 'the payment you started' : undefined)
  return (
    <div className="shell">
      {collapsed ? (
        <aside className="side side--rail">
          <button type="button" className="rail__item" aria-label="Expand sidebar" aria-expanded={false} onClick={toggle}><SidebarSimpleIcon size={20} /><span className="tip" aria-hidden="true">Expand sidebar</span></button>
          <nav aria-label="Main">
            {nav.map((n) => { const on = active === n.to || n.sub?.some((s) => s.to === active); const IconEl = n.icon; return <Link key={n.name} className="rail__item" to={n.to} aria-label={n.name} aria-current={on ? 'page' : undefined}><IconEl size={20} weight={on ? 'fill' : 'regular'} /><span className="tip" aria-hidden="true">{n.name}</span></Link> })}
          </nav>
          <Link className="rail__item" to="/settings" aria-label="Settings"><GearIcon size={20} /><span className="tip" aria-hidden="true">Settings</span></Link>
          <button type="button" className="rail__item" aria-label="Sign out" onClick={leave}><SignOutIcon size={20} /><span className="tip" aria-hidden="true">Sign out</span></button>
        </aside>
      ) : (
        <aside className="side">
          <div className="side__logo"><BankLogo bank={bank} /><button type="button" className="icon-btn" aria-label="Collapse sidebar" aria-expanded onClick={toggle}><SidebarSimpleIcon size={16} /></button></div>
          <FullNav nav={nav} active={active} />{foot}
        </aside>
      )}
      <div className="main">
        <header className="top">
          <button type="button" className="icon-btn top__menu" aria-label="Open menu" aria-haspopup="dialog" onClick={() => drawer.current?.showModal()}><ListIcon size={20} /></button>
          <span className="top__title">{title}</span>
          <GlobalSearch access={access} />
          <div className="top__right">
            <span className="top__last"><ClockIcon size={14} />Last sign-in {formatShortDate(session.previousSignIn)}, {formatTime(session.previousSignIn)}</span>
            <Notifications me={personOf(user)} />
            <div className="profile" ref={profile}>
              <button type="button" className="profile__btn" aria-expanded={menu} aria-label={`${user.name}, ${roleShown}`} onClick={() => setMenu(!menu)}><span className="avatar" aria-hidden="true">{initials(user.name)}</span><span className="profile__name">{user.name}<small>{roleShown}</small></span><CaretDownIcon size={14} /></button>
              {menu && <div className="profile__menu"><p className="profile__who">{user.name}<small>{roleShown}</small></p><button type="button" onClick={() => { setMenu(false); go('/login-history') }}><ClockCounterClockwiseIcon size={16} />Login history</button><button type="button" onClick={leave}><SignOutIcon size={16} />Sign out</button></div>}
            </div>
          </div>
        </header>
        <main className="page"><Outlet /></main>
      </div>
      <dialog ref={drawer} className="drawer" aria-label="Menu" onClick={(e) => { if (e.target === drawer.current) drawer.current?.close() }}>
        <div className="side">
          <div className="side__logo"><BankLogo bank={bank} /><button type="button" className="icon-btn" aria-label="Close menu" onClick={() => drawer.current?.close()}><XIcon size={20} /></button></div>
          <FullNav nav={nav} active={active} />{foot}
        </div>
      </dialog>
      <Toast />
      {warning && <TimeoutModal msLeft={session.lastActivity + RULES.idleSignOutMs - now} draft={draft ?? (user.draft && `your payment to ${user.draft}`)} onStay={() => touch()} onSignOut={leave} />}
    </div>
  )
}
