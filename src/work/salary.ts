import { inr } from './money'

/** One line of a salary file. Text stays exactly as it came, so a fix can always be undone. */
export type Row = { row: number; id: string; name: string; account: string; ifsc: string; amount: string; remarks: string }
export type Field = 'Employee ID' | 'Name' | 'Account number' | 'IFSC' | 'Amount'
export type Problem = { row: number; field: Field; text: string }
export type Checked = { problems: Map<number, Problem>; warnings: Map<number, string>; readyTotal: number; problemTotal: number; readyCount: number }

export const COLUMNS = ['Employee ID', 'Name', 'Account number', 'IFSC', 'Amount', 'Remarks']
export const MAX_ROWS = 10_000
export const MAX_BYTES = 5 * 1024 * 1024
const ACCOUNT_LENGTH: Record<string, [string, number]> = { HDFC: ['HDFC', 14], SBIN: ['SBI', 11], ICIC: ['ICICI', 12], BARB: ['Bank of Baroda', 14], PUNB: ['PNB', 16], UBIN: ['Union Bank', 15], KKBK: ['Kotak', 10] }
/** Branches the RBI list marks as merged. */
const CLOSED = new Set(['CORP0000318'])

export const rowAmount = (r: Row) => { const n = Number(r.amount.replace(/[,₹\s]/g, '')); return r.amount.trim() && Number.isFinite(n) ? n : NaN }

function findProblem(r: Row, sameId: number | undefined): Omit<Problem, 'row'> | null {
  if (!r.id.trim()) return { field: 'Employee ID', text: 'Employee ID is blank' }
  if (sameId) return { field: 'Employee ID', text: `Same employee as row ${sameId}` }
  if (!r.name.trim()) return { field: 'Name', text: 'Name is blank' }
  const ifsc = r.ifsc.trim().toUpperCase()
  if (!ifsc) return { field: 'IFSC', text: 'IFSC is blank' }
  if (CLOSED.has(ifsc)) return { field: 'IFSC', text: 'This branch has merged; the IFSC is closed' }
  if (/^[A-Z]{4}O/.test(ifsc) || /\dO|O\d/.test(ifsc.slice(4))) return { field: 'IFSC', text: `${ifsc} has the letter O in place of a zero` }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { field: 'IFSC', text: `${ifsc} isn’t an 11-character IFSC` }
  if (!r.account.trim()) return { field: 'Account number', text: 'Account number is blank' }
  if (/\s/.test(r.account.trim())) return { field: 'Account number', text: `Has spaces: ${r.account.trim()}` }
  if (!/^\d+$/.test(r.account.trim())) return { field: 'Account number', text: 'Has characters that aren’t digits' }
  const digits = r.account.trim().length
  const bank = ACCOUNT_LENGTH[ifsc.slice(0, 4)]
  if (bank && digits !== bank[1]) return { field: 'Account number', text: `${digits} digits; ${bank[0]} accounts have ${bank[1]}` }
  if (!bank && (digits < 9 || digits > 18)) return { field: 'Account number', text: `${digits} digits; accounts have 9 to 18` }
  if (!r.amount.trim()) return { field: 'Amount', text: 'Amount is blank' }
  const amount = rowAmount(r)
  if (Number.isNaN(amount)) return { field: 'Amount', text: `“${r.amount}” isn’t an amount` }
  if (amount <= 0) return { field: 'Amount', text: `${inr(amount)} can’t be paid` }
  return null
}

export function checkRows(rows: Row[]): Checked {
  const byId = new Map<string, number[]>(), byAccount = new Map<string, number[]>()
  for (const r of rows) {
    const id = r.id.trim().toUpperCase(), acc = r.account.trim()
    if (id) byId.set(id, [...(byId.get(id) ?? []), r.row])
    if (acc) byAccount.set(acc, [...(byAccount.get(acc) ?? []), r.row])
  }
  const amounts = rows.map(rowAmount).filter((n) => n > 0).sort((a, b) => a - b)
  const usual = amounts[Math.floor(amounts.length / 2)] ?? 0
  const out: Checked = { problems: new Map(), warnings: new Map(), readyTotal: 0, problemTotal: 0, readyCount: 0 }
  for (const r of rows) {
    const twin = byId.get(r.id.trim().toUpperCase())?.find((n) => n !== r.row)
    const problem = findProblem(r, twin)
    const amount = rowAmount(r) || 0
    if (problem) { out.problems.set(r.row, { row: r.row, ...problem }); out.problemTotal += Math.max(0, amount); continue }
    out.readyCount++; out.readyTotal += amount
    const shared = byAccount.get(r.account.trim())?.find((n) => n !== r.row)
    if (shared) out.warnings.set(r.row, `Same account as row ${shared}`)
    else if (rows.length >= 10 && amount >= usual * 3) out.warnings.set(r.row, `${Math.floor(amount / usual)} times the usual salary in this file`)
  }
  return out
}

/* ---- Reading files ---- */
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [[]]
  let cell = '', quoted = false
  const src = text.replace(/^\uFEFF/, '')
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (quoted) { if (c === '"' && src[i + 1] === '"') { cell += '"'; i++ } else if (c === '"') quoted = false; else cell += c }
    else if (c === '"') quoted = true
    else if (c === ',') { rows.at(-1)!.push(cell); cell = '' }
    else if (c === '\n') { rows.at(-1)!.push(cell.replace(/\r$/, '')); cell = ''; rows.push([]) }
    else cell += c
  }
  rows.at(-1)!.push(cell)
  return rows.filter((r) => r.some((c) => c.trim()))
}

/** Reads the first sheet of an .xlsx file: a zip of XML parts, unpacked by the browser itself. */
export async function parseXlsx(file: Blob): Promise<string[][]> {
  const buf = await file.arrayBuffer(), view = new DataView(buf), bytes = new Uint8Array(buf)
  let end = buf.byteLength - 22
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--
  if (end < 0) throw new Error('not a zip')
  const parts = new Map<string, { method: number; size: number; offset: number }>()
  for (let i = 0, p = view.getUint32(end + 16, true); i < view.getUint16(end + 10, true); i++) {
    const nameLen = view.getUint16(p + 28, true)
    parts.set(new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen)), { method: view.getUint16(p + 10, true), size: view.getUint32(p + 20, true), offset: view.getUint32(p + 42, true) })
    p += 46 + nameLen + view.getUint16(p + 30, true) + view.getUint16(p + 32, true)
  }
  const read = async (name: string) => {
    const f = parts.get(name)
    if (!f) return null
    const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true)
    const body = new Blob([bytes.slice(start, start + f.size)])
    const text = f.method === 8 ? await new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : await body.text()
    return new DOMParser().parseFromString(text, 'text/xml')
  }
  const text = (el: Element) => [...el.getElementsByTagName('t')].map((t) => t.textContent).join('')
  const strings = [...((await read('xl/sharedStrings.xml'))?.getElementsByTagName('si') ?? [])].map(text)
  const sheet = await read([...parts.keys()].filter((n) => /^xl\/worksheets\/[^/]+\.xml$/.test(n)).sort()[0] ?? '')
  if (!sheet) throw new Error('no sheet')
  const table = [...sheet.getElementsByTagName('row')].map((r) => {
    const cells: string[] = []
    for (const c of r.getElementsByTagName('c')) {
      const col = [...(c.getAttribute('r') ?? '').replace(/\d/g, '')].reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1
      const value = c.getElementsByTagName('v')[0]?.textContent ?? ''
      cells[col < 0 ? cells.length : col] = c.getAttribute('t') === 's' ? (strings[Number(value)] ?? '') : c.getAttribute('t') === 'inlineStr' ? text(c) : value
    }
    return Array.from(cells, (c) => c ?? '')
  })
  return table.filter((r) => r.some((c) => c.trim()))
}

export type ReadResult = { ok: true; rows: Row[] } | { ok: false; short: string; text: string }
export function readTable(table: string[][], fileName: string): ReadResult {
  const head = (table[0] ?? []).map((h) => h.trim().toLowerCase())
  const need = COLUMNS.slice(0, 5)
  const missing = need.filter((c) => !head.includes(c.toLowerCase()))
  if (!table.length) return { ok: false, short: `${fileName} is empty. Add your rows and drop it again.`, text: 'There are no rows in it. Copy your rows into the template and upload it again.' }
  if (missing.length) {
    const several = missing.length > 1
    return { ok: false, short: `${fileName} is missing ${several ? 'some columns' : 'a column'}. Fix it and drop it again.`, text: `It has ${head.length} columns and the salary template has ${COLUMNS.length}: the ${missing.join(', ')} column${several ? 's are' : ' is'} missing. Copy your rows into the template and upload it again.` }
  }
  const body = table.slice(1)
  if (!body.length) return { ok: false, short: `${fileName} has no rows. Add them and drop it again.`, text: 'It only has the column names. Copy your rows into the template and upload it again.' }
  if (body.length > MAX_ROWS) return { ok: false, short: `${fileName} has too many rows. Split it and drop it again.`, text: `It has ${body.length.toLocaleString('en-IN')} rows and a file can have up to 10,000. Split it into two files.` }
  const col = COLUMNS.map((c) => head.indexOf(c.toLowerCase()))
  return { ok: true, rows: body.map((cells, i) => { const v = col.map((c) => (c < 0 ? '' : (cells[c] ?? '').trim())); return { row: i + 1, id: v[0], name: v[1], account: v[2], ifsc: v[3], amount: v[4], remarks: v[5] } }) }
}
/** Text cells that start with = + - @ would run as formulas in a spreadsheet, so they get a leading quote mark. */
export const csvCell = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? `'${v}` : v).replace(/"/g, '""')}"`
export const toCsv = (rows: Row[]) => [COLUMNS, ...rows.map((r) => [r.id, r.name, r.account, r.ifsc, r.amount, r.remarks])].map((r) => r.map(csvCell).join(',')).join('\r\n')
export const fingerprint = (rows: Row[]) => rows.map((r) => [r.id, r.account, r.ifsc, r.amount].join('|')).sort().join('\n')

/* ---- The sample December file: 812 rows, 14 to fix, 3 warnings ---- */
const FIRST = ['Aarti', 'Bhavesh', 'Chirag', 'Divya', 'Geeta', 'Harish', 'Jignesh', 'Komal', 'Lalit', 'Mehul', 'Nisha', 'Paresh', 'Rekha', 'Sanjay', 'Tejal', 'Umesh', 'Varsha', 'Yogesh', 'Zeenat']
const LAST = ['Shah', 'Modi', 'Rana', 'Nair', 'Kulkarni', 'Pandey', 'Vasava', 'Parmar', 'Chauhan', 'Solanki', 'Gamit', 'Tandel', 'Rathod']
const BANKS: [string, number][] = [['HDFC0001234', 14], ['SBIN0004512', 11], ['ICIC0000771', 12], ['BARB0NAVSAR', 14], ['PUNB0118400', 16]]
const SPECIAL: Record<number, Partial<Row>> = {
  1: { id: 'ST-0101', name: 'Aarti Shah', amount: '24500' }, 2: { id: 'ST-0102', name: 'Bhavesh Modi', amount: '31200' },
  14: { id: 'ST-0114', name: 'Chetan Rana', amount: '18900' }, 15: { id: 'ST-0115', name: 'Divya Nair', amount: '22750' },
  63: { id: 'ST-0163', name: 'Farhan Ali', amount: '14600' }, 64: { id: 'ST-0164', name: 'Geeta Kulkarni', amount: '27300' },
  98: { id: 'ST-0198', name: 'Harish Pandey', amount: '16400' }, 289: { id: 'ST-0389', name: 'Pooja Sinha', amount: '14900' },
  372: { id: 'ST-0472', name: 'Sneha Iyer', amount: '17200' }, 555: { id: 'ST-0655', name: 'Rohit Verma', amount: '15900' },
  616: { id: 'ST-0716', name: 'Manoj Gupta', amount: '14300' },
  37: { id: 'ST-2037', name: 'Ramesh Patil', ifsc: 'SBIN00O4512', account: '30218845671', amount: '17400' },
  112: { id: 'ST-2112', name: 'Sunita Rawal', ifsc: 'HDFC0001234', account: '501002345', amount: '16800' },
  205: { id: 'ST-2205', name: 'Imran Shaikh', amount: '' },
  318: { id: 'ST-2318', name: 'Kavita Joshi', ifsc: 'CORP0000318', account: '520101234567', amount: '21250' },
  402: { id: 'ST-1150', name: 'Deepak Yadav', amount: '15900' }, 517: { id: 'ST-1150', name: 'Deepak Yadav', amount: '15900' },
  588: { id: 'ST-2588', name: 'Lata Mishra', amount: '0' },
  641: { id: 'ST-2641', name: 'Nitin Desai', ifsc: 'KKBK0000451', account: '5010 0234 5678', amount: '19600' },
  655: { id: 'ST-2655', name: 'Asha Tandel', ifsc: 'SBIN004512', amount: '22400' },
  689: { id: 'ST-2689', name: 'Vijay Gamit', ifsc: 'ICIC0000771', account: '77100451', amount: '24150' },
  703: { id: 'ST-2703', name: 'Rubina Khan', ifsc: '', amount: '21800' },
  744: { id: 'ST-2744', name: 'Suresh Vasava', ifsc: 'BARB0NAVSAR', account: '2378020001119A', amount: '23600' },
  768: { id: 'ST-2768', name: 'Meera Solanki', ifsc: 'PUNB0118400', account: '', amount: '20900' },
  801: { id: 'ST-2801', name: 'Kiran Parmar', ifsc: 'HDFCO001234', amount: '22500' },
  212: { id: 'ST-2212', name: 'Mahesh Rathod', ifsc: 'SBIN0004512', account: '30299173391', amount: '22500' },
  640: { id: 'ST-2640', name: 'Dinesh Rathod', ifsc: 'SBIN0004512', account: '30299173391', amount: '21000' },
  405: { id: 'ST-2405', name: 'Anjali Mehta', amount: '58000' },
}
const FAULTY = [37, 112, 205, 318, 402, 517, 588, 641, 655, 689, 703, 744, 768, 801]
const READY_TOTAL = 13_610_400
export function sampleRows(): Row[] {
  const rows: Row[] = Array.from({ length: 812 }, (_, i) => {
    const n = i + 1
    const [ifsc, len] = BANKS[(n * 7) % BANKS.length]
    return { row: n, id: `ST-${String(n + (n < 1000 ? 100 : 0)).padStart(4, '0')}`, name: `${FIRST[(n * 5) % FIRST.length]} ${LAST[(n * 11) % LAST.length]}`, ifsc, account: String(3_000_000 + n * 7919).padStart(len, '5'), amount: '', remarks: 'December salary', ...SPECIAL[n] }
  })
  // Spread what's left of the ready total over the ordinary rows, in steps of ₹50.
  const plain = rows.filter((r) => !SPECIAL[r.row])
  let left = READY_TOTAL - rows.filter((r) => SPECIAL[r.row] && !FAULTY.includes(r.row)).reduce((n, r) => n + Number(r.amount), 0)
  plain.forEach((r, i) => {
    const rest = plain.length - i
    const pay = rest === 1 ? left : Math.round((left / rest + (((r.row * 37) % 81) - 40) * 60) / 50) * 50
    r.amount = String(pay); left -= pay
  })
  return rows
}
/** What the bank says about a few of the sample employees when it runs the file. */
export const BANK_REPLIES: Record<string, { status: 'Failed at bank' | 'Returned'; reason: string; needsAccount: boolean }> = {
  'ST-0114': { status: 'Failed at bank', reason: 'Account closed. Ask Chetan for a new account.', needsAccount: true },
  'ST-0198': { status: 'Failed at bank', reason: 'Account frozen by the beneficiary’s bank', needsAccount: true },
  'ST-0472': { status: 'Failed at bank', reason: 'Account frozen by the beneficiary’s bank', needsAccount: true },
  'ST-0655': { status: 'Failed at bank', reason: 'The beneficiary’s bank didn’t respond in time', needsAccount: false },
  'ST-0163': { status: 'Returned', reason: 'Name doesn’t match the account. Returned 2 Jan, 11:20 am', needsAccount: false },
  'ST-0389': { status: 'Returned', reason: 'Beneficiary’s bank was offline. Returned 2 Jan, 11:20 am', needsAccount: false },
  'ST-0716': { status: 'Returned', reason: 'Beneficiary’s bank was offline. Returned 2 Jan, 11:20 am', needsAccount: false },
}
