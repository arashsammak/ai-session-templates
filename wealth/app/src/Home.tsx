import type { ReactNode } from 'react'
import type { Ledger } from './types'
import type { ViewKey } from './App'
import { INCOME, INTERNAL, colorOf, coverage, dayLabel, daysBetween, exact, fa, flows, isSpend, money, moneyThisMonth, monthLong, netWorth, openQuestions, pace, percent, safeToSpend, signed, todayOf, vaultValue } from './lib'
import { Card, Dot, EmptyState, ProgressBar, SegmentBar, StatTile } from './ui'

const Num = ({ children }: { children: ReactNode }) => <span className="num font-semibold text-ink">{children}</span>

export default function Home({ l, go, onImport }: { l: Ledger; go: (v: ViewKey) => void; onImport: () => void }) {
  if (!l.transactions.length) return (
    <EmptyState title="دفتر شما خالی است">
      <p>صورت‌حساب بانک را بگیرید و وارد کنید. بقیه‌اش با هوش مصنوعی است.</p>
      <button onClick={onImport} className="mt-5 rounded-lg bg-accent px-5 py-2.5 text-[15px] font-bold text-bg">وارد کردن فایل بانک</button>
    </EmptyState>
  )
  const today = todayOf(l), month = today.slice(0, 7), s = safeToSpend(l), m = moneyThisMonth(l), p = pace(l), questions = openQuestions(l).length
  const flow = flows(l).find((f) => f.month === month) ?? { income: 0, spent: 0 }, nw = netWorth(l)
  const last = [...l.snapshots].filter((x) => x.date < today).sort((a, b) => a.date.localeCompare(b.date)).at(-1)
  const safety = l.vaults.find((v) => v.group === 'safety'), essentials = l.recurring.expenses.filter((b) => b.essential).reduce((a, b) => a + b.amount, 0)
  const runway = safety && essentials > 0 ? vaultValue(l, safety) / essentials : null, target = l.profile.emergencyMonths
  const delta = p.typical == null ? null : p.now - p.typical
  const recent = l.transactions.filter((t) => t.category !== INTERNAL).map((t, i) => ({ t, i })).sort((a, b) => b.t.date.localeCompare(a.t.date) || b.i - a.i).slice(0, 10).map((x) => x.t)
  const covs = coverage(l), accountName = (id: string) => l.accounts.find((a) => a.id === id)?.name ?? ''
  const wealth = [...l.accounts.map((a) => ({ key: a.id, label: a.name, value: a.balance, color: a.type === 'cash' ? '#5a8eee' : '#3ce8ae', detail: a.bank ?? '' })),
    ...l.holdings.map((h) => ({ key: h.id, label: h.name, value: h.quantity * h.price, color: l.vaults.find((v) => v.holdingId === h.id)?.color ?? '#a078e0', detail: `${fa(h.quantity, 3)} ${h.unit}، قیمت ${dayLabel(h.priceDate)}` }))].sort((a, b) => b.value - a.value)
  return (
    <div className="space-y-5">
      <section className="card rise rise-1 relative overflow-hidden px-6 py-7 md:px-8">
        <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(620px 240px at 92% 0%, rgba(60,232,174,0.10), transparent 70%)' }} />
        <div className="relative flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
          <div>
            <div className="text-[14px] text-ink-2">تا حقوق بعدی ({dayLabel(s.payday)}) می‌توانم خرج کنم</div>
            <div className={`num-hero mt-1 text-5xl leading-tight font-extrabold md:text-[62px] ${s.safe < 0 ? 'text-bad' : 'text-ink'}`}>{money(s.safe)}{' '}<span className="ms-1 text-[20px] font-medium text-ink-3">تومان</span></div>
            <p className="mt-2 text-[14.5px] text-ink-2"><Num>{money(s.liquid)}</Num> در {s.accounts.map((a) => a.name).join(' و ')}، منهای <Num>{money(s.committed)}</Num> قبض و قسط که هنوز نرفته.</p>
          </div>
          <div><div className="text-[13px] text-ink-3">یعنی روزی</div><div className={`num text-[30px] font-bold ${s.safe < 0 ? 'text-bad' : 'text-accent'}`}>{money(s.perDay)}</div><div className="text-[13px] text-ink-3">برای {fa(s.days)} روز</div></div>
        </div>
      </section>
      {questions > 0 && <button onClick={() => go('spending')} className="card rise rise-2 flex w-full items-center gap-3 border-warn/30 px-6 py-4 text-start text-[15px] text-ink-2 transition-colors hover:bg-raised">
        <span className="num flex h-8 w-8 items-center justify-center rounded-lg bg-warn/15 font-bold text-warn">{fa(questions)}</span><span><b className="text-ink">سؤال بی‌جواب</b> درباره‌ی تراکنش‌ها. جواب بدهید تا دسته‌بندی کامل شود.</span><span className="ms-auto text-warn" aria-hidden>←</span></button>}
      <div className="rise rise-2 grid gap-5 lg:grid-cols-2">
        <Card title="این ماه تا امروز">
          <div className="flex flex-wrap items-baseline gap-3"><span className="num text-[30px] font-bold text-ink">{money(p.now)}</span>
            {delta != null && <span className={`pill text-[12.5px] ${delta > 0 ? 'border-bad/40 bg-bad/10 text-bad' : 'border-accent/40 bg-accent-dim text-accent'}`}>{money(Math.abs(delta))} {delta > 0 ? 'بیشتر' : 'کمتر'} از همیشه</span>}</div>
          {p.typical != null && <p className="mt-2 text-[14px] text-ink-2">معمولا تا روز {fa(p.day)} ماه <Num>{money(p.typical)}</Num> خرج می‌کنم. {p.projected != null && <>با این روند آخر ماه حدود <Num>{money(p.projected)}</Num> می‌شود.</>}</p>}
        </Card>
        {m.income > 0 && <Card title={`آزاد برای تفریح · ${monthLong(month)}`}>
          <div className={`num text-[30px] font-bold ${m.free < 0 ? 'text-bad' : 'text-good'}`}>{money(m.free)}</div>
          <p className="mt-2 text-[14px] text-ink-2"><Num>{money(m.income)}</Num> درآمد، منهای <Num>{money(m.savings)}</Num> پس‌انداز و <Num>{money(m.usual)}</Num> خرج معمول ماه.</p>
        </Card>}
      </div>
      <div className="rise rise-3 grid gap-5 sm:grid-cols-3">
        <StatTile label="کل دارایی" value={money(nw)} sub={last ? <span className={nw >= last.netWorth ? 'text-good' : 'text-bad'}>{signed(nw - last.netWorth)} از {dayLabel(last.date)}</span> : undefined} />
        <StatTile label="درآمد منهای خرج این ماه" value={signed(flow.income - flow.spent)} tone={flow.income >= flow.spent ? 'good' : 'bad'} sub={`${money(flow.income)} آمده، ${money(flow.spent)} رفته`} />
        <StatTile label="اگر حقوق قطع شود" value={runway == null ? 'نامعلوم' : `${fa(runway, 1)} ماه`} spark={runway != null ? <ProgressBar ratio={runway / target} height={5} /> : undefined} sub={runway != null ? `هدف ${fa(target)} ماه از هزینه‌های ضروری` : 'هزینه‌های ثابت هنوز ثبت نشده'} />
      </div>
      <div className="rise rise-4 grid items-start gap-5 lg:grid-cols-[1.25fr_1fr]">
        <Card title="آخرین تراکنش‌ها">
          <ul className="divide-y divide-line">{recent.map((t) => <li key={t.id} className="py-2.5 first:pt-0 last:pb-0">
            <div className="flex items-baseline gap-3 text-[14px]"><span className="w-14 shrink-0 text-[13px] text-ink-3">{dayLabel(t.date)}</span><Dot color={colorOf(t.category)} size={7} /><span className="min-w-0 flex-1 truncate text-ink" title={t.description}>{t.description}</span><span className={`num shrink-0 ${t.amount > 0 ? 'text-good' : 'text-ink'}`}>{t.amount > 0 ? '+' : ''}{exact(Math.abs(t.amount))}</span></div>
            <div className="ms-[88px] text-[12.5px] text-ink-3">{t.category === INCOME || isSpend(t) ? t.category + (t.sub ? ` · ${t.sub}` : '') : t.category}{t.note ? ` · ${t.note}` : ''}</div></li>)}</ul>
        </Card>
        <Card title="قبض و قسط تا حقوق بعدی" aside={covs.length ? `${money(s.committed)} کنار بگذار` : undefined}>
          {!covs.length && <p className="text-[14px] text-ink-3">چیزی نمانده.</p>}
          {covs.map((c) => <div key={c.account.id} className="mb-5 last:mb-0">
            <div className="flex items-baseline justify-between text-[14px]"><b className="text-ink">{accountName(c.account.id)}</b><span className={c.free < 0 ? 'text-bad' : 'text-good'}>{c.free < 0 ? `${money(-c.free)} کم دارد` : 'کافی است'}</span></div>
            <ul className="mt-2 divide-y divide-line">{c.bills.map((b) => <li key={b.name} className="flex items-baseline gap-3 py-2 text-[14px]"><span className={`w-14 shrink-0 text-[13px] ${b.overdue ? 'text-bad' : 'text-ink-3'}`}>{b.overdue ? 'عقب‌افتاده' : dayLabel(b.date)}</span><Dot color={colorOf(b.category)} size={7} /><span className="flex-1 text-ink-2">{b.name}</span><span className="num text-ink">{money(b.amount)}</span></li>)}</ul></div>)}
        </Card>
      </div>
      <div className="rise rise-5 grid items-start gap-5 lg:grid-cols-2">
        <Card title="دارایی‌ها" aside={money(nw)}>
          <SegmentBar segments={wealth} height={12} ariaLabel="سهم هر دارایی" />
          <ul className="mt-4 divide-y divide-line">{wealth.map((w) => <li key={w.key} className="flex items-center gap-3 py-2.5 text-[14px]"><Dot color={w.color} /><div className="flex-1"><div className="text-ink">{w.label}</div><div className="text-[12.5px] text-ink-3">{w.detail}</div></div><span className="num text-ink">{money(w.value)}</span><span className="num w-10 text-end text-[12.5px] text-ink-3">{percent(w.value / nw)}</span></li>)}</ul>
        </Card>
        <Card title="هدف‌ها">
          {!l.goals.length && <p className="text-[14px] text-ink-3">هنوز هدفی نیست. به دستیار بگویید برای چه پس‌انداز می‌کنید.</p>}
          <ul className="space-y-5">{l.goals.map((g) => { const left = g.targetDate ? Math.round(daysBetween(today, g.targetDate) / 30.4) : 0; return <li key={g.id}>
            <div className="mb-2 flex items-baseline justify-between text-[14.5px]"><b className="text-ink">{g.name}</b><span className="num text-ink-2">{money(g.current)} از {money(g.target)}</span></div>
            <ProgressBar ratio={g.current / g.target} height={7} />
            <div className="mt-1.5 text-[13px] text-ink-3">{g.current >= g.target ? 'رسیدید.' : left > 0 ? `${fa(left)} ماه مانده؛ ماهی ${money((g.target - g.current) / left)} لازم است.` : `${money(g.target - g.current)} مانده`}</div></li> })}</ul>
        </Card>
      </div>
    </div>
  )
}
