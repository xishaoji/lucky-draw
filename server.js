// 年会签到抽奖 — 服务端
// 运行：node server.js   （配置见 config.example.json / 环境变量）
'use strict';
const express = require('express');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');
const providers = require('./providers');

// ---------- 配置 ----------
const CONFIG_FILE = process.env.CONFIG || path.join(__dirname, 'config.json');
const config = fs.existsSync(CONFIG_FILE) ? JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')) : {};
config.port = config.port || process.env.PORT || 3000;
// 没配置 publicUrl 时，用本机局域网 IP，这样手机扫大屏二维码就能直接访问
function lanIp() {
  for (const list of Object.values(require('os').networkInterfaces())) for (const n of list || []) if (n.family === 'IPv4' && !n.internal && !/^(169\.254|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\./.test(n.address)) return n.address;
  return 'localhost';
}
// 手机访问地址：config.json / PUBLIC_URL 填了就用它；没填就自动判断（见 baseUrl）
const FIXED_URL = (config.publicUrl || process.env.PUBLIC_URL || '').replace(/\/$/, '');
const IN_DOCKER = fs.existsSync('/.dockerenv') || process.env.IN_DOCKER === '1';
config.publicUrl = FIXED_URL || `http://${lanIp()}:${config.port}`;
config.adminPassword = config.adminPassword || process.env.ADMIN_PASSWORD || 'admin';
config.title = config.title || process.env.TITLE || '年会抽奖';

const DATA_DIR = config.dataDir || process.env.DATA_DIR || path.join(__dirname, 'data');
const AVATAR_DIR = path.join(DATA_DIR, 'avatars');
fs.mkdirSync(AVATAR_DIR, { recursive: true });
// 彩排用的测试照片（seed/avatars/mock-*.jpg）首次启动时拷到数据目录，彩排不依赖外网
{ const SEED = path.join(__dirname, 'seed', 'avatars'); if (fs.existsSync(SEED)) for (const f of fs.readdirSync(SEED)) if (!fs.existsSync(path.join(AVATAR_DIR, f))) fs.copyFileSync(path.join(SEED, f), path.join(AVATAR_DIR, f)); }
const DB_FILE = path.join(DATA_DIR, 'db.json');
const MUSIC_DIR = path.join(DATA_DIR, 'music');
fs.mkdirSync(MUSIC_DIR, { recursive: true });
const ARCH_DIR = path.join(DATA_DIR, 'archives');
fs.mkdirSync(ARCH_DIR, { recursive: true });
const BG_DIR = path.join(DATA_DIR, 'bg');
fs.mkdirSync(BG_DIR, { recursive: true });
const AWARD_DIR = path.join(DATA_DIR, 'award'); // 特别奖获奖人照片
fs.mkdirSync(AWARD_DIR, { recursive: true });

// ---------- 存储（JSON 文件，原子写入；年会规模足够） ----------
let db = { participants: [], prizes: [], winners: [], roster: [], savedPrizes: [], settings: { allowRepeatWin: false, checkinOpen: true, stage: 'mosaic', logoText: '2027', slogan: '同心 · 共赴新程', logoImage: '', rosterOnly: false, sphereStyle: 'tiles', matchFx: 'mix', wallFill: false, wallFillN: 60, bgTheme: 'graphite', bgImage: '', awardBg: '', music: { on: true, idle: false, volume: 0.8, files: {} } } };
// 读 db.json；坏了（比如掉电）就改名留底，改用上一版 db.json.bak，保证服务能起来
function loadDb() {
  for (const f of [DB_FILE, DB_FILE + '.bak']) {
    if (!fs.existsSync(f)) continue;
    try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) {
      const broken = `${f}.broken-${Date.now()}`; fs.renameSync(f, broken);
      console.error(`⚠ ${path.basename(f)} 读不出来，已改名为 ${path.basename(broken)}${f === DB_FILE ? '，改用上一版备份 db.json.bak' : ''}`);
    }
  }
  return null;
}
{ const d = loadDb(); if (d) { db.settings = Object.assign(db.settings, d.settings); db.participants = d.participants || []; db.prizes = d.prizes || []; db.winners = d.winners || []; db.roster = d.roster || []; db.savedPrizes = d.savedPrizes || []; } }
// 没填地址时：后台「手机访问地址」> 这次请求用的地址（不是 localhost）> 本机局域网 IP（Docker 里拿不到）> 之前见过的局域网/域名地址
const isLoop = h => /^(localhost|127\.|\[?::1\]?|0\.0\.0\.0)/i.test(h || '');
function reqOrigin(req) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || (req.secure ? 'https' : 'http')).split(',')[0].trim();
  return host ? `${proto}://${host}` : '';
}
function baseUrl(req) {
  if (FIXED_URL) return { url: FIXED_URL, ok: true };
  const manual = (db.settings.publicUrl || '').trim().replace(/\/$/, '');
  if (manual) return { url: manual, ok: true };
  const o = req ? reqOrigin(req) : '';
  if (o && !isLoop(new URL(o).hostname)) { if (db.settings.seenUrl !== o) { db.settings.seenUrl = o; save(); } return { url: o, ok: true }; }
  if (!IN_DOCKER && lanIp() !== 'localhost') return { url: `http://${lanIp()}:${config.port}`, ok: true };
  if (db.settings.seenUrl) return { url: db.settings.seenUrl, ok: true };
  return { url: o || config.publicUrl, ok: false };
}
let saveTimer = null;
function save() {
  // 签到被删/清空后，特别奖获奖人跟着去掉
  if (db.prizes) { const ids = new Set(db.participants.map(p => p.id)); for (const z of db.prizes) if (z.mode === 'award') { z.awardees = (z.awardees || []).filter(x => ids.has(x)); z.count = z.awardees.length; } }
  clearTimeout(saveTimer);
  saveTimer = setTimeout(writeDb, 100);
}
function writeDb() {
  saveTimer = null;
  // 先写临时文件并 fsync 落到磁盘，再留一份上一版 .bak，最后原子替换
  const tmp = DB_FILE + '.tmp', fd = fs.openSync(tmp, 'w');
  try { fs.writeSync(fd, JSON.stringify(db, null, 1)); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
  if (fs.existsSync(DB_FILE)) fs.copyFileSync(DB_FILE, DB_FILE + '.bak');
  fs.renameSync(tmp, DB_FILE);
}
// 停止服务（Ctrl+C / docker stop / systemctl stop）时，把还没落盘的改动立刻写进去
for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => { try { if (saveTimer) { clearTimeout(saveTimer); writeDb(); } } catch (e) { console.error('保存失败', e); } process.exit(0); });
const id = () => crypto.randomBytes(8).toString('hex');

// ---------- 实时推送（SSE） ----------
// role: screen（大屏/后台，收全部）| phone（手机，只收阶段变化，不收签到流）
const clients = new Set();
function broadcast(type, payload, only) {
  const msg = `event: ${type}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const c of clients) if (!only || c.role === only) c.res.write(msg);
}
const toScreens = (t, p) => broadcast(t, p, 'screen');
const publicP = p => ({ id: p.id, name: p.name, avatar: p.avatar, pic: p.pic || '', source: p.source, dept: p.dept || '', at: p.checkedInAt || 0, inRoster: !!p.rosterKey, noDraw: !!p.noDraw });

// ---------- 签到入库 ----------
async function saveAvatarFromUrl(url) {
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    const buf = Buffer.from(await r.arrayBuffer());
    const ext = (r.headers.get('content-type') || '').includes('png') ? 'png' : 'jpg';
    const f = `${id()}.${ext}`;
    fs.writeFileSync(path.join(AVATAR_DIR, f), buf);
    return `/avatars/${f}`;
  } catch (e) {
    console.warn('头像下载失败，直接引用原图', url, e.message);
    return url;
  }
}
function saveAvatarFromDataUrl(dataUrl) {
  const m = /^data:image\/(png|jpe?g|webp);base64,(.+)$/.exec(dataUrl || '');
  if (!m) return null;
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > 600 * 1024) return null;
  const f = `${id()}.${m[1] === 'png' ? 'png' : m[1] === 'webp' ? 'webp' : 'jpg'}`;
  fs.writeFileSync(path.join(AVATAR_DIR, f), buf);
  return `/avatars/${f}`;
}
// key：同一人重复扫码只更新不重复（第三方用 openid/userid；自填用设备 cookie）
function upsertParticipant({ key, name, avatar, source, dept, rosterKey, pic }) {
  let p = db.participants.find(x => x.key === key);
  if (p) Object.assign(p, { name, avatar: avatar || p.avatar, dept: dept || p.dept, pic: avatar ? (pic || '') : p.pic }, rosterKey ? { rosterKey } : {});
  else {
    p = { id: id(), key, name, avatar, source, dept: dept || '', checkedInAt: Date.now() };
    if (rosterKey) p.rosterKey = rosterKey;
    if (pic) p.pic = pic;
    db.participants.push(p);
  }
  save();
  toScreens('checkin', { participant: publicP(p), count: db.participants.length });
  return p;
}

// ---------- App ----------
const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/avatars', express.static(AVATAR_DIR, { maxAge: '7d' }));
app.use('/music', express.static(MUSIC_DIR, { maxAge: '1h' }));
app.use('/bg', express.static(BG_DIR, { maxAge: '7d' }));
app.use('/award', express.static(AWARD_DIR, { maxAge: '7d' }));
// 内置风景照（真实摄影，Unsplash License）：抽奖球人数不够时用来铺满
const SCENERY_DIR = path.join(__dirname, 'seed', 'scenery');
const SCENERY = fs.existsSync(SCENERY_DIR) ? fs.readdirSync(SCENERY_DIR).filter(f => /\.jpe?g$/i.test(f)).map(f => '/scenery/' + f) : [];
app.use('/scenery', express.static(SCENERY_DIR, { maxAge: '30d' }));
// 名画头像：芝加哥艺术博物馆公有领域馆藏（CC0），自填签到可选
const ART_DIR = path.join(__dirname, 'seed', 'art');
const ART = fs.existsSync(ART_DIR) ? fs.readdirSync(ART_DIR).filter(f => /\.jpe?g$/i.test(f)).map(f => '/art/' + f) : [];
app.use('/art', express.static(ART_DIR, { maxAge: '30d' }));
// 名字头像的背景图
const NAMEBG_DIR = path.join(__dirname, 'seed', 'namebg');
const NAMEBG = fs.existsSync(NAMEBG_DIR) ? fs.readdirSync(NAMEBG_DIR).filter(f => /\.jpe?g$/i.test(f)).map(f => '/namebg/' + f) : [];
app.use('/namebg', express.static(NAMEBG_DIR, { maxAge: '30d' }));
app.use(express.static(path.join(__dirname, 'public')));
// 微信 / 企业微信的域名校验文件（后台上传，放在数据目录，Docker 升级也不丢）
const VERIFY_DIR = path.join(DATA_DIR, 'verify');
fs.mkdirSync(VERIFY_DIR, { recursive: true });
app.use(express.static(VERIFY_DIR, { index: false, extensions: false }));

function getCookie(req, name) {
  const m = new RegExp('(?:^|; )' + name + '=([^;]*)').exec(req.headers.cookie || '');
  return m ? decodeURIComponent(m[1]) : null;
}
function deviceId(req, res) {
  let d = getCookie(req, 'ld_dev');
  if (!d) { d = id(); res.setHeader('Set-Cookie', `ld_dev=${d}; Path=/; Max-Age=31536000; SameSite=Lax`); }
  return d;
}

// 签到入口：按所在 App 自动选择接口，没有配置就落到自填
app.get('/qr', (req, res) => res.sendFile(path.join(__dirname, 'public', 'qr.html')));
app.get('/checkin', (req, res) => {
  if (!db.settings.checkinOpen) return res.sendFile(path.join(__dirname, 'public', 'closed.html'));
  const ua = req.headers['user-agent'] || '';
  const force = req.query.mode;
  const p = providers.pick(ua, config, force);
  if (p) {
    const state = id();
    res.setHeader('Set-Cookie', `ld_state=${state}; Path=/; Max-Age=600; SameSite=Lax`);
    return res.redirect(p.authorizeUrl(config, `${baseUrl(req).url}/auth/${p.name}/callback`, state));
  }
  deviceId(req, res);
  res.sendFile(path.join(__dirname, 'public', 'checkin.html'));
});

// OAuth 回调（wechat / wecom / feishu / dingtalk）
app.get('/auth/:provider/callback', async (req, res) => {
  const p = providers.byName[req.params.provider];
  if (!p || !p.enabled(config)) return res.status(404).send('未启用的接口');
  const code = req.query.code || req.query.authCode;
  if (!code) return res.redirect('/checkin?mode=self');
  if (req.query.state && getCookie(req, 'ld_state') && req.query.state !== getCookie(req, 'ld_state'))
    return res.status(400).send('state 校验失败，请重新扫码');
  try {
    const u = await p.fetchUser(config, code, `${baseUrl(req).url}/auth/${p.name}/callback`);
    const avatar = (u.avatar ? await saveAvatarFromUrl(u.avatar) : null) || providers.initialsAvatar(u.name || '匿名');
    const person = upsertParticipant({ key: `${p.name}:${u.uid}`, name: u.name || '匿名', avatar, source: p.name, dept: u.dept });
    res.redirect(`/done.html?id=${person.id}`);
  } catch (e) {
    console.error(p.name, '授权失败', e);
    res.redirect('/checkin?mode=self&err=' + encodeURIComponent('自动获取失败，请手动填写'));
  }
});

// 自填签到
app.post('/api/checkin', (req, res) => {
  if (!db.settings.checkinOpen) return res.status(403).json({ error: '签到已关闭' });
  const name = String(req.body.name || '').trim().slice(0, 20);
  if (!name) return res.status(400).json({ error: '请填写昵称' });
  let dept = String(req.body.dept || '').trim().slice(0, 20), rosterKey;
  const key = `self:${deviceId(req, res)}`;
  // 名单模式：只允许名单上的名字签到，每个名字只能签一次（同一台手机重复提交只更新）
  if (db.settings.rosterOnly && db.roster.length) {
    let m = db.roster.filter(r => r.name === name);
    if (!m.length) return res.status(403).json({ error: `名单里没有「${name}」，请填写真实姓名，或找工作人员` });
    if (m.length > 1) { const md = m.filter(r => r.dept && r.dept === dept); if (md.length !== 1) return res.status(400).json({ error: `有同名同事，请在部门里填写你的部门（${m.map(r => r.dept || '未填').join(' / ')}）` }); m = md; }
    rosterKey = m[0].name + '|' + (m[0].dept || '');
    const taken = db.participants.find(x => x.rosterKey === rosterKey && x.key !== key);
    if (taken) return res.status(409).json({ error: `「${name}」已经签到过了，如有问题请找工作人员` });
    if (m[0].dept) dept = m[0].dept;
  }
  const avatar = saveAvatarFromDataUrl(req.body.avatar) || providers.initialsAvatar(name);
  const pic = /^\/(scenery|art)\/[\w.-]+$/.test(String(req.body.pic || '')) ? req.body.pic : '';
  const p = upsertParticipant({ key, name, avatar, source: 'self', dept, rosterKey, pic });
  res.json({ ok: true, id: p.id });
});

app.get('/api/me/:id', (req, res) => {
  const p = db.participants.find(x => x.id === req.params.id);
  p ? res.json(publicP(p)) : res.status(404).json({});
});

// 大屏数据
app.get('/api/state', (req, res) => {
  res.json({
    title: (db.settings.title || '').trim() || config.title,
    participants: db.participants.map(publicP),
    prizes: db.prizes,
    savedPrizes: db.savedPrizes.map(p => ({ name: p.name, count: p.count })),
    winners: db.winners,
    settings: db.settings,
    round: roundPublic(),
    checkinUrl: `${baseUrl(req).url}/checkin`,
    urlOk: baseUrl(req).ok, urlFixed: !!FIXED_URL,
    scenery: SCENERY, art: ART, namebg: NAMEBG,
    screen: screenState,
    providers: providers.list.map(p => ({ name: p.name, label: p.label, enabled: p.enabled(config) })),
  });
});
app.get('/api/qr.svg', async (req, res) => {
  res.set('Cache-Control', 'no-store'); res.type('image/svg+xml').send(await QRCode.toString(`${baseUrl(req).url}/checkin`, { type: 'svg', margin: 1 }));
});
app.get('/api/events', (req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write('retry: 3000\n\n');
  // big=1：真正的大屏页（后台预览窗不算），用来判断大屏是否打开
  const c = { res, role: req.query.role === 'phone' ? 'phone' : 'screen', big: req.query.big === '1' };
  clients.add(c);
  if (c.role === 'phone') res.write(`event: round\ndata: ${JSON.stringify(roundPublic())}\n\n`);
  const ping = setInterval(() => res.write(': ping\n\n'), 25000);
  req.on('close', () => { clearInterval(ping); clients.delete(c); });
});

// ---------- 管理接口（简单口令） ----------
function admin(req, res, next) {
  if ((req.headers['x-admin'] || req.query.key) === config.adminPassword) return next();
  res.status(401).json({ error: '口令错误' });
}
function eligible() {
  const won = new Set(db.winners.map(w => w.participantId));
  return db.participants.filter(p => !p.noDraw && (db.settings.allowRepeatWin || !won.has(p.id)));
}

// ---------- 抽奖轮次 ----------
// start：服务端立刻用 crypto 决定结果（只回给带口令的大屏），手机进入互动；
// reveal：大屏演出结束后公布，手机端同步显示（中奖者手机单独提示）
let round = null; // { id, prizeId, mode, phase: running|revealed, winners:[pid], finalists:[pid] }
function roundPublic() {
  if (!round) return { phase: 'idle' };
  const prize = db.prizes.find(x => x.id === round.prizeId) || {};
  const r = { id: round.id, phase: round.phase, mode: round.mode, prize: round.multi ? { name: '头像消消乐', gift: '' } : { name: prize.name, gift: prize.gift } };
  if (round.phase === 'revealed') r.winners = round.winners.map(id => Object.assign(publicP(db.participants.find(p => p.id === id) || {}), round.assign ? { prize: prizeBrief(round.assign[id]) } : {}));
  return r;
}
const MATCH_MAX = 20;
const prizeBrief = pid => { const z = db.prizes.find(x => x.id === pid) || {}; return { id: z.id, name: z.name || '', gift: z.gift || '' }; };
// 消消乐：所有消消乐奖项的剩余名额一起抽（按奖项顺序取，一局最多 20 个），留下的人揭晓时随机分到这些名额
const MODE_CAP = m => m === 'race' ? 3 : m === 'match' ? MATCH_MAX : m === 'award' ? 100 : 10;
const modeOf = m => ['race', 'match', 'award'].includes(m) ? m : 'sphere';
// 特别奖：不抽，后台指定获奖人，名额 = 获奖人数
const cleanAwardees = a => [...new Set((Array.isArray(a) ? a : []).filter(x => db.participants.some(p => p.id === x)))];
function matchSlots() { const out = []; for (const z of db.prizes) { if (modeOf(z.mode) !== 'match') continue; const left = z.count - db.winners.filter(w => w.prizeId === z.id).length; for (let i = 0; i < left; i++) out.push(z.id); } return out; }
function startMatch(req, res) {
  const all = matchSlots(); if (!all.length) return res.status(400).json({ error: '消消乐奖项已全部抽完' });
  const n = Math.max(1, Math.min(Number(req.body.n) || MATCH_MAX, MATCH_MAX, all.length));
  const pool = eligible();
  if (pool.length <= n) return res.status(400).json({ error: `可抽人数不足（剩 ${pool.length} 人，本局留 ${n} 人）` });
  const everyone = pool.slice(), picked = [];
  for (let i = 0; i < n; i++) picked.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
  const slots = all.slice(0, n);
  for (let i = slots.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  const assign = Object.fromEntries(picked.map((p, i) => [p.id, slots[i]]));
  round = { id: id(), prizeId: slots[0], mode: 'match', phase: 'running', winners: picked.map(p => p.id), finalists: everyone.map(p => p.id), assign, multi: new Set(slots).size > 1 };
  cheer.feed = 0; cheer.depts = {};
  broadcast('round', roundPublic());
  res.json({ round: { ...roundPublic(), winners: picked.map(p => ({ ...publicP(p), prize: prizeBrief(assign[p.id]) })), finalists: everyone.map(publicP) } });
}
app.post('/api/round/start', admin, (req, res) => {
  if (req.body.mode === 'match') return startMatch(req, res);
  // 上一轮没揭晓（大屏刷新等）直接作废，结果只在揭晓时入库
  const prize = db.prizes.find(x => x.id === req.body.prizeId);
  if (!prize) return res.status(400).json({ error: '请选择奖项' });
  const left = prize.count - db.winners.filter(w => w.prizeId === prize.id).length;
  const mode = modeOf(prize.mode);
  if (left <= 0) return res.status(400).json({ error: '该奖项已抽完' });
  if (mode === 'match') return startMatch(req, res);
  if (mode === 'award') {
    const got = new Set(db.winners.filter(w => w.prizeId === prize.id).map(w => w.participantId));
    const picked = (prize.awardees || []).filter(x => !got.has(x)).map(x => db.participants.find(p => p.id === x)).filter(Boolean);
    if (!picked.length) return res.status(400).json({ error: '该特别奖还没有待颁发的获奖人' });
    round = { id: id(), prizeId: prize.id, mode, phase: 'running', winners: picked.map(p => p.id), finalists: picked.map(p => p.id) };
    broadcast('round', roundPublic());
    const info = p => { const e = (prize.awardInfo || {})[p.id] || {}; return { ...publicP(p), photo: e.photo || '', text: e.text || '' }; };
    return res.json({ round: { ...roundPublic(), winners: picked.map(info), finalists: picked.map(publicP) } });
  }
  const n = Math.min(Number(req.body.n) || prize.perDraw || 1, left, MODE_CAP(mode));
  const pool = eligible();
  if (pool.length < n) return res.status(400).json({ error: `可抽人数不足（剩 ${pool.length} 人）` });
  const picked = [];
  for (let i = 0; i < n; i++) picked.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
  // 赛马：中奖者 + 随机陪跑凑满 8 道（陪跑只是演出）
  const fillers = [];
  if (mode === 'race') while (fillers.length < 8 - n && pool.length) fillers.push(pool.splice(crypto.randomInt(pool.length), 1)[0]);
  round = { id: id(), prizeId: prize.id, mode, phase: 'running', winners: picked.map(p => p.id), finalists: [...picked, ...fillers].map(p => p.id) };
  cheer.feed = 0; cheer.depts = {};
  broadcast('round', roundPublic());
  res.json({ round: { ...roundPublic(), winners: picked.map(publicP), finalists: [...picked, ...fillers].map(publicP).sort(() => Math.random() - .5) } });
});
app.post('/api/round/reveal', admin, (req, res) => {
  if (!round || round.phase !== 'running') return res.status(400).json({ error: '没有进行中的抽奖' });
  const at = Date.now();
  db.winners.push(...round.winners.map(pid => ({ id: id(), prizeId: round.assign ? round.assign[pid] : round.prizeId, participantId: pid, at })));
  round.phase = 'revealed'; save();
  broadcast('round', roundPublic());
  res.json(roundPublic());
});
app.post('/api/round/cancel', admin, (req, res) => { round = null; broadcast('round', roundPublic()); res.json({ ok: true }); });
app.post('/api/round/idle', admin, (req, res) => { if (round && round.phase === 'revealed') round = null; broadcast('round', roundPublic()); res.json({ ok: true }); });
// 后台遥控大屏（start/stop/reveal-logo/stage）
const bigScreens = () => [...clients].filter(c => c.big).length;
app.post('/api/control', admin, (req, res) => {
  const screens = bigScreens();
  if (!screens) return res.status(409).json({ error: '大屏未打开，请先在电脑上打开大屏页面', screens: 0 });
  toScreens('control', req.body); res.json({ ok: true, screens });
});

// ---------- 手机互动：狂点加速 / 摇一摇 ----------
const cheer = { feed: 0, depts: {} };
app.post('/api/cheer', (req, res) => {
  if (!round || round.phase !== 'running') return res.json({ ok: false });
  const n = Math.max(0, Math.min(Number(req.body.n) || 1, 40));
  const p = db.participants.find(x => x.id === req.body.pid);
  if (round.mode !== 'race') cheer.feed += n;
  else { const d = (p && p.dept) || '加油团'; cheer.depts[d] = (cheer.depts[d] || 0) + n; }
  res.json({ ok: true });
});
setInterval(() => {
  if (cheer.feed || Object.keys(cheer.depts).length) {
    toScreens('cheer', { feed: cheer.feed, depts: cheer.depts });
    cheer.feed = 0; cheer.depts = {};
  }
}, 250);

// 背景音乐：上传自定义 MP3（idle 签到墙待机 / stage 抽奖页待机 / draw 抽奖中 / win 揭晓），空 body 表示恢复内置
const MUSIC_SLOTS = ['idle', 'stage', 'draw', 'win', 'award'];
app.post('/api/music/:slot', admin, express.raw({ type: () => true, limit: '15mb' }), (req, res) => {
  const slot = req.params.slot; if (!MUSIC_SLOTS.includes(slot)) return res.status(400).json({ error: '未知类型' });
  const m = db.settings.music; m.files = m.files || {};
  for (const f of fs.readdirSync(MUSIC_DIR)) if (f.startsWith(slot + '-')) fs.unlinkSync(path.join(MUSIC_DIR, f));
  if (!req.body || !req.body.length) { delete m.files[slot]; save(); toScreens('refresh', {}); return res.json({ ok: true }); }
  const ext = /ogg/.test(req.headers['content-type'] || '') ? 'ogg' : /wav/.test(req.headers['content-type'] || '') ? 'wav' : /m4a|mp4|aac/.test(req.headers['content-type'] || '') ? 'm4a' : 'mp3';
  const f = `${slot}-${id()}.${ext}`; fs.writeFileSync(path.join(MUSIC_DIR, f), req.body);
  m.files[slot] = `/music/${f}`; save(); toScreens('refresh', {}); res.json({ ok: true, url: m.files[slot] });
});

// 大屏自定义背景图：空 body 表示恢复内置背景
app.post('/api/bg', admin, express.raw({ type: () => true, limit: '12mb' }), (req, res) => {
  for (const f of fs.readdirSync(BG_DIR)) if (f.startsWith('bg-')) fs.rmSync(path.join(BG_DIR, f), { force: true });
  if (!req.body || !req.body.length) { db.settings.bgImage = ''; save(); toScreens('refresh', {}); return res.json({ ok: true }); }
  const ct = req.headers['content-type'] || '';
  if (!/image\/(jpe?g|png|webp)/.test(ct)) return res.status(400).json({ error: '只支持 JPG / PNG / WebP' });
  const f = `bg-${id()}.${/png/.test(ct) ? 'png' : /webp/.test(ct) ? 'webp' : 'jpg'}`; fs.writeFileSync(path.join(BG_DIR, f), req.body);
  db.settings.bgImage = `/bg/${f}`; save(); toScreens('refresh', {}); res.json({ ok: true, url: db.settings.bgImage });
});
// 颁奖画面背景图：空 body 表示恢复默认（抽奖球主题背景 + public/award-ribbons.webp 丝带）
app.post('/api/award-bg', admin, express.raw({ type: () => true, limit: '12mb' }), (req, res) => {
  for (const f of fs.readdirSync(BG_DIR)) if (f.startsWith('award-')) fs.rmSync(path.join(BG_DIR, f), { force: true });
  if (!req.body || !req.body.length) { db.settings.awardBg = ''; save(); toScreens('refresh', {}); return res.json({ ok: true }); }
  const ct = req.headers['content-type'] || '';
  if (!/image\/(jpe?g|png|webp)/.test(ct)) return res.status(400).json({ error: '只支持 JPG / PNG / WebP' });
  const f = `award-${id()}.${/png/.test(ct) ? 'png' : /webp/.test(ct) ? 'webp' : 'jpg'}`; fs.writeFileSync(path.join(BG_DIR, f), req.body);
  db.settings.awardBg = `/bg/${f}`; save(); toScreens('refresh', {}); res.json({ ok: true, url: db.settings.awardBg });
});
// 特别奖：每位获奖人的照片和颁奖词
function awardEntry(req, res) {
  const z = db.prizes.find(x => x.id === req.params.id && x.mode === 'award');
  if (!z || !(z.awardees || []).includes(req.params.pid)) { res.status(404).json({ error: '找不到这位获奖人' }); return null; }
  z.awardInfo = z.awardInfo || {}; return (z.awardInfo[req.params.pid] = z.awardInfo[req.params.pid] || {});
}
app.put('/api/prizes/:id/award/:pid', admin, (req, res) => {
  const e = awardEntry(req, res); if (!e) return;
  if (req.body.text !== undefined) e.text = String(req.body.text || '').slice(0, 300);
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.post('/api/prizes/:id/award/:pid/photo', admin, express.raw({ type: () => true, limit: '10mb' }), (req, res) => {
  const e = awardEntry(req, res); if (!e) return;
  if (e.photo) fs.rmSync(path.join(AWARD_DIR, path.basename(e.photo)), { force: true });
  if (!req.body || !req.body.length) { delete e.photo; save(); toScreens('refresh', {}); return res.json({ ok: true }); }
  if (!/image\/(jpe?g|png|webp)/.test(req.headers['content-type'] || '')) return res.status(400).json({ error: '只支持 JPG / PNG / WebP' });
  const f = `${id()}.jpg`; fs.writeFileSync(path.join(AWARD_DIR, f), req.body);
  e.photo = `/award/${f}`; save(); toScreens('refresh', {}); res.json({ ok: true, url: e.photo });
});
// 大屏当前画面（大屏上报，后台遥控据此高亮）
let screenState = { scene: 'mosaic', revealed: false };
app.post('/api/screen-state', admin, (req, res) => {
  screenState = { scene: String(req.body.scene || 'mosaic'), revealed: !!req.body.revealed, at: Date.now() };
  broadcast('screen', screenState, 'screen'); res.json({ ok: true });
});

// Logo 图片上传（拼图开场用）
app.post('/api/logo', admin, (req, res) => {
  if (!req.body.image) { db.settings.logoImage = ''; save(); toScreens('refresh', {}); return res.json({ ok: true }); }
  const f = saveAvatarFromDataUrl(req.body.image);
  if (!f) return res.status(400).json({ error: '图片格式不对或超过 600KB' });
  db.settings.logoImage = f; save(); toScreens('refresh', {}); res.json({ ok: true });
});

// 撤销某个中奖（人不在场等），可重抽
app.delete('/api/winners/:id', admin, (req, res) => {
  db.winners = db.winners.filter(w => w.id !== req.params.id); save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.post('/api/prizes', admin, (req, res) => {
  const { name, count, gift, mode, perDraw } = req.body;
  if (modeOf(mode) === 'award') {
    if (!name) return res.status(400).json({ error: '奖项名必填' });
    const aw = cleanAwardees(req.body.awardees);
    db.prizes.push({ id: id(), name: String(name).slice(0, 30), gift: String(gift || '').slice(0, 60), count: aw.length, perDraw: 0, mode: 'award', awardees: aw });
    save(); toScreens('refresh', {}); return res.json({ ok: true });
  }
  if (!name || !(count > 0)) return res.status(400).json({ error: '奖项名和名额必填' });
  db.prizes.push({ id: id(), name: String(name).slice(0, 30), gift: String(gift || '').slice(0, 60), count: Number(count), perDraw: Math.min(MODE_CAP(modeOf(mode)), Number(count), Math.max(0, Number(perDraw) || 0)), mode: modeOf(mode) });
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.put('/api/prizes/:id', admin, (req, res) => {
  const p = db.prizes.find(x => x.id === req.params.id); if (!p) return res.status(404).end();
  delete p.rehearsal;
  ['name', 'gift', 'count', 'mode', 'perDraw'].forEach(k => req.body[k] !== undefined && (p[k] = k === 'count' || k === 'perDraw' ? Math.max(0, Number(req.body[k]) || 0) : k === 'mode' ? modeOf(req.body[k]) : req.body[k]));
  if (p.mode === 'award') {
    // 已颁发的人不能取消（要撤销请到中奖记录），保证 名额 = 获奖人数
    const given = db.winners.filter(w => w.prizeId === p.id).map(w => w.participantId);
    if (req.body.awardees !== undefined || !Array.isArray(p.awardees)) p.awardees = cleanAwardees([...given, ...(req.body.awardees !== undefined ? req.body.awardees : [])]);
    p.count = p.awardees.length; p.perDraw = 0;
  } else { delete p.awardees; if (!(p.count > 0)) p.count = 1; }
  p.perDraw = Math.min(p.perDraw || 0, MODE_CAP(p.mode), p.count || 0);
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.delete('/api/prizes/:id', admin, (req, res) => {
  db.prizes = db.prizes.filter(x => x.id !== req.params.id);
  db.winners = db.winners.filter(w => w.prizeId !== req.params.id);
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.post('/api/prizes/reorder', admin, (req, res) => {
  const order = req.body.ids || [];
  db.prizes.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)); save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.put('/api/participants/:id', admin, (req, res) => {
  const p = db.participants.find(x => x.id === req.params.id); if (!p) return res.status(404).end();
  if (req.body.noDraw !== undefined) p.noDraw = !!req.body.noDraw;
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.delete('/api/participants/:id', admin, (req, res) => {
  db.participants = db.participants.filter(x => x.id !== req.params.id);
  for (const z of db.prizes) if (z.mode === 'award' && z.awardees) { z.awardees = z.awardees.filter(x => x !== req.params.id); z.count = z.awardees.length; }
  db.winners = db.winners.filter(w => w.participantId !== req.params.id);
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
app.put('/api/settings', admin, (req, res) => {
  if (req.body.music) req.body.music = Object.assign({}, db.settings.music, req.body.music, { files: db.settings.music.files || {} });
  Object.assign(db.settings, req.body); save(); toScreens('refresh', {}); res.json(db.settings);
});
// 签到接口配置：后台直接填写，写回 config.json，立即生效不用重启
const maskV = v => v ? `已填写（…${String(v).slice(-4)}）` : '';
app.get('/api/providers', admin, (req, res) => {
  const base = baseUrl(req).url;
  res.json({
    base, https: /^https:\/\//.test(base),
    verifyFiles: fs.readdirSync(VERIFY_DIR).filter(f => f.endsWith('.txt')),
    list: providers.list.map(p => ({
      name: p.name, label: p.label, app: p.app, enabled: p.enabled(config), steps: p.steps || [], verifyFile: !!p.verifyFile,
      callback: `${base}/auth/${p.name}/callback`,
      fields: (p.fields || []).map(f => { const v = (config[p.name] || {})[f.key] || ''; return { key: f.key, label: f.label, hint: f.hint || '', secret: !!f.secret, set: !!v, value: f.secret ? '' : String(v), mask: f.secret ? maskV(v) : '' }; }),
    })),
  });
});
app.put('/api/providers/:name', admin, (req, res) => {
  const p = providers.byName[req.params.name];
  if (!p) return res.status(404).json({ error: '没有这个接口' });
  const cur = Object.assign({}, config[p.name] || {});
  if (req.body.clear) for (const f of p.fields) cur[f.key] = '';
  else for (const f of p.fields) {
    const v = String((req.body.values || {})[f.key] ?? '').trim().slice(0, 200);
    if (v || !f.secret) cur[f.key] = v; // 密钥留空 = 保持原值
  }
  let file = {};
  try { if (fs.existsSync(CONFIG_FILE)) file = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); } catch (e) { return res.status(500).json({ error: 'config.json 格式有误，请先手动修正' }); }
  file[p.name] = cur;
  try { fs.mkdirSync(path.dirname(CONFIG_FILE), { recursive: true }); fs.writeFileSync(CONFIG_FILE, JSON.stringify(file, null, 2) + '\n'); try { fs.chmodSync(CONFIG_FILE, 0o600); } catch {} }
  catch (e) { return res.status(500).json({ error: '写入 config.json 失败：' + e.message }); }
  config[p.name] = cur; providers.resetCache && providers.resetCache();
  toScreens('refresh', {}); res.json({ ok: true, enabled: p.enabled(config) });
});
app.post('/api/verify-file', admin, express.raw({ type: () => true, limit: '4kb' }), (req, res) => {
  const name = String(req.query.name || '');
  if (!/^[A-Za-z0-9_-]{1,80}\.txt$/.test(name)) return res.status(400).json({ error: '校验文件应是平台给的 .txt 文件' });
  if (req.query.del) { fs.rmSync(path.join(VERIFY_DIR, name), { force: true }); return res.json({ ok: true }); }
  if (!req.body || !req.body.length) return res.status(400).json({ error: '文件是空的' });
  fs.writeFileSync(path.join(VERIFY_DIR, name), req.body); res.json({ ok: true, url: `${baseUrl(req).url}/${name}` });
});
// 批量导入（兜底：Excel 另存 CSV：姓名,部门,头像URL）
app.post('/api/import', admin, async (req, res) => {
  const rows = String(req.body.csv || '').split(/\r?\n/).map(l => l.split(',').map(s => s.trim())).filter(r => r[0]);
  let n = 0;
  for (const [name, dept, url] of rows) {
    if (name === '姓名') continue;
    const avatar = url ? await saveAvatarFromUrl(url) : providers.initialsAvatar(name);
    // 名单里有这个人就记上 rosterKey：名单进度算已签到，本人再扫码会提示已签到
    const r = db.roster.find(x => x.name === name && (!dept || x.dept === dept)) ;
    const rosterKey = r ? r.name + '|' + (r.dept || '') : undefined;
    if (rosterKey && db.participants.some(x => x.rosterKey === rosterKey)) continue;
    upsertParticipant({ key: `import:${name}:${dept || ''}`, name, avatar, source: 'import', dept, rosterKey }); n++;
  }
  save(); toScreens('refresh', {}); res.json({ ok: true, imported: n });
});
// 测试数据
app.post('/api/mock', admin, (req, res) => {
  makeMock(Math.min(Number(req.body.n) || 120, 2000), !!req.body.photo);
  save(); toScreens('refresh', {}); res.json({ ok: true, count: db.participants.length });
});
app.post('/api/reset', admin, (req, res) => {
  const what = req.body.what;
  if (what === 'winners' || what === 'all') db.winners = [];
  if (what === 'all') {
    db.participants = [];
    for (const f of fs.readdirSync(AVATAR_DIR)) if (!f.startsWith('mock-') && db.settings.logoImage !== `/avatars/${f}`) fs.rmSync(path.join(AVATAR_DIR, f), { force: true });
  }
  if (what === 'mock') { db.participants = db.participants.filter(p => p.source !== 'mock'); const ids = new Set(db.participants.map(p => p.id)); db.winners = db.winners.filter(w => ids.has(w.participantId)); }
  save(); toScreens('refresh', {}); res.json({ ok: true });
});
// 一键彩排：清掉上次测试数据和全部中奖，生成 50 个测试签到，换成彩排奖项
const REHEARSAL_PRIZES = [
  { name: '幸运奖', gift: '红包 188 元', count: 12, mode: 'match' },
  { name: '惊喜奖', gift: '蓝牙耳机一副', count: 8, mode: 'match' },
  { name: '三等奖', gift: 'iWatch 一台', count: 30, mode: 'sphere' },
  { name: '二等奖', gift: '创维 75 寸电视一台', count: 8, mode: 'sphere' },
  { name: '一等奖', gift: '最新 iPhone 手机一部', count: 6, mode: 'sphere' },
  { name: '特等奖', gift: '现金 1 万元', count: 1, mode: 'sphere' },
  { name: '总裁奖', gift: '现金 88888 元', count: 1, mode: 'race' },
];
function makeMock(n, photo) {
  const sur = '赵钱孙李周吴郑王冯陈褚卫蒋沈韩杨朱秦尤许何吕施张孔曹严华金魏陶姜';
  const giv = '伟芳娜敏静丽强磊军洋勇艳杰娟涛明超秀霞平刚桂英华玉兰萍红';
  const depts = ['技术部', '市场部', '销售部', '产品部', '行政部'];
  for (let i = 0; i < n; i++) {
    const name = sur[crypto.randomInt(sur.length)] + giv[crypto.randomInt(giv.length)] + (crypto.randomInt(2) ? giv[crypto.randomInt(giv.length)] : '');
    db.participants.push({ id: id(), key: `mock:${id()}`, name, dept: depts[crypto.randomInt(depts.length)], avatar: photo ? (fs.existsSync(path.join(AVATAR_DIR, `mock-${(i % 70) + 1}.jpg`)) ? `/avatars/mock-${(i % 70) + 1}.jpg` : `https://i.pravatar.cc/200?img=${(i % 70) + 1}`) : providers.initialsAvatar(name, i), source: 'mock', checkedInAt: Date.now() - crypto.randomInt(45 * 60000) });
  }
}
function backToWall() { round = null; db.settings.stage = 'mosaic'; broadcast('round', roundPublic()); toScreens('control', { action: 'mosaic' }); toScreens('control', { action: 'unreveal' }); }
app.post('/api/oneclick/rehearsal', admin, (req, res) => {
  db.participants = db.participants.filter(p => p.source !== 'mock');
  db.winners = [];
  makeMock(50, true);
  // 每次抽：抽奖球最多 10 人一轮（30 个就是 3 轮），冲刺赛 1 人
  // 现有的正式奖项先存起来，一键年会时恢复（已经是彩排奖项就不重复存）
  const real = db.prizes.filter(z => !z.rehearsal); if (real.length) db.savedPrizes = real;
  db.prizes = REHEARSAL_PRIZES.map(z => ({ id: id(), ...z, perDraw: Math.min(z.count, MODE_CAP(z.mode)), rehearsal: true }));
  db.settings.checkinOpen = true;
  backToWall(); save(); toScreens('refresh', {});
  res.json({ ok: true, participants: db.participants.length, prizes: db.prizes.length });
});
// 一键年会：清空彩排留下的所有签到和中奖（有真实签到或中奖时先自动归档备份），奖项、主题、Logo、音乐、员工名单保留
app.post('/api/oneclick/live', admin, (req, res) => {
  const real = db.participants.some(p => p.source !== 'mock');
  const a = real ? buildArchive() : null;
  db.winners = []; db.participants = [];
  for (const f of fs.readdirSync(AVATAR_DIR)) if (!f.startsWith('mock-') && db.settings.logoImage !== `/avatars/${f}`) fs.rmSync(path.join(AVATAR_DIR, f), { force: true });
  db.settings.checkinOpen = true;
  // 奖项：prizes=true 时，有存起来的正式奖项就恢复，否则清掉彩排奖项；没勾就原样保留
  let prizes = 'kept';
  if (req.body && req.body.prizes) {
    if (db.savedPrizes.length) { db.prizes = db.savedPrizes; db.savedPrizes = []; prizes = 'restored'; }
    else if (db.prizes.some(z => z.rehearsal)) { db.prizes = db.prizes.filter(z => !z.rehearsal); prizes = 'cleared'; }
  }
  backToWall(); save(); toScreens('refresh', {});
  res.json({ ok: true, archive: a, prizes });
});
// 员工名单（白名单）
const rosterView = () => { const done = new Set(db.participants.map(p => p.rosterKey).filter(Boolean)); return db.roster.map(r => ({ ...r, checked: done.has(r.name + '|' + (r.dept || '')) })); };
app.get('/api/roster', admin, (req, res) => res.json({ enabled: db.settings.rosterOnly, roster: rosterView() }));
app.post('/api/roster', admin, (req, res) => {
  const seen = new Set(), list = [];
  for (const line of String(req.body.text || '').split(/\r?\n/)) {
    const [name, dept = ''] = line.split(/[,，\t]/).map(s => s.trim());
    if (!name || name === '姓名') continue;
    const k = name + '|' + dept.slice(0, 20); if (seen.has(k)) continue; seen.add(k);
    list.push({ name: name.slice(0, 20), dept: dept.slice(0, 20) });
  }
  if (!list.length) return res.status(400).json({ error: '没有识别到名字，每行一个：姓名,部门' });
  db.roster = list; db.settings.rosterOnly = true;
  const r = linkRoster(); save(); toScreens('refresh', {}); res.json({ ok: true, count: list.length, ...r });
});
// 导入名单后，把已经签到的人和名单对上号：同名唯一直接对上；同名多个时按部门对；对不上的算“名单外”
function linkRoster() {
  const keys = new Set(db.roster.map(r => r.name + '|' + (r.dept || ''))), used = new Set();
  const ps = [...db.participants].sort((a, b) => (a.checkedInAt || 0) - (b.checkedInAt || 0));
  for (const p of ps) { if (p.rosterKey && keys.has(p.rosterKey) && !used.has(p.rosterKey)) used.add(p.rosterKey); else delete p.rosterKey; }
  for (const p of ps) {
    if (p.rosterKey) continue;
    let m = db.roster.filter(r => r.name === p.name);
    if (m.length > 1) m = m.filter(r => r.dept && r.dept === p.dept);
    const k = m.length === 1 ? m[0].name + '|' + (m[0].dept || '') : null;
    if (k && !used.has(k)) { p.rosterKey = k; used.add(k); if (m[0].dept && !p.dept) p.dept = m[0].dept; }
  }
  return { linked: used.size, outside: db.participants.filter(p => !p.rosterKey).length };
}
// 移出名单外的已签到者（已中奖的保留，避免误删中奖记录）
app.post('/api/roster/prune', admin, (req, res) => {
  const won = new Set(db.winners.map(w => w.participantId));
  const out = db.participants.filter(p => !p.rosterKey);
  const keep = out.filter(p => won.has(p.id)).length;
  db.participants = db.participants.filter(p => p.rosterKey || won.has(p.id));
  save(); toScreens('refresh', {}); res.json({ ok: true, removed: out.length - keep, keptWinners: keep });
});
app.delete('/api/roster', admin, (req, res) => { db.roster = []; db.settings.rosterOnly = false; save(); toScreens('refresh', {}); res.json({ ok: true }); });

// ---------- 归档：签到、中奖、奖项、头像打成 zip，留在 data/archives 供下载 ----------
const zlib = require('zlib');
const CRC_T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = b => { if (zlib.crc32) return zlib.crc32(b) >>> 0; let c = 0xffffffff; for (const x of b) c = CRC_T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function makeZip(entries) {
  const parts = [], central = []; let off = 0;
  const d = new Date(), dt = ((d.getFullYear() - 1980) << 25) | ((d.getMonth() + 1) << 21) | (d.getDate() << 16) | (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8'), raw = Buffer.isBuffer(e.data) ? e.data : Buffer.from(e.data, 'utf8'), crc = crc32(raw);
    const store = /\.(jpe?g|png|webp|gif|mp3)$/i.test(e.name), body = store ? raw : zlib.deflateRawSync(raw), method = store ? 0 : 8;
    const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0x0800, 6); h.writeUInt16LE(method, 8); h.writeUInt32LE(dt >>> 0, 10); h.writeUInt32LE(crc, 14); h.writeUInt32LE(body.length, 18); h.writeUInt32LE(raw.length, 22); h.writeUInt16LE(name.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(method, 10); c.writeUInt32LE(dt >>> 0, 12); c.writeUInt32LE(crc, 16); c.writeUInt32LE(body.length, 20); c.writeUInt32LE(raw.length, 24); c.writeUInt16LE(name.length, 28); c.writeUInt32LE(off, 42);
    parts.push(h, name, body); central.push(c, name); off += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return Buffer.concat([...parts, cd, end]);
}
const csv = rows => '\ufeff' + rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n');
const cnTime = t => t ? new Date(t).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '';
function buildArchive() {
  const pm = Object.fromEntries(db.participants.map(p => [p.id, p])), prm = Object.fromEntries(db.prizes.map(p => [p.id, p]));
  const won = {}; for (const w of db.winners) (won[w.participantId] = won[w.participantId] || []).push((prm[w.prizeId] || {}).name || '');
  const avatarFile = p => (p.avatar || '').startsWith('/avatars/') ? p.avatar.slice(9) : '';
  const entries = [
    { name: '中奖名单.csv', data: csv([['奖项', '奖品', '姓名', '部门', '来源', '中奖时间'], ...db.winners.map(w => { const p = pm[w.participantId] || {}, z = prm[w.prizeId] || {}; return [z.name, z.gift, p.name, p.dept, p.source, cnTime(w.at)]; })]) },
    { name: '签到名单.csv', data: csv([['姓名', '部门', '来源', '签到时间', '中奖', '头像文件'], ...db.participants.map(p => [p.name, p.dept, p.source, cnTime(p.checkedInAt), (won[p.id] || []).join('、'), avatarFile(p) ? 'avatars/' + avatarFile(p) : ''])]) },
    { name: '奖项.csv', data: csv([['奖项', '奖品', '名额', '已抽', '玩法'], ...db.prizes.map(z => [z.name, z.gift, z.count, db.winners.filter(w => w.prizeId === z.id).length, ({ race: '冲刺赛', match: '消消乐' })[z.mode] || '抽奖球'])]) },
    { name: 'db.json', data: JSON.stringify({ archivedAt: new Date().toISOString(), title: db.settings.title || config.title, participants: db.participants, prizes: db.prizes, winners: db.winners, roster: db.roster }, null, 1) },
  ];
  for (const p of db.participants) { const f = avatarFile(p); if (f && !f.startsWith('mock-') && !f.includes('/') && fs.existsSync(path.join(AVATAR_DIR, f))) entries.push({ name: 'avatars/' + f, data: fs.readFileSync(path.join(AVATAR_DIR, f)) }); }
  for (const z of db.prizes) for (const e of Object.values(z.awardInfo || {})) { const f = e && e.photo ? path.basename(e.photo) : ''; if (f && fs.existsSync(path.join(AWARD_DIR, f))) entries.push({ name: 'award/' + f, data: fs.readFileSync(path.join(AWARD_DIR, f)) }); }
  const stamp = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-');
  const safeTitle = String(db.settings.title || config.title).replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 40);
  let name = `${stamp}-${safeTitle}.zip`, i = 2; while (fs.existsSync(path.join(ARCH_DIR, name))) name = `${stamp}-${safeTitle}-${i++}.zip`;
  fs.writeFileSync(path.join(ARCH_DIR, name), makeZip(entries));
  return { name, participants: db.participants.length, winners: db.winners.length };
}
// 读 zip（只认本程序归档用到的 存储 / deflate 两种方式）
function readZip(buf) {
  let e = buf.length - 22; while (e >= 0 && buf.readUInt32LE(e) !== 0x06054b50) e--;
  if (e < 0) throw new Error('不是有效的 zip 文件');
  const n = buf.readUInt16LE(e + 10); let p = buf.readUInt32LE(e + 16); const out = {};
  for (let i = 0; i < n; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) throw new Error('zip 文件损坏');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nl = buf.readUInt16LE(p + 28), xl = buf.readUInt16LE(p + 30), cl = buf.readUInt16LE(p + 32), lo = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nl).toString('utf8'); p += 46 + nl + xl + cl;
    const start = lo + 30 + buf.readUInt16LE(lo + 26) + buf.readUInt16LE(lo + 28), body = buf.slice(start, start + csize);
    if (name.endsWith('/')) continue;
    out[name] = method === 0 ? body : method === 8 ? zlib.inflateRawSync(body) : null;
  }
  return out;
}
// 导入归档：先把当前数据自动归档一份，再用归档里的签到、头像、奖项、中奖记录、员工名单替换；主题 / Logo / 音乐保留本机的
function importArchive(buf) {
  const files = readZip(buf);
  if (!files['db.json']) throw new Error('归档里没有 db.json，不是本程序导出的归档');
  let d; try { d = JSON.parse(files['db.json'].toString('utf8')); } catch (e) { throw new Error('归档里的 db.json 读不出来'); }
  if (!Array.isArray(d.participants) || !Array.isArray(d.prizes) || !Array.isArray(d.winners)) throw new Error('归档内容不完整');
  if (round && round.phase === 'running') throw new Error('正在抽奖，结束后再导入');
  const backup = (db.participants.length || db.winners.length) ? buildArchive() : null;
  const safe = f => /^[A-Za-z0-9._-]+\.(jpe?g|png|webp)$/i.test(f) ? f : '';
  let pics = 0;
  for (const [name, data] of Object.entries(files)) {
    if (!data) continue;
    const m = /^(avatars|award)\/([^/]+)$/.exec(name); if (!m || !safe(m[2])) continue;
    fs.writeFileSync(path.join(m[1] === 'award' ? AWARD_DIR : AVATAR_DIR, m[2]), data); pics++;
  }
  db.participants = d.participants; db.prizes = d.prizes; db.winners = d.winners; db.roster = Array.isArray(d.roster) ? d.roster : db.roster;
  db.savedPrizes = []; round = null;
  save(); toScreens('refresh', {}); broadcast('round', roundPublic());
  return { backup: backup && backup.name, participants: db.participants.length, winners: db.winners.length, prizes: db.prizes.length, pics };
}
app.post('/api/archives/import', admin, express.raw({ type: () => true, limit: '800mb' }), (req, res) => {
  try { res.json({ ok: true, ...importArchive(req.body) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.post('/api/archives/:name/restore', admin, (req, res) => {
  const n = archName(req.params.name); if (!n) return res.status(404).json({ error: '找不到这个归档' });
  try { res.json({ ok: true, ...importArchive(fs.readFileSync(path.join(ARCH_DIR, n))) }); } catch (e) { res.status(400).json({ error: e.message }); }
});
const archName = n => { const b = path.basename(String(n || '')); return b.endsWith('.zip') && fs.existsSync(path.join(ARCH_DIR, b)) ? b : null; };
app.get('/api/archives', admin, (req, res) => res.json(fs.readdirSync(ARCH_DIR).filter(f => f.endsWith('.zip')).map(f => { const st = fs.statSync(path.join(ARCH_DIR, f)); return { name: f, size: st.size, at: st.mtimeMs }; }).sort((a, b) => b.at - a.at)));
app.get('/api/archives/:name', admin, (req, res) => { const n = archName(req.params.name); if (!n) return res.status(404).end(); res.download(path.join(ARCH_DIR, n), n); });
app.delete('/api/archives/:name', admin, (req, res) => { const n = archName(req.params.name); if (n) fs.rmSync(path.join(ARCH_DIR, n), { force: true }); res.json({ ok: true }); });
// 归档；reset=true 时再清空签到和中奖（可选连奖项、员工名单一起清），主题 / Logo / 音乐保留
app.post('/api/archive', admin, (req, res) => {
  const { reset, clearPrizes, clearRoster } = req.body || {};
  if (!db.participants.length && !db.winners.length && !reset) return res.status(400).json({ error: '还没有签到或中奖记录' });
  const a = (db.participants.length || db.winners.length) ? buildArchive() : null;
  if (reset) {
    db.winners = []; db.participants = [];
    for (const f of fs.readdirSync(AVATAR_DIR)) if (!f.startsWith('mock-') && db.settings.logoImage !== `/avatars/${f}`) fs.rmSync(path.join(AVATAR_DIR, f), { force: true });
    if (clearPrizes) { db.prizes = []; db.savedPrizes = []; }
    if (clearRoster) { db.roster = []; db.settings.rosterOnly = false; }
    db.settings.stage = 'mosaic'; save(); toScreens('refresh', {});
  }
  res.json({ ok: true, archive: a });
});
app.get('/api/export.csv', admin, (req, res) => {
  const pm = Object.fromEntries(db.participants.map(p => [p.id, p]));
  const prm = Object.fromEntries(db.prizes.map(p => [p.id, p]));
  const lines = ['奖项,奖品,姓名,部门,来源,时间'];
  for (const w of db.winners) {
    const p = pm[w.participantId] || {}, z = prm[w.prizeId] || {};
    lines.push([z.name, z.gift, p.name, p.dept, p.source, new Date(w.at).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai' })].map(s => `"${String(s || '').replace(/"/g, '""')}"`).join(','));
  }
  res.type('text/csv').setHeader('Content-Disposition', 'attachment; filename="winners.csv"');
  res.send('\ufeff' + lines.join('\n'));
});

app.listen(config.port, () => {
  if (IN_DOCKER && !FIXED_URL) {
    console.log(`抽奖服务已启动（容器端口 ${config.port}）`);
    console.log(`  在电脑浏览器打开 http://<这台电脑的局域网IP>:<映射端口>/screen.html 即可，二维码会自动用这个地址`);
    console.log(`  用 localhost 打开时手机扫不了码，大屏和后台会提示；也可以在后台「设置与接口」里填手机访问地址`);
  } else {
    console.log(`抽奖服务已启动 ${config.publicUrl}`);
    console.log(`  大屏：${config.publicUrl}/screen.html   后台：${config.publicUrl}/admin.html   签到：${config.publicUrl}/checkin`);
    console.log(`  本机大屏也可以直接打开 http://localhost:${config.port}/screen.html`);
  }
  if (config.adminPassword === 'admin') console.log('  ⚠ 后台口令还是默认的 admin，请在 config.json 里修改');
  console.log('  已启用接口：', ['self', ...providers.list.filter(p => p.enabled(config)).map(p => p.name)].join(', '));
});
