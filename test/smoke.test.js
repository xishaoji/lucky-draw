// 冒烟测试：启动服务 → 签到 → 彩排数据 → 抽奖 → 揭晓，确认核心流程可用（node --test）
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');

const PORT = 3900 + Math.floor(Math.random() * 90), BASE = `http://127.0.0.1:${PORT}`, KEY = 'ci-test';
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ld-'));
let srv;
const api = async (m, p, body, admin = true) => {
  const r = await fetch(BASE + p, { method: m, headers: { 'content-type': 'application/json', ...(admin ? { 'x-admin': KEY } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};

before(async () => {
  srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env: { ...process.env, PORT: String(PORT), DATA_DIR: dir, CONFIG: path.join(dir, 'none.json'), ADMIN_PASSWORD: KEY, PUBLIC_URL: BASE }, stdio: 'inherit' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(BASE + '/api/state')).ok) return; } catch {} await new Promise(r => setTimeout(r, 200)); }
  throw new Error('服务 10 秒内没启动');
});
// 等服务退出（停服时会把未落盘的数据写完）再删临时目录，避免删到一半又被写入
after(async () => { if (srv && srv.exitCode === null) { const exited = new Promise(r => srv.once('exit', r)); srv.kill(); await exited; } fs.rmSync(dir, { recursive: true, force: true }); });

test('页面都能打开', async () => {
  for (const p of ['/screen.html', '/admin.html', '/checkin', '/qr', '/api/qr.svg']) assert.strictEqual((await fetch(BASE + p)).status, 200, p);
});
test('后台接口要口令', async () => {
  assert.strictEqual((await api('POST', '/api/mock', { n: 1 }, false)).status, 401);
});
test('手机签到', async () => {
  const r = await api('POST', '/api/checkin', { name: '测试员', dept: '研发' }, false);
  assert.ok(r.status < 300, JSON.stringify(r.body));
});
test('一键彩排后抽奖并揭晓，中奖者不重复', async () => {
  assert.ok((await api('POST', '/api/mock', { n: 60 })).status < 300);
  assert.ok((await api('POST', '/api/oneclick/rehearsal', {})).status < 300);
  const st = (await api('GET', '/api/state')).body;
  assert.ok(st.prizes && st.prizes.length >= 1, '彩排应有奖项');
  const prize = st.prizes.find(p => p.mode !== 'race') || st.prizes[0];
  const start = await api('POST', '/api/round/start', { prizeId: prize.id });
  assert.strictEqual(start.status, 200, JSON.stringify(start.body));
  const ids = start.body.round.winners.map(w => w.id);
  assert.ok(ids.length >= 1);
  assert.strictEqual(new Set(ids).size, ids.length);
  assert.strictEqual((await api('POST', '/api/round/reveal', {})).status, 200);
});
test('导出 CSV', async () => {
  const r = await fetch(BASE + '/api/export.csv?key=' + KEY);
  assert.strictEqual(r.status, 200);
});
test('没填地址时二维码用打开大屏的地址；后台填了就用填的', async () => {
  const st = h => fetch(BASE + '/api/state', { headers: { 'x-forwarded-host': h } }).then(r => r.json());
  // 测试里设了 PUBLIC_URL，这里只确认固定地址优先
  const a = await st('192.168.9.9:3000');
  assert.strictEqual(a.checkinUrl, BASE + '/checkin');
  assert.strictEqual(a.urlFixed, true);
});
test('后台配置签到接口：保存后立即启用，密钥留空不覆盖，可清除', async () => {
  let r = await api('PUT', '/api/providers/feishu', { values: { appId: 'cli_x', appSecret: 's3cret99' } });
  assert.strictEqual(r.body.enabled, true);
  r = await api('PUT', '/api/providers/feishu', { values: { appId: 'cli_y', appSecret: '' } });
  assert.strictEqual(r.body.enabled, true, '密钥留空应保持原值');
  const list = (await api('GET', '/api/providers')).body.list;
  const f = list.find(p => p.name === 'feishu');
  assert.strictEqual(f.fields[0].value, 'cli_y');
  assert.strictEqual(f.fields[1].value, '', '密钥不回传');
  assert.ok(f.callback.endsWith('/auth/feishu/callback'));
  r = await api('PUT', '/api/providers/feishu', { clear: true });
  assert.strictEqual(r.body.enabled, false);
  assert.strictEqual((await api('GET', '/api/providers', null, false)).status, 401);
});
test('风景 / 名画头像：素材可访问，签到记录所选图片', async () => {
  const st = (await api('GET', '/api/state')).body;
  assert.ok(st.scenery.length > 10 && st.art.length > 10, '应内置风景和名画');
  assert.strictEqual((await fetch(BASE + st.art[0])).status, 200);
  const img = 'data:image/jpeg;base64,' + Buffer.from(await (await fetch(BASE + st.art[0])).arrayBuffer()).toString('base64');
  const r = await fetch(BASE + '/api/checkin', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'did=art-tester' }, body: JSON.stringify({ name: '名画君', avatar: img, pic: st.art[0] }) }).then(r => r.json());
  assert.ok(r.ok);
  const me = (await api('GET', '/api/state')).body.participants.find(p => p.id === r.id);
  assert.strictEqual(me.pic, st.art[0]);
});
test('导入归档：替换数据并自动备份当前数据', async () => {
  const st0 = (await api('GET', '/api/state')).body;
  const a = (await api('POST', '/api/archive', {})).body.archive;
  assert.ok(a && a.name, '应生成归档');
  const zip = Buffer.from(await (await fetch(`${BASE}/api/archives/${encodeURIComponent(a.name)}?key=${KEY}`)).arrayBuffer());
  await api('POST', '/api/archive', { reset: true, clearPrizes: true });
  assert.strictEqual((await api('GET', '/api/state')).body.participants.length, 0);
  const bad = await fetch(BASE + '/api/archives/import', { method: 'POST', headers: { 'content-type': 'application/zip', 'x-admin': KEY }, body: Buffer.from('not a zip') });
  assert.strictEqual(bad.status, 400);
  const r = await fetch(BASE + '/api/archives/import', { method: 'POST', headers: { 'content-type': 'application/zip', 'x-admin': KEY }, body: zip }).then(r => r.json());
  assert.ok(r.ok, JSON.stringify(r));
  const st1 = (await api('GET', '/api/state')).body;
  assert.strictEqual(st1.participants.length, st0.participants.length);
  assert.strictEqual(st1.winners.length, st0.winners.length);
  assert.strictEqual(st1.prizes.length, st0.prizes.length);
  const me = st1.participants.find(p => (p.avatar || '').startsWith('/avatars/') && !p.avatar.includes('mock-'));
  if (me) assert.strictEqual((await fetch(BASE + me.avatar)).status, 200, '头像应随归档恢复');
  // 再从列表里「恢复」同一个归档，导入前会自动备份当前数据
  const n0 = (await api('GET', '/api/archives')).body.length;
  const r2 = await api('POST', `/api/archives/${encodeURIComponent(a.name)}/restore`);
  assert.ok(r2.body.ok && r2.body.backup, '恢复前应自动备份');
  assert.strictEqual((await api('GET', '/api/archives')).body.length, n0 + 1);
});
