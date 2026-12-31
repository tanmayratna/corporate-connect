import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { Badge, Button, InlineAlert, Input } from '../components/ui'
import { ApprovalPath } from '../components/ApprovalPath'
import { canDownload, Cell, DataTable, download, LinkButton, PageHead, Select, TwoLine } from '../components/parts'
import { Missing } from '../maker/Payments'
import { bandsAt, bandText, ruleOf } from '../work/matrix'
import type { Band } from '../work/matrix'
import { inr, parseAmount, plural } from '../work/money'
import { useMe, useWork } from '../work/store'
import type { Item } from '../work/types'
import { checkBand, directorsText, plainRule, proposeRule } from './actions'
import { csv, waitingUnder } from './audit'
import { waitingChanges, waitingOn } from './store'
import { second, SendModal, Sent, ViewChange } from './shared'

const amount = (n: number) => inr(n).replace('₹', '')
const who = (b: Band) => (!b.directors ? '1 Accounts Manager' : b.directors === 1 ? '1 Accounts Manager, then Rakesh Sharma' : `1 Accounts Manager, then any ${b.directors} of 3 Directors`)
const range = (b: Band) => (b.upTo === Infinity ? `Above ${inr(Math.floor(b.from))}` : `${inr(b.from)} to ${inr(b.upTo)}`)

export function Rules() {
  const { access } = useMe(), readOnly = access === 'auditor'; useWork()
  const bands = bandsAt(), changed = bands.some((b) => b.no === 4 && b.directors !== 2)
  const save = () => download('approval-rules.csv', csv([['Rule', 'Amount band', 'Who approves', 'Order', 'Applies to'], ...bands.map((b) => [`Rule ${b.no}`, range(b), who(b), b.directors ? 'In order' : 'One step', 'All payment types and accounts'])]))
  return (
    <>
      <PageHead small crumbs={[['Admin', readOnly ? undefined : '/admin/users'], ['Approval rules']]} title="Approval rules" meta={`${bands.length + 1} rules · checked against your board resolution of 12 Apr 2026`} actions={canDownload && <Button size="md" hierarchy="secondary" onClick={save}>Export</Button>} />
      <InlineAlert tone="info" title="Every payment picks its rule when it is submitted">A rule change applies to payments created after the second admin approves it. Payments already waiting keep the rule they started with.</InlineAlert>
      <DataTable label="Approval rules" className="grid-wrap--box" columns={[{ name: 'Amount band', width: '34%' }, { name: 'Who approves', width: '32%' }, { name: 'Order' }, { name: 'Applies to' }]}><tbody>
        <tr><Cell><TwoLine title="Salary files" sub="Rule 1 · by the file’s total" /></Cell><Cell label="Who approves">Same as the band its total falls in{changed ? '' : '. Above ₹25 lakh: 1 Accounts Manager, then any 2 of 3 Directors'}</Cell><Cell label="Order">In order</Cell><Cell label="Applies to">Salary account</Cell></tr>
        {bands.map((b) => { const w = waitingOn(`rule-${b.no}`), text = <TwoLine title={range(b)} sub={`Rule ${b.no}`} />; return <tr key={b.no}><Cell>{readOnly ? text : <Link className="grid__link" to={`/admin/rules/${b.no}`}>{text}</Link>}</Cell><Cell label="Who approves"><span className="badges">{who(b)}{w && !readOnly && <Link to={`/admin/changes/${w.id}`}><Badge tone="warning">Change waiting</Badge></Link>}</span></Cell><Cell label="Order">{b.directors ? 'In order' : 'One step'}</Cell><Cell label="Applies to">All payments and accounts</Cell></tr> })}
      </tbody></DataTable>
      <p className="body-sm">Changes to these rules need a second admin to approve.</p>
    </>
  )
}

export function RulePage() {
  const { no } = useParams(), { access } = useMe(), { open } = useWork(), go = useNavigate(), all = bandsAt(), was = all.find((b) => String(b.no) === no)
  const preset = open?.startsWith('rule:') ? open.slice(5).split('|') : []  // from, count, ask
  const [from, setFrom] = useState(preset[0] || (was ? amount(was.from) : '')), [upTo, setUpTo] = useState(was && was.upTo !== Infinity ? amount(was.upTo) : ''), [count, setCount] = useState(preset[1] ? Number(preset[1]) : was?.directors ?? 0)
  const [moved, setMoved] = useState<Band[]>([]), [ask, setAsk] = useState(preset[2] === 'ask'), [sent, setSent] = useState<string>()
  if (!was || access === 'auditor') return <Missing what="rule" to="/admin/rules" />
  const lo = parseAmount(from), hi = upTo.trim() ? parseAmount(upTo) : Infinity, typed = lo >= 0 && hi > 0
  const b: Band = { ...was, from: typed ? lo : was.from, upTo: typed ? hi : was.upTo, directors: count as Band['directors'] }
  const set = all.map((x) => (x.no === b.no ? b : moved.find((m) => m.no === x.no) ?? x)), problem = !typed ? { field: 'band' as const, text: 'Enter an amount, like 25,00,000.00' } : checkBand(b, set) ?? moved.map((m) => checkBand(m, set)).find(Boolean) ?? null
  const bandMoved = b.from !== was.from || b.upTo !== was.upTo || moved.length > 0, dirty = bandMoved || b.directors !== was.directors
  const waiting = waitingOn(`rule-${b.no}`), clash = bandMoved && waitingChanges().find((c) => c.kind === 'rule' && c.fields.some(([k, x, y]) => k.includes('band') && x !== y)), held = waitingUnder(b.no).length
  const title = `Rule ${b.no} · ${bandText(was)}`
  if (sent) return <><PageHead small crumbs={[['Approval rules', '/admin/rules'], [`Rule ${b.no}`]]} title={title} />
    <Sent id={sent} back="/admin/rules" backText="Back to rules" rows={[['Rule', title], ['Change', b.directors !== was.directors ? `Directors step: ${directorsText(was.directors).toLowerCase()} → ${directorsText(b.directors).toLowerCase()}` : `${bandText(was)} → ${bandText(b)}`]]}>The new rule applies to payments created after {second().split(' ')[0]} approves it. {held ? `The ${plural(held, 'payment')} already waiting ${held === 1 ? 'keeps' : 'keep'} the current rule.` : 'Nothing is waiting under the current rule.'}</Sent></>
  const sample = { id: 'preview', kind: 'payment', name: 'Any payment', amount: b.from, maker: 'meena', status: 'waiting', step: 0, approvals: [], createdAt: 0, submittedAt: 0, valueDate: null, method: 'RTGS', account: 'main', events: [] } as Item
  const fix = problem && 'fix' in problem ? problem.fix : undefined, bandError = problem?.field === 'band' ? problem.text : undefined, atStart = bandError && b.from !== was.from
  return (
    <>
      <PageHead small crumbs={[['Approval rules', '/admin/rules'], [`Rule ${b.no}`]]} title={title} meta="Last changed 12 Apr 2026 by Kiran Desai, approved by Rakesh Sharma" />
      {waiting && <InlineAlert tone="warning" title="A change to this rule is waiting for a second admin" action={<ViewChange id={waiting.id} />}>You can propose another once it’s decided or withdrawn.</InlineAlert>}
      {problem?.field === 'board' && <InlineAlert tone="danger" title={problem.text}>Contact your Relationship Manager to update the mandate. Your board resolution of 12 Apr 2026 asks for 2 directors above ₹25 lakh.</InlineAlert>}
      <section className="card card--roomy">
        <div><h2>What this rule covers</h2><p>Every payment type and account follows the same bands, so only the amounts can change.</p></div>
        <div className="form-grid"><Select label="Payment types" disabled value="all" onPick={() => {}} options={[['all', 'NEFT, RTGS, IMPS and bulk files']]} /><Select label="From accounts" disabled value="all" onPick={() => {}} options={[['all', 'All accounts']]} />
          <Input label="Amount from (₹)" inputMode="decimal" value={from} onChange={(e) => { setFrom(e.target.value); setMoved([]) }} error={atStart ? bandError : undefined} />
          <Input label="Amount up to (₹)" inputMode="decimal" placeholder="No upper limit" value={upTo} onChange={(e) => { setUpTo(e.target.value); setMoved([]) }} hint="Leave empty for the top band." error={atStart ? undefined : bandError} /></div>
        {fix && <div className="row-actions"><Button size="md" hierarchy="secondary" onClick={() => setMoved(fix)}>{`Move rule ${fix[0].no} to ${bandText(fix[0]).toLowerCase()}`}</Button></div>}
        {moved.length > 0 && !bandError && <p className="body-sm">{moved.map((m) => `Rule ${m.no} moves to ${bandText(m).toLowerCase()}.`).join(' ')} Both go in one change.</p>}
        <hr className="rule-line" />
        <div><h2>Who approves</h2><p>Steps run in order. Each step asks a group, and you choose how many from it must approve.</p></div>
        <div className="step-row"><b>Step 1</b><Select label="Group" disabled value="m" onPick={() => {}} options={[['m', 'Accounts Managers']]} /><Select label="How many must approve" disabled value="1" onPick={() => {}} options={[['1', 'Any 1 of 2']]} /></div>
        {count > 0 ? <div className="step-row"><b>Step 2</b><Select label="Group" disabled value="d" onPick={() => {}} options={[['d', 'Directors']]} />
          <Select label="How many must approve" value={String(count)} onPick={(v) => setCount(Number(v))} error={problem?.field === 'count' ? problem.text : undefined} options={[['1', 'Rakesh Sharma'], ['2', 'Any 2 of 3'], ['3', 'All 3']]} /><Button hierarchy="link" size="md" aria-label="Remove step 2" onClick={() => setCount(0)}>Remove</Button></div>
          : <div><Button size="md" hierarchy="secondary" onClick={() => setCount(2)}>Add step</Button></div>}
        {problem && 'why' in problem && problem.why && <InlineAlert tone="warning" title="Why Directors is short">{problem.why}</InlineAlert>}
        {!problem && <ApprovalPath draft item={sample} me={null} title="Approval path preview" rule="This is what makers and approvers will see on every payment this rule covers." preview={ruleOf(b)} />}
        <InlineAlert tone="info" title="In plain words">{problem ? `Fix the ${problem.field === 'band' ? 'amount band' : 'approvals'} to see what this rule means.` : plainRule(b)}</InlineAlert>
        {clash && !waiting && <InlineAlert tone="warning" title="Another rule’s amount band is waiting for approval" action={<ViewChange id={clash.id} />}>Decide that one first, so the bands always meet.</InlineAlert>}
        <div className="page__foot"><p>{dirty ? 'Payments already waiting keep the old rule.' : 'Change something to send it for approval.'}</p><div className="row-actions"><LinkButton size="lg" to="/admin/rules">Cancel</LinkButton><Button disabled={!!problem || !dirty || !!waiting || !!clash} onClick={() => setAsk(true)}>Send for approval</Button></div></div>
      </section>
      {ask && !problem && dirty && <SendModal title={`Send rule ${b.no} for approval?`} sub={plainRule(b)} rows={[['Takes effect', 'For new payments, once approved']]} onClose={() => setAsk(false)} onSend={() => { setSent(proposeRule(b, moved, all)); setAsk(false); go('.', { replace: true }) }} />}
    </>
  )
}
