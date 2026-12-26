import type { Account, Bill, Ledger, Question, Tx, Vault } from './types'

/* ————— Jalali calendar on plain strings ————— */
declare global { interface Window { LEDGER: Ledger; BankImport: any } }
const p2 = (n: number) => String(n).padStart(2, '0')
export const iso = (y: number, m: number, d: number) => `${y}-${p2(m)}-${p2(d)}`
export const parts = (s: string) => s.split('-').map(Number) as [number, number, number]
const leap = (y: number) => [1, 5, 9, 13, 17, 22, 26, 30].includes(((y % 33) + 33) % 33)
export const monthLength = (y: number, m: number) => (m <= 6 ? 31 : m <= 11 ? 30 : leap(y) ? 30 : 29)
export const todayOf = (l: Ledger) => l.meta.today ?? (window.BankImport.today() as string)
export function shiftMonth(ym: string, delta: number): string {
  const [y, m] = ym.split('-').map(Number), n = y * 12 + m - 1 + delta
  return `${Math.floor(n / 12)}-${p2((n % 12) + 1)}`
}
/** `day` of a month, clamped to its length. */
export function dayIn(ym: string, day: number): string {
  const [y, m] = ym.split('-').map(Number)
  return iso(y, m, Math.min(day, monthLength(y, m)))
}
function serial(s: string): number {
  const [y, m, d] = parts(s)
  let n = d + (m <= 7 ? (m - 1) * 31 : 186 + (m - 7) * 30)
  for (let k = 1400; k < y; k++) n += leap(k) ? 366 : 365
  return n
}
export const daysBetween = (a: string, b: string) => serial(b) - serial(a)
/** 0 = Saturday. 1 Farvardin 1400 was a Sunday. */
export const weekday = (s: string) => (serial(s) + 7 * 60) % 7
export function addDays(s: string, n: number): string {
  let [y, m, d] = parts(s); d += n
  while (d < 1) { m--; if (m < 1) { m = 12; y-- } d += monthLength(y, m) }
  while (d > monthLength(y, m)) { d -= monthLength(y, m); m++; if (m > 12) { m = 1; y++ } }
  return iso(y, m, d)
}

/* ————— text ————— */
const MONTHS = ['فروردین', 'اردیبهشت', 'خرداد', 'تیر', 'مرداد', 'شهریور', 'مهر', 'آبان', 'آذر', 'دی', 'بهمن', 'اسفند']
const WEEK = ['شنبه', 'یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه']
export const fa = (n: number, d = 0) => n.toLocaleString('fa-IR', { maximumFractionDigits: d })
const plain = (n: number) => n.toLocaleString('fa-IR', { useGrouping: false })
export const monthName = (ym: string) => MONTHS[Number(ym.slice(5, 7)) - 1]
export const monthLong = (ym: string) => `${monthName(ym)} ${plain(Number(ym.slice(0, 4)))}`
export const dayLabel = (s: string) => `${plain(parts(s)[2])} ${monthName(s)}`
export const longDate = (s: string) => `${WEEK[weekday(s)]} ${dayLabel(s)} ${plain(parts(s)[0])}`
const sign = (n: number) => (n < 0 ? 'منفی ' : '')
/** Reads like people say it: ۲۲٫۵ میلیون */
export function money(n: number): string {
  const a = Math.abs(n)
  if (a >= 999.5e6) return `${sign(n)}${fa(a / 1e9, 2)} میلیارد`
  if (a >= 999.5e3) return `${sign(n)}${fa(a / 1e6, 1)} میلیون`
  if (a >= 1e3) return `${sign(n)}${fa(a / 1e3)} هزار`
  return `${sign(n)}${fa(a)}`
}
export const exact = (n: number) => `${sign(n)}${fa(Math.abs(n))}`
export const signed = (n: number) => (n > 0 ? '+' : '') + money(n)
export const percent = (r: number) => `${fa(Math.round(r * 100))}٪`

/* ————— what counts as spending ————— */
export const INTERNAL = 'انتقال داخلی', INCOME = 'درآمد', INVEST = 'پس‌انداز و سرمایه', PEOPLE = 'انتقال به دیگران', UNKNOWN = 'نامشخص'
const NOT_SPENDING = new Set([INTERNAL, INCOME, INVEST])
export const isSpend = (t: Tx) => t.amount < 0 && !NOT_SPENDING.has(t.category)
const monthOf = (t: Tx) => t.date.slice(0, 7)
const sum = <T,>(a: T[], f: (x: T) => number) => a.reduce((s, x) => s + f(x), 0)
const median = (a: number[]) => {
  if (!a.length) return 0
  const s = [...a].sort((x, y) => x - y), m = s.length >> 1
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2
}
/** Months before the current one that have spending, oldest first. */
export function fullMonths(l: Ledger, max = 12): string[] {
  const cur = todayOf(l).slice(0, 7)
  return [...new Set(l.transactions.filter(isSpend).map(monthOf))].filter((m) => m < cur).sort().slice(-max)
}

const COLORS: Record<string, string> = {
  'خانه': '#5a8eee', 'خوراک': '#d47421', 'رستوران و کافه': '#d76395', 'رفت‌وآمد': '#a98f20', 'قبض و اینترنت': '#1ea1ba', 'اشتراک': '#a078e0',
  'خرید': '#c46abd', 'سلامت': '#65a53a', 'شخصی': '#df655f', 'سفر': '#30a68d', 'کارمزد': '#8494a2', [PEOPLE]: '#7d8894', [UNKNOWN]: '#f0b429', [INCOME]: '#3ce8ae', [INVEST]: '#30a68d', [INTERNAL]: '#6b7883',
}
const SERIES = ['#d76395', '#a98f20', '#a078e0', '#30a68d', '#5a8eee', '#65a53a', '#1ea1ba', '#d47421']
export const colorOf = (c: string) => COLORS[c] ?? SERIES[[...c].reduce((h, x) => (h * 31 + x.charCodeAt(0)) >>> 0, 0) % SERIES.length]

/* ————— net worth, vaults ————— */
export const holdingValue = (h: { quantity: number; price: number }) => h.quantity * h.price
export const netWorth = (l: Ledger) => sum(l.accounts, (a) => a.balance) + sum(l.holdings, holdingValue)
export function vaultValue(l: Ledger, v: Vault): number {
  const h = l.holdings.find((x) => x.id === v.holdingId)
  return h ? holdingValue(h) : l.accounts.find((a) => a.id === v.accountId)?.balance ?? 0
}
const matches = (pattern: string, text: string) => {
  try { return new RegExp(pattern, 'i').test(text) } catch { return false }
}
export const vaultDeposits = (l: Ledger, v: Vault) => l.transactions.filter((t) => t.amount < 0 && v.match && matches(v.match, t.description))
export function vaultStatus(l: Ledger, month: string) {
  return l.vaults.map((v) => {
    const done = -sum(vaultDeposits(l, v).filter((t) => monthOf(t) === month), (t) => t.amount)
    return { ...v, done, ratio: v.monthly > 0 ? Math.min(1, done / v.monthly) : 0, complete: v.monthly > 0 && done >= v.monthly * 0.99 }
  })
}
export type VaultStatus = ReturnType<typeof vaultStatus>[number]
export function nextLevel(value: number, ladder: number[]) {
  const s = [...ladder].sort((a, b) => a - b), i = s.findIndex((m) => value < m)
  return i < 0 ? { level: s.length, next: s[s.length - 1] ?? value } : { level: i, next: s[i] }
}

/* ————— bills until payday ————— */
export const paydayOf = (l: Ledger) => l.recurring.income[0]?.day ?? 1
export function nextPayday(l: Ledger): string {
  const t = todayOf(l), here = dayIn(t.slice(0, 7), paydayOf(l))
  return t < here ? here : dayIn(shiftMonth(t.slice(0, 7), 1), paydayOf(l))
}
export interface Due extends Bill { date: string; overdue: boolean }
export function billsDue(l: Ledger): Due[] {
  const today = todayOf(l), payday = nextPayday(l), cur = today.slice(0, 7), out: Due[] = [], used = new Set<string>()
  for (const b of l.recurring.expenses) for (const ym of [cur, shiftMonth(cur, 1)]) {
    const date = dayIn(ym, b.day)
    if (date >= payday || (b.endDate && b.endDate < date) || (b.startDate && b.startDate > date)) continue
    const paid = l.transactions.find((t) => !used.has(t.id) && t.amount < 0 && monthOf(t) === ym && matches(b.match, t.description))
    if (paid) { used.add(paid.id); continue }
    out.push({ ...b, date, overdue: daysBetween(date, today) > 3 })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date))
}
export function safeToSpend(l: Ledger) {
  const spendable = l.accounts.filter((a) => a.type === 'cash'), bills = billsDue(l), payday = nextPayday(l)
  const liquid = sum(spendable, (a) => a.balance), committed = sum(bills, (b) => b.amount), safe = liquid - committed
  const days = Math.max(1, daysBetween(todayOf(l), payday))
  return { liquid, committed, bills, safe, days, perDay: safe / days, payday, accounts: spendable }
}
export function coverage(l: Ledger) {
  const due = billsDue(l)
  return l.accounts.flatMap((a: Account) => {
    const bills = due.filter((b) => b.account === a.id)
    if (!bills.length) return []
    const reserved = sum(bills, (b) => b.amount)
    return [{ account: a, bills, reserved, free: a.balance - reserved }]
  })
}

/* ————— this month ————— */
export const monthIncome = (l: Ledger) => sum(l.recurring.income, (i) => i.amount)
export function moneyThisMonth(l: Ledger) {
  const months = fullMonths(l), income = monthIncome(l), savings = sum(l.vaults.filter((v) => v.group !== 'life'), (v) => v.monthly)
  const usual = median(months.map((m) => -sum(l.transactions.filter((t) => monthOf(t) === m && isSpend(t)), (t) => t.amount)))
  return { income, savings, usual, free: income - savings - usual, history: months.length }
}
export function pace(l: Ledger) {
  const today = todayOf(l), cur = today.slice(0, 7), day = parts(today)[2], prior = fullMonths(l, 3)
  const spent = (m: string, upTo: number) => -sum(l.transactions.filter((t) => monthOf(t) === m && isSpend(t) && parts(t.date)[2] <= upTo), (t) => t.amount)
  const avg = (upTo: number) => (prior.length ? sum(prior, (m) => spent(m, upTo)) / prior.length : null)
  const now = spent(cur, day), typical = avg(day), full = avg(31)
  return { now, typical, full, day, months: prior.length, projected: typical && full ? now + (full - typical) : null }
}
const EVERYDAY = new Set(['خوراک', 'رستوران و کافه', 'رفت‌وآمد', 'خرید', 'شخصی'])
export function moneyPlan(l: Ledger) {
  const m = moneyThisMonth(l), bills = sum(l.recurring.expenses, (b) => b.amount), months = fullMonths(l), today = todayOf(l)
  const everyday = median(months.map((ym) => -sum(l.transactions.filter((t) => monthOf(t) === ym && t.amount < 0 && EVERYDAY.has(t.category)), (t) => t.amount)))
  const weekly = everyday / 4.33, start = addDays(today, -weekday(today))
  const week = -sum(l.transactions.filter((t) => t.date >= start && t.amount < 0 && EVERYDAY.has(t.category)), (t) => t.amount)
  return { income: m.income, protect: Math.max(m.savings, m.income - bills - everyday), bills, everyday, weekly, week, daysLeft: 7 - weekday(today), over: m.income - bills - everyday < m.savings }
}
export function flows(l: Ledger) {
  const all = [...new Set(l.transactions.map(monthOf))].sort().slice(-12)
  return all.map((month) => {
    const rows = l.transactions.filter((t) => monthOf(t) === month)
    return { month, income: sum(rows.filter((t) => t.category === INCOME), (t) => t.amount), spent: -sum(rows.filter(isSpend), (t) => t.amount) }
  })
}

/* ————— categories ————— */
export function categoryCards(l: Ledger) {
  const months = fullMonths(l), cur = todayOf(l).slice(0, 7), income = monthIncome(l)
  const cats = [...new Set(l.transactions.filter(isSpend).map((t) => t.category))].filter((c) => c !== UNKNOWN)
  const of = (c: string, m: string) => 0 - sum(l.transactions.filter((t) => t.category === c && monthOf(t) === m && isSpend(t)), (t) => t.amount)
  const rows = cats.map((category) => {
    const series = months.map((m) => of(category, m)), usual = median(series), half = series.length >> 1
    const avg = (a: number[]) => (a.length ? sum(a, (x) => x) / a.length : 0)
    const old = avg(series.slice(0, series.length - half)), recent = avg(series.slice(series.length - half))
    return { category, months: [...months, cur], series: [...series, of(category, cur)], usual, low: Math.min(...series), high: Math.max(...series), trend: half && old > 0 ? (recent - old) / old : 0, ofIncome: income ? usual / income : 0, share: 0, note: l.review[category] }
  })
  const total = sum(rows, (r) => r.usual)
  rows.forEach((r) => (r.share = total ? r.usual / total : 0))
  return rows.sort((a, b) => b.usual - a.usual)
}
export function breakdown(l: Ledger, month: string) {
  const rows = l.transactions.filter((t) => monthOf(t) === month && isSpend(t)), total = -sum(rows, (t) => t.amount)
  const group = (a: Tx[], key: (t: Tx) => string) => {
    const m = new Map<string, Tx[]>()
    a.forEach((t) => m.set(key(t), [...(m.get(key(t)) ?? []), t]))
    return [...m].map(([name, txs]) => ({ name, total: -sum(txs, (t) => t.amount), rows: txs.sort((x, y) => x.amount - y.amount) })).sort((x, y) => y.total - x.total)
  }
  return { total, categories: group(rows, (t) => t.category).map((c) => ({ ...c, share: total ? c.total / total : 0, subs: group(c.rows, (t) => t.sub || 'بقیه') })) }
}

/* ————— what the assistant still needs to know ————— */
export function openQuestions(l: Ledger): (Question & { rows: Tx[]; total: number })[] {
  const byId = new Map(l.transactions.map((t) => [t.id, t])), asked = new Set(l.questions.flatMap((q) => q.txIds))
  const groups = new Map<string, Tx[]>()
  l.transactions.filter((t) => t.category === UNKNOWN && !asked.has(t.id)).forEach((t) => groups.set(t.description, [...(groups.get(t.description) ?? []), t]))
  const rest: Question[] = [...groups].map(([text, txs]) => ({ id: text, text, txIds: txs.map((t) => t.id) }))
  return [...l.questions, ...rest].map((q) => {
    const rows = q.txIds.flatMap((id) => byId.get(id) ?? [])
    return { ...q, rows, total: sum(rows, (t) => t.amount) }
  }).filter((q) => q.rows.length).sort((a, b) => Math.abs(b.total) - Math.abs(a.total))
}
