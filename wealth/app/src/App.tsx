import { useEffect, useRef, useState } from 'react'
import type { Ledger } from './types'
import { longDate, openQuestions, todayOf } from './lib'
import Home from './Home'
import Spending from './Spending'
import Vaults from './Vaults'
import ImportDialog from './ImportDialog'

export type ViewKey = 'home' | 'spending' | 'vaults'
const NAV: { key: ViewKey; label: string; sub: string; icon: string }[] = [
  { key: 'home', label: 'خانه', sub: 'چقدر می‌توانم خرج کنم', icon: 'M2.5 8 8 2.8 13.5 8M4 7v6h8V7' },
  { key: 'spending', label: 'خرج‌ها', sub: 'پول کجا رفته', icon: 'M2.5 13.5v-5h2.6v5M6.7 13.5V5.8h2.6v7.7M10.9 13.5V2.8h2.6v10.7' },
  { key: 'vaults', label: 'صندوق‌ها', sub: 'پس‌انداز، طلا، نقره و سهام', icon: 'M2.5 3.5h11v9h-11zM8 6a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM4 12.5V14M12 12.5V14' },
]
const Icon = ({ d }: { d: string }) => (
  <svg viewBox="0 0 16 16" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
)

// Standalone files still support an explicit export. Only the local server saves.
const local = location.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(location.hostname)
function useLedger() {
  const demo = useRef(window.LEDGER), revision = useRef(0), seen = useRef('')
  const [ledger, setLedger] = useState<Ledger | null>(null)
  const [failed, setFailed] = useState(false)
  const update = (next: Ledger) => {
    revision.current++
    setFailed(false)
    const text = JSON.stringify(next)
    if (text !== seen.current) { seen.current = text; setLedger(next) }
  }
  useEffect(() => {
    let stopped = false, busy = false
    const read = async () => {
      if (busy) return
      busy = true
      const start = revision.current
      try {
        let next: Ledger | null
        if (local) {
          const response = await fetch('/__ledger', { cache: 'no-store', redirect: 'error' })
          if (!response.ok) throw new Error()
          next = await response.json()
        } else {
          next = await new Promise<Ledger | null>((resolve) => {
            const s = document.createElement('script')
            s.src = `data/my-ledger.js?t=${Date.now()}`
            s.onload = () => { resolve(window.LEDGER); s.remove() }
            s.onerror = () => { resolve(null); s.remove() }
            document.head.append(s)
          })
        }
        if (stopped || start !== revision.current) return
        if (next === null && seen.current && seen.current !== JSON.stringify(demo.current)) throw new Error()
        update(next ?? demo.current)
      } catch {
        if (!stopped && start === revision.current) setFailed(true)
      } finally { busy = false }
    }
    read()
    const timer = setInterval(read, 4000)
    return () => { stopped = true; clearInterval(timer) }
  }, [])
  return { ledger, update, failed, fresh: ledger === demo.current }
}

export default function App() {
  const { ledger, update, failed, fresh } = useLedger()
  const [view, setView] = useState<ViewKey>(() => (NAV.find((n) => '#' + n.key === location.hash)?.key ?? 'home'))
  const [importing, setImporting] = useState(false)
  const go = (v: ViewKey) => { setView(v); history.replaceState(null, '', '#' + v); scrollTo(0, 0) }
  if (!ledger) return <p className="p-8" role="status">{failed ? "دفتر خوانده نشد. در حال تلاش دوباره…" : "در حال خواندن دفتر…"}</p>
  const active = NAV.find((n) => n.key === view)!, pending = openQuestions(ledger).length
  const badge = pending > 0 && <span className="num ms-auto rounded-full border border-warn/40 bg-warn/10 px-2 text-[12px] text-warn">{pending.toLocaleString('fa-IR')}</span>
  return (
    <div className="flex min-h-screen">
      <aside className="sticky top-0 flex h-screen w-[232px] shrink-0 flex-col border-e border-line bg-inset/70 px-4 py-6 max-md:hidden">
        <div className="flex items-center gap-3 px-2">
          <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-accent/30 bg-accent-dim text-accent" aria-hidden><Icon d={NAV[1].icon} /></span>
          <div><div className="text-[17px] font-bold text-ink">دفتر مالی</div><div className="text-[12px] text-ink-3">{ledger.profile.name ?? 'شخصی'}</div></div>
        </div>
        <nav className="mt-9 flex flex-col gap-1" aria-label="بخش‌ها">
          {NAV.map((n) => (
            <button key={n.key} onClick={() => go(n.key)} aria-current={view === n.key ? 'page' : undefined}
              className={`relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-start text-[15px] font-medium transition-colors ${view === n.key ? 'bg-accent-dim text-accent' : 'text-ink-2 hover:bg-raised hover:text-ink'}`}>
              {view === n.key && <span className="absolute start-0 top-1/2 h-4 w-[3px] -translate-y-1/2 rounded-full bg-accent" aria-hidden />}
              <Icon d={n.icon} />{n.label}{n.key === 'spending' && badge}
            </button>
          ))}
        </nav>
        <div className="mt-auto space-y-3 px-2">
          <button onClick={() => setImporting(true)} className="w-full rounded-lg border border-accent/40 bg-accent-dim px-3 py-2.5 text-[14px] font-semibold text-accent transition-colors hover:bg-accent/20">وارد کردن فایل بانک</button>
          <p className="text-[12px] leading-relaxed text-ink-3">این صفحه چیزی به اینترنت نمی‌فرستد.</p>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        {failed && <div role="alert" className="bg-inset p-3 text-center text-warn">دفتر به‌روز نشد. آخرین اطلاعات خوانده‌شده را می‌بینید.</div>}
        {ledger.meta.demo && <div className="border-b border-warn/30 bg-[#221a08] px-6 py-2 text-center text-[13px] font-semibold text-warn">داده‌ی نمایشی: این آدم و همه‌ی تراکنش‌هایش ساختگی‌اند</div>}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-4 py-3 md:hidden">
          {NAV.map((n) => <button key={n.key} onClick={() => go(n.key)} className={`flex items-center gap-2 rounded-full px-3 py-1.5 text-[14px] font-medium whitespace-nowrap ${view === n.key ? 'bg-accent-dim text-accent' : 'text-ink-2'}`}>{n.label}{n.key === 'spending' && badge}</button>)}
          <button onClick={() => setImporting(true)} className="ms-auto rounded-full border border-accent/40 px-3 py-1.5 text-[14px] whitespace-nowrap text-accent">فایل بانک</button>
        </div>
        <main className="mx-auto max-w-[1180px] px-5 py-8 md:px-8">
          <header className="mb-6"><h1 className="text-[26px] font-bold text-ink">{active.label}</h1><div className="mt-0.5 text-[13.5px] text-ink-3">{active.sub} · {longDate(todayOf(ledger))}</div></header>
          {view === 'home' && <Home l={ledger} go={go} onImport={() => setImporting(true)} />}
          {view === 'spending' && <Spending l={ledger} onImport={() => setImporting(true)} />}
          {view === 'vaults' && <Vaults l={ledger} />}
        </main>
      </div>
      {importing && <ImportDialog ledger={ledger} local={local} fresh={fresh} onClose={() => setImporting(false)} onDone={update} />}
    </div>
  )
}
