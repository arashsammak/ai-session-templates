// Re-renders the 3D shots with Blender (free, blender.org). Needed only when the blocks or scenes change.
// node scripts/make-scenes.mjs [shot ...] [--labels]      Shots: pile sort ask final gold. A few seconds per frame.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ff } from './ff.mjs';
const args = process.argv.slice(2), all = ['pile', 'sort', 'ask', 'final', 'gold', 'flyby'], shots = args.filter(a => all.includes(a)), win = process.platform === 'win32';
const run = (cmd, a, opt = {}) => { const r = spawnSync(cmd, a, { stdio: 'inherit', ...opt }); if (r.status !== 0) { console.error(r.error?.code === 'ENOENT' ? `${cmd} پیدا نشد. Blender را از blender.org نصب کنید یا آدرسش را در BLENDER بگذارید.` : 'متوقف شد.'); process.exit(1); } };
if (args.includes('--labels')) JSON.parse(fs.readFileSync('data/story.json')).blocks.forEach(([name, amount], i) => {
  fs.writeFileSync('out/label.json', JSON.stringify({ name, amount })); run('npx', ['remotion', 'still', 'Label', `blender/textures/label-${i}.png`, '--props=out/label.json'], { shell: win });
});
for (const shot of shots.length || args.includes('--labels') && args.length === 1 ? shots : all) {
  const dir = path.resolve('out/scenes', shot); fs.mkdirSync(dir, { recursive: true });
  run(process.env.BLENDER || 'blender', ['-b', '--factory-startup', '-P', 'blender/film.py', '--', shot, dir, '--check', '--samples', '48']);
  pack(shot, dir);
}
function pack(shot, dir) {
  fs.mkdirSync('public/film', { recursive: true });
  if (shot === 'flyby') {
    // Frames 4 through 11 contain the coin. Preserve their alpha channel.
    fs.mkdirSync('public/film/flyby', {recursive: true});
    for (let i = 4; i <= 11; i++) {
      const file = `flyby-${String(i).padStart(4, '0')}.png`;
      fs.copyFileSync(path.join(dir, file), path.join('public/film/flyby', file));
    }
    return;
  }
  ff('ffmpeg', ['-y', '-framerate', '24', '-i', path.join(dir, `${shot}-%04d.jpg`), '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', `public/film/${shot}.mp4`]);
  fs.copyFileSync(path.join(dir, `${shot}-events.json`), `data/film-${shot}-events.json`);
  if (shot === 'final') fs.copyFileSync(path.join(dir, 'labels.json'), 'data/film-labels.json');
}
