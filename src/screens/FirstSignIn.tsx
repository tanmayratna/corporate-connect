import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { CheckCircleIcon, ClockCountdownIcon, DownloadSimpleIcon, KeyIcon, QrCodeIcon } from '@phosphor-icons/react'
import { AuthLayout, Heading } from './AuthLayout'
import { Button, Checkbox, DetailList, InlineAlert, NoteButton, OtpInput, PasswordInput, ProgressBar, RuleList, StatusIcon } from '../components/ui'
import { bank, flowKey, flowUser, setFlow, startSession, useBank, useStore } from '../auth/store'
import { checkPassword, passwordStrength } from '../auth/rules'
import { formatShortDate, formatTime } from '../auth/format'

const TERMS_VERSION = '3.2'
const needsToken = (role?: string) => role === 'Treasury' || role === 'Authorizer'
const useStep = (step: number) => { const { flow } = useStore(); return flow.stage === 'first-sign-in' && flow.step >= step ? flow : null }

export function FirstPassword() {
  const flow = useStep(1)
  const go = useNavigate()
  const [password, setPassword] = useState(flow?.demo?.password ?? '')
  const [confirm, setConfirm] = useState(flow?.demo?.confirm ?? '')
  const [left, setLeft] = useState(flow?.demo?.confirm !== undefined)
  const user = flowUser()
  if (!flow || !user) return <Navigate to="/sign-in" replace />
  const c = checkPassword(password, flow.corporateId, flow.userId)
  const strength = passwordStrength(c)
  const reused = c.length && bank.isOldPassword(user, password)
  const ready = Object.values(c).every(Boolean) && !reused && confirm === password
  const state = (ok: boolean) => (ok ? 'pass' : 'todo') as 'pass' | 'todo'
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!ready) return
    bank.setPassword(user, password)
    setFlow({ step: 2, passwordAt: Date.now() }); go('/first-sign-in/terms')
  }
  return (
    <AuthLayout>
      <Heading title="Set a new password">Your temporary password works only for this first sign-in. Choose one only you know.</Heading>
      <form onSubmit={submit}>
        <input className="sr-only" type="text" autoComplete="username" value={flow.userId} readOnly tabIndex={-1} aria-hidden="true" />
        <div className="stack-16">
          <PasswordInput autoFocus id="new-password" name="new-password" label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} error={reused ? 'Choose a password different from the temporary one.' : undefined} />
          <ProgressBar label="Strength" value={strength.label} percent={strength.percent} />
        </div>
        <RuleList rules={[['8 to 20 characters', state(c.length)], ['Upper and lower case letters', state(c.cases)], ['At least one number', state(c.number)], ['At least one special character, like @ or #', state(c.special)], ['Does not contain your User ID or Corporate ID', state(c.noIds)]]} />
        <div onBlur={() => setLeft(true)}>
          <PasswordInput id="confirm-password" name="confirm-password" label="Confirm new password" placeholder="Type it again" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} error={left && confirm && confirm !== password ? 'Passwords don’t match.' : undefined} />
        </div>
        <Button block type="submit" disabled={!ready}>Continue</Button>
      </form>
    </AuthLayout>
  )
}

export function Terms() {
  const flow = useStep(2)
  const go = useNavigate()
  const [accepted, setAccepted] = useState(false)
  const user = flowUser()
  if (!flow || !user) return <Navigate to="/sign-in" replace />
  const accept = () => {
    const token = needsToken(user.role)
    if (token) bank.sendCode(flowKey('token/'))
    setFlow({ step: token ? 3 : 4, termsAt: Date.now() }); go(token ? '/first-sign-in/soft-token' : '/first-sign-in/done')
  }
  return (
    <AuthLayout>
      <Heading focus title="Accept the terms">Read the terms of use for Corporate Connect, then tick the box to accept.</Heading>
      <div className="terms" tabIndex={0} role="region" aria-label="Terms of use">
        <h2>1. Who can use Corporate Connect</h2><p>Only users your company admin creates, with the roles and limits your company sets. Each user has their own User ID and must not share it.</p>
        <h2>2. Your security duties</h2><p>Keep your password, OTPs and soft token private. Tell the bank at once if you think someone else knows them.</p>
        <h2>3. Payments and approvals</h2><p>A payment goes to the bank only after the approvals your company’s rules ask for. The bank acts on approved instructions as given.</p>
        <h2>4. Digital signatures</h2><p>When you approve with a soft token or DSC, that approval is your electronic signature under the Information Technology Act, 2000.</p>
      </div>
      <Checkbox checked={accepted} onChange={setAccepted}>I have read and accept the terms of use and privacy notice</Checkbox>
      <div className="row">
        <NoteButton align="start" note="The PDF isn’t part of the demo yet."><DownloadSimpleIcon size={16} />Download terms (PDF)</NoteButton>
        <NoteButton note="This page isn’t part of the demo yet.">Privacy notice</NoteButton>
      </div>
      <Button block disabled={!accepted} onClick={accept}>Accept and continue</Button>
    </AuthLayout>
  )
}

export function SoftToken() {
  const flow = useStep(3)
  const go = useNavigate()
  const [code, setCode] = useState('')
  const [wrong, setWrong] = useState(false)
  const [showKey, setShowKey] = useState(false)
  const bankName = useBank().name
  if (!flow || !flowUser()) return <Navigate to="/sign-in" replace />
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const r = bank.verify(flowKey('token/'), code, 'token')
    if (r.kind === 'ok') { setFlow({ step: 4 }); go('/first-sign-in/done') }
    else { if (r.kind === 'ended') bank.sendCode(flowKey('token/')); setWrong(true) }
  }
  return (
    <AuthLayout>
      <Heading title="Set up your soft token">Sharma Textiles asks every approver and treasury user to sign with a soft token.</Heading>
      <div className="token">
        <div className="token__qr"><QrCodeIcon size={88} aria-label="Placeholder for the set-up QR code" role="img" /></div>
        <ol className="token__steps">
          <li>1. Install {bankName} Soft Token from the Play Store or App Store.</li>
          <li>2. In the app, tap Add token and scan this code.</li>
          <li>3. Enter the 6-digit code the app shows.</li>
          <li><Button hierarchy="link" aria-expanded={showKey} onClick={() => setShowKey(!showKey)}><KeyIcon size={16} />{showKey ? 'Hide setup key' : 'Can’t scan? Show setup key'}</Button></li>
          {showKey && <li className="token__key">DEMO LUMN TOKN 2026</li>}
        </ol>
      </div>
      <form onSubmit={submit}>
        <OtpInput label="Code from the app" value={code} error={wrong} onChange={(v) => { setWrong(false); setCode(v) }} helper={wrong ? 'That code isn’t right. Check the app and try again.' : 'The code changes every 30 seconds'} />
        <Button block type="submit" disabled={code.length !== 6}>Finish set-up</Button>
      </form>
    </AuthLayout>
  )
}

export function AllSet() {
  const flow = useStep(4)
  const go = useNavigate()
  const user = flowUser()
  if (!flow || !user) return <Navigate to="/sign-in" replace />
  const first = user.name.split(' ')[0]
  const token = needsToken(user.role)
  const items: [string, string][] = [
    ['Password', `Set at ${formatTime(flow.passwordAt ?? Date.now())} · changes every 90 days`],
    ['Terms', `Accepted at ${formatTime(flow.termsAt ?? Date.now())} · version ${TERMS_VERSION}`],
    ...(token ? [['Soft token', `Linked to ${first}’s iPhone`] as [string, string]] : []),
    ['Role', `${user.role} · Sharma Textiles`],
  ]
  return (
    <AuthLayout>
      <StatusIcon tone="success"><CheckCircleIcon size={24} /></StatusIcon>
      <Heading focus title={`You’re all set, ${first}`}>{token ? 'Your password, terms and soft token are ready.' : 'Your password and terms are ready.'} Next time, sign in with your own password and an OTP.</Heading>
      <DetailList items={items} />
      <Button block onClick={() => { user.status = 'active'; startSession(user); go('/home') }}>Go to Home</Button>
    </AuthLayout>
  )
}

export function TempExpired() {
  const { flow } = useStore()
  const go = useNavigate()
  if (flow.stage !== 'temp-expired') return <Navigate to="/sign-in" replace />
  const back = () => { setFlow({ stage: 'none' }); go('/sign-in') }
  const HOUR = 3_600_000
  const stopped = Date.now() - 15 * HOUR, approved = stopped - 72 * HOUR
  return (
    <AuthLayout back={{ label: 'Back to sign-in', onClick: back }}>
      <StatusIcon tone="warning"><ClockCountdownIcon size={24} /></StatusIcon>
      <Heading focus title="This password has expired">Your temporary password has expired. Ask your admin to send a new one.</Heading>
      <InlineAlert tone="info" title="Why this happens">Temporary passwords work for 72 hours. Your user was approved on {formatShortDate(approved)}, so this one stopped working on {formatShortDate(stopped)} at {formatTime(stopped)}.</InlineAlert>
      <Button block hierarchy="secondary" onClick={back}>Back to sign-in</Button>
    </AuthLayout>
  )
}
