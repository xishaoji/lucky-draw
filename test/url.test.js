// 不设 PUBLIC_URL、模拟 Docker：二维码地址跟着打开大屏的地址走
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const PORT = 3990 + Math.floor(Math.random() * 9), BASE = `http://127.0.0.1:${PORT}`, KEY = 'ci-url';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ldu-'));
let srv;
before(async () => {
  const env = { ...process.env, PORT: String(PORT), DATA_DIR: dir, CONFIG: path.join(dir, 'none.json'), ADMIN_PASSWORD: KEY, IN_DOCKER: '1' };
  delete env.PUBLIC_URL;
  srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/state')).ok) return; } catch {} await new Promise(r => setTimeout(r, 200)); }
  throw new Error('服务没启动');
});
after(async () => { if (srv && srv.exitCode === null) { const exited = new Promise(r => srv.once('exit', r)); srv.kill(); await exited; } fs.rmSync(dir, { recursive: true, force: true }); });
const st = h => fetch(BASE + '/api/state', { headers: h }).then(r => r.json());
test('自动地址', async () => {
  let s = await st({ 'x-forwarded-host': 'localhost:3000' });
  assert.strictEqual(s.urlOk, false, 'localhost 打开应提示');
  s = await st({ 'x-forwarded-host': '192.168.1.20:3000' });
  assert.strictEqual(s.checkinUrl, 'http://192.168.1.20:3000/checkin'); assert.strictEqual(s.urlOk, true);
  s = await st({ 'x-forwarded-host': 'localhost:3000' });
  assert.strictEqual(s.checkinUrl, 'http://192.168.1.20:3000/checkin', '见过局域网地址后 localhost 也用它');
  s = await st({ 'x-forwarded-host': 'draw.x.com', 'x-forwarded-proto': 'https' });
  assert.strictEqual(s.checkinUrl, 'https://draw.x.com/checkin');
  await fetch(BASE + '/api/settings', { method: 'PUT', headers: { 'content-type': 'application/json', 'x-admin': KEY }, body: JSON.stringify({ publicUrl: 'https://a.b.com' }) });
  s = await st({ 'x-forwarded-host': '10.1.1.1:3000' });
  assert.strictEqual(s.checkinUrl, 'https://a.b.com/checkin');
});
test('db.json 损坏时改用 db.json.bak 启动', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'ldb-')), port = 4600 + Math.floor(Math.random() * 300);
  fs.writeFileSync(path.join(d, 'db.json.bak'), JSON.stringify({ participants: [{ id: 'p1', name: '备份君' }], prizes: [], winners: [] }));
  fs.writeFileSync(path.join(d, 'db.json'), '{"participants": [');
  const s = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(port), DATA_DIR: d, CONFIG: path.join(d, 'none.json'), ADMIN_PASSWORD: KEY }, stdio: ['ignore', 'ignore', 'pipe'] });
  let err = ''; s.stderr.on('data', b => { err += b; });
  try {
    let st; for (let i = 0; i < 50 && !st; i++) { try { st = await fetch(`http://127.0.0.1:${port}/api/state`).then(r => r.json()); } catch { await new Promise(r => setTimeout(r, 200)); } }
    assert.ok(st, '服务应能启动：' + err);
    assert.strictEqual(st.participants[0].name, '备份君');
    assert.ok(fs.readdirSync(d).some(f => f.startsWith('db.json.broken-')), '坏文件应改名留底');
  } finally { const ex = new Promise(r => s.once('exit', r)); s.kill(); await ex; fs.rmSync(d, { recursive: true, force: true }); }
});
