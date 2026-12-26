/* Bank statement reader. Runs unchanged in the browser and in Node.
   Bytes in -> clean transactions out, plus a report of everything it could not read. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BankImport = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ---------- text ----------
  function digits(s) {
    return String(s).replace(/[۰-۹]/g, d => d.charCodeAt(0) - 0x06f0).replace(/[٠-٩]/g, d => d.charCodeAt(0) - 0x0660);
  }
  function clean(s) {
    return digits(s == null ? '' : s).replace(/ي|ى/g, 'ی').replace(/ك/g, 'ک')
      .replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const headerKey = s => clean(s).replace(/[\u200c\s_().:\-\/]/g, '').toLowerCase();

  // ---------- dates: everything becomes Jalali YYYY-MM-DD ----------
  function gregorianToJalali(gy, gm, gd) {
    const before = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    const gy2 = gm > 2 ? gy + 1 : gy;
    let days = 355666 + 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) + gd + before[gm - 1];
    let jy = -1595 + 33 * Math.floor(days / 12053);
    days %= 12053;
    jy += 4 * Math.floor(days / 1461);
    days %= 1461;
    if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
    const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
    const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
    return [jy, jm, jd];
  }
  const pad = n => String(n).padStart(2, '0');
  function today() {
    const d = new Date();
    return gregorianToJalali(d.getFullYear(), d.getMonth() + 1, d.getDate()).map(pad).join('-');
  }
  function parseDate(raw) {
    const s = clean(raw);
    const t = s.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    const time = t ? pad(t[1]) + ':' + t[2] + (t[3] ? ':' + t[3] : '') : null;
    const rest = t ? s.replace(t[0], ' ') : s;
    let y, m, d, k;
    if ((k = rest.match(/(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/))) [y, m, d] = [+k[1], +k[2], +k[3]];
    else if ((k = rest.match(/(?:^|\D)(1[34]\d{2}|20\d{2})(\d{2})(\d{2})(?:\D|$)/))) [y, m, d] = [+k[1], +k[2], +k[3]];
    else if ((k = rest.match(/^\s*(\d{2})\/(\d{1,2})\/(\d{1,2})\s*$/))) {
      // short Jalali year: 05/09/12 -> 1405, 99/01/05 -> 1399
      y = +k[1] >= 80 ? 1300 + +k[1] : 1400 + +k[1]; m = +k[2]; d = +k[3];
    } else if (/^\d{5}(\.\d+)?$/.test(s) && +s > 36000 && +s < 73000) {
      // Excel serial date
      const g = new Date(Math.round((Math.floor(+s) - 25569) * 86400000));
      [y, m, d] = [g.getUTCFullYear(), g.getUTCMonth() + 1, g.getUTCDate()];
    } else return null;
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    if (y >= 1900) {
      if (d > new Date(Date.UTC(y, m, 0)).getUTCDate()) return null;
      [y, m, d] = gregorianToJalali(y, m, d);
    } else if (y < 1300 || y > 1500 || (m > 6 && d > 30)) return null;
    return { date: y + '-' + pad(m) + '-' + pad(d), time };
  }

  // ---------- numbers ----------
  function parseAmount(raw) {
    let s = clean(raw).replace(/ریال|تومان|IRR|IRT/gi, '').replace(/[−–]/g, '-').replace(/٫/g, '.').replace(/[,٬،'\s]/g, '');
    if (s === '' || s === '-') return null;
    let neg = false;
    if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
    if (s.endsWith('-')) { neg = true; s = s.slice(0, -1); }
    if (s.startsWith('-')) { neg = true; s = s.slice(1); }
    s = s.replace(/^\+/, '');
    if (!/^\d+(\.\d+)?$/.test(s)) return NaN;
    return neg ? -Number(s) : Number(s);
  }

  // ---------- file formats ----------
  function decode(bytes) {
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
    catch (e) { return new TextDecoder('windows-1256').decode(bytes); }
  }
  function parseDelimited(text) {
    const sample = text.slice(0, 5000);
    const delim = [',', '\t', ';', '|'].map(c => [c, sample.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
    const rows = [];
    let row = [], cell = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; }
      else if (c === delim) { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); rows.push(row); row = []; cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  }
  function entities(s) {
    return s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
      .replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  }
  function parseHtmlTable(text) {
    return (text.match(/<tr[\s\S]*?<\/tr>/gi) || []).map(tr =>
      (tr.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || []).map(td => entities(td.replace(/<[^>]*>/g, ' '))));
  }
  async function unzip(bytes, wanted) {
    const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let end = bytes.length - 22;
    while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('فایل اکسل ناقص یا خراب است.');
    const files = {};
    let p = v.getUint32(end + 16, true);
    for (let n = v.getUint16(end + 10, true); n > 0; n--) {
      const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true);
      const nameLen = v.getUint16(p + 28, true), skip = v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
      const local = v.getUint32(p + 42, true);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
      if (wanted(name)) {
        const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
        const data = bytes.slice(start, start + size);
        files[name] = method === 0 ? new TextDecoder().decode(data)
          : await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
      }
      p += 46 + nameLen + skip;
    }
    return files;
  }
  async function parseXlsx(bytes) {
    const files = await unzip(bytes, n => /^xl\/(sharedStrings|worksheets\/sheet\d+)\.xml$/.test(n));
    const textOf = x => entities((x.replace(/<rPh[\s\S]*?<\/rPh>/g, '').match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]*>/g, '')).join(''));
    const shared = ((files['xl/sharedStrings.xml'] || '').match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(textOf);
    const sheets = Object.keys(files).filter(n => n.includes('worksheets')).sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));
    let best = [];
    for (const name of sheets) {
      const rows = (files[name].match(/<row[\s\S]*?<\/row>/g) || []).map(r => {
        const out = [];
        for (const m of r.matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const ref = (m[1].match(/\br="([A-Z]+)\d+"/) || [])[1];
          const col = ref ? [...ref].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1 : out.length;
          const type = (m[1].match(/\bt="(\w+)"/) || [])[1];
          const val = ((m[2] || '').match(/<v>([\s\S]*?)<\/v>/) || [])[1];
          out[col] = type === 's' ? shared[+val] : type === 'inlineStr' ? textOf(m[2] || '') : val == null ? '' : entities(val);
        }
        return Array.from(out, c => c == null ? '' : c);
      });
      if (rows.length > best.length) best = rows;
    }
    return best;
  }
  async function toRows(input) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes[0] === 0x50 && bytes[1] === 0x4b) return parseXlsx(bytes);
    if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error('این فایل اکسل قدیمی (xls) است. آن را در اکسل باز کنید و با «Save As» به CSV UTF-8 یا xlsx ذخیره کنید.');
    if (bytes[0] === 0x25 && bytes[1] === 0x50) throw new Error('این فایل PDF است. از بانک خروجی اکسل یا CSV بگیرید.');
    const text = decode(bytes);
    return /<t(able|r)[\s>]/i.test(text) ? parseHtmlTable(text) : parseDelimited(text);
  }

  // ---------- columns ----------
  const COLUMNS = {
    date: ['تاریخ', 'تاریختراکنش', 'تاریخسند', 'تاریخعملیات', 'تاریخوساعت', 'تاریخوزمان', 'زمانتراکنش', 'date', 'transactiondate', 'bookingdate'],
    time: ['ساعت', 'زمان', 'ساعتتراکنش', 'time'],
    debit: ['برداشت', 'بدهکار', 'مبلغبرداشت', 'مبلغبدهکار', 'گردشبدهکار', 'debit', 'withdrawal', 'moneyout'],
    credit: ['واریز', 'بستانکار', 'مبلغواریز', 'مبلغبستانکار', 'گردشبستانکار', 'credit', 'deposit', 'moneyin'],
    amount: ['مبلغ', 'مبلغتراکنش', 'مبلغگردش', 'amount'],
    type: ['نوع', 'نوعتراکنش', 'نوعگردش', 'نوععملیات', 'بدهکاربستانکار', 'واریزبرداشت', 'type'],
    balance: ['مانده', 'موجودی', 'ماندهحساب', 'باقیمانده', 'ماندهپسازتراکنش', 'balance'],
    description: ['شرح', 'توضیحات', 'شرحتراکنش', 'شرحسند', 'شرحعملیات', 'بابت', 'توضیح', 'description', 'details'],
    ref: ['شمارهسند', 'شمارهپیگیری', 'کدپیگیری', 'کدرهگیری', 'شمارهمرجع', 'سند', 'reference']
  };
  const unitWords = /(ریال|تومان|irr|irt|بهریال|بهتومان)/g;
  function findHeader(rows) {
    for (let i = 0; i < Math.min(rows.length, 40); i++) {
      const map = {};
      rows[i].forEach((c, j) => {
        const k = headerKey(c).replace(unitWords, '');
        for (const f in COLUMNS) if (map[f] == null && COLUMNS[f].includes(k)) { map[f] = j; break; }
      });
      if (map.date != null && (map.amount != null || (map.debit != null && map.credit != null))) return { index: i, map };
    }
    return null;
  }

  /** @returns {Promise<{transactions, skipped, unit, unitGuessed, balanceCheck, latestBalance}>} amounts in toman */
  async function parse(input, options) {
    const opt = options || {};
    const rows = await toRows(input);
    const head = findHeader(rows);
    if (!head) throw new Error('ستون‌های تاریخ و مبلغ پیدا نشد. نام ستون‌های این فایل را در lib/import.js به COLUMNS اضافه کنید (این کار را می‌توانید به هوش مصنوعی بسپارید).');
    const top = clean(rows.slice(0, head.index + 1).map(r => r.join(' ')).join(' '));
    const headerUnit = /تومان|IRT/i.test(top) && !/ریال|IRR/i.test(top) ? 'toman' : /ریال|IRR/i.test(top) ? 'rial' : null;
    const unit = opt.unit || headerUnit || 'rial';
    const div = unit === 'rial' ? 10 : 1;
    const m = head.map, get = (r, f) => m[f] == null ? '' : r[m[f]];
    const transactions = [], skipped = [];
    rows.slice(head.index + 1).forEach((r, i) => {
      if (!r.some(c => clean(c) !== '')) return;
      const line = head.index + 2 + i;
      const skip = why => skipped.push({ line, why, text: r.map(clean).filter(Boolean).join(' | ').slice(0, 120) });
      const when = parseDate(get(r, 'date'));
      if (!when) return skip('تاریخ خوانده نشد');
      let amount;
      if (m.debit != null && m.credit != null) {
        const out = parseAmount(get(r, 'debit')), inn = parseAmount(get(r, 'credit'));
        if (Number.isNaN(out) || Number.isNaN(inn)) return skip('مبلغ خوانده نشد');
        amount = Math.abs(inn || 0) - Math.abs(out || 0);
      } else {
        amount = parseAmount(get(r, 'amount'));
        if (amount == null || Number.isNaN(amount)) return skip('مبلغ خوانده نشد');
        const kind = clean(get(r, 'type'));
        if (/برداشت|بدهکار|debit|withdraw/i.test(kind)) amount = -Math.abs(amount);
        else if (/واریز|بستانکار|credit|deposit/i.test(kind)) amount = Math.abs(amount);
        else if (kind && m.type != null && amount > 0) return skip('واریز یا برداشت بودن مشخص نیست');
      }
      if (!amount) return skip('مبلغ صفر');
      const bal = parseAmount(get(r, 'balance'));
      const separateTime = parseDate('1400/01/01 ' + clean(get(r, 'time')));
      transactions.push({
        date: when.date, time: when.time || (separateTime && separateTime.time) || null, amount: amount / div,
        balance: bal == null || Number.isNaN(bal) ? null : bal / div,
        description: clean(get(r, 'description')), ref: clean(get(r, 'ref')) || null
      });
    });

    // The bank's own running balance tells us whether signs and units were read correctly.
    let asc = 0, desc = 0, pairs = 0;
    for (let i = 1; i < transactions.length; i++) {
      const a = transactions[i - 1], b = transactions[i];
      if (a.balance == null || b.balance == null) continue;
      pairs++;
      if (Math.abs(a.balance + b.amount - b.balance) < 0.11) asc++;
      if (Math.abs(b.balance + a.amount - a.balance) < 0.11) desc++;
    }
    const good = Math.max(asc, desc);
    let newestFirst = desc > asc;
    if (asc === desc && transactions.length > 1) newestFirst = transactions[0].date > transactions[transactions.length - 1].date;
    if (newestFirst) transactions.reverse();
    const last = transactions[transactions.length - 1];
    const amountOnlyPositive = m.debit == null && m.type == null && transactions.length > 1 && transactions.every(t => t.amount > 0);
    return {
      transactions, skipped, unit, unitGuessed: !opt.unit && !headerUnit, amountOnlyPositive,
      balanceCheck: { pairs, matched: good, ok: pairs === 0 ? null : good === pairs },
      latestBalance: last && last.balance != null ? { amount: last.balance, date: last.date } : null
    };
  }

  // ---------- ledger ----------
  function categorize(description, amount, rules) {
    const d = clean(description).replace(/\u200c/g, ' ').toLowerCase();
    for (const r of rules || []) {
      if (r.only === 'income' && amount < 0) continue;
      if (r.only === 'expense' && amount > 0) continue;
      if (d.includes(clean(r.match).replace(/\u200c/g, ' ').toLowerCase())) return { category: r.category, sub: r.sub || null };
    }
    return { category: 'نامشخص', sub: null };
  }
  const keyOf = t => [t.date, t.time || '', t.amount, t.balance == null ? '' : t.balance, t.ref || '', clean(t.description)].join('|');

  /** Adds only new rows. Importing the same or an overlapping file twice never doubles anything. */
  function merge(ledger, accountId, parsed) {
    const account = ledger.accounts.find(a => a.id === accountId);
    if (!account) throw new Error('حساب «' + accountId + '» در دفتر نیست.');
    const have = new Map();
    for (const t of ledger.transactions) if (t.account === accountId) have.set(keyOf(t), (have.get(keyOf(t)) || 0) + 1);
    let next = ledger.transactions.reduce((n, t) => Math.max(n, +(String(t.id).match(/^t(\d+)$/) || [0, 0])[1]), 0) + 1;
    let added = 0, duplicates = 0;
    for (const t of parsed.transactions) {
      const k = keyOf(t), n = have.get(k) || 0;
      if (n > 0) { have.set(k, n - 1); duplicates++; continue; }
      ledger.transactions.push(Object.assign({ id: 't' + next++, account: accountId }, t, categorize(t.description, t.amount, ledger.rules)));
      added++;
    }
    const lb = parsed.latestBalance;
    if (lb && (!account.balanceDate || lb.date >= account.balanceDate)) { account.balance = lb.amount; account.balanceDate = lb.date; }
    // the demo has a fixed "today"; move it forward so newly imported days are visible
    const newest = parsed.transactions.reduce((d, t) => t.date > d ? t.date : d, '');
    if (ledger.meta.today && newest > ledger.meta.today) ledger.meta.today = newest;
    ledger.meta.updatedAt = today();
    return { added, duplicates, balanceUpdated: !!lb };
  }
  const serialize = ledger => '// دفتر مالی. فقط همین فایل اطلاعات شماست. مبلغ‌ها به تومان، خرج‌ها منفی، تاریخ‌ها شمسی.\nwindow.LEDGER = ' + JSON.stringify(ledger, null, 2) + ';\n';
  const deserialize = text => JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));

  return { parse, merge, categorize, serialize, deserialize, today, parseDate, parseAmount, clean, gregorianToJalali };
});
