import type { ReactNode } from 'react'
import { formatTime, formatShortDate } from '../auth/format'
import { shortDay, TODAY } from '../work/dates'
import { first, initials, PEOPLE } from '../work/matrix'
import type { PersonId, Rule } from '../work/matrix'
import { itemRule } from '../work/store'
import type { Item } from '../work/types'

type State = 'done' | 'now' | 'next' | 'bad' | 'off'
type Node = { who: string; role: string; tag?: string; state: State; status: string; when?: string }
const when = (ts: number) => { const d = formatShortDate(ts); return d === shortDay(TODAY) ? formatTime(ts) : `${d}, ${formatTime(ts)}` }

/** What each person on the path sees. `draft` is a payment that hasn't been submitted yet. */
function build(item: Item, me: PersonId | null, draft: boolean, rule: Rule) {
  const directors = rule.steps[1]?.who ?? []
  const group = directors.length > 1
  const over = ['withdrawn', 'expired', 'cancelled'].includes(item.status)
  const checkerApproval = item.approvals.find((a) => a.step === 0)
  const d = item.decision
  const checkerId: PersonId = rule.steps[0].who.length === 1 ? rule.steps[0].who[0] : !checkerApproval && me && me !== item.maker && rule.steps[0].who.includes(me) ? me : checkerApproval?.who ?? (item.maker === 'arjun' ? 'neha' : d && item.step === 0 ? d.by : 'arjun')
  const maker: Node = draft ? { who: PEOPLE[item.maker].name, role: PEOPLE[item.maker].role, tag: 'Start', state: 'now', status: 'Submitting', when: 'Now' }
    : item.status === 'sentback' ? { who: PEOPLE[item.maker].name, role: item.maker === me ? 'You' : 'Maker', tag: 'Start', state: 'now', status: 'Your turn', when: 'Edit and resubmit' }
      : { who: PEOPLE[item.maker].name, role: item.maker === me ? (PEOPLE[item.maker].role === 'Maker' ? 'Maker' : me === 'priya' ? 'You' : 'You, as maker') : PEOPLE[item.maker].role, tag: 'Start', state: 'done', status: item.status === 'withdrawn' ? 'Withdrew' : item.reset ? 'Edited' : 'Submitted', when: when(item.status === 'withdrawn' ? item.settledAt! : item.submittedAt) }
  if (item.status === 'sentback' && item.maker !== me) maker.status = 'Editing'

  const person = (who: PersonId, step: number, tag?: string): Node => {
    const base = { who: PEOPLE[who].name, role: who === me ? 'You' : PEOPLE[who].role, tag }
    const mine = item.approvals.find((a) => a.who === who && a.step === step)
    if (mine) return { ...base, state: 'done', status: 'Approved', when: `${when(mine.at)}${mine.by === 'dsc' && who === me ? ' · DSC' : ''}` }
    if (draft) return { ...base, state: 'next', status: 'Next', when: step ? 'After Arjun' : 'After you submit' }
    if (d?.by === who && item.status === 'rejected') return { ...base, state: 'bad', status: 'Rejected', when: when(d.at) }
    if (d?.by === who && item.status === 'sentback') return { ...base, state: 'next', status: 'Next', when: `Sent back ${when(d.at)}` }
    if (item.status !== 'waiting') return { ...base, state: 'off', status: item.status === 'sentback' ? 'Next' : 'Not needed', when: item.status === 'expired' && step === 0 ? 'Expired' : undefined }
    if (item.awayUntil && step === 0) return { ...base, state: 'off', status: 'Away', when: `Until ${item.awayUntil}` }
    if (item.step > step) return { ...base, state: 'off', status: 'Not needed' }
    if (item.step < step) return { ...base, state: 'next', status: 'Next', when: `After ${item.approvals.length || me !== 'arjun' ? first(checkerId) : 'you'}` }
    if (who === me) return { ...base, state: 'now', status: 'Your turn', when: 'Now' }
    if (group && step === 1) return { ...base, state: 'next', status: 'Next', when: item.askedAt ? `Asked ${when(item.askedAt)}` : undefined }
    return { ...base, state: 'now', status: 'Reviewing', when: `Asked ${when(item.askedAt ?? item.submittedAt)}` }
  }
  const bankRole = item.kind === 'salary' ? 'Pays salaries' : item.kind === 'payee' ? 'Saves it' : item.kind === 'sweep' ? 'Moves the money' : 'Sends it'
  const bank: Node = { who: 'Lumen Bank', role: bankRole, tag: 'End', ...((): Pick<Node, 'state' | 'status' | 'when'> => {
    if (item.status === 'paid') return { state: 'done', status: item.kind === 'payee' ? 'Added' : item.kind === 'sweep' ? 'Moved' : 'Paid', when: when(item.settledAt ?? item.approvals.at(-1)!.at) }
    if (item.status === 'sending') return { state: 'now', status: 'Sending', when: 'Now' }
    if (item.status === 'returned') return { state: 'bad', status: 'Returned', when: when(item.settledAt!) }
    if (item.status === 'failed') return { state: 'bad', status: 'Failed', when: when(item.settledAt!) }
    if (item.status === 'rejected') return { state: 'off', status: item.kind === 'sweep' ? 'Nothing changed' : 'Not sent' }
    if (over) return { state: 'off', status: 'Not needed' }
    if (item.valueDate && item.valueDate > TODAY && (draft || item.status !== 'sentback')) return { state: 'next', status: 'Next', when: `On ${shortDay(item.valueDate)}` }
    return { state: 'next', status: 'Next', when: group ? `When ${rule.steps[1].need} approve` : 'After approval' }
  })() }
  return { maker, checker: person(checkerId, 0, 'Step 1'), single: directors.length === 1 ? person(directors[0], 1, 'Step 2') : null, group: group ? directors.map((p) => person(p, 1)) : null, need: rule.steps[1]?.need ?? 0, got: item.approvals.filter((a) => a.step === 1).length, bank, asked: draft || item.step === 0 }
}

const Box = ({ n, row }: { n: Node; row?: boolean }) => (
  <div className={`node node--${n.state}${row ? ' node--row' : ''}`}>
    <span className="node__who"><i aria-hidden="true">{initials(n.who)}</i><span><b>{n.who}</b><small>{n.role}</small></span>{n.tag && <em>{n.tag}</em>}</span>
    <span className="node__state"><b>{n.status}</b>{n.when && <small>{n.when}</small>}</span>
  </div>
)
const Line = ({ on }: { on?: boolean }) => <span className={`path__line${on ? ' is-on' : ''}`} aria-hidden="true" />

export function ApprovalPath({ item, me, draft, title = 'Who approves', rule, preview, children }: { preview?: Rule; item: Item; me: PersonId | null; draft?: boolean; title?: string; rule?: string; children?: ReactNode }) {
  const p = build(item, me, !!draft, preview ?? itemRule(item))
  const curve = (to: number) => `M0 90 C 14 90, 14 ${to}, 28 ${to}`
  const ys = p.group?.length === 2 ? [60, 120] : [30, 90, 150]
  return (
    <section className="card card--roomy">
      <div><h2>{title}</h2><p>{rule ?? itemRule(item).text}</p></div>
      <div className="path-wrap"><div className={`path${p.group ? ' path--group' : ''}`}>
        <Box n={p.maker} /><Line on={p.maker.state === 'done'} /><Box n={p.checker} />
        {p.single && <><Line on={p.checker.state === 'done'} /><Box n={p.single} /></>}
        {p.group && <>
          <svg className="path__fan" width="28" height="180" viewBox="0 0 28 180" aria-hidden="true">{p.group.map((g, i) => <path key={g.who} d={curve(ys[i])} className={g.state === 'done' ? 'is-done' : g.state === 'now' ? 'is-now' : ''} />)}</svg>
          <div className="path__group"><p>{p.asked ? 'Step 2 · asked at the same time' : 'Asked at the same time'}</p>{p.group.map((g) => <Box key={g.who} n={g} row />)}</div>
          <svg className="path__fan path__fan--end" width="28" height="180" viewBox="0 0 28 180" aria-hidden="true">{p.group.map((g, i) => <path key={g.who} d={curve(ys[i])} className={g.state === 'done' ? 'is-done' : ''} />)}</svg>
          <div className="path__ring"><svg width="44" height="44" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" /><circle cx="22" cy="22" r="18" className="is-on" pathLength={p.need} strokeDasharray={`${Math.min(p.got, p.need)} ${p.need}`} /></svg><b>{p.got}/{p.need}</b><small>{p.need === p.group.length ? (p.need === 2 ? 'Both' : `All ${p.need}`) : `Any ${p.need} of ${p.group.length}`}</small></div>
        </>}
        <Line on={p.bank.state === 'done' || p.bank.state === 'now'} /><Box n={p.bank} />
      </div></div>
      {children}
    </section>
  )
}
