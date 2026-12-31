import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { demoMode } from './auth/mockBank'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router'
import '@fontsource-variable/zalando-sans/wght.css'
import '@fontsource-variable/zalando-sans-expanded/wght.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/auth.css'
import './styles/app.css'
import './styles/work.css'
import { useBank, useStore } from './auth/store'
import { AccessOff, Locked, NewDevice, SignIn, SignInCode } from './screens/SignIn'
import { AllSet, FirstPassword, SoftToken, TempExpired, Terms } from './screens/FirstSignIn'
import { FindUserId, ResetDone, ResetMobile, ResetPassword, ResetSecondWay, ResetStart, UserIdCode, UserIdSent } from './screens/Recovery'
import { SignedInElsewhere, SignedOut } from './screens/SessionEnded'
import { AppShell } from './app/AppShell'
import { Home } from './app/Home'
import { Later, LoginHistory } from './app/pages'
import { NewPayment } from './maker/NewPayment'
import { PaymentDetail, PaymentHistory } from './maker/Payments'
import { BeneficiaryDetail, Beneficiaries, NewBeneficiary } from './maker/Beneficiaries'
import { PayChallan, TaxDetail, TaxHistory } from './maker/Tax'
import { FileDetail, FileList, FileSubmitted, FixRows, NewFile, PayLater, Resend, ReviewFile } from './maker/Files'
import { Decided, Queue } from './approver/Queue'
import { ApprovalDetail } from './approver/Detail'
import { CashPosition, ShortfallPage } from './treasury/CashPosition'
import { NewSweep, Sweeps } from './treasury/Sweeps'
import { Users } from './admin/Users'
import { AddUser } from './admin/AddUser'
import { ChangeDetail, Changes } from './admin/Changes'
import { UserPage } from './admin/UserPage'
import { GroupPage, Groups } from './admin/Groups'
import { RolePage, Roles } from './admin/Roles'
import { AccountAccess } from './admin/Access'
import { RulePage, Rules } from './admin/Rules'
import { WhoCan } from './admin/WhoCan'
import { Security } from './admin/Security'
import { Audit, AuditRecord } from './admin/Audit'
import { DemoPanel } from './demo/DemoPanel'

const demo = import.meta.env.DEV || import.meta.env.VITE_DEMO === 'true'
demoMode.acceptAny = demo
// The hosted preview has no server to answer deep links, so it keeps the path in memory.
const Router = import.meta.env.VITE_PREVIEW === 'true' ? MemoryRouter : BrowserRouter

function App() {
  const { run } = useStore()
  const { brand } = useBank()
  useEffect(() => { document.documentElement.dataset.brand = brand }, [brand])
  return (
    <>
      <Routes key={run}>
        <Route path="/sign-in" element={<SignIn />} />
        <Route path="/sign-in/code" element={<SignInCode />} />
        <Route path="/sign-in/new-device" element={<NewDevice />} />
        <Route path="/locked" element={<Locked />} />
        <Route path="/access-off" element={<AccessOff />} />
        <Route path="/password-expired" element={<TempExpired />} />
        <Route path="/first-sign-in/password" element={<FirstPassword />} />
        <Route path="/first-sign-in/terms" element={<Terms />} />
        <Route path="/first-sign-in/soft-token" element={<SoftToken />} />
        <Route path="/first-sign-in/done" element={<AllSet />} />
        <Route path="/reset" element={<ResetStart />} />
        <Route path="/reset/mobile" element={<ResetMobile />} />
        <Route path="/reset/second-way" element={<ResetSecondWay />} />
        <Route path="/reset/password" element={<ResetPassword />} />
        <Route path="/reset/done" element={<ResetDone />} />
        <Route path="/user-id" element={<FindUserId />} />
        <Route path="/user-id/code" element={<UserIdCode />} />
        <Route path="/user-id/sent" element={<UserIdSent />} />
        <Route path="/signed-out" element={<SignedOut />} />
        <Route path="/signed-in-elsewhere" element={<SignedInElsewhere />} />
        <Route element={<AppShell />}>
          <Route path="/home" element={<Home />} />
          <Route path="/payments" element={<PaymentHistory />} />
          <Route path="/payments/new" element={<NewPayment />} />
          <Route path="/payments/:id" element={<PaymentDetail />} />
          <Route path="/files" element={<FileList />} />
          <Route path="/files/new" element={<NewFile />} />
          <Route path="/files/:id" element={<FileDetail />} />
          <Route path="/files/:id/fix" element={<FixRows />} />
          <Route path="/files/:id/later" element={<PayLater />} />
          <Route path="/files/:id/review" element={<ReviewFile />} />
          <Route path="/files/:id/submitted" element={<FileSubmitted />} />
          <Route path="/files/:id/resend" element={<Resend />} />
          <Route path="/beneficiaries" element={<Beneficiaries />} />
          <Route path="/beneficiaries/new" element={<NewBeneficiary />} />
          <Route path="/beneficiaries/:id" element={<BeneficiaryDetail />} />
          <Route path="/tax" element={<TaxHistory />} />
          <Route path="/tax/pay" element={<PayChallan />} />
          <Route path="/tax/:id" element={<TaxDetail />} />
          <Route path="/approvals" element={<Queue />} />
          <Route path="/approvals/approved" element={<Decided key="a" mode="approved" />} />
          <Route path="/approvals/rejected" element={<Decided key="r" mode="rejected" />} />
          <Route path="/approvals/:id" element={<ApprovalDetail />} />
          <Route path="/cash" element={<CashPosition />} />
          <Route path="/cash/shortfall/:id" element={<ShortfallPage />} />
          <Route path="/sweeps" element={<Sweeps />} />
          <Route path="/sweeps/new" element={<NewSweep />} />
          <Route path="/sweeps/:id" element={<ApprovalDetail />} />
          <Route path="/collections" element={<Later title="Collections">Collections aren’t built yet.</Later>} />
          <Route path="/trade" element={<Later title="Trade finance">Letters of credit and guarantees aren’t built yet.</Later>} />
          <Route path="/credit" element={<Later title="Cash credit">Cash credit isn’t built yet. You can see what you can draw in Cash position.</Later>} />
          <Route path="/accounts" element={<Later title="Accounts">Balances and statements aren’t built yet.</Later>} />
          <Route path="/reports" element={<Later title="Reports">Reports aren’t built yet.</Later>} />
          <Route path="/settings" element={<Later title="Settings">Settings aren’t built yet.</Later>} />
          <Route path="/admin/users" element={<Users />} />
          <Route path="/admin/users/new" element={<AddUser />} />
          <Route path="/admin/changes" element={<Changes />} />
          <Route path="/admin/changes/:id" element={<ChangeDetail />} />
          <Route path="/admin/users/:id" element={<UserPage />} />
          <Route path="/admin/groups" element={<Groups />} />
          <Route path="/admin/groups/:id" element={<GroupPage />} />
          <Route path="/admin/roles" element={<Roles />} />
          <Route path="/admin/roles/:id" element={<RolePage />} />
          <Route path="/admin/access" element={<AccountAccess />} />
          <Route path="/admin/rules" element={<Rules />} />
          <Route path="/admin/rules/:no" element={<RulePage />} />
          <Route path="/admin/who-can" element={<WhoCan />} />
          <Route path="/admin/security" element={<Security />} />
          <Route path="/audit" element={<Audit />} />
          <Route path="/audit/:id" element={<AuditRecord />} />
          <Route path="/login-history" element={<LoginHistory />} />
        </Route>
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
      {demo && <DemoPanel />}
    </>
  )
}

// Navigation and store changes must land in the same render, or a screen's guard redirects first.
createRoot(document.getElementById('root')!).render(<StrictMode><Router useTransitions={false}><App /></Router></StrictMode>)
