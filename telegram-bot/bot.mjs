// A private Telegram bot that passes your message to Codex or Claude Code in one folder and sends the answer back.
// No packages. Settings live in .env (see .env.example).
// npm run setup: opens .env in a text editor (and creates it if it is missing).
// npm start: runs in the background, log in bot.log.  npm stop: turns it off.  node bot.mjs: runs in this window.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomInt, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const envFile = process.env.BOT_ENV_FILE || path.join(here, '.env');
const stop = m => { console.error(m); process.exit(1); };
const pidFile = envFile + '.pid', logFile = path.join(path.dirname(envFile), 'bot.log');
const alive = () => { try { const pid = +fs.readFileSync(pidFile, 'utf8'); try { process.kill(pid, 0); } catch (e) { if (e.code === 'EPERM') stop('BLOCKED: run this command again outside the sandbox (ask the person to approve it).'); throw e; } return pid; } catch { return 0; } };
if (process.argv[2] === 'stop') { const pid = alive(); if (pid) process.kill(pid); fs.rmSync(pidFile, { force: true }); console.log(pid ? 'بات خاموش شد.' : 'بات روشن نبود.'); process.exit(0); }
if (!fs.existsSync(envFile) && fs.existsSync(path.join(here, '.env.example'))) fs.copyFileSync(path.join(here, '.env.example'), envFile);
if (process.argv[2] === 'setup') {
  const [bin, ...args] = { darwin: ['open', '-t'], win32: ['notepad'] }[process.platform] || ['xdg-open'];
  const p = spawn(bin, [...args, envFile], { detached: true, stdio: 'ignore' }); p.on('error', () => {}); p.unref();
  console.log('فایل تنظیمات باز شد. توکن BotFather را به جای PASTE_TOKEN_HERE بگذارید، ذخیره کنید و بعد npm start را بزنید.\n' + envFile);
  await new Promise(r => setTimeout(r, 500)); process.exit(0);
}
if (process.argv[2] === 'start') {
  if (alive()) { console.log('بات از قبل روشن است. برای اعمال تنظیمات تازه: npm stop و بعد npm start'); process.exit(0); }
  const out = fs.openSync(logFile, 'w'), p = spawn(process.execPath, [fileURLToPath(import.meta.url)], { cwd: here, detached: true, stdio: ['ignore', out, out] });
  let code = null; p.on('exit', c => code = c ?? 1);
  const log = () => fs.readFileSync(logFile, 'utf8').trim();
  for (let i = 0; i < 200 && code === null && !log().includes('روشن شد'); i++) await new Promise(r => setTimeout(r, 100));
  console.log(log() || 'جوابی نیامد.');
  if (code !== null || !log().includes('روشن شد')) { p.kill(); process.exit(1); }
  fs.writeFileSync(pidFile, String(p.pid)); p.unref(); process.exit(0);
}
if (!fs.existsSync(envFile)) stop('فایل تنظیمات (.env) نیست. قالب را دوباره از فایل zip باز کنید.');
const cfg = Object.fromEntries(fs.readFileSync(envFile, 'utf8').split(/\r?\n/).map(l => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/)).filter(Boolean).map(m => [m[1], m[2].replace(/^(["'])(.*)\1$/, '$2')]));
const TOKEN = cfg.TELEGRAM_BOT_TOKEN, WRITE = cfg.MODE === 'write', ASSISTANT = cfg.ASSISTANT || 'codex';
let OWNER = cfg.ALLOWED_USER_ID;
const DIR = path.resolve(here, (cfg.PROJECT_DIR || '').replace(/^~(?=\/|\\|$)/, os.homedir()));
const API = process.env.TELEGRAM_API || cfg.TELEGRAM_API || 'https://api.telegram.org';
if (!TOKEN || TOKEN === 'PASTE_TOKEN_HERE') stop('هنوز توکن نگذاشته‌اید. npm run setup را بزنید و توکن BotFather را به جای PASTE_TOKEN_HERE بگذارید.');
if (!cfg.PROJECT_DIR || !fs.existsSync(DIR)) stop('PROJECT_DIR در .env باید آدرس یک پوشه‌ی موجود باشد.');
if (DIR === os.homedir() || DIR === path.parse(DIR).root) stop('PROJECT_DIR نباید کل کامپیوتر یا پوشه‌ی Home باشد. فقط پوشه‌ی یک پروژه را بدهید.');
if (OWNER && !/^\d+$/.test(OWNER)) stop('ALLOWED_USER_ID باید عدد باشد.');
if (!['codex', 'claude'].includes(ASSISTANT)) stop('ASSISTANT باید codex یا claude باشد.');

async function tg(method, body, signal) {
  const r = await fetch(`${API}/bot${TOKEN}/${method}`, { method: 'POST', headers: body instanceof FormData ? undefined : { 'content-type': 'application/json' }, body: body instanceof FormData ? body : JSON.stringify(body), signal });
  const j = await r.json();
  if (!j.ok) throw Object.assign(new Error(`${method}: ${j.description}`), { code: j.error_code });
  return j.result;
}
async function say(chat, text) {
  const chars = [...(text.trim() || 'جوابی برنگشت.')];
  for (let i = 0; i < chars.length; i += 3500) await tg('sendMessage', { chat_id: chat, text: chars.slice(i, i + 3500).join('') });
}

const imageTypes = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const fileTypes = new Set([...imageTypes, '.csv', '.xlsx', '.txt', '.html', '.pdf', '.docx', '.json', '.md']);

function projectFolder(relative) {
  const root = fs.realpathSync(DIR);
  let current = root;
  for (const part of relative.split('/')) {
    current = path.join(current, part);
    if (!fs.existsSync(current)) fs.mkdirSync(current);
    if (!fs.lstatSync(current).isDirectory()) throw new Error('پوشهٔ فایل معتبر نیست.');
  }
  return current;
}

// A fresh per-turn directory keeps previous replies out of this delivery.
async function deliver(chat, folder) {
  const dir = projectFolder(folder);
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith('.')) continue;
    const file = path.join(dir, entry.name);
    const stat = fs.lstatSync(file);
    if (!stat.isFile() || stat.nlink !== 1) throw new Error('فایل پیوست معتبر نیست.');
    if (stat.size > 50e6) throw new Error('حجم پیوست بیشتر از ۵۰ مگابایت است.');
    const form = new FormData();
    form.set('chat_id', String(chat));
    form.set('document', new Blob([fs.readFileSync(file)]), entry.name);
    await tg('sendDocument', form);
  }
}

/** Saves a file sent by the owner into the project's inbox. Names are cleaned and nothing is overwritten. */
async function receive(doc) {
  if (doc.file_size > 20e6) throw new Error('فایل بزرگ‌تر از ۲۰ مگابایت است.');
  const ext = path.extname(doc.file_name || '').toLowerCase();
  if (!fileTypes.has(ext)) throw new Error('فقط فایل با این پسوندها پذیرفته می‌شود: ' + [...fileTypes].join('، ') + '.');
  const file = await tg('getFile', { file_id: doc.file_id }), r = await fetch(`${API}/file/bot${TOKEN}/${file.file_path}`);
  if (!r.ok) throw new Error('فایل از تلگرام دانلود نشد.');
  const inbox = fs.existsSync(path.join(DIR, 'data')) ? 'data/inbox' : 'inbox';
  const name = `${Date.now()}-${path.basename(doc.file_name, path.extname(doc.file_name)).replace(/[^\p{L}\p{N}_-]+/gu, '_').slice(0, 60)}${ext}`;
  projectFolder(inbox);
  fs.writeFileSync(path.join(DIR, inbox, name), Buffer.from(await r.arrayBuffer()), { flag: 'wx' });
  return `${inbox}/${name}`;
}

let session = null, child = null;
function command(image) {
  if (ASSISTANT === 'codex') {
    const shared = ['--json', '--skip-git-repo-check', '-c', `sandbox_mode="${WRITE ? 'workspace-write' : 'read-only'}"`, '-c', 'approval_policy="never"'];
    if (cfg.CODEX_MODEL) shared.push('--model', cfg.CODEX_MODEL);
    if (cfg.CODEX_EFFORT) shared.push('--effort', cfg.CODEX_EFFORT);
    if (image) shared.push('--image', path.join(DIR, image));
    shared.push('--');
    return ['codex', session ? ['exec', 'resume', ...shared, session, '-'] : ['exec', ...shared, '-']];
  }
  const tools = WRITE ? 'Read,Glob,Grep,Edit,Write' : 'Read,Glob,Grep';
  return ['claude', ['-p', '--output-format', 'json', '--tools', tools, '--permission-mode', WRITE ? 'acceptEdits' : 'default', ...(session ? ['--resume', session] : [])]];
}
function ask(prompt, image) {
  return new Promise((resolve, reject) => {
    const [bin, args] = command(image), env = { ...process.env };
    delete env.TELEGRAM_BOT_TOKEN;
    child = spawn(bin, args, { cwd: DIR, env, shell: process.platform === 'win32' });
    let out = '', err = '';
    const timer = setTimeout(() => child?.kill(), 10 * 60 * 1000);
    child.stdout.on('data', d => out += d); child.stderr.on('data', d => err += d);
    child.on('error', e => { clearTimeout(timer); child = null; reject(new Error(e.code === 'ENOENT' ? `برنامه‌ی ${bin} روی این کامپیوتر نصب نیست.` : e.message)); });
    child.on('close', (code, signal) => {
      clearTimeout(timer); child = null;
      if (signal) return reject(new Error('کار متوقف شد.'));
      let answer = '';
      try {
        if (ASSISTANT === 'codex') for (const line of out.split('\n').filter(l => l.startsWith('{'))) {
          const e = JSON.parse(line);
          if (e.type === 'thread.started') session = e.thread_id;
          if (e.type === 'item.completed' && e.item?.type === 'agent_message') answer = e.item.text;
        } else { const j = JSON.parse(out); session = j.session_id; answer = j.is_error ? '' : j.result; }
      } catch { /* reported below */ }
      if (code !== 0 || !answer) { console.error(err.slice(-2000) || out.slice(-2000)); return reject(new Error('دستیار نتوانست جواب بدهد. جزئیات در پنجره‌ی برنامه روی کامپیوتر است.')); }
      resolve(answer);
    });
    child.stdin.on('error', () => {}); child.stdin.end(prompt);
  });
}

let busy = false;
const CODE = String(randomInt(100000, 1000000)); let wrong = 0;
async function handle(m) {
  if (!m?.from || m.chat.type !== 'private') return; // never answers in groups
  if (!OWNER) { // first use: whoever sends the code shown on the computer becomes the owner
    if (wrong >= 10) return;
    if (m.text?.trim() !== CODE) { if (m.text?.trim() !== '/start') wrong++; return say(m.chat.id, 'کدی را که روی کامپیوتر نوشته شده بفرستید.'); }
    OWNER = String(m.from.id); const s = fs.readFileSync(envFile, 'utf8'), line = `ALLOWED_USER_ID=${OWNER}`;
    fs.writeFileSync(envFile, /^\s*ALLOWED_USER_ID\s*=.*$/m.test(s) ? s.replace(/^\s*ALLOWED_USER_ID\s*=.*$/m, line) : `${s}\n${line}\n`);
    return say(m.chat.id, 'وصل شد. از این به بعد فقط به شما جواب می‌دهم. کارتان را بنویسید.');
  }
  if (String(m.from.id) !== OWNER) return console.log('پیام یک نفر دیگر نادیده گرفته شد:', m.from.id);
  let text = m.text?.trim();
  const photo = m.photo?.at(-1);
  const document = m.document || (photo && { ...photo, file_name: 'photo.jpg' });
  if (!text && !document) return say(m.chat.id, 'متن، عکس یا سند بفرستید.');
  if (text === '/start') return say(m.chat.id, `سلام! من به پوشه‌ی «${path.basename(DIR)}» وصلم.\n${WRITE ? 'می‌توانم فایل‌ها را بخوانم و عوض کنم.' : 'فقط می‌خوانم و چیزی را عوض نمی‌کنم.'}\n/new گفت‌وگوی تازه\n/stop توقف کار`);
  if (text === '/stop') { if (child) child.kill(); return child ? undefined : say(m.chat.id, 'کاری در حال اجرا نیست.'); }
  if (busy) return say(m.chat.id, 'هنوز سر کار قبلی‌ام. صبر کنید یا /stop بزنید.');
  if (text === '/new') { session = null; return say(m.chat.id, 'گفت‌وگوی تازه شروع شد.'); }
  const typing = () => tg('sendChatAction', { chat_id: m.chat.id, action: 'typing' }).catch(() => {});
  busy = true;
  typing(); const timer = setInterval(typing, 4500);
  try {
    let image;
    if (document) {
      if (!WRITE) return await say(m.chat.id, 'برای گرفتن فایل، MODE را در .env روی write بگذارید.');
      const saved = await receive(document);
      if (imageTypes.has(path.extname(saved))) image = saved;
      text = `فایل ${saved} را از تلگرام فرستادم. ${m.caption?.trim() || (image ? 'عکس را بررسی کن.' : 'فایل را طبق راهنمای پروژه بررسی کن.')}`;
    }
    const folder = WRITE && `outbox/${randomUUID()}`;
    if (folder) {
      projectFolder(folder);
      text += `\n\nTelegram delivery: For requested images use the built-in image generation tool. Copy each finished image or other requested attachment into ${folder}/ as a regular file. The bot uploads every file there after your turn. Report tool failures accurately.`;
    }
    const answer = await ask(text, image);
    if (folder) await deliver(m.chat.id, folder);
    await say(m.chat.id, answer);
  } catch (e) { await say(m.chat.id, e.message); } finally { busy = false; clearInterval(timer); }
}

const me = await tg('getMe', {}).catch(e => stop([401, 404].includes(e.code) ? 'توکن درست نیست. دوباره از BotFather کپی کنید.' : 'به تلگرام وصل نشد. اینترنت را بررسی کنید؛ اگر VPN دارید باید کل کامپیوتر را پوشش بدهد، نه فقط مرورگر را. (Sandbox without network? Run this outside the sandbox.)'));
// Messages sent while the bot was off are skipped, so an old request never runs by surprise.
const old = await tg('getUpdates', { offset: -1, timeout: 0 });
let offset = old.length ? old.at(-1).update_id + 1 : 0;
console.log(`@${me.username} روشن شد | پوشه: ${DIR} | دستیار: ${ASSISTANT} | حالت: ${WRITE ? 'خواندن و نوشتن' : 'فقط خواندن'}${OWNER ? '' : ` | این کد را در تلگرام برای بات بفرستید: ${CODE}`}`);
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { child?.kill(); process.exit(0); });
for (;;) {
  try {
    const updates = await tg('getUpdates', { offset, timeout: 50, allowed_updates: ['message'] }, AbortSignal.timeout(65000));
    for (const u of updates) { offset = u.update_id + 1; handle(u.message).catch(e => { console.error(e.message); if (String(u.message?.from?.id) === OWNER) say(u.message.chat.id, e.message).catch(() => {}); }); }
  } catch (e) {
    if (e.code === 409) stop('این بات جای دیگری هم روشن است. یکی را ببندید.');
    console.error('قطع شد، دوباره تلاش می‌کنم:', e.name); await new Promise(r => setTimeout(r, 5000));
  }
}
