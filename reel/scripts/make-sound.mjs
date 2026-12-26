// Builds public/film.wav from scratch: a soft bed, plus a wood knock or coin ring at every hit the physics recorded.
// Replace the file with your own music whenever you like.
import fs from 'node:fs';
const sr = 48000, FPS = 24, shots = [['pile', 77], ['sort', 96], ['ask', 62], ['final', 60], ['gold', 96]];
const len = shots.reduce((a, s) => a + s[1], 0) / FPS, n = Math.round(sr * len), L = new Float32Array(n), R = new Float32Array(n);
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const add = (at, dur, f, pan = 0) => { const s = Math.floor(at * sr); for (let i = 0; i < dur * sr && s + i < n; i++) { const v = f(i / sr, i / sr / dur); L[s + i] += v * Math.min(1, 1 - pan); R[s + i] += v * Math.min(1, 1 + pan); } };
const modes = (at, dur, list, vol, pan) => { const ph = list.map(() => rnd() * 6.28); add(at, dur, (t) => list.reduce((a, [hz, d, g], i) => a + Math.sin(6.283 * hz * t + ph[i]) * Math.exp(-t / d) * g, 0) * Math.min(1, t * 3000) * vol, pan); };
const knock = (at, v, pan) => { const f = 330 + rnd() * 260; modes(at, 0.22, [[f, 0.035, 1], [f * 2.72, 0.018, 0.55], [f * 5.1, 0.008, 0.35]], v, pan); let y = 0; add(at, 0.012, (t) => { y += 0.5 * (rnd() * 2 - 1 - y); return y * (1 - t / 0.012) * v * 0.9; }, pan); };
const ring = (at, v, pan) => { const f = 2600 + rnd() * 1900; modes(at, 0.7, [[f, 0.16, 1], [f * 1.83, 0.10, 0.6], [f * 2.71, 0.06, 0.4]], v, pan); };
const chord = (at, dur, notes, vol) => notes.forEach((hz, k) => add(at, dur, (t, p) => (Math.sin(6.283 * hz * t) + 0.5 * Math.sin(6.283 * hz * 1.003 * t) + 0.2 * Math.sin(12.566 * hz * t)) * Math.sin(Math.PI * Math.min(1, p)) ** 0.6 * vol, k % 2 ? 0.4 : -0.4));
const pluck = (at, hz, vol, pan = 0) => modes(at, 1.4, [[hz, 0.35, 1], [hz * 2, 0.2, 0.4], [hz * 3, 0.1, 0.2]], vol, pan);
let t0 = 0; const start = {};
for (const [name, frames] of shots) {
  start[name] = t0; const last = {}, gold = name === 'gold';
  for (const [t, , power] of JSON.parse(fs.readFileSync(`data/film-${name}-events.json`))) {
    const slot = Math.round(t * 60); if ((last[slot] = (last[slot] || 0) + 1) > 2) continue; // no more than two sounds at once
    const pan = rnd() * 1.2 - 0.6; gold ? ring(t0 + t, 0.05 * power + 0.012, pan) : knock(t0 + t, 0.34 * power + 0.05, pan);
  }
  t0 += frames / FPS;
}
chord(0, 3.7, [73.4, 110, 146.8, 174.6], 0.028); chord(start.sort - 0.2, 4.4, [58.3, 116.5, 174.6, 220], 0.03); chord(start.ask - 0.2, 3, [98, 146.8, 233.1], 0.026); chord(start.final - 0.2, 3, [87.3, 130.8, 220, 261.6], 0.032); chord(start.gold - 0.2, len - start.gold + 0.2, [73.4, 146.8, 220, 293.7, 370], 0.034);
pluck(start.ask + 8 / FPS, 587.3, 0.13); pluck(start.ask + 34 / FPS, 880, 0.12, 0.2); pluck(start.ask + 37 / FPS, 1174.7, 0.08, 0.3);
const b = Buffer.alloc(44 + n * 4);
b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
for (let i = 0; i < n; i++) { const fade = Math.min(1, (n - i) / (sr * 0.7)); [L, R].forEach((c, k) => b.writeInt16LE(Math.round(Math.tanh(c[i] * 1.5) * fade * 30000), 44 + i * 4 + k * 2)); }
fs.writeFileSync('public/film.wav', b); console.log('public/film.wav');
