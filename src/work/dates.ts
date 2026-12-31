import { CLOCK_SHIFT } from '../auth/format'

/** The sample bank's working day. Value dates are plain days: 'YYYY-MM-DD'. */
export const TODAY = '2026-12-31'
const DAY = 86_400_000
const utc = (day: string) => Date.parse(`${day}T00:00:00Z`)
export const addDays = (day: string, n: number) => new Date(utc(day) + n * DAY).toISOString().slice(0, 10)
export const daysFrom = (day: string) => Math.round((utc(day) - utc(TODAY)) / DAY)

const fmt = (day: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...o }).formatToParts(utc(day)).reduce<Record<string, string>>((a, p) => ({ ...a, [p.type]: p.value }), {})
const month = (m: string) => m.slice(0, 3)
export const shortDay = (day: string) => { const p = fmt(day, { day: 'numeric', month: 'short' }); return `${p.day} ${month(p.month)}` }
export const fullDay = (day: string) => { const p = fmt(day, { day: 'numeric', month: 'short', year: 'numeric' }); return `${p.day} ${month(p.month)} ${p.year}` }
export const paddedDay = (day: string) => { const p = fmt(day, { day: '2-digit', month: 'short', year: 'numeric' }); return `${p.day} ${month(p.month)} ${p.year}` }
export const weekDay = (day: string) => { const p = fmt(day, { weekday: 'short' }); return `${p.weekday}, ${fullDay(day)}` }
/** "Today, 31 Dec 2026" or "Mon, 4 Jan 2027". */
export const valueDay = (day: string) => (day === TODAY ? `Today, ${fullDay(day)}` : weekDay(day))
export const dueText = (day: string) => (day === TODAY ? 'Due today' : daysFrom(day) === 1 ? `Due tomorrow, ${shortDay(day)}` : `Due ${shortDay(day)}`)

/** A moment on the sample bank's calendar, e.g. at('2026-12-31', '10:42'), as a real timestamp. */
export const at = (day: string, time: string) => Date.parse(`${day}T${time.padStart(5, '0')}:00+05:30`) - CLOCK_SHIFT
