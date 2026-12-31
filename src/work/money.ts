const two = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const whole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const sign = (n: number) => (n < 0 ? '−₹' : '₹')
export const inr = (n: number) => sign(n) + two.format(Math.abs(n))
export const inrShort = (n: number) => sign(n) + whole.format(Math.abs(n))
export const count = (n: number) => whole.format(n)
export const plural = (n: number, one: string, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`

/** "4,62,500.00" -> 462500. Returns NaN when it isn't a plain amount with at most two decimals. */
export const parseAmount = (text: string) => {
  const t = text.replace(/[,\s₹]/g, '')
  return /^\d+(\.\d{1,2})?$/.test(t) ? Number(t) : NaN
}

const ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const below100 = (n: number): string => (n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ''))
const spell = (n: number): string => {
  const out: string[] = []
  const take = (size: number, name: string) => { if (n >= size) { out.push(`${size === 10_000_000 ? spell(Math.floor(n / size)) : below100(Math.floor(n / size))} ${name}`); n %= size } }
  take(10_000_000, 'crore'); take(100_000, 'lakh'); take(1000, 'thousand'); take(100, 'hundred')
  if (n) out.push(below100(n))
  return out.join(' ')
}
/** Indian grouping: 462500 -> "Four lakh sixty-two thousand five hundred rupees". */
export function inWords(amount: number): string {
  const paiseTotal = Math.round(amount * 100)
  const rupees = Math.floor(paiseTotal / 100), paise = paiseTotal % 100
  const parts = []
  if (rupees) parts.push(`${spell(rupees)} ${rupees === 1 ? 'rupee' : 'rupees'}`)
  if (paise) parts.push(`${below100(paise)} paise`)
  const text = parts.join(' and ') || 'zero rupees'
  return text[0].toUpperCase() + text.slice(1)
}
