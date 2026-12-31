import type { ReactNode } from 'react'
import { BankIcon } from '@phosphor-icons/react'
import mark from '../assets/lumen-mark-on-dark.svg'
import type { Bank } from './banks'

export function BankLogo({ bank, onDark = false }: { bank: Bank; onDark?: boolean }): ReactNode {
  const tone = onDark ? ' logo--on-dark' : ''
  if (bank.id === 'lumen') return (
    <span className={`logo${tone}`}>
      <span className="logo__lumen" style={{ '--mark': `url("${mark}")` } as React.CSSProperties} />
      <span className="logo__word">Lumen Bank</span>
    </span>
  )
  if (bank.id === 'saffron') return (
    <span className={`logo${tone}`}>
      <span className="logo__tile"><BankIcon size={22} /></span>
      <span className="logo__names"><strong>{bank.name}</strong><small>Corporate Connect</small></span>
    </span>
  )
  return <span className={`logo logo--slot${tone}`}><span className="logo__names"><strong>Bank logo</strong><small>Corporate Connect</small></span></span>
}
