import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { CheckCircleIcon, EnvelopeIcon } from '@phosphor-icons/react'
import { AuthLayout, Heading } from './AuthLayout'
import { CodeForm } from './CodeForm'
import { idProps } from './SignIn'
import { Button, InlineAlert, Input, OtpInput, PasswordInput, RuleList, StatusIcon, Tabs } from '../components/ui'
import type { RuleState } from '../components/ui'
import { bank, flowKey, flowUser, resetFlow, setFlow, useStore } from '../auth/store'
import { checkPassword, normaliseId } from '../auth/rules'
import { formatCountdown, formatTime } from '../auth/format'

const Restart = () => <InlineAlert tone="danger" title="Start again">Too many wrong codes. Start again to get a new one.</InlineAlert>
/* Unknown details get the same screens with neutral text, so nobody can test which users exist. */
const mobileText = (last4?: string) => last4 ? `your mobile ending •••••• ${last4}` : 'your registered mobile'

export function ResetStart() {
  const { flow } = useStore()
  const go = useNavigate()
  const [corporateId, setCorporateId] = useState(flow.corporateId)
  const [userId, setUserId] = useState(flow.userId)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFlow({ stage: 'reset', step: 1, notice: null, corporateId: normaliseId(corporateId), userId: normaliseId(userId) })
    bank.sendCode(flowKey('reset/')); go('/reset/mobile')
  }
  return (
    <AuthLayout back={{ label: 'Back to sign-in', onClick: () => { setFlow({ stage: 'none', notice: null }); go('/sign-in') } }}>
      <Heading focus title="Reset your password">Enter the Corporate ID and User ID you sign in with.</Heading>
      {flow.notice === 'too-many-codes' && <Restart />}
      <form onSubmit={submit}>
        <div className="stack-16">
          <Input {...idProps} name="corporate-id" label="Corporate ID" placeholder="e.g. SHARMATEX" autoComplete="organization" value={corporateId} onChange={(e) => setCorporateId(e.target.value)} />
          <Input {...idProps} name="username" label="User ID" placeholder="e.g. MEENA.P" autoComplete="username" value={userId} onChange={(e) => setUserId(e.target.value)} />
        </div>
        <Button block type="submit" disabled={!corporateId.trim() || !userId.trim()}>Continue</Button>
      </form>
    </AuthLayout>
  )
}

const useReset = (step: number) => { const { flow } = useStore(); return flow.stage === 'reset' && flow.step >= step ? flow : null }
function useRestart(path: string) { const go = useNavigate(); return () => { setFlow({ stage: 'none', notice: 'too-many-codes' }); go(path) } }

export function ResetMobile() {
  const flow = useReset(1)
  const go = useNavigate()
  const restart = useRestart('/reset')
  if (!flow) return <Navigate to="/reset" replace />
  const user = flowUser()
  return (
    <AuthLayout back={{ label: 'Back', onClick: () => go('/reset') }}>
      <Heading title="Enter the code we sent">We sent a 6-digit code by SMS to {mobileText(user?.mobile.slice(-4))}.</Heading>
      <CodeForm challengeKey={flowKey('reset/')} known={!!user} channel="sms" submitLabel="Verify" showResendLink onEnded={restart}
        onOk={() => { bank.sendCode(flowKey('reset2/')); setFlow({ step: 2 }); go('/reset/second-way') }} />
    </AuthLayout>
  )
}

export function ResetSecondWay() {
  const flow = useReset(2)
  const go = useNavigate()
  const restart = useRestart('/reset')
  const [way, setWay] = useState<'email' | 'token'>('email')
  const [code, setCode] = useState('')
  const [tries, setTries] = useState<number | null>(null)
  const user = flowUser()
  if (!flow || !user) return <Navigate to="/reset" replace />
  const next = () => { setFlow({ step: 3 }); go('/reset/password') }
  const submitToken = (e: FormEvent) => {
    e.preventDefault()
    const r = bank.verify(flowKey('reset2/'), code, 'token')
    if (r.kind === 'ok') next(); else if (r.kind === 'wrong') setTries(r.triesLeft); else restart()
  }
  return (
    <AuthLayout back={{ label: 'Back', onClick: () => { bank.sendCode(flowKey('reset/')); setFlow({ step: 1 }); go('/reset/mobile') } }}>
      <Heading title="Verify a second way">Choose how to confirm it’s you. We ask twice because a reset signs you out everywhere else.</Heading>
      <Tabs label="How to confirm" panelId="second-way" value={way} onChange={(v) => { setWay(v); setCode(''); setTries(null) }} tabs={[['email', 'Email code'], ['token', 'Soft token']]} />
      <div id="second-way" role="tabpanel" className="auth__form">
        {way === 'email' ? (
          <CodeForm challengeKey={flowKey('reset2/')} known channel="email" label={`Code sent to ${user.maskedEmail}`} submitLabel="Verify" onOk={next} onEnded={restart}
            helper={({ resendIn }) => resendIn > 0 ? `Didn’t get it? Check spam, or resend in ${formatCountdown(resendIn)}` : 'Didn’t get it? Check spam, or resend the code.'} showResendLink={!flow.demo} />
        ) : (
          <form onSubmit={submitToken}>
            <OtpInput label="Soft token code" value={code} error={tries !== null} onChange={(v) => { setTries(null); setCode(v) }} helper={tries !== null ? `That code isn’t right. You have ${tries} ${tries === 1 ? 'try' : 'tries'} left.` : 'Open the soft token app and enter the code it shows'} />
            <Button block type="submit" disabled={code.length !== 6}>Verify</Button>
          </form>
        )}
      </div>
    </AuthLayout>
  )
}

export function ResetPassword() {
  const flow = useReset(3)
  const go = useNavigate()
  const [password, setPassword] = useState(flow?.demo?.password ?? '')
  const [confirm, setConfirm] = useState(flow?.demo?.confirm ?? '')
  const [left, setLeft] = useState(false)
  const user = flowUser()
  if (!flow || !user) return <Navigate to="/reset" replace />
  const c = checkPassword(password, flow.corporateId, flow.userId)
  const basics = Object.values(c).every(Boolean)
  const old = basics && bank.isOldPassword(user, password)
  const ready = basics && !old && confirm === password
  const s = (ok: boolean): RuleState => (ok ? 'pass' : 'todo')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    setFlow({ step: 4, unlockedFrom: bank.setPassword(user, password) }); go('/reset/done')
  }
  return (
    <AuthLayout back={{ label: 'Back', onClick: () => { bank.sendCode(flowKey('reset2/')); setFlow({ step: 2 }); go('/reset/second-way') } }}>
      <Heading title="Set a new password">Choose a password you haven’t used before.</Heading>
      <form onSubmit={submit}>
        <input className="sr-only" type="text" autoComplete="username" value={flow.userId} readOnly tabIndex={-1} aria-hidden="true" />
        <PasswordInput autoFocus={!flow.demo} id="new-password" name="new-password" label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={old ? 'Use a password you haven’t used for your last 5 changes.' : undefined} />
        <RuleList rules={[['8 to 20 characters with upper and lower case', s(c.length && c.cases)], ['At least one number and one special character', s(c.number && c.special)], ['Does not contain your User ID or Corporate ID', s(c.noIds)], ['Not one of your last 5 passwords', old ? 'fail' : s(basics)]]} />
        <div onBlur={() => setLeft(true)}>
          <PasswordInput id="confirm-password" name="confirm-password" label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={left && confirm && confirm !== password ? 'Passwords don’t match.' : undefined} />
        </div>
        <Button block type="submit" disabled={!ready}>Save new password</Button>
      </form>
    </AuthLayout>
  )
}

export function ResetDone() {
  const flow = useReset(4)
  const go = useNavigate()
  if (!flow) return <Navigate to="/reset" replace />
  return (
    <AuthLayout>
      <StatusIcon tone="success"><CheckCircleIcon size={24} /></StatusIcon>
      <Heading focus title="Password changed">We signed you out on every other device and sent an alert to your mobile and email.</Heading>
      {flow.unlockedFrom && <InlineAlert tone="info" title="Your access is unlocked">The lock from {formatTime(flow.unlockedFrom)} is cleared because you reset your password.</InlineAlert>}
      <Button block onClick={() => { resetFlow({ corporateId: flow.corporateId, userId: flow.userId }); go('/sign-in') }}>Sign in now</Button>
    </AuthLayout>
  )
}

export function FindUserId() {
  const { flow } = useStore()
  const go = useNavigate()
  const [corporateId, setCorporateId] = useState(flow.corporateId)
  const [mobile, setMobile] = useState(flow.mobile)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    setFlow({ stage: 'user-id', step: 1, notice: null, corporateId: normaliseId(corporateId), mobile })
    bank.sendCode('user-id/' + mobile.replace(/\D/g, '')); go('/user-id/code')
  }
  return (
    <AuthLayout back={{ label: 'Back to sign-in', onClick: () => { setFlow({ stage: 'none', notice: null }); go('/sign-in') } }}>
      <Heading focus title="Forgot your User ID?">We’ll email it to the address your company admin registered for you.</Heading>
      {flow.notice === 'too-many-codes' && <Restart />}
      <form onSubmit={submit}>
        <div className="stack-16">
          <Input {...idProps} name="corporate-id" label="Corporate ID" placeholder="e.g. SHARMATEX" autoComplete="organization" value={corporateId} onChange={(e) => setCorporateId(e.target.value)} />
          <Input required type="tel" name="mobile" label="Registered mobile number" autoComplete="tel-national" hint="The number your admin added for you, without +91" value={mobile} onChange={(e) => setMobile(e.target.value)} />
        </div>
        <Button block type="submit" disabled={!corporateId.trim() || mobile.replace(/\D/g, '').length !== 10}>Send OTP</Button>
      </form>
    </AuthLayout>
  )
}

export function UserIdCode() {
  const { flow } = useStore()
  const go = useNavigate()
  const restart = useRestart('/user-id')
  if (flow.stage !== 'user-id') return <Navigate to="/user-id" replace />
  const digits = flow.mobile.replace(/\D/g, '')
  return (
    <AuthLayout back={{ label: 'Back', onClick: () => go('/user-id') }}>
      <Heading title="Enter the code we sent">We sent a 6-digit code by SMS to {mobileText(digits.slice(-4))}.</Heading>
      <CodeForm challengeKey={'user-id/' + digits} known={!!bank.findByMobile(flow.corporateId, digits)} channel="sms" submitLabel="Email my User ID" onEnded={restart} onOk={() => { setFlow({ step: 2 }); go('/user-id/sent') }} />
    </AuthLayout>
  )
}

export function UserIdSent() {
  const { flow } = useStore()
  const go = useNavigate()
  const user = bank.findByMobile(flow.corporateId, flow.mobile)
  if (flow.stage !== 'user-id' || flow.step < 2 || !user) return <Navigate to="/user-id" replace />
  return (
    <AuthLayout>
      <StatusIcon tone="success"><EnvelopeIcon size={24} /></StatusIcon>
      <Heading focus title="Check your email">We’ve sent your User ID to {user.maskedEmail}. For your security, we never show it on screen.</Heading>
      <InlineAlert tone="info" title="Didn’t get it in 10 minutes?">Check your spam folder, or ask Kiran, your company admin, to confirm your registered email.</InlineAlert>
      <Button block onClick={() => { resetFlow({ corporateId: flow.corporateId }); go('/sign-in') }}>Back to sign-in</Button>
    </AuthLayout>
  )
}
