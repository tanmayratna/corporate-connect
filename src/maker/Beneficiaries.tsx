import { useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router'
import { MagnifyingGlassIcon, UsersIcon } from '@phosphor-icons/react'
import { Badge, Button, InlineAlert, Input, Tabs } from '../components/ui'
import type { Tone } from '../components/ui'
import { AuditCard, Cell, DataTable, Empty, LinkButton, Loading, Modal, PageHead, Pager, Rows, SearchBox, StepLayout, TwoLine, usePages } from '../components/parts'
import { formatShortDate, formatTime } from '../auth/format'
import { fullDay, paddedDay } from '../work/dates'
import { inr } from '../work/money'
import { NEW_PAYEE_LIMIT } from '../work/matrix'
import { bankErrors, bankOf, nameAtBank } from '../work/banks'
import { addPayee, changePayeeAccount, emptyPayee, findPayee, payeeBank, setWork, startPayment, toast, useWork } from '../work/store'
import type { NewPayee, Payee } from '../work/types'
import { BankFields } from './BankFields'
import { LoadError, Missing } from './Payments'

const payeeState = (p: Payee): [Tone, string] => (p.status === 'waiting' ? ['warning', p.was ? 'Account changed · waiting' : 'Waiting for Arjun'] : p.status === 'cooling' ? ['info', 'Cooling period'] : p.status === 'rejected' ? ['danger', 'Rejected'] : ['success', 'Active'])
type Tab = 'all' | Payee['status']

export function Beneficiaries() {
  const { payees, view } = useWork()
  const [tab, setTab] = useState<Tab>('all'), [q, setQ] = useState('')
  const all = view === 'empty' ? [] : payees, n = (s: Payee['status']) => all.filter((p) => p.status === s).length, text = q.trim().toLowerCase()
  const list = all.filter((p) => (tab === 'all' || p.status === tab) && [p.name, p.last4, p.ifsc, p.bank].some((v) => v.toLowerCase().includes(text)))
  const { rows, pager } = usePages(list, 8)
  return (
    <>
      <PageHead crumbs={[['Payments', '/payments'], ['Beneficiaries']]} title="Beneficiaries" meta="People and companies Sharma Textiles pays" actions={<LinkButton to="/beneficiaries/new" hierarchy="primary" onClick={() => setWork({ newPayee: emptyPayee() })}>Add beneficiary</LinkButton>} />
      <section className="card">
        <div className="toolbar"><Tabs label="Beneficiaries" panelId="payees-panel" value={tab} onChange={(t) => { setTab(t); pager.onPage(1) }} tabs={[['all', 'All', all.length], ['active', 'Active', n('active')], ['waiting', 'Waiting for approval', n('waiting')], ['cooling', 'Cooling period', n('cooling')], ['rejected', 'Rejected', n('rejected')]]} /><div className="toolbar__right"><SearchBox label="Search name, account or IFSC" value={q} onChange={(v) => { setQ(v); pager.onPage(1) }} /></div></div>
        <div id="payees-panel" role="tabpanel" className="stack">
          {view === 'loading' ? <Loading label="Loading beneficiaries" rows={8} /> : view === 'error' ? <LoadError what="your beneficiaries" />
            : !all.length ? <Empty icon={<UsersIcon size={24} />} title="No beneficiaries yet" action={<LinkButton to="/beneficiaries/new" hierarchy="primary">Add beneficiary</LinkButton>}>Add a supplier with their bank details. Arjun approves them, then you can pay.</Empty>
              : !list.length ? <Empty icon={<MagnifyingGlassIcon size={24} />} title="No beneficiaries match" action={<Button size="md" hierarchy="secondary" onClick={() => { setQ(''); setTab('all') }}>Clear filters</Button>}>Try another name, account number or IFSC.</Empty>
                : <><DataTable label="Beneficiaries" columns={[{ name: 'Beneficiary', width: '30%' }, { name: 'Last paid', right: true }, { name: 'Bank' }, { name: 'Added' }, { name: 'Status', width: '20%' }, { name: 'Action', hide: true, width: '80px' }]}>
                  <tbody>{rows.map((p) => { const [tone, label] = payeeState(p); return <tr key={p.id}><Cell><TwoLine title={p.name} sub={p.about} /></Cell><Cell label="Last paid" right>{p.lastPaid ? inr(p.lastPaid.amount) : '—'}</Cell><Cell label="Bank">{payeeBank(p)}</Cell><Cell label="Added">{paddedDay(p.added)}</Cell><Cell label="Status"><Badge tone={tone}>{label}</Badge></Cell><Cell right><Link className="btn btn--link btn--sm" to={`/beneficiaries/${p.id}`} aria-label={`View ${p.name}`}>View</Link></Cell></tr> })}</tbody>
                </DataTable><Pager {...pager} /></>}
        </div>
      </section>
    </>
  )
}

export function NewBeneficiary() {
  const { newPayee: f, payees } = useWork()
  const go = useNavigate()
  const [tried, setTried] = useState(false), [busy, setBusy] = useState(false)
  const set = (patch: Partial<NewPayee>) => setWork({ newPayee: { ...f, ...patch } })
  const errors = bankErrors(f), [short, full] = bankOf(f.ifsc), check = nameAtBank(f.name, f.account)
  const nameError = tried && f.name.trim().length < 3 ? 'Enter the name as on their cheque or letter.' : undefined
  const twin = payees.find((p) => p.last4 === f.account.slice(-4) && p.ifsc === f.ifsc.toUpperCase() && f.account.length >= 9 && p.status !== 'rejected')
  const next = () => {
    if (busy) return
    if (f.name.trim().length < 3 || errors.account || errors.again || errors.ifsc) { setTried(true); return }
    setBusy(true); setTimeout(() => { setBusy(false); set({ step: 2 }) }, 900)
  }
  const send = () => {
    const id = addPayee({ name: f.name.trim(), legal: check.owner, bank: short, last4: f.account.slice(-4), ifsc: f.ifsc.toUpperCase(), about: f.about.trim() || 'Supplier', match: check.match, nameAtBank: check.owner })
    setWork({ newPayee: emptyPayee() }); toast(`${f.name.trim()} is with Arjun for approval.`); go(`/beneficiaries/${id}`)
  }
  const account = `${full} ···· ${f.account.slice(-4)}  ·  ${f.ifsc.toUpperCase()}`
  return (
    <>
      <PageHead crumbs={[['Beneficiaries', '/beneficiaries'], ['Add beneficiary']]} title="Add beneficiary" meta="Arjun approves new payees before you can pay them" />
      <StepLayout steps={['Bank details', 'Name check']} step={f.step}>
        {f.step === 1 ? (
          <form className="card" noValidate onSubmit={(e) => { e.preventDefault(); next() }}>
            <div><h2>Who are you adding?</h2><p>Enter their bank details exactly as on their cheque or letter.</p></div>
            <Input label="Beneficiary name" value={f.name} maxLength={80} autoComplete="off" error={nameError} onChange={(e) => set({ name: e.target.value })} />
            <BankFields value={f} tried={tried} onChange={set} />
            <Input label="What they supply" placeholder="Optional, like Raw cotton" maxLength={40} value={f.about} onChange={(e) => set({ about: e.target.value })} />
            {twin && <InlineAlert tone="warning" title={`This account is already saved as ${twin.name}`}>Check that you’re not adding the same supplier twice.</InlineAlert>}
            <div className="card__foot"><Button hierarchy="secondary" onClick={() => { setWork({ newPayee: emptyPayee() }); go('/beneficiaries') }}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? <><span className="spinner" />Checking name</> : 'Check name'}</Button></div>
          </form>
        ) : (
          <section className="card">
            <div><h2>Name check</h2><p>The bank checked who owns this account before you save it.</p></div>
            {check.match === 'none' && <InlineAlert tone="danger" title="Name does not match">{full} says this account belongs to {check.owner}. Check the account number with your supplier before you go on.</InlineAlert>}
            <Rows items={[['Name you entered', f.name.trim()], [`Name at ${full}`, check.owner], check.match === 'strong' && ['Result', <Badge key="b" tone="success">Strong match</Badge>], ['Account', account]]} />
            <div className="card__foot">{check.match === 'strong' ? <><Button hierarchy="secondary" onClick={() => set({ step: 1 })}>Back</Button><Button onClick={send}>Send to Arjun</Button></> : <><Button hierarchy="secondary" onClick={send}>Save anyway</Button><Button onClick={() => set({ step: 1, again: '' })}>Edit account number</Button></>}</div>
          </section>
        )}
      </StepLayout>
    </>
  )
}

function ChangeAccount({ payee, onClose }: { payee: Payee; onClose: () => void }) {
  const [f, setF] = useState({ account: '', again: '', ifsc: '' }), [tried, setTried] = useState(false)
  const e = bankErrors(f), check = nameAtBank(payee.legal, f.account), ready = !e.account && !e.again && !e.ifsc
  return (
    <Modal title={`Change ${payee.name}’s account`} sub="Arjun approves the change. Payments to them stay on hold until then." onClose={onClose}
      footer={<><Button size="md" hierarchy="secondary" onClick={onClose}>Cancel</Button><Button size="md" onClick={() => { if (!ready) { setTried(true); return } changePayeeAccount(payee.id, bankOf(f.ifsc)[0], f.account.slice(-4), f.ifsc.toUpperCase()); toast(`${payee.name}’s new account is with Arjun.`); onClose() }}>Send to Arjun</Button></>}>
      <div className="stack"><Rows compact items={[['Account now', payeeBank(payee)]]} /><BankFields value={f} tried={tried} onChange={(p) => setF({ ...f, ...p })} />
        {ready && (check.match === 'strong' ? <InlineAlert tone="success" title="Strong match">The bank says this account belongs to {check.owner}.</InlineAlert> : <InlineAlert tone="danger" title="Name does not match">The bank says this account belongs to {check.owner}. Check it with your supplier.</InlineAlert>)}</div>
    </Modal>
  )
}

export function BeneficiaryDetail() {
  const { id } = useParams(), [params, setParams] = useSearchParams()
  const go = useNavigate()
  useWork()
  const p = findPayee(id), tab = params.get('tab') ?? 'details'
  if (!p) return <Missing what="beneficiary" to="/beneficiaries" />
  const [tone, label] = payeeState(p), until = p.coolingUntil ? `${formatShortDate(p.coolingUntil)}, ${formatTime(p.coolingUntil)}` : '', reason = p.events.find((e) => e.kind === 'rejected')?.note
  return (
    <>
      <PageHead crumbs={[['Beneficiaries', '/beneficiaries'], [p.name]]} title={p.name} meta={`Beneficiary  ·  ${payeeBank(p)}`}
        actions={p.status !== 'rejected' && p.status !== 'waiting' && <><Button size="md" hierarchy="secondary" onClick={() => setParams({ edit: '1' })}>Change account</Button><Button size="md" onClick={() => { startPayment({ payeeId: p.id, step: 2 }); go('/payments/new') }}>Pay {p.name}</Button></>} />
      <Tabs label="Beneficiary" panelId="payee-panel" tabs={[['details', 'Details'], ['history', 'History']]} value={tab} onChange={(t) => setParams(t === 'details' ? {} : { tab: t })} />
      <div id="payee-panel" role="tabpanel" className="page__stack">
        {tab === 'history' ? <AuditCard events={p.events} name={p.id} /> : <>
          {p.status === 'waiting' && <InlineAlert tone="info" title="Waiting for Arjun">{p.was ? 'Their bank details changed. Payments to them stay on hold until he approves.' : 'You can pay them once he approves.'}</InlineAlert>}
          {p.status === 'cooling' && <InlineAlert tone="info" title={`Cooling period until ${until}`}>You can pay them up to {inr(NEW_PAYEE_LIMIT)} at a time until then.</InlineAlert>}
          {p.status === 'rejected' && <InlineAlert tone="danger" title="Arjun rejected this beneficiary">{reason ?? 'No note was added.'}</InlineAlert>}
          <div className="split">
            <section className="card"><div className="row-between"><h2>Bank details</h2><Badge tone={tone}>{label}</Badge></div><Rows items={[['Account', payeeBank(p)], ['IFSC', p.ifsc], ['Name at the bank', p.nameAtBank, <Badge key="m" tone={p.match === 'strong' ? 'success' : 'danger'}>{p.match === 'strong' ? 'Strong match' : 'No match'}</Badge>], ['What they supply', p.about], ['Added', fullDay(p.added)], p.was && ['Account before', `${p.was.bank} ···· ${p.was.last4}`]]} /></section>
            <section className="card"><h2>Last payments</h2>{p.past.length ? <Rows items={p.past.map((x) => [fullDay(x.day), inr(x.amount)] as [string, string])} /> : <p className="body-sm">No payments yet.</p>}</section>
          </div>
        </>}
      </div>
      {params.get('edit') && p.status !== 'waiting' && <ChangeAccount payee={p} onClose={() => setParams({}, { replace: true })} />}
    </>
  )
}
