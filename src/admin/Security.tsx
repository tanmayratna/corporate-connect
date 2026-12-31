import { useState } from 'react'
import type { ReactNode } from 'react'
import { Badge, InlineAlert } from '../components/ui'
import { PageHead, Select } from '../components/parts'
import { formatDate } from '../auth/format'
import { toast, useWork } from '../work/store'
import { proposeSetting, SETTING } from './actions'
import type { Settings } from './data'
import { waitingOn } from './store'
import { second, SendModal, ViewChange } from './shared'

const Switch = ({ label, on, off, onChange }: { label: string; on: boolean; off?: boolean; onChange?: () => void }) => <label className="switch"><input type="checkbox" role="switch" aria-label={label} checked={on} disabled={off} onChange={() => onChange?.()} /><span aria-hidden="true" /></label>
const ROWS = ['Submit valid rows, fix the rest later', 'Fix every row before submitting'], WINDOW = ['1 day', '7 days', '30 days'], REMIND = ['2 working hours', '4 working hours', '8 working hours']

export function Security() {
  const { admin: { settings: s }, open } = useWork(), [ask, setAsk] = useState<[keyof Settings, string | boolean] | null>(open === 'step-off' ? ['stepUp', false] : null)
  const step = waitingOn('stepUp'), pick = (k: keyof Settings) => (v: string | boolean) => { if (v !== s[k]) setAsk([k, v]) }
  const row = (title: string, text: string, control: ReactNode, badge?: ReactNode) => <li key={title}><div><strong>{title}{badge && <> {badge}</>}</strong><p>{text}</p></div>{control}</li>
  const waits = (k: keyof Settings) => { const c = waitingOn(k); return c && <Badge tone="warning">{`${c.sub.split(' → ')[1]} waiting for approval`}</Badge> }
  const off = ask?.[0] === 'stepUp' && !ask[1], show = (v: string | boolean) => (typeof v === 'string' ? v : v ? 'On' : 'Off')
  const select = (k: 'badRows' | 'window' | 'remind', label: string, options: string[]) => <Select label={label} aria-label={`${SETTING[k]}: ${label}`} disabled={!!waitingOn(k)} value={s[k]} onPick={pick(k)} options={options} />
  return (
    <>
      <PageHead small crumbs={[['Admin', '/admin/users'], ['Security settings']]} title="Security settings" meta="Company-wide rules for Sharma Textiles" />
      {step ? <InlineAlert tone="warning" title={`Password and OTP on submit: ${show(s.stepUp)} → ${show(!s.stepUp)} is waiting for a second admin`} action={<ViewChange id={step.id} />}>{`Until ${second()} approves, makers ${s.stepUp ? 'still confirm every submit with their password and OTP' : 'submit without a step-up check'}. The change expires on ${formatDate(step.expires)}.`}</InlineAlert>
        : <InlineAlert tone="info" title="Changes here need a second admin">{`Each change goes to Pending changes and takes effect once ${second()} approves it.`}</InlineAlert>}
      <section className="card card--roomy"><ul className="settings">
        {row(SETTING.stepUp, 'Every submit that starts money moving asks the maker for their transaction password and a 6-digit OTP. Approvers keep their own signing.', <Switch label={SETTING.stepUp} on={s.stepUp} off={!!step} onChange={() => pick('stepUp')(!s.stepUp)} />, waits('stepUp') ?? <Badge tone="success">Recommended</Badge>)}
        {row(SETTING.badRows, 'What makers can do when some rows of a file fail checks.', select('badRows', 'Default', ROWS), waits('badRows'))}
        {row(SETTING.window, 'Warn when the same payee, amount and reference appear again within this window.', select('window', 'Window', WINDOW), waits('window'))}
        {row(SETTING.oneTime, 'Let makers pay someone without saving them as a beneficiary first.', <Switch label={SETTING.oneTime} on={s.oneTime} off={!!waitingOn('oneTime')} onChange={() => pick('oneTime')(!s.oneTime)} />, waits('oneTime'))}
        {row(SETTING.remind, 'Remind the group when a payment has waited this long.', select('remind', 'Remind after', REMIND), waits('remind'))}
        {row('IP allow-list', 'Only allow sign-in from your office networks.', <Switch label="IP allow-list" on={false} off />, <Badge tone="neutral">Coming later</Badge>)}
        {row('Allowed sign-in hours', 'Block sign-in outside working hours.', <Switch label="Allowed sign-in hours" on={false} off />, <Badge tone="neutral">Coming later</Badge>)}
      </ul></section>
      {ask && <SendModal danger={off} title={off ? 'Turn off password and code on submit?' : `Change ${SETTING[ask[0]].toLowerCase()}?`} sub={off ? 'Makers would submit payments without a step-up check. A second admin approves this first.' : `From “${show(s[ask[0]])}” to “${show(ask[1])}”. A second admin approves this first.`} onClose={() => setAsk(null)} onSend={() => { proposeSetting(ask[0], ask[1] as never); setAsk(null); toast(`Sent to ${second()} for approval.`) }} />}
    </>
  )
}
