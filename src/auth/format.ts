/** The sample bank lives on one day: its clock starts at 2:41 pm on Thursday 31 December 2026 (IST) and runs from there. */
export const CLOCK_SHIFT = import.meta.env.MODE === 'test' ? 0 : Date.parse('2026-12-31T14:41:00+05:30') - Date.now()

const parts = (ts: number) => {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'short', year: 'numeric',
  }).formatToParts(ts + CLOCK_SHIFT)
  const get = (t: string) => p.find((x) => x.type === t)?.value ?? ''
  const hour = String(Number(get('hour')) % 12 || 12)
  return { time: `${hour}:${get('minute')} ${get('dayPeriod').toLowerCase()}`, day: get('day'), month: get('month').slice(0, 3), year: get('year') }
}
export const formatTime = (ts: number) => parts(ts).time
export const formatDate = (ts: number) => { const p = parts(ts); return `${p.day} ${p.month} ${p.year}` }
export const formatShortDate = (ts: number) => { const p = parts(ts); return `${p.day} ${p.month}` }
export const formatTimeDate = (ts: number) => `${formatTime(ts)}, ${formatDate(ts)}`
export const formatStamp = (ts: number) => `${formatTimeDate(ts)} IST`
export const formatCountdown = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export const partOfDay = () => { const t = formatTime(Date.now()), hour = (Number(t.split(':')[0]) % 12) + (t.endsWith('pm') ? 12 : 0); return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening' }
