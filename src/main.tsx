import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, MemoryRouter, Navigate, Route, Routes } from 'react-router'
import '@fontsource-variable/zalando-sans/wght.css'
import '@fontsource-variable/zalando-sans-expanded/wght.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/components.css'
import './styles/auth.css'
import './styles/app.css'
import { useBank, useStore } from './auth/store'
import { AccessOff, Locked, NewDevice, SignIn, SignInCode } from './screens/SignIn'
import { AllSet, FirstPassword, SoftToken, TempExpired, Terms } from './screens/FirstSignIn'
import { FindUserId, ResetDone, ResetMobile, ResetPassword, ResetSecondWay, ResetStart, UserIdCode, UserIdSent } from './screens/Recovery'
import { SignedInElsewhere, SignedOut } from './screens/SessionEnded'
import { Home, LoginHistory } from './app/pages'
import { DemoPanel } from './demo/DemoPanel'

const demo = import.meta.env.DEV || import.meta.env.VITE_DEMO === 'true'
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
        <Route path="/home" element={<Home />} />
        <Route path="/login-history" element={<LoginHistory />} />
        <Route path="*" element={<Navigate to="/sign-in" replace />} />
      </Routes>
      {demo && <DemoPanel />}
    </>
  )
}

// Navigation and store changes must land in the same render, or a screen's guard redirects first.
createRoot(document.getElementById('root')!).render(<StrictMode><Router useTransitions={false}><App /></Router></StrictMode>)
