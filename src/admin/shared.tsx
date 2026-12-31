import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { CheckCircleIcon } from '@phosphor-icons/react'
import { formatDate } from '../auth/format'
import { Empty, LinkButton, Modal, Rows } from '../components/parts'
import { Button } from '../components/ui'
import { SubmitModal } from '../maker/SubmitModal'
import { PEOPLE } from '../work/matrix'
import { actor } from '../work/store'
import { WEEK } from './data'
import { otherAdmin } from './store'

export const second = () => PEOPLE[otherAdmin(actor())].name
/** Every admin change goes out the same way: password, code, then the second admin. */
export const SendModal = ({ title, sub, rows, cta = 'Send for approval', danger, now, onSend, onClose, children }: { title: string; sub: string; rows?: [string, ReactNode][]; cta?: string; danger?: boolean; now?: boolean; onSend: () => void; onClose: () => void; children?: ReactNode }) =>
  <SubmitModal title={title} sub={sub} saved="Nothing changed." cta={cta} busyText={now ? 'Working' : 'Sending'} danger={danger} onClose={onClose} onOk={onSend} rows={[...(now ? [['Takes effect', 'Right away'] as [string, ReactNode]] : [['Goes to', `${second()}, second admin`] as [string, ReactNode]]), ...(rows ?? []), ...(now ? [] : [['Expires', formatDate(Date.now() + WEEK)] as [string, ReactNode]])]}>{children}</SubmitModal>
export const StopModal = ({ title, children, onClose, action }: { title: string; children: ReactNode; onClose: () => void; action?: ReactNode }) => <Modal title={title} sub={children} onClose={onClose} footer={<><Button size="md" hierarchy="secondary" onClick={onClose}>{action ? 'Cancel' : 'Close'}</Button>{action}</>} />
export const Sent = ({ id, children, rows, back, backText }: { id: string; children: ReactNode; rows: [string, ReactNode][]; back: string; backText: string }) => (
  <><section className="card"><Empty tone="success" icon={<CheckCircleIcon size={24} />} title={`Sent to ${second()} for approval`}>{children}</Empty></section>
    <section className="card"><h2>What you sent</h2><Rows items={[...rows, ['Status', 'Waiting for a second admin'], ['Change reference', id]]} /></section>
    <div className="page__foot"><span /><div className="row-actions"><LinkButton size="lg" to={`/admin/changes/${id}`}>View change</LinkButton><LinkButton size="lg" hierarchy="primary" to={back}>{backText}</LinkButton></div></div></>
)
export const ViewChange = ({ id }: { id: string }) => <Link className="btn btn--link btn--sm" to={`/admin/changes/${id}`}>View change</Link>
