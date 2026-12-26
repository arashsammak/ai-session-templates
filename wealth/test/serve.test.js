const test = require('node:test'), assert = require('node:assert'), { spawnSync } = require('node:child_process'), http = require('node:http'), path = require('node:path');
const tool = path.join(__dirname, '../tools/serve.js'), PORT = '47310', run = (...a) => spawnSync(process.execPath, [tool, ...a], { env: { ...process.env, PORT, NO_OPEN: '1' }, encoding: 'utf8' });
const get = (p, headers = {}) => new Promise(ok => http.get({ host: '127.0.0.1', port: PORT, path: p, headers }, r => { r.resume(); ok(r.statusCode); }));
test('starts in the background, serves only the dashboard, keeps other sites out, stops', async () => {
  try {
    assert.match(run().stdout, /localhost:47310/); assert.match(run().stdout, /از قبل روشن/);
    for (const p of ['/', '/lib/import.js', '/data/demo-ledger.js?t=1']) assert.equal(await get(p), 200, p);
    for (const p of ['/AGENTS.md', '/data/inbox/x.csv', '/data/my-ledger.js.bak', '/data/../AGENTS.md', '/%2e%2e/x', '/.git/config']) assert.equal(await get(p), 404, p);
    assert.equal(await get('/data/demo-ledger.js', { 'sec-fetch-site': 'cross-site' }), 403);
    assert.equal(await get('/data/demo-ledger.js', { host: 'evil.example:47310' }), 403);
  } finally { assert.match(run('stop').stdout, /خاموش شد/); }
  assert.match(run('stop').stdout, /روشن نبود/);
});
