import { useState } from 'react'
import { useLocation, useNavigate } from 'react-router'
import { SCREENS, openScreen } from './screens'
import { ADMIN_SCREENS, APPROVER_SCREENS, MAKER_SCREENS, TREASURY_SCREENS, sampleFile } from './workScreens'
import { DEMO_CODES, demoMode } from '../auth/mockBank'
import { bank, remember, resetDemo, setFlow, signOut, startSession, useStore } from '../auth/store'
import { EXPIRED_CPIN, resetWork, runBank, startUpload, useWork } from '../work/store'
import { admin, sampleUser, setAdmin, TEMP_PASSWORD } from '../admin/store'
import './demo.css'

const PEOPLE = [['MEENA.P', 'Meena, maker'], ['ARJUN.M', 'Arjun, checker'], ['RAKESH.S', 'Mr. Sharma, director'], ['VIKRAM.S', 'Vikram, director'], ['PRIYA.N', 'Priya, treasury'], ['KIRAN.D', 'Kiran, admin'], ['ANIL.K', 'Anil, auditor']]
const SAMPLE = bank.users.length
const GROUPS = [['Meena: payments, salary files, challans, beneficiaries', MAKER_SCREENS], ['Approvals: Arjun and Mr. Sharma', APPROVER_SCREENS], ['Priya: cash position and sweeps', TREASURY_SCREENS], ['Kiran: users, rules, settings and the audit log', ADMIN_SCREENS], ['Sign-in', SCREENS]] as const

/** Review tool, not part of the product. Hidden unless VITE_DEMO=true or running `npm run dev`. */
export function DemoPanel() {
  const [open, setOpen] = useState(false), [strict, setStrict] = useState(!demoMode.acceptAny)
  const { session } = useStore(), { items } = useWork(), { pathname } = useLocation()
  const go = useNavigate()
  const due = items.filter((i) => i.status === 'sending' || (i.status === 'scheduled' && !i.id.startsWith('PAY-2027'))).length
  const added = bank.users.slice(SAMPLE)
  const done = (to?: string) => { if (to) go(to); setOpen(false) }
  return (
    <aside className="demo" aria-label="Demo tools">
      {open && (
        <div className="demo__box">
          <p><strong>Continue as</strong> · keeps everything done so far</p>
          <div className="demo__row">{[...PEOPLE, ...added.map((u) => [u.userId, u.name])].map(([id, name]) => <button key={id} type="button" aria-pressed={session?.user.userId === id} onClick={() => { const u = bank.users.find((x) => x.userId === id)!; if (u.status === 'first-sign-in' && added.includes(u)) { signOut(); setFlow({ corporateId: u.corporateId, userId: u.userId }); done('/sign-in') } else { startSession(u); done('/home') } }}>{name}</button>)}</div>
          <p>{strict ? 'Only the sample passwords and codes work now, so you can see the wrong-try and lockout screens.' : 'Any corporate ID, password and 6-digit code works. Only the User ID matters.'}</p>
          <div className="demo__row"><button type="button" aria-pressed={strict} onClick={() => { demoMode.acceptAny = strict; setStrict(!strict) }}>Check passwords and codes</button></div>
          {strict && <p><strong>Codes</strong> · transaction password <code>Txn#Surat26</code> · SMS <code>{DEMO_CODES.sms}</code> · email <code>{DEMO_CODES.email}</code> · soft token <code>{DEMO_CODES.token}</code></p>}
          <div className="demo__row">
            {pathname === '/files/new' && <button type="button" onClick={() => { void startUpload(sampleFile(), '2027-01-01', 'main'); done() }}>Use the sample salary file</button>}
            {pathname === '/admin/users/new' && <button type="button" onClick={() => { setAdmin({ draft: { ...sampleUser(), step: admin().draft?.step ?? 1 } }); done() }}>Fill in Meena Pillai</button>}
            <button type="button" disabled={!due} onClick={() => { runBank(); done() }}>Run the bank’s next batch{due ? ` (${due})` : ''}</button>
          </div>
          <p>An account number ending in 9 fails the name check. GST CPIN <code>{EXPIRED_CPIN}</code> has expired; any other 14 digits work.</p>
          {GROUPS.map(([name, list]) => <details key={name}><summary>{name}</summary><div className="demo__grid">{list.map(([id, title]) => <button key={id} type="button" onClick={() => done(openScreen(id))}><b>{id.replace(/^[MATK]-/, '')}</b> {title}</button>)}</div></details>)}
          <details><summary>User IDs{strict ? ' and passwords' : ''}</summary>
            {strict && <p>Corporate ID <code>SHARMATEX</code></p>}
            <ul>
              <li><code>MEENA.P</code> {strict && <code>Mills#Surat26</code>} maker</li>
              <li><code>ARJUN.M</code> {strict && <code>Yarn#Surat26</code>} checker</li>
              <li><code>RAKESH.S</code> {strict && <code>Loom#Mumbai26</code>} director, new device check</li>
              <li><code>VIKRAM.S</code> {strict && <code>Silk#Surat26</code>} director</li>
              <li><code>PRIYA.N</code> {strict && <code>Temp#48213</code>} treasury, first sign-in</li>
              <li><code>KIRAN.D</code> {strict && <code>Indigo#Surat26</code>} admin</li>
              {added.map((u) => <li key={u.userId}><code>{u.userId}</code> {strict && u.status === 'first-sign-in' && <code>{TEMP_PASSWORD}</code>} {u.name}, added by Kiran{u.status === 'first-sign-in' ? ', first sign-in' : ''}</li>)}
              <li><code>ASHA.K</code> {strict && <code>Temp#77120</code>} maker, temporary password expired</li>
              <li><code>NIKHIL.R</code> maker, access turned off</li>
            </ul></details>
          <button type="button" className="demo__reset" onClick={() => { remember(null); resetDemo(); resetWork(); done('/sign-in') }}>Start over</button>
        </div>
      )}
      <button type="button" className="demo__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Demo · not a real bank'}</button>
    </aside>
  )
}
