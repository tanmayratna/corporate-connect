import { useEffect, useId, useRef, useState } from 'react'
import type { ButtonHTMLAttributes, InputHTMLAttributes, KeyboardEvent, ReactNode, Ref } from 'react'
import { CheckCircleIcon, CheckIcon, CircleIcon, EyeIcon, EyeSlashIcon, InfoIcon, WarningCircleIcon, WarningIcon, XCircleIcon } from '@phosphor-icons/react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  hierarchy?: 'primary' | 'secondary' | 'link'; size?: 'lg' | 'md' | 'sm'; block?: boolean; ref?: Ref<HTMLButtonElement>
}
export function Button({ hierarchy = 'primary', size = 'lg', block, className = '', type = 'button', ...rest }: ButtonProps) {
  return <button type={type} className={`btn btn--${hierarchy} btn--${size}${block ? ' btn--block' : ''} ${className}`} {...rest} />
}

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: ReactNode; trailing?: ReactNode; ref?: Ref<HTMLInputElement> }
export function Input({ label, hint, error, trailing, id, ...rest }: InputProps) {
  const auto = useId()
  const fieldId = id ?? auto
  const note = error ?? hint
  return (
    <div className={`field${error ? ' field--error' : ''}`}>
      <label className="field__label" htmlFor={fieldId}>{label}</label>
      <div className="field__box">
        <input id={fieldId} className="field__input" aria-invalid={error ? true : undefined} aria-describedby={note ? `${fieldId}-note` : undefined} {...rest} />
        {trailing}
      </div>
      <p id={`${fieldId}-note`} className="field__hint" aria-live="polite" hidden={!note}>{note}</p>
    </div>
  )
}

/** Password field with show/hide and the Caps Lock note. Change `hideSignal` to hide the text again, e.g. on submit. */
export function PasswordInput({ hint, hideSignal, ...rest }: InputProps & { hideSignal?: unknown }) {
  const [shown, setShown] = useState(false)
  const [caps, setCaps] = useState(false)
  const [signal, setSignal] = useState(hideSignal)
  if (signal !== hideSignal) { setSignal(hideSignal); setShown(false) }
  const readCaps = (e: KeyboardEvent<HTMLInputElement>) => setCaps(e.getModifierState('CapsLock'))
  return (
    <Input
      {...rest} type={shown ? 'text' : 'password'} spellCheck={false} autoCapitalize="none"
      hint={caps ? 'Caps Lock is on. Passwords are case sensitive.' : hint}
      onKeyDown={readCaps} onKeyUp={readCaps} onBlur={() => setCaps(false)}
      trailing={
        <button type="button" className="field__eye" aria-label={`${shown ? 'Hide' : 'Show'} ${rest.label.toLowerCase()}`} onClick={() => setShown(!shown)}>
          {shown ? <EyeSlashIcon size={16} /> : <EyeIcon size={16} />}
        </button>
      }
    />
  )
}

export function Checkbox({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode }) {
  return (
    <label className="check">
      <span className="check__control">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <CheckIcon size={12} weight="bold" />
      </span>
      {children}
    </label>
  )
}

/** A single input over six drawn boxes, so paste, SMS autofill and screen readers all work. */
export function OtpInput({ label, helper, value, onChange, error, sms, autoFocus = true }: { label: string; helper: ReactNode; value: string; onChange: (v: string) => void; error?: boolean; sms?: boolean; autoFocus?: boolean }) {
  const id = useId()
  return (
    <div className={`otp${error ? ' otp--error' : ''}`}>
      <label className="otp__label" htmlFor={id}>{label}</label>
      <div className="otp__control">
        <input
          id={id} name="one-time-code" className="otp__input" type="text" inputMode="numeric" autoComplete={sms ? 'one-time-code' : 'off'} pattern="[0-9]{6}"
          aria-invalid={error || undefined} aria-describedby={`${id}-help`} autoFocus={autoFocus} value={value}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, '')
            // After a wrong code the boxes keep it until the next keypress, which starts a new code.
            onChange((error && digits.length > 6 ? digits.slice(6) : error && digits.length < 6 ? '' : digits).slice(0, 6))
          }}
          onSelect={(e) => { const el = e.currentTarget; if (el.selectionStart === el.selectionEnd) el.setSelectionRange(el.value.length, el.value.length) }}
        />
        <div className="otp__digits" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => <span key={i} className={`otp__digit${i === Math.min(value.length, 5) && !error && value.length < 6 ? ' otp__digit--active' : ''}`}>{value[i]}</span>)}
        </div>
      </div>
      <p id={`${id}-help`} className="otp__helper" role={error ? 'alert' : undefined}>{helper}</p>
    </div>
  )
}

const ALERT_ICONS = { info: InfoIcon, success: CheckCircleIcon, warning: WarningIcon, danger: WarningCircleIcon }
export function InlineAlert({ tone, title, children, action }: { tone: keyof typeof ALERT_ICONS; title: string; children: ReactNode; action?: ReactNode }) {
  const Icon = ALERT_ICONS[tone]
  return (
    <div className={`alert alert--${tone}`} role={tone === 'danger' || tone === 'warning' ? 'alert' : undefined}>
      <Icon size={16} weight="fill" />
      <div><p className="alert__title">{title}</p><p className="alert__body">{children}</p>{action}</div>
    </div>
  )
}

export function StatusIcon({ tone, children }: { tone: 'danger' | 'warning' | 'success' | 'neutral'; children: ReactNode }) {
  return <div className={`status-icon status-icon--${tone}`} aria-hidden="true">{children}</div>
}

export function DetailList({ items }: { items: [string, ReactNode][] }) {
  return <dl className="details">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
}

export function ProgressBar({ label, value, percent }: { label: string; value: string; percent: number }) {
  return (
    <div className="progress">
      <div className="progress__labels"><span>{label}</span><span aria-live="polite">{value}</span></div>
      <div className="progress__track" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-valuetext={value}>
        <div className="progress__fill" style={{ width: `${percent}%` }} />
      </div>
    </div>
  )
}

export type RuleState = 'pass' | 'todo' | 'fail'
export function RuleList({ rules }: { rules: [string, RuleState][] }) {
  return (
    <ul className="rules">
      {rules.map(([text, state]) => (
        <li key={text} className={`is-${state}`}>
          {state === 'pass' ? <CheckCircleIcon size={16} /> : state === 'fail' ? <XCircleIcon size={16} /> : <CircleIcon size={16} />}
          <span>{text}<span className="sr-only">{state === 'pass' ? ', done' : state === 'fail' ? ', not met' : ', to do'}</span></span>
        </li>
      ))}
    </ul>
  )
}

export function Tabs<T extends string>({ label, tabs, value, onChange, panelId }: { label: string; tabs: [T, string, number?][]; value: T; onChange: (v: T) => void; panelId: string }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const move = (e: KeyboardEvent, i: number) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!step) return
    const next = (i + step + tabs.length) % tabs.length
    onChange(tabs[next][0]); refs.current[next]?.focus()
  }
  return (
    <div className="tabs" role="tablist" aria-label={label}>
      {tabs.map(([id, text, n], i) => (
        <button key={id} ref={(el) => { refs.current[i] = el }} type="button" role="tab" className="tab" aria-selected={id === value} aria-controls={panelId} tabIndex={id === value ? 0 : -1} onClick={() => onChange(id)} onKeyDown={(e) => move(e, i)}><span>{text}{n !== undefined && <b className="tab__count">{n}</b>}</span></button>
      ))}
    </div>
  )
}

export type Tone = 'success' | 'danger' | 'warning' | 'neutral' | 'info'
export function Badge({ tone, dot, children }: { tone: Tone; dot?: boolean; children: ReactNode }) {
  return <span className={`badge badge--${tone}${dot ? ' badge--dot' : ''}`}>{children}</span>
}

/** A trigger with a small note under it: help number, language, and links with no page behind them yet. */
export function NoteButton({ note, up, align = 'end', label, className = 'btn btn--link', start = false, children }: { note: ReactNode; start?: boolean; up?: boolean; align?: 'start' | 'end'; label?: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(start)
  const wrap = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    if (!open) return
    const close = (e: Event) => { if (e instanceof globalThis.KeyboardEvent ? e.key === 'Escape' : !wrap.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', close)
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', close) }
  }, [open])
  return (
    <span className="note-wrap" ref={wrap}>
      <button type="button" className={className} aria-label={label} aria-expanded={open} onClick={() => setOpen(!open)}>{children}</button>
      <span className={open ? `note-pop${up ? ' note-pop--up' : ''}${align === 'start' ? ' note-pop--start' : ''}` : 'sr-only'} role="status">{open ? note : ''}</span>
    </span>
  )
}
