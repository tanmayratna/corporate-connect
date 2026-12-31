import { useId, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { MagnifyingGlassIcon } from '@phosphor-icons/react'
import { Input } from '../components/ui'
import { bankErrors, branchOf, findBranches } from '../work/banks'
import type { BankForm } from '../work/banks'

/** Account number typed twice, and an IFSC that can be searched by bank and branch. */
export function BankFields({ value, onChange, tried }: { value: BankForm; onChange: (patch: Partial<BankForm>) => void; tried: boolean }) {
  const [open, setOpen] = useState(false), [at, setAt] = useState(0)
  const id = useId(), list = findBranches(value.ifsc), branch = branchOf(value.ifsc)
  const e = tried ? bankErrors(value) : { account: '', again: '', ifsc: '' }
  const digits = (v: string) => v.replace(/\D/g, '').slice(0, 18)
  const pick = (code: string) => { onChange({ ifsc: code }); setOpen(false) }
  const keys = (k: KeyboardEvent) => {
    if (!list.length) return
    if (k.key === 'ArrowDown' || k.key === 'ArrowUp') { k.preventDefault(); setOpen(true); setAt((at + (k.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length) }
    else if (k.key === 'Enter' && open && !branch && list[at]) { k.preventDefault(); pick(list[at][1]) } else if (k.key === 'Escape' && open) { k.preventDefault(); setOpen(false) }
  }
  const show = open && !branch && list.length > 0
  return (
    <>
      <div className="cols">
        <Input label="Account number" placeholder="Enter account number" inputMode="numeric" autoComplete="off" value={value.account} error={e.account || undefined} onChange={(ev) => onChange({ account: digits(ev.target.value) })} />
        <Input label="Confirm account number" placeholder="Enter it again" inputMode="numeric" autoComplete="off" value={value.again} onPaste={(ev) => ev.preventDefault()} error={(value.again.length >= value.account.length && value.again && value.again !== value.account) ? 'The two account numbers don’t match.' : e.again || undefined} hint="Type it, don’t paste it" onChange={(ev) => onChange({ again: digits(ev.target.value) })} />
      </div>
      <div className="combo" onBlur={(ev) => { if (!ev.currentTarget.contains(ev.relatedTarget)) setOpen(false) }}>
        <Input label="IFSC" placeholder="Search bank and branch, or type the IFSC" role="combobox" autoComplete="off" aria-expanded={show} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={show ? `${id}-${at}` : undefined}
          value={value.ifsc} error={e.ifsc || undefined} hint={branch ? branch[0] : 'We check it against the RBI list'} trailing={<MagnifyingGlassIcon size={16} />} onFocus={() => setOpen(true)} onKeyDown={keys} onChange={(ev) => { onChange({ ifsc: ev.target.value }); setOpen(true); setAt(0) }} />
        <div id={`${id}-l`} role="listbox" aria-label="Branches" className="combo__list" hidden={!show}>{list.map(([name, code], i) => <button key={code} id={`${id}-${i}`} type="button" role="option" tabIndex={-1} aria-selected={i === at} onPointerMove={() => setAt(i)} onPointerDown={(ev) => ev.preventDefault()} onClick={() => pick(code)}><strong>{name}</strong><small>{code}</small></button>)}</div>
      </div>
    </>
  )
}
