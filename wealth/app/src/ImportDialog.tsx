import { useEffect, useRef, useState } from 'react'
import type { Ledger } from './types'
import { dayLabel, fa } from './lib'

export default function ImportDialog({ ledger, local, fresh, onClose, onDone }: { ledger: Ledger; local: boolean; fresh: boolean; onClose: () => void; onDone: (l: Ledger) => void }) {
  const ref = useRef<HTMLDialogElement>(null), file = useRef<HTMLInputElement>(null)
  const accounts = local && fresh ? [{ id: 'main', name: 'حساب اصلی' }] : ledger.accounts
  const [account, setAccount] = useState(accounts[0]?.id ?? ''), [unit, setUnit] = useState('')
  const [parsed, setParsed] = useState<any>(null), [error, setError] = useState(''), [done, setDone] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const generation = useRef(0)
  useEffect(() => { ref.current?.showModal() }, [])
  const read = async (u = unit) => {
    const f = file.current?.files?.[0], version = ++generation.current
    setParsed(null); setError(''); setDone(null)
    if (!f) return
    try {
      const result = await window.BankImport.parse(await f.arrayBuffer(), { unit: u || undefined })
      if (version === generation.current) setParsed(result)
    } catch (e) { if (version === generation.current) setError((e as Error).message) }
  }
  const save = async () => {
    const f = file.current?.files?.[0]
    if (!f || saving) return
    setSaving(true); setError('')
    try {
      if (local) {
        const mode = fresh ? 'new' : ledger.meta.demo ? 'demo' : 'personal'
        const params = new URLSearchParams({ account, unit, mode })
        const response = await fetch('/__import?' + params, {
          method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f, redirect: 'error'
        })
        if (!response.ok) {
          setError(response.status === 404 ? 'سرور را دوباره راه‌اندازی کنید.' : await response.text())
          return
        }
        const { ledger: next, result } = await response.json()
        setDone(result)
        onDone(next)
      } else {
        const next = structuredClone(ledger)
        const result = window.BankImport.merge(next, account, parsed)
        const a = document.createElement('a')
        a.href = URL.createObjectURL(new Blob([window.BankImport.serialize(next)], { type: 'text/javascript' }))
        a.download = 'my-ledger.js'; a.click()
        setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        setDone(result)
      }
      setParsed(null)
    } catch { setError('ذخیره تأیید نشد. اتصال به داشبورد را بررسی کنید و دوباره تلاش کنید.') }
    finally { setSaving(false) }
  }
  const box = 'rounded-lg border border-line-strong bg-raised px-3 py-2 text-ink', c = parsed?.balanceCheck, n = parsed?.transactions.length ?? 0
  return (
    <dialog onCancel={(e) => { if (saving) e.preventDefault() }} ref={ref} onClose={onClose} className="m-auto w-[min(580px,94vw)] rounded-2xl border border-line-strong bg-surface p-7 text-[15px] leading-relaxed text-ink-2 backdrop:bg-black/70">
      <h2 className="text-[21px] font-bold text-ink">وارد کردن فایل بانک</h2>
      <p className="mt-1">فایل CSV یا اکسل بانک را انتخاب کنید. از کامپیوتر شما بیرون نمی‌رود.</p>
      {local && fresh && !done && <p className="mt-2 text-warn">این فایل در دفتر شخصی تازه‌ای جدا از نمونه‌ها ذخیره می‌شود.</p>}
      {!local && <p className="mt-2 text-warn">در این حالت فقط یک نسخه دانلود می‌شود. برای ذخیرهٔ مستقیم از داشبورد محلی استفاده کنید.</p>}
      <fieldset disabled={saving} hidden={!!done}>
      <div className="mt-4 flex flex-wrap gap-3">
        <label>حساب <select className={box} value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
        <label>مبلغ‌ها <select className={box} value={unit} onChange={(e) => { setUnit(e.target.value); read(e.target.value) }}><option value="">تشخیص خودکار</option><option value="rial">ریال</option><option value="toman">تومان</option></select></label>
      </div>
      <input ref={file} id="bank-file" type="file" accept=".csv,.txt,.xlsx,.xls,.html" onChange={() => read()} aria-label="فایل بانک" className={`mt-3 w-full ${box}`} />
      </fieldset>
      <div className="mt-4" aria-live="polite">
        {error && <p className="text-bad">{error}</p>}
        {parsed && <div className="space-y-1">
          <p className="font-bold text-ink">{fa(n)} تراکنش پیدا شد{n > 0 && `، از ${dayLabel(parsed.transactions[0].date)} تا ${dayLabel(parsed.transactions[n - 1].date)}`}</p>
          <p>{parsed.unit === 'rial' ? 'مبلغ‌ها ریال بود و به تومان تبدیل شد.' : 'مبلغ‌ها تومان است.'} {parsed.unitGuessed && <span className="text-warn">واحد در فایل نوشته نشده. از بالا انتخابش کنید.</span>}</p>
          <p className={c.ok ? 'text-good' : 'text-warn'}>{c.ok === null ? 'فایل ستون مانده ندارد؛ چند مبلغ را خودتان چک کنید.' : c.ok ? 'مبلغ‌ها با ستون مانده‌ی بانک جور است.' : `در ${fa(c.pairs - c.matched)} جا مبلغ با مانده‌ی بانک جور نیست. قبل از ذخیره بررسی کنید.`}</p>
          {parsed.amountOnlyPositive && <p className="text-bad">معلوم نیست کدام ردیف خرج است و کدام درآمد. از هوش مصنوعی بخواهید این فایل را بررسی کند.</p>}
          {parsed.skipped.length > 0 && <p>{fa(parsed.skipped.length)} ردیف وارد نمی‌شود، مثلا «{parsed.skipped[0].text}».</p>}
        </div>}
        {done && <div className="space-y-1"><p className="font-bold text-good">{fa(done.added)} تراکنش اضافه شد، {fa(done.duplicates)} تکراری کنار رفت.</p>
          {local ? <p>در دفتر همین دستگاه ذخیره شد. با بستن صفحه هم باقی می‌ماند.</p> : <p>نسخهٔ دانلودی هنوز در دفتر ذخیره نشده. قبل از ساخت صندوق آن را در پوشهٔ <bdi>data</bdi> با نام <bdi>my-ledger.js</bdi> ذخیره کنید.</p>}</div>}
      </div>
      <div className="mt-5 flex gap-3">
        {!done && <button id="import-save" disabled={saving || !n || parsed?.amountOnlyPositive || parsed?.unitGuessed || c?.ok === false} onClick={save} className="rounded-lg bg-accent px-5 py-2 font-bold text-bg disabled:opacity-35">{saving ? 'در حال ذخیره…' : local ? 'اضافه کن' : 'دانلود نسخه'}</button>}
        <button disabled={saving} onClick={() => ref.current?.close()} className="rounded-lg border border-line-strong px-5 py-2 text-ink-2">بستن</button>
      </div>
    </dialog>
  )
}
