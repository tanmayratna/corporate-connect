import { useCallback, useEffect, useRef, useState } from 'react'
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

const phone = window.matchMedia('(max-width: 859px)')
const OPEN_MS = 150, CLOSE_MS = 300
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

/** The rail is this same list with its names hidden, so keyboard focus stays put while the sidebar opens. */
function FullNav({ nav, active, rail = false, onOpen }: { nav: NavItem[]; active?: string; rail?: boolean; onOpen?: () => void }) {
  const [closed, setClosed] = useState<string[]>(() => (nav.filter((n) => (n.sub?.length ?? 0) > 1).length > 1 && !active?.startsWith('/admin') ? ['Admin'] : []))
  return (
    <nav aria-label="Main">
      {nav.map((n) => {
        const subs = n.sub && n.sub.length > 1 ? n.sub : null, open = !closed.includes(n.name)
        const inside = !!n.sub?.some((s) => s.to === active), on = active === n.to || inside
        const IconEl = n.icon, name = <span className="side__text">{n.name}</span>
        if (!subs) return <Link key={n.name} className="side__item" to={n.to} aria-current={on ? 'page' : undefined}><IconEl size={16} weight={on ? 'fill' : 'regular'} />{name}</Link>
        const press = () => { if (rail) onOpen?.(); setClosed(open && !rail ? [...closed, n.name] : closed.filter((c) => c !== n.name)) }
        return (
          <div key={n.name} data-group>
            <button type="button" className={`side__item${rail && on ? ' is-on' : ''}`} aria-expanded={open && !rail} onClick={press}><IconEl size={16} weight={rail && on ? 'fill' : 'regular'} />{name}<CaretDownIcon size={16} /></button>
            {open && !rail && <div className="side__sub">{subs.map((s) => <Link key={s.name} className="side__item" to={s.to} aria-current={s.to === active ? 'page' : undefined}>{s.name}</Link>)}</div>}
          </div>
        )
      })}
    </nav>
  )
}

/** A 64px rail that opens over the page on hover, keyboard focus or "[", and pushes the page only when pinned. */
function Sidebar({ pinned, onPin, logo, nav, active, foot }: { pinned: boolean; onPin: (pinned: boolean) => void; logo: ReactNode; nav: NavItem[]; active?: string; foot: ReactNode }) {
  const [peek, setPeek] = useState(false)
  const side = useRef<HTMLElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const over = useRef(false)
  const quiet = useRef(false) // Closed on purpose: stay closed until the pointer or focus has left.
  const from = useRef<HTMLElement | null>(null) // Where focus was before "[" moved it here.
  const { pathname } = useLocation()
  const rail = !pinned && !peek

  const wait = (ms: number, then: () => void) => { clearTimeout(timer.current); timer.current = setTimeout(then, ms) }
  const openSoon = () => { if (rail && !quiet.current) wait(OPEN_MS, () => setPeek(true)) }
  const closeSoon = () => wait(CLOSE_MS, () => { if (!side.current?.matches(':hover') && !side.current?.querySelector(':focus-visible')) { from.current = null; setPeek(false) } })
  /** A tap, for screens without hover: a group's icon, the bank mark, the company or the space between. */
  const show = () => { clearTimeout(timer.current); setPeek(true) }
  const leave = () => { if (!over.current) return; over.current = quiet.current = false; if (rail) clearTimeout(timer.current); else if (!pinned) closeSoon() }
  const current = () => side.current?.querySelector<HTMLElement>('nav > [aria-current], nav .is-on, nav [data-group]:has([aria-current]) > button, nav .side__item')
  const closeNow = useCallback(() => {
    clearTimeout(timer.current)
    quiet.current = !!side.current?.matches(':hover, :focus-within')
    // The rail hides everything but its icons, so hand focus from what disappears to the icon it belongs to.
    const at = document.activeElement
    if (side.current?.contains(at) && !at?.matches('nav > *, nav [data-group] > *')) (at?.closest('[data-group]')?.querySelector('button') ?? current())?.focus()
    from.current = null
    setPeek(false)
  }, [])
  /** Closing by key also puts focus back where it was. */
  const closeByKey = () => { const back = from.current; closeNow(); if (back === document.body) (document.activeElement as HTMLElement).blur(); else back?.focus() }
  const pin = (next: boolean) => { if (next) { clearTimeout(timer.current); from.current = null; setPeek(false) } else closeNow(); onPin(next) }

  useEffect(() => () => clearTimeout(timer.current), [])
  useEffect(() => closeNow(), [pathname, closeNow])
  useEffect(() => { if (peek && from.current) side.current?.querySelector<HTMLElement>('nav [aria-current], nav .side__item')?.focus() }, [peek])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (peek && e.key === 'Escape') { closeByKey(); return }
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.matches('input, textarea, select'))
      if (e.key !== '[' || typing || e.metaKey || (e.ctrlKey && !e.getModifierState('AltGraph')) || phone.matches || document.querySelector('dialog[open]')) return
      e.preventDefault()
      if (pinned) { closeNow(); onPin(false) } else if (peek) closeByKey()
      else {
        clearTimeout(timer.current); from.current = document.activeElement as HTMLElement; setPeek(true)
      }
    }
    const press = (e: Event) => { if (peek && !side.current?.contains(e.target as Node)) closeNow() }
    // A clicked sub-item vanishes with the panel, and then the browser never reports the pointer leaving it.
    const away = (e: Event) => { if (!side.current?.contains(e.target as Node)) leave() }
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', press); document.addEventListener('pointerover', away)
    return () => { document.removeEventListener('pointerover', away); document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', press) }
  })
  return (
    <div className={`side-slot${pinned ? ' is-pinned' : ''}`}>
      <aside
        ref={side} className={`side${rail ? ' side--rail' : peek && !pinned ? ' side--peek' : ''}`}
        onPointerOver={(e) => {
          if (e.pointerType === 'touch') return
          over.current = true
          if (!rail) clearTimeout(timer.current)
          else openSoon()
        }}
        onClick={(e) => { if (rail && !(e.target as Element).closest('.side__item')) show() }}
        onPointerLeave={leave}
        onFocus={(e) => { if (e.target.matches(':focus-visible')) openSoon() }}
        onBlur={(e) => { if (e.currentTarget.contains(e.relatedTarget)) return; if (!e.currentTarget.matches(':hover')) quiet.current = false; if (rail) clearTimeout(timer.current); else if (!pinned) closeSoon() }}
      >
        <div className="side__logo">{logo}<button type="button" className="icon-btn side__pin" aria-label={pinned ? 'Collapse sidebar' : 'Keep sidebar open'} onClick={() => pin(!pinned)}><SidebarSimpleIcon size={16} /></button></div>
        <FullNav nav={nav} active={active} rail={rail} onOpen={show} />{foot}
      </aside>
    </div>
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
  const pin = (pinned: boolean) => { const next = pinned ? 'expanded' : 'collapsed'; setChoice(next); try { localStorage.setItem(keyFor(user.userId), next) } catch { /* storage blocked: it just isn't remembered */ } }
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
      <Sidebar pinned={choice === 'expanded'} onPin={pin} logo={<BankLogo bank={bank} />} nav={nav} active={active} foot={foot} />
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
