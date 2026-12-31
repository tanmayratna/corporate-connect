import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowUUpLeftIcon, BellIcon, CheckCircleIcon, ClockIcon, FileCsvIcon, ShieldCheckIcon, SparkleIcon } from '@phosphor-icons/react'
import { formatShortDate, formatTime } from '../auth/format'
import { shortDay, TODAY } from '../work/dates'
import { markRead, useWork } from '../work/store'
import type { PersonId } from '../work/matrix'

const ICONS = { clock: ClockIcon, risk: SparkleIcon, file: FileCsvIcon, shield: ShieldCheckIcon, check: CheckCircleIcon, back: ArrowUUpLeftIcon }
export function Notifications({ me }: { me: PersonId }) {
  const { notices, open: start } = useWork()
  const [open, setOpen] = useState(start === 'notifications')
  const wrap = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null)
  const go = useNavigate()
  const mine = notices.filter((n) => n.to === me), unread = mine.filter((n) => !n.read).length
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (e instanceof KeyboardEvent) { if (e.key === 'Escape') { setOpen(false); button.current?.focus() } } else if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  return (
    <div className="bell" ref={wrap}>
      <button ref={button} type="button" className="icon-btn" aria-expanded={open} aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} onClick={() => setOpen(!open)}><BellIcon size={16} />{unread > 0 && <i className="bell__dot" />}</button>
      {open && (
        <section className="notices" aria-label="Notifications">
          <div className="notices__head"><h2>Notifications</h2>{unread > 0 && <button type="button" className="btn btn--link btn--sm" onClick={() => markRead(me)}>Mark all as read</button>}</div>
          {mine.length ? <ul>{mine.slice(0, 12).map((n) => {
            const Icon = ICONS[n.icon], day = formatShortDate(n.at)
            return <li key={n.id}><button type="button" className={n.read ? '' : 'is-unread'} onClick={() => { markRead(me, n.id); setOpen(false); go(n.link) }}><span className="notices__icon"><Icon size={16} /></span><span><strong>{n.title}</strong><span>{n.body}</span><small>{day === shortDay(TODAY) ? formatTime(n.at) : day}</small></span>{!n.read && <i><span className="sr-only">Unread</span></i>}</button></li>
          })}</ul> : <p className="notices__none">Nothing new. Alerts stay here for 30 days.</p>}
        </section>
      )}
    </div>
  )
}
