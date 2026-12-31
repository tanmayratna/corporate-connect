import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { LaptopIcon, LockIcon, UserIcon, WarningCircleIcon } from '@phosphor-icons/react'
import { AuthLayout, Heading } from './AuthLayout'
import { CodeForm } from './CodeForm'
import { Button, Checkbox, DetailList, InlineAlert, Input, OtpInput, PasswordInput, StatusIcon } from '../components/ui'
import { bank, flowKey, flowUser, remember, remembered, resetFlow, setFlow, startSession, useBank, useStore } from '../auth/store'
import { formatStamp, formatTime } from '../auth/format'
import { normaliseId } from '../auth/rules'

export const idProps = { autoCapitalize: 'characters', autoCorrect: 'off', spellCheck: false, required: true } as const

export function SignIn() {
  const { flow } = useStore()
  const go = useNavigate()
  const [corporateId, setCorporateId] = useState(flow.corporateId)
  const [userId, setUserId] = useState(flow.userId)
  const [password, setPassword] = useState(flow.demo?.password ?? '')
  const [keep, setKeep] = useState(remembered() !== '' || flow.demo?.password !== undefined)
  const [attempt, setAttempt] = useState(0)
  const { notice } = flow

  const submit = (e: FormEvent) => {
    e.preventDefault()
    const ids = { corporateId: normaliseId(corporateId), userId: normaliseId(userId) }
    remember(keep ? ids.corporateId : null)
    setAttempt(attempt + 1)
    setPassword('')
    const result = bank.signIn(ids.corporateId, ids.userId, password)
    if (result === 'mismatch' || result === 'last-try') { setFlow({ ...ids, notice: result }); document.getElementById('current-password')?.focus(); return }
    const next = { otp: ['code', '/sign-in/code'], locked: ['locked', '/locked'], disabled: ['disabled', '/access-off'], 'temp-expired': ['temp-expired', '/password-expired'], 'first-sign-in': ['first-sign-in', '/first-sign-in/password'] } as const
    const [stage, path] = next[result]
    setFlow({ ...ids, notice: null, stage, step: 1 })
    go(path)
  }
  const toReset = () => { resetFlow({ corporateId: normaliseId(corporateId), userId: normaliseId(userId) }); go('/reset') }
  return (
    <AuthLayout>
      <Heading title="Sign in to Corporate Connect">Use the Corporate ID and User ID your company admin sent you.</Heading>
      {notice === 'mismatch' && <InlineAlert key={attempt} tone="danger" title="Those details don’t match">The details you entered don’t match our records. Check them and try again.</InlineAlert>}
      {notice === 'last-try' && <InlineAlert key={attempt} tone="warning" title="1 try left before your access is locked" action={<Button hierarchy="link" onClick={toReset}>Reset password</Button>}>If the next password is wrong, your access is locked for 24 hours. Not sure of it? Reset it now instead.</InlineAlert>}
      {notice === 'too-many-codes' && <InlineAlert tone="danger" title="Sign in again">Too many wrong codes. Sign in again to get a new one.</InlineAlert>}
      <form onSubmit={submit}>
        <div className="stack-16">
          <Input {...idProps} id="corporate-id" name="corporate-id" label="Corporate ID" placeholder="e.g. SHARMATEX" autoComplete="organization" value={corporateId} onChange={(e) => setCorporateId(e.target.value)} />
          <Input {...idProps} id="user-id" name="username" label="User ID" placeholder="e.g. MEENA.P" autoComplete="username" value={userId} onChange={(e) => setUserId(e.target.value)} />
          <PasswordInput required id="current-password" name="password" label="Password" placeholder="Enter your password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} hideSignal={attempt} autoFocus={notice !== null} hint={notice === 'mismatch' ? 'We cleared the password for your security.' : undefined} />
        </div>
        {notice !== 'too-many-codes' && (
          <div className="row-between">
            <Checkbox checked={keep} onChange={setKeep}>Remember Corporate ID</Checkbox>
            <Button hierarchy="link" onClick={toReset}>Forgot password?</Button>
          </div>
        )}
        <Button block type="submit" disabled={!corporateId.trim() || !userId.trim() || !password}>Sign in</Button>
      </form>
      {!notice && (
        <div className="row row--tight"><span className="body-sm">Forgot your User ID?</span><Button hierarchy="link" onClick={() => { resetFlow({ corporateId: normaliseId(corporateId) }); go('/user-id') }}>Get it by email</Button></div>
      )}
    </AuthLayout>
  )
}

function Who() {
  const { flow } = useStore()
  return <div className="chip"><UserIcon size={16} />{flow.userId} · {flow.corporateId}</div>
}

export function SignInCode() {
  const { flow } = useStore()
  const go = useNavigate()
  const user = flowUser()
  if (flow.stage !== 'code' || !user) return <Navigate to="/sign-in" replace />
  const last4 = user.mobile.slice(-4)
  return (
    <AuthLayout back={{ label: 'Back to sign-in', onClick: () => { setFlow({ stage: 'none' }); go('/sign-in') } }}>
      <Who />
      <CodeForm
        challengeKey={flowKey()} known channel="sms" submitLabel="Verify and sign in" allowToken showResendLink showResendCountdown
        heading={({ paused, sentAt, token }) => token
          ? <Heading title="Enter your soft token code">Open the soft token app on your phone and enter the 6-digit code.</Heading>
          : <Heading title="Enter the code we sent">{paused ? <>Your last code was sent at {formatTime(sentAt)} to your mobile ending •••••• {last4}.</> : <>We sent a 6-digit code by SMS to your mobile ending •••••• {last4}. It works for 3 minutes.</>}</Heading>}
        onOk={() => {
          if (user.approver && !user.trustedBrowser) { bank.sendCode(flowKey('device/')); setFlow({ stage: 'new-device' }); go('/sign-in/new-device') }
          else { startSession(user); go('/home') }
        }}
        onEnded={() => { setFlow({ stage: 'none', notice: 'too-many-codes' }); go('/sign-in') }}
      />
    </AuthLayout>
  )
}

export function NewDevice() {
  const { flow } = useStore()
  const go = useNavigate()
  const [code, setCode] = useState(flow.demo?.code ?? '')
  const [triesLeft, setTriesLeft] = useState<number | null>(null)
  const [trust, setTrust] = useState(flow.demo !== undefined)
  const brand = useBank()
  const [seenAt] = useState(Date.now)
  const user = flowUser()
  if (flow.stage !== 'new-device' || !user) return <Navigate to="/sign-in" replace />
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const r = bank.verify(flowKey('device/'), code, 'token')
    if (r.kind === 'ok') { user.trustedBrowser = trust; startSession(user, 'New device, confirmed'); go('/home') }
    else if (r.kind === 'wrong') setTriesLeft(r.triesLeft)
    else { setFlow({ stage: 'none', notice: 'too-many-codes' }); go('/sign-in') }
  }
  return (
    <AuthLayout back={{ label: 'Back to sign-in', onClick: () => { setFlow({ stage: 'none' }); go('/sign-in') } }}>
      <Who />
      <Heading title="New device. Confirm with your soft token">You approve payments, so we check your soft token when you sign in from a browser we haven’t seen before.</Heading>
      <div className="device"><span className="icon-well"><LaptopIcon size={20} /></span><div><strong>Chrome on Windows</strong><p className="body-sm">Surat, Gujarat (approximate) · {formatStamp(seenAt)}</p></div></div>
      <form onSubmit={submit}>
        <OtpInput label="Soft token code" value={code} error={triesLeft !== null} onChange={(v) => { setTriesLeft(null); setCode(v) }} helper={triesLeft !== null ? `That code isn’t right. You have ${triesLeft} ${triesLeft === 1 ? 'try' : 'tries'} left.` : `Open the ${brand.name} Soft Token app and enter the code it shows`} />
        <Checkbox checked={trust} onChange={setTrust}>Trust this browser for 90 days</Checkbox>
        <Button block type="submit" disabled={code.length !== 6}>Confirm and sign in</Button>
      </form>
      <InlineAlert tone="info" title="We’ve told you by SMS and email">New sign-in to {brand.name.replace(' Bank', '')} Corporate Connect from Chrome on Windows, Surat, {formatTime(seenAt)}. If this wasn’t you, call {brand.helpdesk}.</InlineAlert>
    </AuthLayout>
  )
}

function useBackToSignIn() {
  const go = useNavigate()
  return () => { setFlow({ stage: 'none', notice: null }); go('/sign-in') }
}

export function Locked() {
  const { flow } = useStore()
  const go = useNavigate()
  const back = useBackToSignIn()
  const lock = bank.locks.get(flowKey())
  if (flow.stage !== 'locked' || !lock) return <Navigate to="/sign-in" replace />
  return (
    <AuthLayout>
      <StatusIcon tone="danger"><LockIcon size={24} /></StatusIcon>
      <Heading focus title="Your access is locked">Your access is locked after too many wrong passwords. Reset your password or ask your admin to unlock it.</Heading>
      <DetailList items={[['User', `${flow.userId} · ${flowUser()?.company ?? flow.corporateId}`], ['Locked at', formatStamp(lock.at)], ['Unlocks by itself', formatStamp(lock.until)], ['Who we told', 'You and your company admins']]} />
      <Button block onClick={() => { setFlow({ stage: 'none' }); go('/reset') }}>Reset my password</Button>
      <Button block hierarchy="secondary" onClick={back}>Back to sign-in</Button>
      <p className="body-sm">Your admin can unlock you sooner. A second admin has to approve the unlock.</p>
    </AuthLayout>
  )
}

export function AccessOff() {
  const { flow } = useStore()
  const back = useBackToSignIn()
  if (flow.stage !== 'disabled') return <Navigate to="/sign-in" replace />
  return (
    <AuthLayout>
      <StatusIcon tone="warning"><WarningCircleIcon size={24} /></StatusIcon>
      <Heading focus title="Your access is turned off">Your access has been turned off by your company’s admin. Contact your admin to turn it back on.</Heading>
      <InlineAlert tone="info" title="Who to contact">Your company admin at Sharma Textiles manages users. The bank can’t turn your access back on for you.</InlineAlert>
      <Button block hierarchy="secondary" onClick={back}>Back to sign-in</Button>
    </AuthLayout>
  )
}
