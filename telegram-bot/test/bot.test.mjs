// Runs the real bot against a fake Telegram server and a fake assistant.
import test from 'node:test'; import assert from 'node:assert'; import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process';
async function run(env, messages, assistant, want) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bot-')), sent = [], log = path.join(tmp, 'calls');
  fs.mkdirSync(path.join(tmp, 'project')); fs.writeFileSync(path.join(tmp, 'env'), Object.entries({ TELEGRAM_BOT_TOKEN: 'T', PROJECT_DIR: path.join(tmp, 'project'), ...env }).map(e => e.join('=')).join('\n'));
  fs.writeFileSync(path.join(tmp, 'codex'), `#!${process.execPath}\nconst fs=require('fs');const p=fs.readFileSync(0,'utf8');fs.appendFileSync(${JSON.stringify(log)},JSON.stringify([process.argv.slice(2),p,process.env.TELEGRAM_BOT_TOKEN||null])+'\\n');${assistant || ''}`, { mode: 0o755 });
  let queue = messages.map((m, i) => ({ update_id: i + 1, message: m })), first = true, served = 0, output = '';
  const s = http.createServer((q, r) => { if (q.url.startsWith('/file/')) return r.end('csv!'); let b = ''; q.on('data', d => b += d).on('end', () => {
    const m = q.url.split('/').pop();
    if (m === 'sendDocument') sent.push(b);
    const j = m === 'sendDocument' ? {} : JSON.parse(b || '{}'); let result = true;
    if (m === 'getMe') result = { username: 'x' }; if (m === 'getFile') result = { file_path: 'd/1' }; if (m === 'sendMessage') sent.push(j.text);
    if (m === 'getUpdates') { if (first) { first = false; result = []; } else result = (/بفرستید: \d{6}/.test(output) && queue[0]?.message.text === 'CODE' && (queue[0].message.text = output.match(/بفرستید: (\d{6})/)[1]), want > 100 || sent.length >= served) ? (served++, queue.splice(0, 1)) : []; }
    setTimeout(() => r.end(JSON.stringify({ ok: true, result })), m === 'getUpdates' ? 250 : 0); }); }).listen(0);
  const p = spawn(process.execPath, [path.join(import.meta.dirname, '../bot.mjs')], { env: { ...process.env, PATH: tmp + ':' + process.env.PATH, TELEGRAM_API: `http://localhost:${s.address().port}`, BOT_ENV_FILE: path.join(tmp, 'env'), TELEGRAM_BOT_TOKEN: 'T' } });
  p.stdout.on('data', d => output += d); const end = Date.now() + 4000; while (sent.length < want && Date.now() < end) await new Promise(r => setTimeout(r, 50));
  await new Promise(r => setTimeout(r, 700)); p.kill(); s.close(); s.closeAllConnections();
  const calls = fs.existsSync(log) ? fs.readFileSync(log, 'utf8').trim().split('\n').map(l => JSON.parse(l)) : []; const env2 = fs.readFileSync(path.join(tmp, 'env'), 'utf8'); fs.rmSync(tmp, { recursive: true }); return Object.defineProperty({ sent, calls }, 'env', { value: env2 });
}
const msg = (id, text, type = 'private') => ({ from: { id }, chat: { id, type }, text });
const reply = `console.log(JSON.stringify({type:'thread.started',thread_id:'abc'}));console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'جواب '+p}}))`;
test('owner gets answers, the chat continues, the token stays hidden', { concurrency: true }, async () => {
  const r = await run({ ALLOWED_USER_ID: 7, MODE: 'read' }, [msg(7, 'یک'), msg(7, 'دو')], reply, 2);
  assert.deepEqual(r.sent, ['جواب یک', 'جواب دو']); assert.ok(r.calls[0][0].includes('sandbox_mode="read-only"')); assert.ok(r.calls[1][0].includes('abc')); assert.equal(r.calls[0][2], null);
});
test('strangers and groups never reach the assistant', async () => { const r = await run({ ALLOWED_USER_ID: 7 }, [msg(8, 'x'), msg(7, 'x', 'group')], reply, 1e9); assert.deepEqual(r, { sent: [], calls: [] }); });
test('without an owner a message without the code does nothing', async () => { const r = await run({ ALLOWED_USER_ID: '' }, [msg(8, 'x')], reply, 1); assert.match(r.sent[0], /کدی را/); assert.equal(r.calls.length, 0); });
test('the code makes the sender the owner, and it is saved', async () => {
  const r = await run({ ALLOWED_USER_ID: '' }, [msg(8, '111'), msg(7, 'CODE'), msg(8, 'x'), msg(7, 'یک')], reply, 1e9);
  assert.match(r.sent[1], /وصل شد/); assert.equal(r.sent[2], 'جواب یک'); assert.equal(r.calls.length, 1); assert.match(r.env, /^ALLOWED_USER_ID=7$/m);
});
test('assistant failure is reported', async () => { const r = await run({ ALLOWED_USER_ID: 7 }, [msg(7, 'x')], 'process.exit(1)', 1); assert.match(r.sent[0], /نتوانست/); });
const doc = (id, file_name) => ({ from: { id }, chat: { id, type: 'private' }, document: { file_id: 'f', file_name, file_size: 9 } });
const readBack = `const f=p.match(/inbox\\/\\S+/)[0];console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:f+'='+fs.readFileSync(f,'utf8')}}))`;
test('a bank file from the owner lands inside the inbox', async () => { const r = await run({ ALLOWED_USER_ID: 7, MODE: 'write' }, [doc(7, '../../bank 1.csv')], readBack, 1); assert.match(r.sent[0], /^inbox\/\d+-bank_1\.csv=csv!$/); });
test('files are refused in read mode, from strangers, and by type', async () => {
  assert.equal((await run({ ALLOWED_USER_ID: 7 }, [doc(7, 'a.csv')], reply, 1)).calls.length, 0);
  assert.deepEqual(await run({ ALLOWED_USER_ID: 7, MODE: 'write' }, [doc(8, 'a.csv')], reply, 1e9), { sent: [], calls: [] });
  const r = await run({ ALLOWED_USER_ID: 7, MODE: 'write' }, [doc(7, 'a.js')], reply, 1); assert.match(r.sent[0], /فقط فایل/); assert.equal(r.calls.length, 0);
});

test('owner photo reaches Codex and its file reply reaches Telegram', async () => {
  const assistant = `
    const image = process.argv[process.argv.indexOf('--image') + 1];
    if (fs.readFileSync(image, 'utf8') !== 'csv!' || !p.includes('caption-test')) process.exit(1);
    const folder = p.match(/outbox\\/[a-f0-9-]+/)[0];
    fs.writeFileSync(folder + '/report.txt', 'test-payload');
    console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'done'}}));
  `;
  const message = { ...msg(7), photo: [{file_id:'photo'}], caption:'caption-test' };
  const r = await run({ ALLOWED_USER_ID: 7, MODE:'write' }, [message], assistant, 2);
  assert.match(r.sent[0], /filename="report.txt"/);
  assert.match(r.sent[0], /test-payload/);
  assert.equal(r.sent[1], 'done');
});
