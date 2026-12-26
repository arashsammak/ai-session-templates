import { useMemo, useState, type ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { Ledger, Tx } from './types'
import { breakdown, categoryCards, colorOf, dayLabel, exact, fa, flows, isSpend, money, moneyPlan, moneyThisMonth, monthLong, monthName, openQuestions, percent, todayOf } from './lib'
import { Card, Dot, EmptyState, LegendRow, SegmentBar, TooltipShell } from './ui'

const Num = ({ children }: { children: ReactNode }) => <span className="num font-semibold text-ink">{children}</span>
const Caret = ({ open }: { open: boolean }) => <svg viewBox="0 0 8 8" width="9" height="9" fill="currentColor" className={`shrink-0 self-center text-ink-3 transition-transform ${open ? '-rotate-90' : ''}`} aria-hidden><path d="M6 0 2 4l4 4z" /></svg>
const Rows = ({ rows, color }: { rows: Tx[]; color?: string }) => (
  <ul className="ms-6 mt-1 mb-2 border-s-2 ps-4" style={{ borderColor: color ? color + '55' : 'var(--color-line)' }}>
    {rows.map((t) => <li key={t.id} className="flex items-baseline gap-3 py-1 text-[13.5px]"><span className="w-14 shrink-0 text-ink-3">{dayLabel(t.date)}</span><span className="min-w-0 flex-1 truncate text-ink-2" title={t.description}>{t.description}</span><span className="num shrink-0 text-ink-2">{exact(Math.abs(t.amount))}</span></li>)}
  </ul>
)

function Questions({ l }: { l: Ledger }) {
  const list = openQuestions(l), [open, setOpen] = useState('')
  if (!list.length) return null
  return (
    <section className="card rise rise-1 border-warn/30 p-6">
      <h2 className="flex items-center gap-3 text-[18px] font-bold text-warn">باید از شما بپرسم<span className="num rounded-full border border-warn/40 bg-warn/10 px-2.5 text-[13px]">{fa(list.length)}</span></h2>
      <p className="mt-1 mb-3 text-[14px] text-ink-2">بقیه را خودم فهمیدم. جواب این‌ها را همین‌جا به دستیار یا در تلگرام بدهید؛ یادم می‌ماند و دیگر نمی‌پرسم.</p>
      <ul className="divide-y divide-line">{list.slice(0, 12).map((q) => <li key={q.id}>
        <button onClick={() => setOpen(open === q.id ? '' : q.id)} aria-expanded={open === q.id} className="flex w-full items-baseline gap-3 rounded-lg px-2 py-3 text-start transition-colors hover:bg-raised">
          <Caret open={open === q.id} /><span className="min-w-0 flex-1 text-[15px] text-ink">{q.text}{q.guess && <span className="mt-0.5 block text-[13px] text-ink-3">حدس من: {q.guess}</span>}</span><span className="num shrink-0 text-[15px] text-ink">{money(Math.abs(q.total))}</span></button>
        {open === q.id && <Rows rows={q.rows} color="#f0b429" />}</li>)}</ul>
    </section>
  )
}

function Plan({ l }: { l: Ledger }) {
  const p = moneyPlan(l), over = p.week > p.weekly, left = Math.max(0, p.weekly - p.week)
  const rows = [
    { key: 'a', value: p.protect, label: 'کنار بگذار', sub: 'پس‌انداز و خرج‌های پیش‌بینی‌نشده', color: '#0ea578' },
    { key: 'b', value: p.bills, label: 'برای قبض و قسط', sub: 'اجاره، شارژ، اینترنت، اشتراک‌ها', color: '#6b7785' },
    { key: 'c', value: p.everyday, label: 'خرج روزمره', sub: `هفته‌ای حدود ${money(p.weekly)}`, color: '#3ce8ae' },
  ]
  return (
    <Card title="برنامه‌ی پول این ماه" className="rise rise-2" aside={`وقتی ${money(p.income)} حقوق می‌آید`}>
      <SegmentBar segments={rows} height={12} ariaLabel="تقسیم حقوق" />
      <ul className="mt-5 grid gap-5 sm:grid-cols-3">{rows.map((r) => <li key={r.key} className="border-s-[3px] ps-4" style={{ borderColor: r.color }}><div className="num text-[25px] leading-tight font-bold text-ink">{money(r.value)}</div><div className="mt-1 text-[14.5px] text-ink">{r.label}</div><div className="text-[13px] text-ink-3">{r.sub}</div></li>)}</ul>
      <div className="hairline-top mt-5 pt-4"><div className="flex justify-between text-[14.5px] text-ink-2"><span>این هفته <Num>{money(p.week)}</Num> از <Num>{money(p.weekly)}</Num> خرج شده</span><span className={over ? 'text-bad' : 'text-good'}>{over ? `${money(p.week - p.weekly)} بیشتر` : `${money(left)} مانده`}</span></div>
        <div className="mt-2 h-[7px] overflow-hidden rounded-full bg-inset"><div className="h-full rounded-full" style={{ width: `${Math.min(100, (p.week / (p.weekly || 1)) * 100)}%`, background: over ? '#f26d6d' : '#3ce8ae' }} /></div></div>
      {p.over && <p className="mt-3 text-[14px] text-bad">با این روند، پول پس‌انداز کامل نمی‌شود.</p>}
    </Card>
  )
}

const VERDICT = { good: ['خوب است', 'border-good/40 bg-good/10 text-good'], watch: ['حواسم باشد', 'border-warn/40 bg-warn/10 text-warn'], high: ['زیاد است', 'border-bad/40 bg-bad/10 text-bad'] } as const
function CategoryCard({ r, l }: { r: ReturnType<typeof categoryCards>[number]; l: Ledger }) {
  const [open, setOpen] = useState<string | null>(null), color = colorOf(r.category), max = Math.max(...r.series, 1), v = r.note && VERDICT[r.note.verdict]
  const rows = open ? l.transactions.filter((t) => t.category === r.category && t.date.startsWith(open) && isSpend(t)).sort((a, b) => a.amount - b.amount) : []
  return (
    <div className="rounded-2xl border border-line bg-raised/40 p-5">
      <div className="flex flex-wrap items-center gap-2.5"><Dot color={color} size={11} /><span className="text-[17px] font-bold text-ink">{r.category}</span>{v && <span className={`pill ${v[1]}`}>{v[0]}</span>}<span className="num ms-auto text-[17px] font-bold text-ink">{money(r.usual)}<span className="text-[13px] font-normal text-ink-3"> در ماه</span></span></div>
      <p className="mt-1 text-[13.5px] text-ink-3">{percent(r.share)} از خرج‌ها، {percent(r.ofIncome)} از درآمد{Math.abs(r.trend) > 0.12 && <span className={r.trend > 0 ? 'text-bad' : 'text-good'}>، {percent(Math.abs(r.trend))} {r.trend > 0 ? 'بیشتر شده' : 'کمتر شده'}</span>}</p>
      <div className="mt-4 flex items-end gap-2">{r.series.map((x, i) => { const m = r.months[i], now = i === r.series.length - 1; return (
        <button key={m} onClick={() => setOpen(open === m ? null : m)} aria-pressed={open === m} title={`${monthLong(m)}: ${money(x)}`} className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-md transition-colors hover:bg-raised">
          <span className="flex h-[52px] w-full items-end rounded-md bg-inset"><span className="w-full rounded-md" style={{ height: Math.max(3, (x / max) * 52), background: now ? 'transparent' : color, border: now ? `1.5px dashed ${color}` : undefined, opacity: open === m || now ? 1 : 0.75 }} /></span>
          <span className="num text-[12px] text-ink-2">{fa(x / 1e6, 1)}</span><span className={`text-[12px] ${now ? 'text-accent' : 'text-ink-3'}`}>{now ? 'تا الان' : monthName(m)}</span></button>) })}</div>
      {open && <div className="mt-3 max-h-64 overflow-y-auto rounded-xl bg-inset/60 p-2"><Rows rows={rows} color={color} /></div>}
      {r.note && <><p className="mt-4 text-[14px] leading-relaxed text-ink-2">{r.note.take}</p><p className="mt-1 text-[14px] leading-relaxed text-ink-2"><b className="text-accent">پیشنهاد: </b>{r.note.suggestion}</p></>}
    </div>
  )
}

export default function Spending({ l, onImport }: { l: Ledger; onImport: () => void }) {
  const [month, setMonth] = useState(todayOf(l).slice(0, 7)), [openCat, setOpenCat] = useState(''), [openSub, setOpenSub] = useState('')
  const f = useMemo(() => flows(l), [l]), cards = useMemo(() => categoryCards(l), [l]), b = useMemo(() => breakdown(l, month), [l, month]), m = moneyThisMonth(l)
  if (!l.transactions.length) return <EmptyState title="هنوز تراکنشی نیست"><button onClick={onImport} className="mt-3 rounded-lg bg-accent px-5 py-2.5 text-[15px] font-bold text-bg">وارد کردن فایل بانک</button></EmptyState>
  return (
    <div className="space-y-5">
      <Questions l={l} />
      {m.income > 0 && <Plan l={l} />}
      <Card title="خرج‌ها، دسته به دسته" className="rise rise-3" aside="روی هر ماه بزنید تا ریزش را ببینید؛ عددها میلیون تومان است"><div className="grid items-start gap-5 lg:grid-cols-2">{cards.map((r) => <CategoryCard key={r.category} r={r} l={l} />)}</div></Card>
      <Card title="ماه‌های اخیر" className="rise rise-4" aside={<LegendRow items={[{ label: 'درآمد', color: '#3ce8ae' }, { label: 'خرج', color: '#f26d6d' }]} />}>
        <div dir="ltr"><ResponsiveContainer width="100%" height={260}><BarChart data={f} barGap={3} margin={{ top: 8, right: 0, left: 8, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke="rgba(151,168,180,0.08)" /><XAxis dataKey="month" reversed tickFormatter={monthName} tickLine={false} axisLine={{ stroke: 'rgba(151,168,180,0.16)' }} tickMargin={8} /><YAxis orientation="right" width={52} tickFormatter={(v: number) => fa(v / 1e6)} tickLine={false} axisLine={false} />
          <Tooltip cursor={{ fill: 'rgba(151,168,180,0.05)' }} content={({ active, payload }) => { const x = active && payload?.[0]?.payload; return x ? <TooltipShell><div dir="rtl" className="text-[13px]"><b>{monthLong(x.month)}</b><div className="text-good">درآمد {money(x.income)}</div><div className="text-bad">خرج {money(x.spent)}</div></div></TooltipShell> : null }} />
          {(['income', 'spent'] as const).map((k) => <Bar key={k} dataKey={k} fill={k === 'income' ? '#3ce8ae' : '#f26d6d'} radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} cursor="pointer" onClick={(d: any) => d?.payload?.month && setMonth(d.payload.month)}>{f.map((x) => <Cell key={x.month} fillOpacity={x.month === month ? 0.95 : 0.35} />)}</Bar>)}
        </BarChart></ResponsiveContainer></div>
      </Card>
      <Card title="همه‌ی خرج‌ها" className="rise rise-5" aside={<select aria-label="ماه" value={month} onChange={(e) => setMonth(e.target.value)} className="rounded-lg border border-line-strong bg-raised px-3 py-1 text-[14px] text-ink">{[...f].reverse().map((x) => <option key={x.month} value={x.month}>{monthLong(x.month)}</option>)}</select>}>
        <div className="divide-y divide-line">{b.categories.map((c) => <div key={c.name}>
          <button onClick={() => { setOpenCat(openCat === c.name ? '' : c.name); setOpenSub('') }} aria-expanded={openCat === c.name} className="flex w-full items-baseline gap-3 rounded-lg px-2 py-3 text-start text-[15px] transition-colors hover:bg-raised"><Caret open={openCat === c.name} /><Dot color={colorOf(c.name)} size={9} /><span className="flex-1 text-ink">{c.name}</span><span className="num w-12 text-end text-[13px] text-ink-3">{percent(c.share)}</span><span className="num w-28 text-end text-ink">{exact(c.total)}</span></button>
          {openCat === c.name && (c.subs.length < 2 ? <Rows rows={c.rows} color={colorOf(c.name)} /> : <div className="ms-6 mb-2">{c.subs.map((x) => <div key={x.name}><button onClick={() => setOpenSub(openSub === x.name ? '' : x.name)} aria-expanded={openSub === x.name} className="flex w-full items-baseline gap-3 rounded-lg px-2 py-2 text-start text-[14px] text-ink-2 hover:bg-raised"><Caret open={openSub === x.name} /><span className="flex-1">{x.name}</span><span className="num">{exact(x.total)}</span></button>{openSub === x.name && <Rows rows={x.rows} color={colorOf(c.name)} />}</div>)}</div>)}
        </div>)}<div className="flex items-baseline justify-between px-2 pt-4 text-[15px]"><span className="text-ink-2">جمع خرج {monthLong(month)}</span><span className="num text-[20px] font-bold text-ink">{exact(b.total)}</span></div></div>
      </Card>
    </div>
  )
}
