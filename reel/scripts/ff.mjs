// Runs the FFmpeg that ships inside Remotion, so nobody has to install FFmpeg separately.
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
const require = createRequire(import.meta.url);
const cli = path.join(path.dirname(require.resolve('@remotion/cli/package.json')), 'remotion-cli.js');
export function ff(tool, args) {
  const r = spawnSync(process.execPath, [cli, tool, ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) { console.error((r.stderr || r.stdout || String(r.error)).slice(-1500)); process.exit(1); }
  return r.stdout + r.stderr;
}
export function duration(file) {
  const m = ff('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).match(/\d+\.\d+/);
  if (!m) { console.error('طول ویدیو خوانده نشد: ' + file); process.exit(1); }
  return Number(m[0]);
}
