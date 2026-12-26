import type { CSSProperties } from 'react'
import type { Ledger } from './types'
import { dayLabel, exact, fa, money, monthLong, monthName, nextLevel, percent, shiftMonth, todayOf, vaultDeposits, vaultStatus, vaultValue, type VaultStatus } from './lib'
import { EmptyState } from './ui'

const DARK = '#07090b'
function Slot({ v, month }: { v: VaultStatus; month: string }) {
  if (v.complete) return <div className="flex items-center justify-between rounded-2xl px-5 py-3.5" style={{ background: v.color, color: DARK }}><div><div className="text-[13px] font-semibold opacity-75">سهم {monthName(month)} پر شد</div><div className="num text-[21px] font-extrabold">{money(v.done)}</div></div><span className="text-3xl font-bold" aria-hidden>✓</span></div>
  return <div className="slot-empty relative overflow-hidden rounded-2xl bg-inset px-5 py-3.5" style={{ '--c': v.color } as CSSProperties}>
    <div className="absolute inset-y-0 start-0" style={{ width: `${v.ratio * 100}%`, background: v.color + '33' }} aria-hidden />
    <div className="relative flex items-center justify-between"><div><div className="text-[13px] font-semibold" style={{ color: v.color }}>سهم {monthName(month)} هنوز خالی است</div><div className="num text-[21px] font-extrabold text-ink">{money(v.monthly - v.done)}</div></div>{v.done > 0 && <div className="num text-[13px] text-ink-3">{money(v.done)} از {money(v.monthly)}</div>}</div></div>
}
function Tank({ ratio, color, lines, top, bottom }: { ratio: number; color: string; lines: string[]; top: string; bottom: string }) {
  const r = Math.min(1, Math.max(0, ratio))
  return <div className="relative h-80 overflow-hidden rounded-3xl border-2 bg-inset" style={{ borderColor: color + '88', boxShadow: `inset 0 0 40px rgba(0,0,0,.6)${r > 0.99 ? `, 0 0 36px ${color}55` : ''}` }}>
    {r < 0.84 && <div className="absolute inset-x-0 top-0 flex flex-col items-center justify-center" style={{ height: `${(1 - r) * 100}%` }}><div className="num text-[27px] font-extrabold" style={{ color }}>{top}</div><div className="mt-1 text-[13px] text-ink-3">{bottom}</div></div>}
    <div className="vault-liquid absolute inset-x-0 bottom-0" style={{ height: `${r * 100}%`, background: `linear-gradient(180deg, ${color}, ${color}99)` }}>
      {r > 0 && r < 0.99 && <svg className="vault-wave" viewBox="0 0 400 14" preserveAspectRatio="none" aria-hidden><path d="M0 7 Q25 0 50 7 T100 7 T150 7 T200 7 T250 7 T300 7 T350 7 T400 7 V14 H0 Z" fill={color} /></svg>}
      {r > 0.14 && <div className="absolute inset-x-0 bottom-3 text-center text-[24px] font-extrabold" style={{ color: DARK }}>{percent(r)}</div>}</div>
    {lines.map((t, i) => { const at = (i + 1) / (lines.length + 1), under = at <= r; return <div key={i} className="absolute inset-x-0" style={{ bottom: `${at * 100}%` }}><div style={{ height: 2, background: under ? 'rgba(7,9,11,.35)' : 'rgba(151,168,180,.12)' }} />{under && <span className="absolute end-3 -top-6 text-[12px] font-bold" style={{ color: DARK + 'bb' }}>{t}</span>}</div> })}
  </div>
}

export default function Vaults({ l }: { l: Ledger }) {
  const month = todayOf(l).slice(0, 7), all = vaultStatus(l, month), left = all.reduce((s, v) => s + Math.max(0, v.monthly - v.done), 0)
  if (!all.length) return <EmptyState title="هنوز صندوقی نساخته‌اید">به دستیار بگویید هر ماه چقدر می‌خواهید کنار بگذارید و کجا: طلا، نقره، صندوق سهامی یا حساب پس‌انداز.</EmptyState>
  const big = all.filter((v) => v.group !== 'life'), life = all.filter((v) => v.group === 'life'), strip = Array.from({ length: 12 }, (_, i) => shiftMonth(month, i - 11))
  return (
    <div className="space-y-5">
      <section className="card rise rise-1 relative overflow-hidden px-6 py-7 md:px-8"><div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(760px 260px at 100% 0%, rgba(60,232,174,.10), transparent 70%)' }} />
        <div className="relative flex flex-wrap items-end justify-between gap-6"><div><div className="text-[14px] text-ink-2">مأموریت {monthLong(month)}</div>{left > 1000 ? <><div className="num-hero mt-1 text-5xl leading-tight font-extrabold text-ink md:text-[62px]">{money(left)}</div><div className="text-[17px] font-bold text-ink">مانده تا سهم همه‌ی صندوق‌ها پر شود</div></> : <div className="mt-2 text-5xl font-extrabold text-good">همه پر شد.</div>}</div>
          <div className="flex gap-3">{all.map((v) => <div key={v.id} className="w-[74px] text-center"><div className={`flex h-16 items-center justify-center rounded-xl text-2xl font-bold ${v.complete ? '' : 'slot-empty'}`} style={v.complete ? { background: v.color, color: DARK } : ({ '--c': v.color } as CSSProperties)}>{v.complete ? '✓' : ''}</div><div className="mt-1.5 truncate text-[12.5px] text-ink-2">{v.label}</div></div>)}</div></div></section>
      <div className="rise rise-2 grid gap-5 md:grid-cols-2 xl:grid-cols-4">{big.map((v) => {
        const value = vaultValue(l, v), h = l.holdings.find((x) => x.id === v.holdingId), lv = nextLevel(value, l.milestones), goal = v.target ?? lv.next, need = Math.max(0, goal - value), months = v.monthly > 0 ? Math.ceil(need / v.monthly) : 0
        return <section key={v.id} className="card relative overflow-hidden p-5"><div className="pointer-events-none absolute inset-0" style={{ background: `radial-gradient(420px 220px at 50% 0%, ${v.color}1c, transparent 70%)` }} />
          <div className="relative"><h2 className="text-[21px] font-extrabold text-ink">{v.label}</h2><div className="text-[13px] text-ink-3">{v.sub}</div><div className="num-hero mt-2 text-[31px] leading-tight font-extrabold" style={{ color: v.color }}>{money(value)}</div>
            <div className="mt-1 mb-4 min-h-[40px] text-[13px] text-ink-3">{h ? `${fa(h.quantity, 2)} ${h.unit}، هر ${h.unit} ${money(h.price)} در ${dayLabel(h.priceDate)}` : `از هدف ${money(goal)}`}</div>
            <Tank ratio={goal ? value / goal : 0} color={v.color} lines={v.target ? Array.from({ length: l.profile.emergencyMonths - 1 }, (_, i) => `${fa(i + 1)} ماه`) : []} top={money(need)} bottom={v.target ? 'تا هدف' : `تا مرحله‌ی ${fa(lv.level + 1)}`} />
            <p className="mt-3 mb-3 min-h-[48px] text-[14px] text-ink-2">{need > 0 ? <>با ماهی {money(v.monthly)}، حدود <b className="text-ink">{fa(months)} ماه</b> دیگر{h ? '، با قیمت امروز' : ''}.</> : 'به هدف رسیده.'}</p><Slot v={v} month={month} /></div></section> })}</div>
      {life.length > 0 && <section className="card rise rise-3 p-6"><h2 className="mb-3 text-[19px] font-bold text-ink">برای زندگی</h2><div className="grid gap-4 sm:grid-cols-2">{life.map((v) => <div key={v.id}><div className="mb-1.5 text-[14.5px] text-ink">{v.label}</div><Slot v={v} month={month} /></div>)}</div></section>}
      <section className="card rise rise-4 p-6"><h2 className="text-[19px] font-bold text-ink">تا حالا چه کرده‌ام</h2><div className="mt-4 grid gap-5 lg:grid-cols-2">{big.map((v) => { const deps = vaultDeposits(l, v), of = (ym: string) => -deps.filter((t) => t.date.startsWith(ym)).reduce((s, t) => s + t.amount, 0); return <div key={v.id} className="rounded-2xl border border-line bg-raised/40 p-5"><div className="flex items-baseline justify-between"><b className="text-[16px]" style={{ color: v.color }}>{v.label}</b><span className="num text-[15px] text-ink">{exact(-deps.reduce((s, t) => s + t.amount, 0))}</span></div><div className="text-[13px] text-ink-3">{fa(deps.length)} واریز</div>
        <div className="mt-3 grid grid-cols-12 gap-1">{strip.map((ym) => { const x = of(ym); return <div key={ym} className="text-center" title={`${monthLong(ym)}: ${money(x)}`}><div className="num flex h-9 items-center justify-center rounded-md text-[12px] font-bold" style={x > 0 ? { background: v.color, color: DARK } : { border: '1px dashed rgba(151,168,180,.25)' }}>{x > 0 ? fa(x / 1e6, 1) : ''}</div><div className="mt-1 truncate text-[10.5px] text-ink-3">{monthName(ym).slice(0, 3)}</div></div> })}</div></div> })}</div></section>
      {l.advice.length > 0 && <section className="card rise rise-5 p-6"><h2 className="text-[19px] font-bold text-ink">قدم‌های بعدی</h2><ol className="mt-4 grid gap-4 md:grid-cols-2">{l.advice.map((a) => <li key={a.title} className="rounded-2xl border border-line bg-raised/40 p-5"><span className={`pill ${a.tone === 'action' ? 'border-accent/40 bg-accent-dim text-accent' : a.tone === 'decide' ? 'border-warn/40 bg-warn/10 text-warn' : 'border-line-strong bg-raised text-ink-2'}`}>{a.tone === 'action' ? 'همین حالا' : a.tone === 'decide' ? 'تصمیم' : 'برنامه'}</span><div className="mt-2 text-[16px] font-bold text-ink">{a.title}</div><p className="mt-1 text-[14px] leading-relaxed text-ink-2">{a.body}</p></li>)}</ol></section>}
    </div>
  )
}
