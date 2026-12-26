// Both the assistant and the localhost importer write the same file.
const fs = require('node:fs'), path = require('node:path'), B = require('./import.js');
const DATA = path.join(__dirname, '..', 'data'), MINE = path.join(DATA, 'my-ledger.js');

function read() {
  try { return fs.readFileSync(MINE, 'utf8'); }
  catch (e) { if (e.code === 'ENOENT') return null; throw e; }
}

function check(l) {
  const ids = new Set(), acc = new Set(l.accounts.map(a => a.id)), bad = [];
  if (acc.size !== l.accounts.length) bad.push('شناسهٔ حساب تکراری است');
  l.transactions.forEach(t => {
    if (ids.has(t.id)) bad.push('شناسه‌ی تکراری ' + t.id); ids.add(t.id);
    const d = B.parseDate(t.date);
    if (!d || d.date !== t.date) bad.push(t.id + ': تاریخ نادرست ' + t.date);
    if (!Number.isFinite(t.amount) || t.amount === 0) bad.push(t.id + ': مبلغ نادرست');
    if (!acc.has(t.account)) bad.push(t.id + ': حساب ناشناخته ' + t.account);
    if (!t.category) bad.push(t.id + ': بدون دسته');
  });
  l.accounts.forEach(a => { if (!Number.isFinite(a.balance)) bad.push('موجودی نادرست: ' + a.id); });
  if (bad.length) throw new Error('دفتر مشکل دارد:\n- ' + bad.join('\n- '));
}

// Exclusive staging file serializes writers. Recheck the version under that lock
// so even an edit prepared before another process saved cannot overwrite it.
function save(ledger, expected) {
  check(ledger);
  const tmp = MINE + '.tmp';
  const fd = fs.openSync(tmp, 'wx', 0o600);
  let published = false;
  try {
    if (read() !== expected) throw new Error('دفتر تغییر کرده است. دوباره تلاش کنید.');
    fs.writeFileSync(fd, B.serialize(ledger));
    fs.fsyncSync(fd);
    if (expected !== null) fs.copyFileSync(MINE, MINE + '.bak');
    fs.renameSync(tmp, MINE);
    published = true;
  } finally {
    fs.closeSync(fd);
    if (!published) fs.unlinkSync(tmp);
  }
}

module.exports = { DATA, MINE, read, save, check };
