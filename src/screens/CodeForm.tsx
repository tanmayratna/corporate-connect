import { useEffect, useRef, useState } from 'react'
import type { FormEvent, ReactNode } from 'react'
import { ArrowClockwiseIcon, KeyIcon } from '@phosphor-icons/react'
import { Button, InlineAlert, OtpInput } from '../components/ui'
import { bank, useNow, useStore } from '../auth/store'
import type { Channel } from '../auth/mockBank'
import { RULES } from '../auth/rules'
import { formatCountdown, formatTime } from '../auth/format'

type Props = {
  challengeKey: string; known: boolean; channel: Exclude<Channel, 'token'>; submitLabel: string
  onOk: () => void; onEnded: () => void
  label?: string; allowToken?: boolean; showResendCountdown?: boolean; showResendLink?: boolean
  helper?: (times: { resendIn: number }) => ReactNode
  heading?: (state: { paused: boolean; sentAt: number; token: boolean }) => ReactNode
}

/** Every "enter the 6-digit code" step: counting down, wrong, expired and paused. */
export function CodeForm({ challengeKey, known, channel, submitLabel, onOk, onEnded, label = 'One-time code', allowToken, showResendCountdown, showResendLink, helper, heading }: Props) {
  const { flow } = useStore()
  const now = useNow()
  const [code, setCode] = useState(flow.demo?.code ?? '')
  const [triesLeft, setTriesLeft] = useState<number | null>(null)
  const [token, setToken] = useState(false)
  const [stopped, setStopped] = useState(false)
  const challenge = bank.challenge(challengeKey)
  const resend = bank.resendStatus(challengeKey)
  const expired = !token && (stopped || !challenge || now >= challenge.expiresAt)
  const paused = !token && resend.pausedUntil !== null

  const submit = (e?: FormEvent, real = known) => {
    e?.preventDefault()
    if (code.length !== 6) return
    const result = bank.verify(challengeKey, code, token ? 'token' : channel, real)
    if (result.kind === 'ok') onOk()
    else if (result.kind === 'ended') onEnded()
    else if (result.kind === 'expired') { setCode(''); setTriesLeft(null); setStopped(true) }
    else setTriesLeft(result.triesLeft)
  }
  const autoSubmitted = useRef(false)
  useEffect(() => { if (flow.demo?.submit && !autoSubmitted.current) { autoSubmitted.current = true; submit(undefined, false) } })

  const askAgain = () => { if (bank.resend(challengeKey)) { setCode(''); setTriesLeft(null); setStopped(false) } }
  const left = resend.left
  const resendIn = Math.max(0, resend.opensAt - now)
  const wrong = triesLeft !== null
  const text = wrong ? `That code isn’t right. You have ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.`
    : token ? 'Open the soft token app and enter the code it shows'
    : paused ? `You can ask for a new code at ${formatTime(resend.pausedUntil!)}`
    : expired ? `You can ask for ${left} more ${left === 1 ? 'code' : 'codes'} in the next ${RULES.resendWindowMs / 60_000} minutes`
    : helper ? helper({ resendIn })
    : `Code expires in ${formatCountdown(challenge!.expiresAt - now)}${showResendCountdown && resendIn > 0 ? ` · Resend in ${formatCountdown(resendIn)}` : ''}`
  const switchTo = (useToken: boolean) => { setToken(useToken); setCode(''); setTriesLeft(null) }
  const tokenLink = allowToken && (
    <Button hierarchy="link" onClick={() => switchTo(!token)}><KeyIcon size={16} />{token ? 'Use SMS code instead' : 'Use soft token instead'}</Button>
  )
  return (
    <>
      {heading?.({ paused, sentAt: challenge?.sentAt ?? now, token })}
      {paused && <InlineAlert tone="danger" title="Resend paused">You’ve asked for too many codes. Try again in 15 minutes.</InlineAlert>}
      {expired && !paused && <InlineAlert tone="warning" title="This code has expired">This code has expired. Ask for a new one.</InlineAlert>}
      <form onSubmit={(e) => submit(e)}>
        <OtpInput label={token ? 'Soft token code' : label} helper={text} value={code} error={wrong} sms={!token && channel === 'sms'} onChange={(v) => { setTriesLeft(null); setCode(v) }} />
        {expired && !paused
          ? <Button block onClick={askAgain}><ArrowClockwiseIcon size={16} />Send a new code</Button>
          : <Button block type="submit" disabled={code.length !== 6 || expired}>{submitLabel}</Button>}
      </form>
      {(tokenLink || (showResendLink && !expired && !paused)) && (
        <div className="row">
          {tokenLink}
          {showResendLink && !token && !expired && !paused && <Button hierarchy="link" onClick={askAgain} disabled={resendIn > 0}><ArrowClockwiseIcon size={16} />Resend OTP</Button>}
        </div>
      )}
    </>
  )
}
