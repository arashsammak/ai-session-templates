#!/usr/bin/env node
// Shows the dashboard at http://localhost:4680. No packages.
// npm start: runs in the background and opens the browser.  npm stop: turns it off.
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const B = require('../lib/import.js'), store = require('../lib/ledger-store.js');
const ROOT = path.join(__dirname, '..'), ID = 'daftar:' + encodeURIComponent(fs.realpathSync(ROOT)), HOST = '127.0.0.1';
const FIRST = +process.env.PORT || 4680, PORTS = Array.from({ length: 10 }, (_, i) => FIRST + i);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.woff2': 'font/woff2' };
// Only what the dashboard itself loads. The inbox, backups and hidden files are never served.
const ALLOWED = /^\/(index\.html|lib\/import\.js|data\/(my|demo|empty)-ledger\.js|fonts\/[\w-]+\.woff2)$/;
const request = (port, url, method = 'GET') => new Promise(ok => {
  const q = http.request({ host: HOST, port, path: url, method, timeout: 1000 }, r => { let b = ''; r.on('data', d => b += d).on('end', () => ok(b)); });
  q.on('error', e => ok(e.code === 'EPERM' || e.code === 'EACCES' ? 'BLOCKED' : null)).on('timeout', () => { q.destroy(); ok(null); }).end();
});
const blocked = () => { console.error('BLOCKED: this sandbox cannot reach local servers, so the dashboard may well be running. Run the same command again outside the sandbox (ask the person to approve it). To only look at the dashboard, a double click on index.html works too.'); process.exit(1); };
const running = async () => { for (const p of PORTS) { const id = await request(p, '/__id'); if (id === 'BLOCKED') blocked(); if (id === ID) return p; } };

// Accept a statement only from this dashboard. Never accept a replacement ledger.
async function importStatement(q, send) {
  const params = new URLSearchParams(q.url.split('?')[1]), unit = params.get('unit') || undefined;
  if (q.headers.origin !== 'http://' + q.headers.host || q.headers['content-type'] !== 'application/octet-stream') return send(403, 'no');
  if (unit && !['rial','toman'].includes(unit)) return send(400, 'واحد نامعتبر است.');
  const chunks = [];
  let bytes = 0, parsed;
  try {
    for await (const chunk of q) {
      bytes += chunk.length;
      if (bytes > 20 * 1024 * 1024) return send(413, 'حجم فایل بیشتر از ۲۰ مگابایت است.');
      chunks.push(chunk);
    }
    parsed = await B.parse(Buffer.concat(chunks), { unit });
  } catch { return send(400, 'فایل خوانده نشد. چیزی ذخیره نشد.'); }
  if (!parsed.transactions.length || parsed.unitGuessed || parsed.balanceCheck.ok === false || parsed.amountOnlyPositive)
    return send(422, 'واحد، مبلغ‌ها و مانده را بررسی کنید. چیزی ذخیره نشد.');
  try {
    // Load after parsing so a vault added while the dialog was open is preserved.
    const source = store.read();
    const ledger = B.deserialize(source ?? fs.readFileSync(path.join(store.DATA, 'empty-ledger.js'), 'utf8'));
    const mode = source === null ? 'new' : ledger.meta.demo ? 'demo' : 'personal';
    const account = params.get('account');
    if (mode !== params.get('mode') || !ledger.accounts.some(a => a.id === account))
      return send(409, 'دفتر یا حساب تغییر کرده است. صفحه را دوباره باز کنید.');
    const result = B.merge(ledger, account, parsed);
    if (result.added) store.save(ledger, source);
    else return send(200, JSON.stringify({ ledger: B.deserialize(source), result }), 'application/json');
    return send(200, JSON.stringify({ ledger, result }), 'application/json');
  } catch {
    return send(409, 'ذخیره انجام نشد. دفتر را بررسی کنید و دوباره تلاش کنید.');
  }
}

function serve(port) {
  const s = http.createServer((q, r) => {
    const send = (code, body, type = 'text/plain; charset=utf-8') => r.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', 'cross-origin-resource-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY' }).end(body);
    // Other websites open in the same browser must not be able to read the ledger.
    if (![`localhost:${port}`, `${HOST}:${port}`].includes(q.headers.host)) return send(403, 'no');
    const url = q.url.split('?')[0] === '/' ? '/index.html' : q.url.split('?')[0], site = q.headers['sec-fetch-site'];
    if (url !== '/index.html' && site && site !== 'same-origin' && site !== 'none') return send(403, 'no');
    if (url === '/__id') return send(200, ID);
    if (url === '/__ledger' && q.method === 'GET') {
      try {
        const source = store.read();
        return send(200, JSON.stringify(source === null ? null : B.deserialize(source)), 'application/json');
      } catch { return send(500, 'دفتر خوانده نشد.'); }
    }
    if (url === '/__import' && q.method === 'POST') return importStatement(q, send);
    if (url === '/__stop' && q.method === 'POST' && !q.headers.origin) { send(200, 'bye'); return setTimeout(() => process.exit(0), 50); }
    if (q.method !== 'GET' || !ALLOWED.test(url)) return send(404, 'not found');
    fs.readFile(path.join(ROOT, url), (e, b) => e ? send(404, 'not found') : send(200, b, TYPES[path.extname(url)]));
  });
  s.on('error', e => e.code === 'EADDRINUSE' && port < PORTS.at(-1) ? serve(port + 1) : process.exit(1)).listen(port, HOST);
}
function open(target) {
  if (process.env.NO_OPEN) return;
  const [bin, args] = process.platform === 'darwin' ? ['open', [target]] : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', target]] : ['xdg-open', [target]];
  spawn(bin, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
}
async function main() {
  const cmd = process.argv[2];
  if (cmd === '--run') return serve(FIRST);
  let port = await running();
  if (cmd === 'stop') { if (port) { await request(port, '/__stop', 'POST'); for (let i = 0; i < 30 && await running(); i++) await new Promise(r => setTimeout(r, 100)); } return console.log(port ? 'داشبورد خاموش شد.' : 'داشبورد روشن نبود.'); }
  const already = !!port;
  if (!port) {
    // Finds out at once if a sandbox forbids opening a port, instead of failing silently in the background.
    if (await new Promise(ok => { const t = http.createServer().on('error', ok).listen(0, HOST, () => t.close(() => ok())); })) blocked();
    spawn(process.execPath, [__filename, '--run'], { cwd: ROOT, detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 40 && !port; i++) { await new Promise(r => setTimeout(r, 100)); port = await running(); }
    if (!port) { console.error('داشبورد روشن نشد. روی index.html دوبار کلیک کنید؛ همان کار را می‌کند.'); process.exit(1); }
  }
  const url = `http://localhost:${port}`;
  console.log(`${already ? 'داشبورد از قبل روشن است' : 'داشبورد روشن شد'}: ${url}\nخاموش کردن: npm stop`);
  open(url);
}
main();
