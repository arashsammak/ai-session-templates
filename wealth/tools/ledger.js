#!/usr/bin/env node
// The assistant's (and your) command line for the ledger. No packages needed.
const fs = require('fs'), path = require('path'), B = require('../lib/import.js');
const store = require('../lib/ledger-store.js'), { DATA, MINE, check } = store;
const args = process.argv.slice(3), cmd = process.argv[2];
const opt = n => { const i = args.indexOf('--' + n); return i < 0 ? undefined : args[i + 1]; };
const die = m => { console.error('خطا: ' + m); process.exit(1); };
let source;
function load() {
  source = store.read();
  if (source === null) die('هنوز دفتری ندارید. اول: node tools/ledger.js new');
  return B.deserialize(source);
}
const save = ledger => store.save(ledger, source);
// Unclear rows, grouped, so one answer settles all of them
function pending(l) {
  const groups = {};
  l.transactions.filter(t => t.category === 'نامشخص').forEach(t => (groups[t.description] ||= []).push(t));
  const list = Object.entries(groups);
  console.log(list.length ? 'نامشخص:' : 'هیچ تراکنش نامشخصی نمانده.');
  list.forEach(([d, a]) => console.log(`${a.map(t => t.id).join(',')} | ${d} | ${a.map(t => t.date + ' ' + t.amount).join(' ; ')}`));
  l.questions.forEach(q => console.log(`سؤال ${q.id} (${q.txIds.join(',')}): ${q.text}`));
}
const pick = l => (opt('ids') || die('--ids لازم است، مثل --ids t12,t15')).split(',').map(id => l.transactions.find(t => t.id === id) || die('تراکنش ' + id + ' نیست.'));
const commands = {
  new() {
    if (fs.existsSync(MINE)) die('data/my-ledger.js از قبل هست. برای شروع دوباره، خودتان جابه‌جایش کنید.');
    const from = args.includes('--demo') ? 'demo-ledger.js' : 'empty-ledger.js';
    const l = B.deserialize(fs.readFileSync(path.join(DATA, from), 'utf8'));
    // practice copy: the demo's own questions count as answered, so an import shows only the new ones
    l.transactions.forEach(t => { if (t.category === 'نامشخص') { t.category = 'شخصی'; t.note = 'نمونه‌ی جواب‌داده‌شده'; } });
    l.questions = [];
    store.save(l, null);
    console.log('ساخته شد: data/my-ledger.js' + (args.includes('--demo') ? ' (با داده‌ی نمایشی)' : ''));
  },
  vault() {
    const l = load(), id = opt('id'), monthly = B.parseAmount(opt('monthly') || '');
    if (!id || !Number.isSafeInteger(monthly) || monthly <= 0) die('شناسه و سهم ماهانهٔ مثبت لازم است.');
    if (l.vaults.some(v => v.id === id)) die('این صندوق از قبل هست. چیزی تغییر نکرد.');
    const defaults = {
      safety: ['پس‌انداز', '#3ce8ae', 'به حساب پس[‌ ]?انداز'],
      gold: ['طلا', '#f0b429', 'طلای آب[‌ ]?شده|خرید طلا'],
      silver: ['نقره', '#c9d3dc', 'خرید نقره'],
      stocks: ['سهام', '#5a8eee', 'خرید سهام|صندوق سهامی']
    };
    const [label, color, match] = Object.hasOwn(defaults, id) ? defaults[id] : [];
    const v = { id, label: opt('label') || label, group: opt('group') || (id === 'safety' ? 'safety' : 'invest'),
      color: opt('color') || color || '#a078e0', match: opt('match') || match, monthly };
    if (!v.label || !v.match || !['safety','invest','life'].includes(v.group)) die('نام، الگوی واریز یا گروه صندوق مشخص نیست.');
    if (l.vaults.some(x => x.label === v.label)) die('نام صندوق تکراری است.');
    new RegExp(v.match);
    const account = opt('account') || (id === 'safety' ? 'save' : null);
    if (account) {
      if (opt('holding')) die('فقط یکی از حساب یا دارایی را انتخاب کنید.');
      if (!l.accounts.some(a => a.id === account)) {
        if (id !== 'safety' || account !== 'save') die('حساب پیدا نشد.');
        l.accounts.push({ id: account, name: 'حساب پس‌انداز', type: 'savings', balance: 0, balanceDate: null });
      }
      v.accountId = account;
    } else v.holdingId = opt('holding') || id;
    l.vaults.push(v);
    l.meta.updatedAt = B.today();
    save(l);
    console.log('صندوق ساخته شد:', v.label);
  },
  add() {
    const l = load(), amount = B.parseAmount(opt('amount') || ''), account = opt('account') || (l.accounts[0] || {}).id;
    if (!amount) die('مبلغ لازم است. مثال: --amount -850000 (تومان، خرج منفی)');
    const a = l.accounts.find(x => x.id === account) || die('حساب «' + account + '» نیست. حساب‌ها: ' + l.accounts.map(x => x.id).join(', '));
    const when = B.parseDate(opt('date') || B.today()) || die('تاریخ نادرست است. نمونه: 1405-10-02');
    const description = opt('desc') || die('شرح لازم است: --desc');
    const id = 't' + (l.transactions.reduce((n, t) => Math.max(n, +(String(t.id).match(/^t(\d+)$/) || [0, 0])[1]), 0) + 1);
    const t = { id, account, date: when.date, time: null, amount, balance: null, description, ref: null, ...B.categorize(description, amount, l.rules) };
    if (opt('category')) { t.category = opt('category'); t.sub = opt('sub') || null; }
    l.transactions.push(t); a.balance += amount; l.meta.updatedAt = B.today();
    save(l); console.log('ثبت شد:', JSON.stringify(t));
  },
  async import() {
    const file = args[0] || die('نام فایل لازم است.'), account = opt('account') || die('--account لازم است.');
    const l = load(), p = await B.parse(fs.readFileSync(file), { unit: opt('unit') }), c = p.balanceCheck;
    console.log(`خوانده شد: ${p.transactions.length} | واحد: ${p.unit}${p.unitGuessed ? ' (حدس! در فایل نوشته نشده)' : ''} | تطبیق مانده: ${c.ok === null ? 'ستون مانده ندارد' : c.matched + ' از ' + c.pairs}`);
    p.skipped.forEach(s => console.log(`وارد نشد، ردیف ${s.line}: ${s.why} | ${s.text}`));
    if (p.amountOnlyPositive) die('همه‌ی مبلغ‌ها مثبت‌اند؛ خرج و درآمد از هم جدا نیست. چیزی ذخیره نشد.');
    if (c.ok === false && !args.includes('--force')) die('مبلغ‌ها با ستون مانده جور نیست. چیزی ذخیره نشد. بعد از بررسی می‌توانید --force بزنید.');
    if (p.unitGuessed) die(`واحد پول در فایل نوشته نشده و چیزی ذخیره نشد. مثلا ردیف اول: ${Math.abs(p.transactions[0].amount).toLocaleString('en')} تومان، اگر فایل به ${p.unit === 'rial' ? 'ریال' : 'تومان'} باشد (${p.transactions[0].description}).\nNEXT: ask the person "ریال یا تومان؟", then run this again with --unit rial or --unit toman.`);
    if (args.includes('--dry-run')) return console.log('فقط بررسی شد؛ چیزی ذخیره نشد.');
    const day = d => { const [y, m, n] = d.split('-').map(Number); return y * 365 + (m <= 6 ? (m - 1) * 31 : 186 + (m - 7) * 30) + n; };
    const manual = l.transactions.filter(t => t.account === account && t.balance == null && !t.time);
    const r = B.merge(l, account, p); save(l);
    manual.forEach(t => p.transactions.filter(x => x.amount === t.amount && Math.abs(day(x.date) - day(t.date)) <= 3)
      .forEach(x => console.log(`شاید تکراری: ${t.id} که دستی ثبت شده (${t.description}) و ردیف بانک در ${x.date} (${x.description})`)));
    console.log(`اضافه شد: ${r.added} | تکراری: ${r.duplicates}`);
    pending(l);
    if (l.transactions.some(t => t.category === 'نامشخص')) console.log('NEXT: the import is done and saved; the unit and balances are verified, so do not ask about them. Settle what is obvious with "set", save an "ask" for each of the rest, and send those questions to the person in one numbered message.');
  },
  /** Totals the way the dashboard counts them, so nobody has to add up rows. */
  month() {
    const l = load(), today = l.meta.today || B.today(), skip = ['درآمد', 'انتقال داخلی', 'پس‌انداز و سرمایه'];
    const back = ([y, m]) => m === 1 ? [y - 1, 12] : [y, m - 1], key = ([y, m]) => y + '-' + String(m).padStart(2, '0');
    const now = args[0] && !args[0].startsWith('--') ? args[0].slice(0, 7) : today.slice(0, 7), prev = key(back(now.split('-').map(Number)));
    const spent = (m, c) => l.transactions.filter(t => t.date.startsWith(m) && t.amount < 0 && !skip.includes(t.category) && (!c || t.category === c)).reduce((n, t) => n - t.amount, 0);
    const line = (name, c) => console.log(`${name}: ${spent(now, c).toLocaleString('en')} | ${prev}: ${spent(prev, c).toLocaleString('en')}`);
    console.log(`امروزِ دفتر: ${today} | ماه ${now}${now === today.slice(0, 7) ? ' (تا امروز، ماه هنوز تمام نشده)' : ''}، تومان`);
    line('کل خرج');
    [...new Set(l.transactions.map(t => t.category))].filter(c => !skip.includes(c) && (spent(now, c) || spent(prev, c))).sort((a, b) => spent(now, b) - spent(now, a)).forEach(c => line('- ' + c, c));
    console.log(`درآمد: ${l.transactions.filter(t => t.date.startsWith(now) && t.category === 'درآمد').reduce((n, t) => n + t.amount, 0).toLocaleString('en')}`);
  },
  pending() { pending(load()); },
  ask() {
    const l = load(), ids = pick(l).map(t => t.id), text = opt('text') || die('--text لازم است.');
    l.questions = l.questions.map(q => ({ ...q, txIds: q.txIds.filter(id => !ids.includes(id)) })).filter(q => q.txIds.length);
    const n = l.questions.reduce((m, q) => Math.max(m, +q.id.slice(1) || 0), 0) + 1;
    l.questions.push({ id: 'q' + n, txIds: ids, text, ...(opt('guess') ? { guess: opt('guess') } : {}) });
    save(l); console.log('سؤال ثبت شد: q' + n);
  },
  set() {
    const l = load(), category = opt('category') || die('--category لازم است.'), sub = opt('sub') || null, match = opt('remember');
    const rows = pick(l);
    const known = new Set([...'خانه،خوراک،رستوران و کافه،رفت‌وآمد،قبض و اینترنت،اشتراک،خرید،سلامت،شخصی،سفر،کارمزد،انتقال به دیگران،درآمد،انتقال داخلی،پس‌انداز و سرمایه'.split('،'), ...l.transactions.map(t => t.category)]);
    if (!known.has(category) && !args.includes('--new')) die(`دسته‌ی «${category}» تازه است. دسته‌های موجود: ${[...known].join('، ')}. NEXT: pick one of these, or add --new if the person really wants a new one.`);
    if (match) {
      l.rules.unshift({ match, category, ...(sub ? { sub } : {}) });
      l.transactions.filter(t => t.category === 'نامشخص' && !rows.includes(t) && B.categorize(t.description, t.amount, [l.rules[0]]).category === category).forEach(t => rows.push(t));
    }
    rows.forEach(t => { t.category = category; t.sub = sub; if (opt('note')) t.note = opt('note'); });
    const done = new Set(rows.map(t => t.id));
    l.questions = l.questions.map(q => ({ ...q, txIds: q.txIds.filter(id => !done.has(id)) })).filter(q => q.txIds.length);
    l.meta.updatedAt = B.today(); save(l);
    console.log(`${rows.length} تراکنش رفت در «${category}»${match ? '. از این به بعد «' + match + '» خودکار است.' : '.'}`);
  },
  check() { const l = load(); check(l); console.log(`دفتر سالم است: ${l.transactions.length} تراکنش، ${l.accounts.length} حساب.`); }
};
if (!Object.hasOwn(commands, cmd || '')) die('دستورها: new [--demo] | import | month [1405-10] | pending | ask | set | add | vault | check');
Promise.resolve().then(() => commands[cmd]()).catch(e => die(e.message));
