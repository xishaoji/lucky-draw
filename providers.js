// 签到接口适配：按所在 App 的 UA 自动选择；没配置的接口不会启用
'use strict';
const enc = encodeURIComponent;

async function j(url, opt) {
  const r = await fetch(url, opt);
  const d = await r.json();
  return d;
}
function must(d, ok, msg) { if (!ok) throw new Error(msg + ' ' + JSON.stringify(d)); return d; }

// 1) 微信公众号（认证服务号 / 测试号）网页授权 snsapi_userinfo
const wechat = {
  name: 'wechat', label: '微信服务号', app: '微信',
  fields: [
    { key: 'appId', label: 'AppID', hint: '公众平台 → 设置与开发 → 基本配置' },
    { key: 'appSecret', label: 'AppSecret', secret: true, hint: '同一页面，只显示一次，注意保存' },
  ],
  verifyFile: true,
  steps: [
    '需要已认证的服务号（调试可用公众平台「测试号」，来宾要先关注）',
    '设置与开发 → 公众号设置 → 功能设置 → 网页授权域名，填下面的域名',
    '平台给的 MP_verify_xxx.txt 校验文件在下面上传，再回平台点校验',
    '如要求 IP 白名单，填服务器公网 IP',
    '微信只给昵称不一定是真名；开了员工名单时建议用自填',
  ],
  enabled: c => !!(c.wechat && c.wechat.appId && c.wechat.appSecret),
  match: ua => /MicroMessenger/i.test(ua) && !/wxwork/i.test(ua),
  authorizeUrl: (c, redirect, state) =>
    `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${c.wechat.appId}&redirect_uri=${enc(redirect)}&response_type=code&scope=snsapi_userinfo&state=${state}#wechat_redirect`,
  async fetchUser(c, code) {
    const t = await j(`https://api.weixin.qq.com/sns/oauth2/access_token?appid=${c.wechat.appId}&secret=${c.wechat.appSecret}&code=${code}&grant_type=authorization_code`);
    must(t, t.access_token, '获取 access_token 失败');
    const u = await j(`https://api.weixin.qq.com/sns/userinfo?access_token=${t.access_token}&openid=${t.openid}&lang=zh_CN`);
    must(u, u.openid, '获取用户信息失败');
    return { uid: u.unionid || u.openid, name: u.nickname, avatar: u.headimgurl && u.headimgurl.replace(/\/\d+$/, '/0') };
  },
};

// 2) 企业微信自建应用（scope=snsapi_privateinfo 才能拿到头像）
let wecomToken = { v: null, exp: 0 };
async function wecomAccess(c) {
  if (wecomToken.v && Date.now() < wecomToken.exp) return wecomToken.v;
  const d = await j(`https://qyapi.weixin.qq.com/cgi-bin/gettoken?corpid=${c.wecom.corpId}&corpsecret=${c.wecom.secret}`);
  must(d, d.access_token, '企业微信 gettoken 失败');
  wecomToken = { v: d.access_token, exp: Date.now() + (d.expires_in - 300) * 1000 };
  return d.access_token;
}
const wecom = {
  name: 'wecom', label: '企业微信', app: '企业微信',
  fields: [
    { key: 'corpId', label: '企业 ID（corpId）', hint: '管理后台 → 我的企业 → 企业信息' },
    { key: 'agentId', label: 'AgentId', hint: '应用管理 → 自建应用详情' },
    { key: 'secret', label: 'Secret', secret: true, hint: '同一页面，点「查看」后在企业微信里接收' },
  ],
  verifyFile: true,
  steps: [
    '管理后台 → 应用管理 → 自建 → 创建应用',
    '应用详情 → 网页授权及 JS-SDK → 可信域名，填下面的域名；校验文件在下面上传',
    '应用详情 → 企业可信 IP，填服务器公网 IP',
    '应用的「可见范围」要包含参会员工',
  ],
  enabled: c => !!(c.wecom && c.wecom.corpId && c.wecom.agentId && c.wecom.secret),
  match: ua => /wxwork/i.test(ua),
  authorizeUrl: (c, redirect, state) =>
    `https://open.weixin.qq.com/connect/oauth2/authorize?appid=${c.wecom.corpId}&redirect_uri=${enc(redirect)}&response_type=code&scope=snsapi_privateinfo&state=${state}&agentid=${c.wecom.agentId}#wechat_redirect`,
  async fetchUser(c, code) {
    const tk = await wecomAccess(c);
    const info = await j(`https://qyapi.weixin.qq.com/cgi-bin/auth/getuserinfo?access_token=${tk}&code=${code}`);
    must(info, info.errcode === 0 && info.userid, '企业微信 getuserinfo 失败（非企业成员？）');
    let avatar = null, name = null, dept = '';
    if (info.user_ticket) {
      const d = await j(`https://qyapi.weixin.qq.com/cgi-bin/auth/getuserdetail?access_token=${tk}`, { method: 'POST', body: JSON.stringify({ user_ticket: info.user_ticket }) });
      if (d.errcode === 0) avatar = d.avatar;
    }
    const u = await j(`https://qyapi.weixin.qq.com/cgi-bin/user/get?access_token=${tk}&userid=${info.userid}`);
    if (u.errcode === 0) { name = u.name; avatar = avatar || u.avatar; }
    return { uid: info.userid, name: name || info.userid, avatar, dept };
  },
};

// 3) 飞书 / Lark 网页应用
const feishu = {
  name: 'feishu', label: '飞书', app: '飞书',
  fields: [
    { key: 'appId', label: 'App ID', hint: '开放平台 → 应用 → 凭证与基础信息' },
    { key: 'appSecret', label: 'App Secret', secret: true, hint: '同一页面' },
  ],
  steps: [
    '飞书开放平台 → 创建企业自建应用 → 添加「网页应用」能力',
    '安全设置 → 重定向 URL，添加下面的回调地址',
    '权限管理 → 开通获取用户基本信息（姓名、头像）',
    '版本管理与发布 → 发布，可用范围包含参会员工',
  ],
  enabled: c => !!(c.feishu && c.feishu.appId && c.feishu.appSecret),
  match: ua => /Feishu|Lark/i.test(ua),
  authorizeUrl: (c, redirect, state) =>
    `https://open.feishu.cn/open-apis/authen/v1/authorize?app_id=${c.feishu.appId}&redirect_uri=${enc(redirect)}&state=${state}`,
  async fetchUser(c, code, redirect) {
    const t = await j('https://open.feishu.cn/open-apis/authen/v2/oauth/token', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ grant_type: 'authorization_code', client_id: c.feishu.appId, client_secret: c.feishu.appSecret, code, redirect_uri: redirect }),
    });
    must(t, t.access_token, '飞书换 token 失败');
    const u = await j('https://open.feishu.cn/open-apis/authen/v1/user_info', { headers: { Authorization: `Bearer ${t.access_token}` } });
    must(u, u.code === 0, '飞书 user_info 失败');
    return { uid: u.data.union_id || u.data.open_id, name: u.data.name, avatar: u.data.avatar_big || u.data.avatar_url };
  },
};

// 4) 钉钉（新版 OAuth2）
const dingtalk = {
  name: 'dingtalk', label: '钉钉', app: '钉钉',
  fields: [
    { key: 'clientId', label: 'Client ID（原 AppKey）', hint: '开发者后台 → 应用 → 凭证与基础信息' },
    { key: 'clientSecret', label: 'Client Secret（原 AppSecret）', secret: true, hint: '同一页面' },
  ],
  steps: [
    '钉钉开发者后台 → 创建企业内部应用',
    '安全设置 / 登录与分享 → 添加下面的回调地址',
    '权限管理 → 开通个人信息读权限（姓名、头像）',
    '发布应用，可见范围包含参会员工',
  ],
  enabled: c => !!(c.dingtalk && c.dingtalk.clientId && c.dingtalk.clientSecret),
  match: ua => /DingTalk/i.test(ua),
  authorizeUrl: (c, redirect, state) =>
    `https://login.dingtalk.com/oauth2/auth?redirect_uri=${enc(redirect)}&response_type=code&client_id=${c.dingtalk.clientId}&scope=openid&state=${state}&prompt=consent`,
  async fetchUser(c, code) {
    const t = await j('https://api.dingtalk.com/v1.0/oauth2/userAccessToken', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: c.dingtalk.clientId, clientSecret: c.dingtalk.clientSecret, code, grantType: 'authorization_code' }),
    });
    must(t, t.accessToken, '钉钉换 token 失败');
    const u = await j('https://api.dingtalk.com/v1.0/contact/users/me', { headers: { 'x-acs-dingtalk-access-token': t.accessToken } });
    must(u, u.unionId, '钉钉 users/me 失败');
    return { uid: u.unionId, name: u.nick, avatar: u.avatarUrl };
  },
};

const list = [wecom, wechat, feishu, dingtalk];
const byName = Object.fromEntries(list.map(p => [p.name, p]));

function pick(ua, config, force) {
  if (force === 'self') return null;
  if (force && byName[force] && byName[force].enabled(config)) return byName[force];
  return list.find(p => p.enabled(config) && p.match(ua)) || null;
}

// 无头像时用名字生成的彩色头像（SVG data URL）
const COLORS = ['#e8505b', '#f9a826', '#14b1ab', '#5b8def', '#9b59b6', '#2ecc71', '#e67e22', '#1abc9c', '#e84393', '#6c5ce7'];
function initialsAvatar(name, seed) {
  const s = seed ?? [...name].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const ch = [...name].slice(-2).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${COLORS[s % COLORS.length]}"/><text x="100" y="125" font-size="72" text-anchor="middle" fill="#fff" font-family="PingFang SC,Microsoft YaHei,sans-serif">${ch}</text></svg>`;
  return 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64');
}

function resetCache() { wecomToken = { v: null, exp: 0 }; }

module.exports = { list, byName, pick, initialsAvatar, resetCache };
