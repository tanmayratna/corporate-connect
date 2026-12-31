import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent as Key } from 'react'
import { useNavigate } from 'react-router'
import { MagnifyingGlassIcon, XIcon } from '@phosphor-icons/react'
import { inr } from '../work/money'
import { actor, linkFor, payeeBank, statusOf, useWork } from '../work/store'
import { isAdmin, roleText, users, waitingChanges } from '../admin/store'
import type { Access } from '../work/store'

type Hit = { id: string; group: string; title: string; note: string; to: string }
const mac = /Mac|iPhone|iPad/.test(navigator.userAgent)
export function GlobalSearch({ access }: { access: Access }) {
  const { items, payees, files } = useWork()
  const [text, setText] = useState(''), [open, setOpen] = useState(false), [at, setAt] = useState(0)
  const input = useRef<HTMLInputElement>(null), wrap = useRef<HTMLDivElement>(null)
  const id = useId(), go = useNavigate()
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); input.current?.focus(); input.current?.select() } }
    const away = (e: Event) => { if (!wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('keydown', key); document.addEventListener('pointerdown', away)
    return () => { document.removeEventListener('keydown', key); document.removeEventListener('pointerdown', away) }
  }, [])
  const q = text.trim().toLowerCase(), digits = q.replace(/[,₹\s]/g, '')
  const has = (...parts: (string | undefined)[]) => parts.some((p) => p?.toLowerCase().includes(q))
  const maker = access === 'maker'
  const admin = access === 'admin' || access === 'auditor' || isAdmin(actor())
  const hits: Hit[] = q.length < 2 ? [] : [
    ...(admin ? users().filter((u) => has(u.name, u.id)).slice(0, 5).map((u) => ({ id: u.id, group: 'Users', title: u.name, note: `${u.id} · ${roleText(u)}`, to: `/admin/users?q=${u.id}` })) : []),
    ...(access === 'admin' ? waitingChanges().filter((c) => has(c.title, c.id)).slice(0, 4).map((c) => ({ id: c.id, group: 'Pending changes', title: c.title, note: c.sub, to: `/admin/changes/${c.id}` })) : []),
    ...items.filter((i) => access !== 'admin' && access !== 'auditor' && (maker ? i.maker === actor() : true) && i.kind !== 'payee' && (has(i.name, i.id, i.invoice, i.tax?.ref) || (/^\d{3,}/.test(digits) && String(i.amount).startsWith(digits)))).slice(0, 5)
      .map((i) => ({ id: i.id, group: 'Payments', title: i.name, note: `${i.amount ? `${inr(i.amount)} · ` : ''}${statusOf(i).text}`, to: maker ? linkFor(i) : i.status === 'waiting' || i.kind !== 'payment' ? `/approvals/${i.id}` : `/payments/${i.id}` })),
    ...(maker ? payees.filter((p) => has(p.name, p.last4, p.ifsc)).slice(0, 4).map((p) => ({ id: p.id, group: 'Beneficiaries', title: p.name, note: payeeBank(p), to: `/beneficiaries/${p.id}` })) : []),
    ...(maker ? files.filter((f) => has(f.name, f.id)).slice(0, 3).map((f) => ({ id: f.id, group: 'Files', title: f.name, note: f.id, to: f.stage === 'draft' ? `/files/${f.id}/fix` : `/files/${f.id}` })) : []),
  ]
  const show = open && q.length >= 2
  const pick = (h?: Hit) => { if (!h) return; setOpen(false); setText(''); input.current?.blur(); go(h.to) }
  const keys = (e: Key) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setOpen(true); if (hits.length) setAt((at + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length) }
    else if (e.key === 'Enter') pick(hits[at])
    else if (e.key === 'Escape') { if (show) setOpen(false); else setText('') }
  }
  return (
    <div className="find" ref={wrap}>
      <div className="field__box">
        <MagnifyingGlassIcon size={16} />
        <input ref={input} className="field__input" type="text" role="combobox" aria-label="Search" aria-expanded={show} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={show && hits[at] ? `${id}-${at}` : undefined} autoComplete="off"
          placeholder={access === 'admin' || access === 'auditor' ? 'Search users, groups and rules' : maker ? 'Search payments, beneficiaries, files' : 'Search payments, files, challans'} value={text} onFocus={() => setOpen(true)} onChange={(e) => { setText(e.target.value); setOpen(true); setAt(0) }} onKeyDown={keys} />
        <kbd aria-hidden="true">{mac ? '⌘K' : 'Ctrl K'}</kbd>
        {text && <button type="button" className="field__eye" aria-label="Clear search" onClick={() => { setText(''); input.current?.focus() }}><XIcon size={16} /></button>}
      </div>
      <div id={`${id}-l`} role="listbox" aria-label="Search results" className="find__list" hidden={!show}>
        {hits.map((h, i) => <div key={h.group + h.id} role="presentation">{hits[i - 1]?.group !== h.group && <p role="presentation">{h.group}</p>}<button type="button" role="option" id={`${id}-${i}`} tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onClick={() => pick(h)}><strong>{h.title}</strong><small>{h.note}</small></button></div>)}
        {show && !hits.length && <p role="presentation">Nothing found for “{text.trim()}”. Try a name, reference or amount.</p>}
      </div>
      <p className="sr-only" role="status">{show ? `${hits.length} results` : ''}</p>
    </div>
  )
}
