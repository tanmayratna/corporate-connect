const parts = (ts: number) => {
  const p = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', hour: 'numeric', minute: '2-digit', hour12: true, day: 'numeric', month: 'short', year: 'numeric',
  }).formatToParts(ts)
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
