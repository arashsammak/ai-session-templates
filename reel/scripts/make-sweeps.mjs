// Short, non-musical Foley cues. Each movement peaks 8 frames into its file.
import fs from 'node:fs';
const rate = 48000, count = rate * 18 / 24;
let seed = 891;
const noise = () => 2 * (seed = seed * 16807 % 2147483647) / 2147483647 - 1;
const tau = Math.PI * 2;
fs.mkdirSync('public/film', {recursive: true});
for (const [name, width, cutoff, direction, level] of [
  ['sort', .14, 4100, 1, .17],
  ['ask', .095, 1800, 1, .14],
  ['final', .115, 1500, -1, .15],
  ['gold', .105, 3200, -1, .20],
]) {
  const pcm = Buffer.alloc(44 + 4 * count);
  pcm.write('RIFF'); pcm.writeUInt32LE(pcm.length - 8, 4);
  pcm.write('WAVEfmt ', 8); pcm.writeUInt32LE(16, 16);
  pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(2, 22);
  pcm.writeUInt32LE(rate, 24); pcm.writeUInt32LE(rate * 4, 28);
  pcm.writeUInt16LE(4, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(count * 4, 40);
  let air = 0, bass = 0, phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate - 8 / 24, x = t / width;
    const gain = Math.exp(-x*x), travel = direction * Math.tanh(x);
    const hz = 350 + cutoff * gain * (1 + .6 * travel);
    air += (noise() - air) * (1 - Math.exp(-tau * hz / rate));
    bass += (air - bass) * .028;
    phase += tau * (94 - 43 * Math.tanh(23*t)) / rate;
    const thump = Math.sin(phase) * Math.exp(-((t - .025) ** 2) / .003);
    const ring = name === 'gold' && t > 0
      ? (.12 * Math.sin(tau * 3280 * t) + .065 * Math.sin(tau * 5370 * t)) * Math.exp(-12*t) : 0;
    const value = level * (gain * (air + 2.4*bass) + .55 * thump + ring);
    for (let c = 0; c < 2; c++) {
      const pan = 1 + (c ? 1 : -1) * .52 * travel;
      pcm.writeInt16LE(Math.round(32767 * value * pan), 44 + 4*i + 2*c);
    }
  }
  fs.writeFileSync('public/film/' + name + '-sweep.wav', pcm);
}
