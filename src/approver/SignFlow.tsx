import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { CheckCircleIcon, UsbIcon } from '@phosphor-icons/react'
import { Button, InlineAlert, OtpInput } from '../components/ui'
import { Modal, Rows } from '../components/parts'
import { DEMO_CODES, demoMode } from '../auth/mockBank'
import { formatTime } from '../auth/format'
import { shortDay, TODAY } from '../work/dates'
import { inr, plural } from '../work/money'
import { METHODS, PEOPLE } from '../work/matrix'
import { approve, debit, itemRule, needsDsc, useMe, useWork } from '../work/store'
import type { ApproveOutcome } from '../work/store'
import type { Item } from '../work/types'

const CODE_LIFE = 30_000
const total = (list: Item[]) => list.reduce((n, i) => n + i.amount, 0)
const kinds = (list: Item[]) => ([['payment', 'payment'], ['salary', 'salary file'], ['tax', 'tax payment'], ['payee', 'payee'], ['sweep', 'sweep'], ['admin', 'admin change']] as const).map(([k, name]) => [list.filter((i) => i.kind === k).length, name] as const).filter(([n]) => n).map(([n, name]) => plural(n, name)).join(' · ')
const finishes = (i: Item) => { const r = itemRule(i); return i.step === r.steps.length - 1 && i.approvals.filter((a) => a.step === i.step).length + 1 >= r.steps[i.step].need }

/** Items above the DSC limit are signed first with the certificate, the rest with one soft-token code. */
export function SignFlow({ items, onClose, onDone }: { items: Item[]; onClose: () => void; onDone: (o: ApproveOutcome) => void }) {
  const [dsc] = useState(() => items.filter(needsDsc)), [soft] = useState(() => items.filter((i) => !needsDsc(i)))
  const [stage, setStage] = useState<'dsc' | 'token'>(dsc.length ? 'dsc' : 'token'), [done, setDone] = useState<ApproveOutcome>({ sent: [], next: [], notSent: [] }), [at, setAt] = useState(0)
  const add = (o: ApproveOutcome): ApproveOutcome => ({ sent: [...done.sent, ...o.sent], next: [...done.next, ...o.next], notSent: [...done.notSent, ...o.notSent] })
  if (stage === 'dsc') return <DscModal items={dsc} batch={soft.length ? 'Batch 1 of 2: ' : ''} onClose={onClose} onSigned={() => { setDone(add(approve(dsc.map((i) => i.id), 'dsc'))); setAt(Date.now()) }} onNext={() => { if (soft.length) setStage('token'); else onDone(done) }} last={!soft.length} />
  return <TokenModal items={soft} lead={dsc.length ? `Batch 1 is done: ${dsc.map((i) => i.name).join(', ')}, ${inr(total(dsc))}, signed with your DSC at ${formatTime(at)}.` : undefined} onClose={() => (dsc.length ? onDone(done) : onClose())} onOk={() => onDone(add(approve(soft.map((i) => i.id), 'token')))} />
}

function TokenModal({ items, lead, onClose, onOk }: { items: Item[]; lead?: string; onClose: () => void; onOk: () => void }) {
  const [code, setCode] = useState(''), [error, setError] = useState<'wrong' | 'expired' | 'ended' | null>(null), [wrong, setWrong] = useState(0), [busy, setBusy] = useState(false)
  const one = items.length === 1 ? items[0] : null, n = items.length, onward = items.filter((i) => !finishes(i)), banked = items.filter((i) => finishes(i) && i.amount > 0)
  // The app shows a new code every 30 seconds, so a typed code goes stale if it isn't sent.
  useEffect(() => { if (code.length < 6 || error || busy) return; const t = setTimeout(() => setError('expired'), CODE_LIFE); return () => clearTimeout(t) }, [code, error, busy])
  const submit = () => {
    if (code.length < 6 || busy || error) return
    setBusy(true)
    setTimeout(() => {
      if (demoMode.acceptAny || code === DEMO_CODES.token) { onOk(); return }
      setBusy(false); setWrong(wrong + 1); setError(wrong + 1 >= 3 ? 'ended' : 'wrong')
    }, 600)
  }
  const accounts = [...new Set(items.filter((i) => i.amount).map((i) => debit(i).text))].join(' · ')
  if (error === 'ended') return <Modal title="Approval stopped" sub="Nothing in this step was approved" onClose={onClose} footer={<Button size="md" onClick={onClose}>Close</Button>}><InlineAlert tone="danger" title="Three wrong codes">Check that you’re using the Lumen soft token app on your own phone, then approve again. If it wasn’t you, call the bank.</InlineAlert></Modal>
  const rows: [string, ReactNode][] = lead ? [['This batch', items.map((i) => i.name).join(' · ')], ['Total', inr(total(items))]]
    : one ? (one.amount ? [[one.sweep ? 'Money moves' : 'Reaches the bank', !finishes(one) ? 'After the next approval' : one.valueDate! > TODAY ? `On ${shortDay(one.valueDate!)}, the value date` : 'Right away'], ['After you', finishes(one) ? 'No more approvals needed' : itemRule(one).no === 4 ? 'Any 2 of 3 directors approve' : 'Rakesh Sharma approves']] : [['After you', 'No more approvals needed']])
      : [['Items', kinds(items)], ...(accounts ? [['From', accounts] as [string, string]] : [])]
  return (
    <Modal busy={busy} onClose={onClose} title={lead ? 'Batch 2 of 2: sign with your soft token' : one ? (one.amount ? `Approve ${inr(one.amount)}?` : `Approve ${one.name}?`) : `Approve ${n} items?`}
      sub={lead ?? (one ? (one.kind === 'salary' ? `${one.file!.rows} salaries from ${debit(one).text}.` : one.sweep ? `Into ${one.to} from ${debit(one).text}.` : one.amount ? `To ${one.to ?? one.name} from ${debit(one).text} by ${one.method}.` : one.kind === 'payee' ? 'Meena can pay them once you approve.' : one.purpose) : `${inr(total(items))} in total. ${banked.length} go to the bank${onward.length ? `; ${plural(onward.length, 'item')} ${onward.length === 1 ? 'goes' : 'go'} on to the directors` : ''}.`)}
      footer={<><Button size="md" hierarchy="secondary" disabled={busy} onClick={onClose}>Cancel</Button><Button size="md" type="submit" form="token-form" disabled={code.length < 6 || busy || !!error}>{busy ? <><span className="spinner" />Approving</> : one ? (one.kind === 'salary' ? 'Approve file' : one.kind === 'payment' || one.kind === 'tax' ? 'Approve payment' : 'Approve') : `Approve ${n}`}</Button></>}>
      <Rows compact items={rows} />
      <form id="token-form" className="stack" onSubmit={(e) => { e.preventDefault(); submit() }}>
        <OtpInput label="Enter the 6-digit code from your Lumen soft token app" value={code} error={!!error} onChange={(v) => { setCode(v); setError(null) }}
          helper={error === 'wrong' ? `That code isn’t right. You have ${3 - wrong} ${3 - wrong === 1 ? 'try' : 'tries'} left.` : error === 'expired' ? 'This code has expired. Use the new code in the app.' : 'Open the app on your phone. The code changes every 30 seconds.'} />
      </form>
    </Modal>
  )
}

type DscError = 'missing' | 'expired' | 'unregistered'
const ERRORS: Record<DscError, [string, string]> = {
  missing: ['Token not found', 'We can’t find your signing token. Plug it in and try again.'],
  expired: ['Certificate not valid', 'This certificate has expired or been revoked. Contact your Certifying Authority.'],
  unregistered: ['Certificate not registered', 'This certificate isn’t registered to your user. Ask your admin to register it.'],
}
/** Stand-in for the Lumen Signer desktop app: it "finds" the token after a moment, then signs. */
function DscModal({ items, batch, last, onClose, onSigned, onNext }: { items: Item[]; batch: string; last: boolean; onClose: () => void; onSigned: () => void; onNext: () => void }) {
  const { me } = useMe(), { open } = useWork()
  const [stage, setStage] = useState<'wait' | 'signing' | 'signed' | DscError>(() => (open?.startsWith('dsc-') ? (open.slice(4) as DscError | 'wait' | 'signing') : 'wait')), [hold] = useState(open === 'dsc-wait' || open === 'dsc-signing')
  const name = PEOPLE[me].name, one = items.length === 1 ? items[0] : null, bad = stage in ERRORS ? (stage as DscError) : null
  useEffect(() => {
    if (hold || (stage !== 'wait' && stage !== 'signing')) return
    const t = setTimeout(() => { if (stage === 'wait') setStage('signing'); else { onSigned(); setStage('signed') } }, stage === 'wait' ? 3000 : 1800)
    return () => clearTimeout(t)
    // onSigned changes on every render of the parent; the stage alone decides when to move on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, hold])
  const got = one ? one.approvals.filter((a) => a.step === 1).length : 0
  return (
    <Modal busy={stage === 'signing' && !hold} title={`${batch}${batch ? 's' : 'S'}ign with your DSC`} onClose={stage === 'signed' ? onNext : onClose}
      sub={one ? `${inr(one.amount)} to ${one.name} by ${one.method}. You’re the ${got ? 'second' : 'first'} of 2 directors needed.` : `${items.length} items, ${inr(total(items))}`}
      footer={stage === 'signed' ? <Button size="md" onClick={onNext}>{last ? 'Done' : 'Next batch'}</Button> : bad ? <><Button size="md" hierarchy="secondary" onClick={onClose}>{bad === 'missing' ? 'Cancel' : 'Close'}</Button>{bad === 'missing' && <Button size="md" onClick={() => setStage('wait')}>Try again</Button>}</> : <><Button size="md" hierarchy="secondary" disabled={stage === 'signing'} onClick={onClose}>Cancel</Button><Button size="md" disabled><span className="spinner" />{stage === 'wait' ? 'Waiting for token' : 'Signing'}</Button></>}>
      <Rows compact items={[['Certificate holder', name.toUpperCase()], ['Registered to', bad === 'unregistered' ? 'Not registered to your user' : `${name} · Sharma Textiles`], ['Type', 'Class 3 signing certificate'], ['Valid until', bad === 'expired' ? '2 Dec 2026 · expired' : '14 Aug 2027']]} />
      <div role="status">{bad ? <InlineAlert tone="danger" title={ERRORS[bad][0]}>{ERRORS[bad][1]}</InlineAlert>
        : <div className="signer">{stage === 'signed' ? <CheckCircleIcon size={24} weight="fill" className="is-good" /> : stage === 'signing' ? <span className="spinner" /> : <UsbIcon size={24} />}<div><strong>{stage === 'wait' ? 'Plug in your DSC token' : stage === 'signing' ? 'Signing with your certificate' : 'Signed'}</strong><p>{stage === 'wait' ? 'Then type the token PIN in the Lumen Signer window. The portal never sees your PIN.' : stage === 'signing' ? 'Keep the token plugged in.' : got || !one ? 'Your signature is recorded.' : 'Your signature is recorded. One more director is needed.'}</p></div></div>}</div>
    </Modal>
  )
}

/** One plain sentence on what just happened. */
export function outcomeText(o: ApproveOutcome): string {
  const all = [...o.sent, ...o.next], i = all[0]
  if (all.length > 1) return `${all.length} approved.${o.next.length ? ` ${plural(o.next.length, 'item')} went on to the next approver.` : ''}`
  if (!i) return ''
  if (i.kind === 'payee') return 'Approved. Meena can pay them up to ₹50,000.00 at a time for 24 hours.'
  if (i.sweep) return `Approved. ${inr(i.amount)} is in ${i.to} now, and Priya has been told.`
  if (i.kind === 'admin') return 'Approved. The change is live, and Kiran has been told.'
  if (o.next.length) return i.step === 1 && i.approvals.some((a) => a.step === 1) ? 'Signed. One more director needs to approve.' : itemRule(i).no === 4 ? 'Approved. Rakesh Sharma, Sunita Rao and Vikram Shah have been asked; any 2 can approve.' : 'Approved. Rakesh Sharma has been asked next.'
  return i.valueDate! > TODAY ? `Approved. It goes out on ${shortDay(i.valueDate!)}.` : `Approved. Sent to the bank for ${i.method}. The UTR will appear when it’s processed.`
}
export const reaches = (i: Item) => METHODS[i.method].reaches
