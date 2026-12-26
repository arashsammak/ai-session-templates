const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { spawnSync } = require('node:child_process');
const B = require('../lib/import.js');

// Exercise the actual server and CLI together, never the owner's files.
function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'wealth-test-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  for (const dir of ['tools','data','lib']) fs.mkdirSync(path.join(root,dir));
  for (const name of ['tools/serve.js','tools/ledger.js','lib/import.js','lib/ledger-store.js','data/empty-ledger.js','data/demo-ledger.js'])
    fs.copyFileSync(path.join(__dirname, '..', name), path.join(root, name));
  const port = 47340;
  const run = (tool, ...args) => spawnSync(process.execPath, [path.join(root, 'tools', tool + '.js'), ...args],
    { encoding: 'utf8', env: { ...process.env, PORT: String(port), NO_OPEN: '1' } });
  const start = () => {
    const cmd = run('serve');
    assert.match(cmd.stdout, /localhost:47340\b/, cmd.stderr);
  };
  const stop = () => assert.match(run('serve', 'stop').stdout, /خاموش شد/);
  const store = require(path.join(root,'lib/ledger-store.js'));
  return { store, run, start, stop, base: 'http://127.0.0.1:' + port };
}
test('a stale writer cannot replace an import, even with a valid ledger', t => {
  const {store, run} = fixture(t);
  assert.equal(run('ledger','new').status, 0);
  const old = store.read();
  const imported = run('ledger','import',path.join(__dirname,'../samples/bank-1-utf8.csv'),'--account','main');
  assert.equal(imported.status,0,imported.stderr);
  const current = store.read();
  assert.throws(() => store.save(B.deserialize(old),old),/تغییر/);
  assert.equal(store.read(),current);
  assert.equal(fs.readFileSync(store.MINE+'.bak','utf8'),old);
  assert.equal(fs.existsSync(store.MINE+'.tmp'),false);
});
test('local import, vault creation, another import, restart and retry preserve the same ledger', async t => {
  const {store, run, start, stop, base} = fixture(t);
  const sample = fs.readFileSync(path.join(__dirname,'../samples/bank-1-utf8.csv'));
  const post = (body, mode='personal', origin=base) => fetch(base+'/__import?account=main&mode='+mode,
    { method: 'POST', headers: { connection: 'close', origin, 'content-type':'application/octet-stream' }, body });
  const read = async () => (await fetch(base+'/__ledger', {headers:{connection:'close'}})).json();
  start();
  try {
    assert.equal(await read(),null);
    assert.equal((await post(sample,'new','https://other.invalid')).status,403);
    assert.equal((await post('تاریخ,مبلغ\n1405/01/01,-100','new')).status,422);
    assert.equal((await post('تاریخ,مبلغ تومان,مانده\n1405/01/01,-100,900\n1405/01/02,-100,700','new')).status,422);
    assert.equal(store.read(),null);
    const first = await post(sample,'new');
    assert.equal(first.status,200);
    const {ledger, result} = await first.json();
    assert.equal(result.added,24);
    assert.equal(ledger.transactions.length,24);
    assert.equal(ledger.vaults.length,0);
    assert(!ledger.meta.demo);
    const original = store.read();
    for (const id of ['gold','safety','silver','stocks']) {
      const add = run('ledger','vault','--id',id,'--monthly','5000000');
      assert.equal(add.status,0,add.stderr);
      if (id === 'gold') assert.equal(fs.readFileSync(store.MINE+'.bak','utf8'),original);
    }
    const saved = await read();
    assert.deepEqual(saved.transactions,ledger.transactions);
    assert.deepEqual(saved.accounts[0],ledger.accounts[0]);
    assert.equal(saved.vaults.length,4);
    assert.notEqual(run('ledger','vault','--id','gold','--monthly','1000').status,0);
    assert.equal((await post(sample,'new')).status,409);
    assert.equal((await post(sample)).status,200);
    assert.deepEqual(await read(),saved);
    const next = await post('تاریخ,مبلغ تومان,شرح\n1405/11/11,-100,کافه');
    assert.equal(next.status,200);
    stop(); start();
    const final = await read();
    assert.deepEqual(final.vaults,saved.vaults);
    assert.equal(final.transactions.length,25);
    assert.deepEqual(final.transactions.slice(0,24),ledger.transactions);
    assert.equal((await fetch(base+'/data/my-ledger.js.bak')).status,404);
  } finally { stop(); }
});
