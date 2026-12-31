import { Navigate, useNavigate } from 'react-router'
import { DesktopIcon, SignOutIcon } from '@phosphor-icons/react'
import { AuthLayout, Heading } from './AuthLayout'
import { Button, DetailList, InlineAlert, StatusIcon } from '../components/ui'
import { flowUser, setFlow, useStore } from '../auth/store'
import { RULES } from '../auth/rules'
import { formatStamp, formatTimeDate } from '../auth/format'

export function SignedOut() {
  const { flow } = useStore()
  const go = useNavigate()
  if (flow.stage !== 'ended') return <Navigate to="/sign-in" replace />
  const draft = flowUser()?.draft
  return (
    <AuthLayout>
      <StatusIcon tone="neutral"><SignOutIcon size={24} /></StatusIcon>
      <Heading focus title="You’ve been signed out">For your security, we signed you out after 10 minutes without activity.</Heading>
      {draft && <InlineAlert tone="success" title="Your draft is safe">Payment to {draft} for ₹3,20,000.00 is saved until {formatTimeDate((flow.endedAt ?? Date.now()) + RULES.draftLifeMs)}. Find it in Payments, Drafts.</InlineAlert>}
      <Button block onClick={() => { setFlow({ stage: 'none' }); go('/sign-in') }}>Sign in again</Button>
    </AuthLayout>
  )
}

export function SignedInElsewhere() {
  const { flow } = useStore()
  const go = useNavigate()
  if (flow.stage !== 'ended') return <Navigate to="/sign-in" replace />
  return (
    <AuthLayout>
      <StatusIcon tone="warning"><DesktopIcon size={24} /></StatusIcon>
      <Heading focus title="You signed in on another device">Only one web session is allowed per user, so this one ended.</Heading>
      <DetailList items={[['Device', 'Chrome on Windows'], ['Place', 'Surat, Gujarat (approximate)'], ['Time', formatStamp(flow.endedAt ?? Date.now())]]} />
      <Button block onClick={() => { setFlow({ stage: 'none' }); go('/sign-in') }}>Sign in again</Button>
      <div className="row row--tight"><span className="body-sm">Wasn’t you?</span><Button hierarchy="link" onClick={() => { setFlow({ stage: 'none' }); go('/reset') }}>Reset your password</Button></div>
    </AuthLayout>
  )
}
