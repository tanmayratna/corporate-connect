/** A small slice of the RBI branch list, enough to search. */
export const BRANCHES: [name: string, ifsc: string][] = [
  ['Bank of Baroda, Navsari Main', 'BARB0NAVSAR'], ['Bank of Baroda, Navsari Station Road', 'BARB0NAVSTA'], ['Bank of Baroda, Navsari Lunsikui', 'BARB0LUNSIK'], ['Bank of Baroda, Surat Ring Road', 'BARB0RINGRO'],
  ['HDFC Bank, Surat Ghod Dod Road', 'HDFC0001234'], ['HDFC Bank, Surat Varachha', 'HDFC0000661'], ['HDFC Bank, Ahmedabad Navrangpura', 'HDFC0000118'],
  ['State Bank of India, Surat Main', 'SBIN0004512'], ['State Bank of India, Surat Udhna', 'SBIN0001045'], ['State Bank of India, Vapi GIDC', 'SBIN0002207'],
  ['ICICI Bank, Surat Adajan', 'ICIC0000331'], ['ICICI Bank, Navsari', 'ICIC0000518'], ['ICICI Bank, Mumbai Andheri', 'ICIC0000771'],
  ['Axis Bank, Surat Citylight', 'UTIB0000209'], ['Axis Bank, Coimbatore', 'UTIB0000612'], ['Punjab National Bank, Surat', 'PUNB0118400'], ['Kotak Mahindra Bank, Surat', 'KKBK0000660'],
]
const SHORT: Record<string, [short: string, full: string]> = { BARB: ['BoB', 'Bank of Baroda'], HDFC: ['HDFC', 'HDFC Bank'], SBIN: ['SBI', 'State Bank of India'], ICIC: ['ICICI', 'ICICI Bank'], UTIB: ['Axis', 'Axis Bank'], PUNB: ['PNB', 'Punjab National Bank'], KKBK: ['Kotak', 'Kotak Mahindra Bank'] }
export const bankOf = (ifsc: string) => SHORT[ifsc.slice(0, 4).toUpperCase()] ?? [ifsc.slice(0, 4), ifsc.slice(0, 4)]
export const branchOf = (ifsc: string) => BRANCHES.find(([, code]) => code === ifsc.trim().toUpperCase())
export const findBranches = (text: string) => { const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean); return words.length ? BRANCHES.filter(([n, c]) => words.every((w) => `${n} ${c}`.toLowerCase().includes(w))).slice(0, 6) : [] }
export type BankForm = { account: string; again: string; ifsc: string }
export const bankErrors = (f: BankForm) => ({
  account: !/^\d{9,18}$/.test(f.account) ? 'Enter the account number: 9 to 18 digits, no spaces.' : '',
  again: f.again !== f.account ? 'The two account numbers don’t match.' : '',
  ifsc: !branchOf(f.ifsc) ? (/^[A-Z]{4}O/i.test(f.ifsc.trim()) ? 'The fifth character is a zero, not the letter O.' : 'Pick a branch from the list. This IFSC isn’t on it.') : '',
})
/** Stand-in for the bank's name check: accounts ending in 9 belong to someone else, so both answers can be tried. */
export const nameAtBank = (name: string, account: string): { match: 'strong' | 'none'; owner: string } => {
  const clean = name.trim().toUpperCase()
  if (!account.endsWith('9')) return { match: 'strong', owner: clean }
  const words = clean.split(' ')
  return { match: 'none', owner: [...(words.length > 1 ? words.slice(0, -1) : words), 'INDUSTRIES'].join(' ') }
}
