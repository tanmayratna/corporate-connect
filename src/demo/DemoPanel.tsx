import { useState } from 'react'
import { useNavigate } from 'react-router'
import { SCREENS, openScreen } from './screens'
import { DEMO_CODES } from '../auth/mockBank'
import { remember, resetDemo } from '../auth/store'
import './demo.css'

/** Review tool, not part of the product. Hidden unless VITE_DEMO=true or running `npm run dev`. */
export function DemoPanel() {
  const [open, setOpen] = useState(false)
  const go = useNavigate()
  return (
    <aside className="demo" aria-label="Demo tools">
      {open && (
        <div className="demo__box">
          <p><strong>Test logins</strong> · Corporate ID <code>SHARMATEX</code></p>
          <ul>
            <li><code>MEENA.P</code> <code>Mills#Surat26</code> normal sign-in</li>
            <li><code>RSHARMA</code> <code>Loom#Mumbai26</code> new device check</li>
            <li><code>PRIYA.S</code> <code>Temp#48213</code> first sign-in</li>
            <li><code>ASHA.K</code> <code>Temp#77120</code> expired password</li>
            <li><code>NIKHIL.R</code> any password, turned off</li>
          </ul>
          <p>Codes: SMS <code>{DEMO_CODES.sms}</code> · email <code>{DEMO_CODES.email}</code> · soft token <code>{DEMO_CODES.token}</code></p>
          <p><strong>Jump to a screen</strong></p>
          <div className="demo__grid">{SCREENS.map(([id, name]) => <button key={id} type="button" title={name} onClick={() => { go(openScreen(id)); setOpen(false) }}>{id}</button>)}</div>
          <button type="button" className="demo__reset" onClick={() => { remember(null); resetDemo(); go('/sign-in'); setOpen(false) }}>Start over</button>
        </div>
      )}
      <button type="button" className="demo__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : 'Demo · not a real bank'}</button>
    </aside>
  )
}
