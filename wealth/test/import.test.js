const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), path = require('path'), B = require('../lib/import.js');
const sample = f => fs.readFileSync(path.join(__dirname, '../samples', f));
const enc = s => new TextEncoder().encode(s);
const demo = () => B.deserialize(fs.readFileSync(path.join(__dirname, '../data/demo-ledger.js'), 'utf8'));
test('three different layouts give the same 24 transactions', async () => {
  const all = await Promise.all(['bank-1-utf8.csv', 'bank-2-windows1256.csv', 'bank-3.xlsx'].map(f => B.parse(sample(f))));
  const core = p => p.transactions.map(t => [t.date, t.time, t.amount, t.balance]);
  assert.equal(all[0].transactions.length, 24);
  assert.deepEqual(core(all[1]), core(all[0])); assert.deepEqual(core(all[2]), core(all[0]));
  all.forEach(p => assert.equal(p.balanceCheck.ok, true));
  assert.equal(all[0].transactions[0].amount, -2840000);
  assert.deepEqual(all.map(p => p.unitGuessed), [false, false, true]); assert.equal(all[1].skipped.length, 1);
});
test('importing twice adds nothing; two identical purchases both stay', async () => {
  const l = demo(), p = await B.parse(sample('bank-1-utf8.csv'));
  assert.equal(B.merge(l, 'card', p).added, 24); assert.equal(B.merge(l, 'card', p).added, 0);
  const twin = await B.parse(enc('تاریخ,مبلغ,شرح\n1405/11/20,-500000,کافه\n1405/11/20,-500000,کافه'));
  assert.equal(B.merge(l, 'card', twin).added, 2); assert.equal(B.merge(l, 'card', twin).added, 0);
});
test('a wrong amount is caught by the balance column', async () => {
  const p = await B.parse(enc('تاریخ,برداشت,واریز,مانده\n1405/10/01,0,1000,5000\n1405/10/02,700,0,4400'));
  assert.equal(p.balanceCheck.ok, false);
});
test('unsigned amounts with no type column are flagged', async () => {
  assert.equal((await B.parse(enc('تاریخ,مبلغ\n1405/10/01,1000\n1405/10/02,700'))).amountOnlyPositive, true);
});
test('dates', () => {
  assert.equal(B.parseDate('2026-03-21').date, '1405-01-01'); assert.equal(B.parseDate('2025-03-20').date, '1403-12-30');
  assert.equal(B.parseDate('2026-12-23').date, '1405-10-02'); assert.equal(B.parseDate('۱۴۰۵/۰۹/۰۳ ۱۴:۰۵').time, '14:05');
  assert.equal(B.parseDate('14050912').date, '1405-09-12'); assert.equal(B.parseDate('05/09/12').date, '1405-09-12');
  assert.equal(B.parseDate('1405/13/01'), null); assert.equal(B.parseDate('2026-02-30'), null);
});
test('Jalali conversion agrees with the platform calendar', () => {
  const f = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year: 'numeric', month: 'numeric', day: 'numeric', timeZone: 'UTC' });
  for (let i = 0; i < 20000; i += 7) {
    const d = new Date(Date.UTC(1995, 0, 1 + i)), p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
    assert.deepEqual(B.gregorianToJalali(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate()), [+p.year, +p.month, +p.day], d.toISOString());
  }
});
test('clear message for old xls, pdf and unknown columns', async () => {
  await assert.rejects(B.parse(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0]))); await assert.rejects(B.parse(enc('%PDF-1.4'))); await assert.rejects(B.parse(enc('a,b\n1,2')));
});
test('only the unclear rows are left to ask about', async () => {
  const l = demo(), before = l.transactions.length; B.merge(l, 'card', await B.parse(sample('bank-1-utf8.csv')));
  assert.equal(l.transactions.slice(before).filter(t => t.category === 'نامشخص').length, 3); assert.equal(l.meta.today, '1405-10-25');
});
