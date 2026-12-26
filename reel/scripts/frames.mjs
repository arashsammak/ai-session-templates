// Saves a few frames of the finished reel so it can be checked without watching it.
import fs from 'node:fs';
import { ff, duration } from './ff.mjs';
const file = process.argv[2] || 'out/reel.mp4', d = duration(file);
fs.mkdirSync('out/frames', { recursive: true });
[0.03, 0.25, 0.5, 0.75, 0.97].forEach((p, i) => ff('ffmpeg', ['-y', '-ss', (d * p).toFixed(2), '-i', file, '-frames:v', '1', `out/frames/${i + 1}.png`]));
console.log(`طول ویدیو ${d.toFixed(1)}s | عکس‌ها در out/frames`);
