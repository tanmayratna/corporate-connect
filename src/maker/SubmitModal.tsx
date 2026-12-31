import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button, InlineAlert, OtpInput, PasswordInput } from '../components/ui'
import { Modal, Rows } from '../components/parts'
import { formatCountdown, formatTime } from '../auth/format'
import { bank, useNow } from '../auth/store'
import { checkSubmit, submitKey, useMe, useWork } from '../work/store'
import type { SubmitCheck } from '../work/store'

/** Maker's second check. The code is sent when this opens; wrong passwords and codes share three tries. */
export function SubmitModal({ title, sub, rows, saved, onOk, onClose }: { title: string; sub: string; rows: [string, ReactNode][]; saved: string; onOk: () => void; onClose: () => void }) {
  const { user } = useMe()
  const { submitLock } = useWork()
  const now = useNow()
  const [password, setPassword] = useState(''), [code, setCode] = useState('')
  const [wrong, setWrong] = useState<SubmitCheck | null>(null), [busy, setBusy] = useState(false)
  const key = submitKey(), locked = submitLock > now
  // A code already on its way is kept, so closing and opening this again doesn't send a second one.
  useEffect(() => { const c = bank.challenge(key); if (submitLock <= Date.now() && (!c || c.expiresAt <= Date.now())) bank.sendCode(key) }, [key, submitLock])
  if (!user) return null
  if (locked) return (
    <Modal title="Submitting is locked" sub="Too many wrong tries on this account" onClose={onClose} footer={<Button size="md" onClick={onClose}>Close</Button>}>
      <InlineAlert tone="danger" title="Locked for 30 minutes">{saved} Try again after {formatTime(submitLock)}, or ask Kiran to unlock you.</InlineAlert>
    </Modal>
  )
  const challenge = bank.challenge(key), resend = bank.resendStatus(key)
  const expired = !!challenge && now >= challenge.expiresAt
  const wait = Math.max(0, resend.opensAt - now), mobile = user.mobile.replace(/\D/g, '')
  const again = <button type="button" className="btn btn--link btn--sm" onClick={() => { if (bank.resend(key)) { setCode(''); setWrong(null) } }}>Resend code</button>
  const submit = () => {
    if (busy || code.length < 6 || !password) return
    setBusy(true); setWrong(null)
    setTimeout(() => {
      const result = checkSubmit(password, code)
      if (result.kind === 'ok') { onOk(); return }
      setBusy(false); setWrong(result)
      if (result.kind === 'password') setPassword('')
    }, 700)
  }
  return (
    <Modal title={title} sub={sub} onClose={onClose} busy={busy} footer={<><Button size="md" hierarchy="secondary" disabled={busy} onClick={onClose}>Cancel</Button><Button size="md" type="submit" form="submit-form" disabled={busy || code.length < 6 || !password}>{busy ? <><span className="spinner" />Submitting</> : 'Submit for approval'}</Button></>}>
      <Rows compact items={rows} />
      <form id="submit-form" className="stack" noValidate onSubmit={(e) => { e.preventDefault(); submit() }}>
        <PasswordInput label="Transaction password" name="transaction-password" autoComplete="off" autoFocus value={password} disabled={busy} onChange={(e) => { setPassword(e.target.value); if (wrong?.kind === 'password') setWrong(null) }}
          hint="Not your sign-in password" error={wrong?.kind === 'password' ? `That password isn’t right. ${wrong.left} ${wrong.left === 1 ? 'try' : 'tries'} left.` : undefined} />
        <OtpInput sms autoFocus={false} label={`Enter the 6-digit code sent to +91 ••••• ••${mobile.slice(-3)}`} value={code} onChange={(v) => { setCode(v); if (wrong?.kind === 'code') setWrong(null) }} error={wrong?.kind === 'code' || expired}
          helper={wrong?.kind === 'code' ? `That code isn’t right. ${wrong.left} ${wrong.left === 1 ? 'try' : 'tries'} left.`
            : resend.pausedUntil ? `You’ve asked for too many codes. Ask again at ${formatTime(resend.pausedUntil)}.`
              : expired ? <>This code has expired. {again}</> : wait > 0 ? `Code sent to ••••• ${mobile.slice(-5)}. Resend in ${formatCountdown(wait)}` : <>Code sent to ••••• {mobile.slice(-5)}. {again}</>} />
      </form>
    </Modal>
  )
}
