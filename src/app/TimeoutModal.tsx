import { useEffect, useRef } from 'react'
import { InfoIcon, XIcon } from '@phosphor-icons/react'
import { Button } from '../components/ui'
import { formatCountdown } from '../auth/format'

/** Native modal dialog: the browser keeps focus inside and makes the page behind it inert. */
export function TimeoutModal({ msLeft, draft, onStay, onSignOut }: { msLeft: number; draft?: string; onStay: () => void; onSignOut: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const stay = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const el = dialog.current
    if (el && !el.open) { el.showModal(); stay.current?.focus() }
    return () => el?.close()
  }, [])
  const s = Math.ceil(msLeft / 1000)
  const announce = s <= 10 ? '10 seconds left' : s <= 30 ? '30 seconds left' : s <= 60 ? '1 minute left' : ''
  return (
    <dialog ref={dialog} className="modal" aria-labelledby="timeout-title" aria-describedby="timeout-text" onCancel={(e) => { e.preventDefault(); onStay() }}>
      <div className="modal__header">
        <div><h1 id="timeout-title">You’ll be signed out in {formatCountdown(msLeft)} for your security</h1><p id="timeout-text">We sign you out after 10 minutes without activity.</p></div>
        <button type="button" className="icon-btn" aria-label="Close and stay signed in" onClick={onStay}><XIcon size={20} /></button>
      </div>
      {draft && <div className="modal__body"><p className="modal__note"><InfoIcon size={20} />{draft[0].toUpperCase() + draft.slice(1)} is saved as a draft for 24 hours.</p></div>}
      <p className="sr-only" role="status">{announce}</p>
      <div className="modal__footer">
        <Button size="md" hierarchy="secondary" onClick={onSignOut}>Sign out now</Button>
        <Button size="md" ref={stay} onClick={onStay}>Stay signed in</Button>
      </div>
    </dialog>
  )
}
