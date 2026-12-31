import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { ArrowLeftIcon, GlobeIcon, QuestionIcon, ShieldCheckIcon } from '@phosphor-icons/react'
import photo from '../assets/sign-in-photo.jpg'
import { BankLogo } from '../brand/BankLogo'
import { Button, NoteButton } from '../components/ui'
import { useBank } from '../auth/store'

const SOON = 'This page isn’t part of the demo yet.'

export function AuthLayout({ back, children }: { back?: { label: string; onClick: () => void }; children: ReactNode }) {
  const bank = useBank()
  return (
    <div className="auth">
      <aside className="auth__photo"><img src={photo} alt="" /><BankLogo bank={bank} onDark /></aside>
      <main className="auth__area">
        <div className={`auth__top${back ? '' : ' auth__top--no-back'}`}>
          <div className="auth__mobile-logo"><BankLogo bank={bank} /></div>
          {back && <Button hierarchy="link" onClick={back.onClick}><ArrowLeftIcon size={16} />{back.label}</Button>}
          <div className="auth__help">
            <NoteButton note="English is the only language for now."><GlobeIcon size={16} />English</NoteButton>
            <NoteButton note={<>Call the helpdesk on {bank.helpdesk}.</>}><QuestionIcon size={16} />Need help?</NoteButton>
          </div>
        </div>
        <div className="auth__form">{children}</div>
        <footer className="auth__bottom">
          <p className="auth__notice"><ShieldCheckIcon size={16} />The bank never asks for your password or OTP. Report suspicious calls on {bank.helpdesk}.</p>
          <div className="auth__legal"><span>© 2026 {bank.name}</span><NoteButton className="plain-link" up note={SOON}>Privacy</NoteButton><NoteButton className="plain-link" up note={SOON}>Security tips</NoteButton></div>
        </footer>
      </main>
    </div>
  )
}

/** Moves focus to the heading on screens with no field to focus, and names the browser tab. */
export function Heading({ title, children, focus }: { title: string; children: ReactNode; focus?: boolean }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { document.title = `${title} · Corporate Connect`; if (focus) ref.current?.focus() }, [title, focus])
  return <div className="auth__heading"><h1 ref={ref} tabIndex={-1} className="heading-1">{title}</h1><p>{children}</p></div>
}
