import { Fragment, useState } from 'react'
import { Badge, Button, InlineAlert } from '../components/ui'
import { Cell, DataTable, Modal, PageHead, Select, TwoLine } from '../components/parts'
import { plural } from '../work/money'
import { toast, useWork } from '../work/store'
import { editText, LEVEL, levelsFor, proposeAccess } from './actions'
import type { AccessEdit } from './actions'
import { accountName, ROLE_NAMES } from './data'
import type { AccountKey, AdminUser, Level } from './data'
import { approves, isMaker, users, waitingOn } from './store'
import { second, SendModal, ViewChange } from './shared'

const KEYS: AccountKey[] = ['main', 'salary', 'coll', 'eefc']
const GROUPS: [string, (u: AdminUser) => boolean][] = [['Makers', isMaker], ['Checkers', (u) => u.roles.includes('checker')], ['Directors', (u) => u.roles.includes('authorizer')], ['Treasury and audit', (u) => !isMaker(u) && !approves(u)]]

export function AccountAccess() {
  const { open } = useWork(), list = users().filter((u) => u.status !== 'disabled' && !(u.roles.length === 1 && u.roles[0] === 'admin')), waiting = waitingOn('access')
  const [edits, setEdits] = useState<AccessEdit[]>(open === 'access' || open === 'access-send' ? [{ user: 'MEENA.P', account: 'coll', from: 'none', to: 'view' }] : []), [ask, setAsk] = useState(open === 'access-send'), [bulk, setBulk] = useState(false)
  const [role, setRole] = useState('0'), [account, setAccount] = useState<AccountKey>('coll'), [level, setLevel] = useState<Level>('view')
  const put = (old: AccessEdit[], u: AdminUser, k: AccountKey, to: Level) => { const from = u.access[k] ?? 'none', rest = old.filter((e) => e.user !== u.id || e.account !== k); return from === to ? rest : [...rest, { user: u.id, account: k, from, to }] }
  const group = list.filter(GROUPS[Number(role)][1]), levels = (['none', 'view', 'initiate', 'approve'] as Level[]).filter((l) => group.every((u) => levelsFor(u).includes(l))), apply = levels.includes(level) ? level : 'view'
  return (
    <>
      <PageHead small crumbs={[['Admin', '/admin/users'], ['Account access']]} title="Account access" meta={`${plural(list.length, 'user')} · ${KEYS.length} accounts · none, view, initiate or approve`} actions={<><Button size="md" hierarchy="secondary" onClick={() => setBulk(true)}>Bulk assign by role</Button><Button size="md" disabled={!edits.length || !!waiting} onClick={() => setAsk(true)}>Send for approval</Button></>} />
      {waiting ? <InlineAlert tone="warning" title="Access changes are waiting for a second admin" action={<ViewChange id={waiting.id} />}>You can send more once these are decided or withdrawn.</InlineAlert>
        : edits.length > 0 ? <InlineAlert tone="info" title={`${plural(edits.length, 'change')} ready to send`} action={<Button hierarchy="link" size="sm" onClick={() => setEdits([])}>Undo all</Button>}>{`${edits.slice(0, 3).map(editText).join('; ')}${edits.length > 3 ? `; and ${edits.length - 3} more` : ''}. ${edits.length === 1 ? 'It goes' : 'They go'} to a second admin before anything changes.`}</InlineAlert>
          : <InlineAlert tone="info" title="Pick a level to change it">Changes collect here until you send them. A second admin approves them together.</InlineAlert>}
      <DataTable label="Account access" className="grid-wrap--box" columns={[{ name: 'User', width: '24%' }, ...KEYS.map((k) => ({ name: accountName(k) }))]}><tbody>{GROUPS.map(([g, is]) => <Fragment key={g}><tr className="grid__group"><th colSpan={5} scope="colgroup">{g}</th></tr>{list.filter(is).map((u) => (
        <tr key={u.id} className={edits.some((e) => e.user === u.id) ? 'is-edited' : ''}><Cell><TwoLine title={u.name} sub={`${u.id}${u.status === 'active' ? '' : ` · ${u.status === 'pending' ? 'pending activation' : u.status}`}${u.roles[0] === 'auditor' ? ' · Auditor' : ''}`} /></Cell>
          {KEYS.map((k) => { const now = edits.find((e) => e.user === u.id && e.account === k)?.to ?? u.access[k] ?? 'none'; return <Cell key={k} label={accountName(k)}><span className={`level level--${now}`}><Select hideLabel label={`${u.name}, ${accountName(k)}`} disabled={!!waiting} value={now} onPick={(v) => setEdits((old) => put(old, u, k, v as Level))} options={levelsFor(u).map((l): [string, string] => [l, LEVEL[l]])} /></span></Cell> })}</tr>))}</Fragment>)}</tbody></DataTable>
      {bulk && <Modal title="Bulk assign by role" sub="Gives everyone with a role the same access to one account." onClose={() => setBulk(false)} footer={<><Button size="md" hierarchy="secondary" onClick={() => setBulk(false)}>Cancel</Button><Button size="md" disabled={!!waiting} onClick={() => { setEdits((old) => group.reduce((acc, u) => put(acc, u, account, apply), old)); setBulk(false) }}>Add to changes</Button></>}>
        <Select label="Role" value={role} onPick={setRole} options={[['0', ROLE_NAMES.maker], ['1', ROLE_NAMES.checker], ['2', ROLE_NAMES.authorizer], ['3', 'Treasury and auditor']]} /><Select label="Account" value={account} onPick={(v) => setAccount(v as AccountKey)} options={KEYS.map((k): [string, string] => [k, accountName(k)])} /><Select label="Access" value={apply} onPick={(v) => setLevel(v as Level)} options={levels.map((l): [string, string] => [l, LEVEL[l]])} /><p><Badge tone="info">{plural(group.length, 'person', 'people')}</Badge></p></Modal>}
      {ask && edits.length > 0 && <SendModal title={`Send ${plural(edits.length, 'access change')} for approval?`} sub={`${edits.slice(0, 4).map(editText).join('; ')}${edits.length > 4 ? `; and ${edits.length - 4} more` : ''}.`} onClose={() => setAsk(false)} onSend={() => { proposeAccess(edits); setEdits([]); setAsk(false); toast(`Sent to ${second()} for approval.`) }} />}
    </>
  )
}
