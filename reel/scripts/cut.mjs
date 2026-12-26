// Raw clip -> public/cut.mp4: silences removed, 9:16, even loudness.
// node scripts/cut.mjs [raw/clip.mp4] [--noise -35] [--min 0.6] [--pad 0.12] [--x 0.5]
import fs from 'node:fs';
import { ff, duration } from './ff.mjs';
const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf('--' + n); return i < 0 ? d : Number(a[i + 1]); };
const input = a[0] && !a[0].startsWith('--') ? a[0] : '';
if (!input || !fs.existsSync(input)) { console.error('فایل ویدیو را بدهید: node scripts/cut.mjs raw/video.mov ' + input); process.exit(1); }
const noise = opt('noise', -35), min = opt('min', 0.6), pad = opt('pad', 0.12), x = opt('x', 0.5);
const total = duration(input);

// 1. Find the silences
const log = ff('ffmpeg', ['-hide_banner', '-i', input, '-vn', '-af', `silencedetect=noise=${noise}dB:d=${min}`, '-f', 'null', '-']);
const starts = [...log.matchAll(/silence_start: (-?[\d.]+)/g)].map(m => Math.max(0, +m[1]));
const ends = [...log.matchAll(/silence_end: ([\d.]+)/g)].map(m => +m[1]);

// 2. Keep everything else, with a little breathing room around each sentence
const keep = [];
let cursor = 0;
starts.forEach((s, i) => { if (s > cursor) keep.push([cursor, s]); cursor = ends[i] ?? total; });
if (cursor < total) keep.push([cursor, total]);
let parts = keep.filter(([s, e]) => e - s > 0.15).map(([s, e]) => [Math.max(0, s - pad), Math.min(total, e + pad)]);
if (!parts.length) { console.error('همه‌ی ویدیو ساکت تشخیص داده شد. عدد --noise را کمتر کنید، مثلا -45.'); process.exit(1); }

// 3. Cut, crop to 1080x1920, level the sound
const frame = `crop=w='min(iw,ih*9/16)':h='min(ih,iw*16/9)':x='(iw-ow)*${x}':y='(ih-oh)/2',scale=1080:1920`;
const inputs = parts.flatMap(([s, e]) => ['-ss', s.toFixed(3), '-t', (e - s).toFixed(3), '-i', input]);
const graph = parts.map((_, i) => `[${i}:v:0]${frame}[v${i}];[${i}:a:0]aresample=48000[a${i}]`).join(';') + ';' +
  parts.map((_, i) => `[v${i}][a${i}]`).join('') + `concat=n=${parts.length}:v=1:a=1[v][c];[c]loudnorm=I=-14:TP=-1.5:LRA=11[a]`;
ff('ffmpeg', ['-y', ...inputs, '-filter_complex', graph, '-map', '[v]', '-map', '[a]', '-r', '30', '-c:v', 'libx264', '-crf', '18', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000', '-b:a', '192k', 'public/cut.mp4']);

// 4. Say where each kept piece landed, so captions can be timed
let t = 0;
const segments = parts.map(([s, e]) => { const seg = { rawStart: +s.toFixed(2), rawEnd: +e.toFixed(2), start: +t.toFixed(2), end: +(t + e - s).toFixed(2) }; t += e - s; return seg; });
const out = duration('public/cut.mp4');
fs.writeFileSync('data/cuts.json', JSON.stringify({ input, duration: +out.toFixed(2), segments }, null, 2) + '\n');
console.log(`${total.toFixed(1)}s -> ${out.toFixed(1)}s | ${segments.length} تکه نگه داشته شد`);
segments.forEach((s, i) => console.log(`${i + 1}. ${s.start}s تا ${s.end}s`));
