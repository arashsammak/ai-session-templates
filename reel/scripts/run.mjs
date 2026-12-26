// One command per job: installs what is missing, works quietly, opens the result.
// node scripts/run.mjs film | render | preview     (npm run film, npm run render, npm run preview)
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
const job = process.argv[2], win = process.platform === 'win32', root = path.join(import.meta.dirname, '..'); process.chdir(root);
const fail = m => { console.error(m); process.exit(1); };
const hint = 'If this ran in a sandbox, run the same command again outside it (ask the person to approve).';
const open = t => { if (process.env.NO_OPEN) return; const [b, a] = win ? ['cmd', ['/c', 'start', '', t]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [t]]; spawn(b, a, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); };
if (!fs.existsSync('node_modules/@remotion/cli')) {
  console.log('بار اول: نصب ابزارها، یکی دو دقیقه...');
  const r = spawnSync('npm', ['install', '--no-fund', '--no-audit', '--loglevel=error'], { stdio: ['ignore', 'ignore', 'inherit'], shell: win });
  if (r.status !== 0) fail(`نصب نشد. اینترنت را بررسی کنید. ${hint}`);
}
const cli = 'node_modules/@remotion/cli/remotion-cli.js';
if (job === 'preview') {
  const port = 3123, up = () => new Promise(ok => http.get({ host: 'localhost', port, timeout: 1000 }, r => { r.resume(); ok(true); }).on('error', () => ok(false)));
  if (!await up()) {
    spawn(process.execPath, [cli, 'studio', `--port=${port}`, '--no-open'], { detached: true, stdio: 'ignore' }).unref();
    for (let i = 0; i < 60 && !await up(); i++) await new Promise(r => setTimeout(r, 500));
    if (!await up()) fail(`پیش‌نمایش روشن نشد. ${hint}`);
  }
  console.log(`پیش‌نمایش: http://localhost:${port}`); open(`http://localhost:${port}`);
} else {
  const [comp, out, extra] = { film: ['Film', 'out/film.mp4', ['--crf=17']], render: ['Reel', 'out/reel.mp4', []] }[job] || fail('film, render یا preview');
  const t = Date.now(), r = spawnSync(process.execPath, [cli, 'render', comp, out, ...extra, '--log=error'], { stdio: ['ignore', 'ignore', 'inherit'] });
  if (r.status !== 0) fail(`ساخته نشد. ${hint}`);
  console.log(`آماده شد: ${out} (${Math.round((Date.now() - t) / 1000)} ثانیه)`); open(out);
}
