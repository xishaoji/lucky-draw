// 名字头像：把名字嵌进不同风格的背景（星空、极光、极简几何、流光渐变、水墨、霓虹）
// 纯 Canvas 2D 绘制，不用 ctx.filter（iOS 旧版 Safari 不支持），浏览器和 Node（@napi-rs/canvas）通用
(function (root) {
  const SANS = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Noto Sans SC","Helvetica Neue",Arial,sans-serif';
  const KAI = '"Kaiti SC","STKaiti","KaiTi","LXGW WenKai","Songti SC","Noto Serif SC",serif';
  const STYLES = ['cosmic', 'aurora', 'bauhaus', 'flow', 'ink', 'neon'];
  const LABELS = { cosmic: '星空', aurora: '极光', bauhaus: '极简', flow: '流光', ink: '水墨', neon: '霓虹' };

  // mulberry32：比线性同余更均匀，相邻种子也能选到不同配色
  function rng(seed) { let a = (seed >>> 0) || 1; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function hash(str) { let h = 2166136261; for (const ch of String(str)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619); } return h >>> 0; }
  const glowDot = (x, cx, cy, r, color, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, color.replace('A', a)); g.addColorStop(1, color.replace('A', 0)); x.fillStyle = g; x.fillRect(cx - r, cy - r, r * 2, r * 2); };

  // 名字排版：按宽度自动缩放；两个字以上的中文名加字距
  function fitText(x, text, S, font, weight, maxW, maxH, spacing) {
    const cjk = /[\u3400-\u9fff]/.test(text);
    let size = maxH;
    const sp = () => (cjk && [...text].length <= 4 ? size * (spacing ?? 0.08) : size * 0.02);
    const width = () => { x.font = `${weight} ${size}px ${font}`; return [...text].reduce((w, ch) => w + x.measureText(ch).width, 0) + sp() * ([...text].length - 1); };
    while (size > 10 && width() > maxW) size -= 2;
    return { size, spacing: sp(), width: width() };
  }
  function drawText(x, text, cx, cy, m, paint) {
    let px = cx - m.width / 2;
    x.textBaseline = 'middle'; x.textAlign = 'left';
    for (const ch of text) { paint(ch, px, cy); px += x.measureText(ch).width + m.spacing; }
  }

  const draw = {
    // 星空：深蓝星云 + 星点 + 行星边缘光 + 轨道光弧，银色金属字（参考用户给的图）
    cosmic(x, S, name, r) {
      const bg = x.createRadialGradient(S * .3, S * .2, 0, S * .5, S * .5, S * .9); bg.addColorStop(0, '#0d1b3d'); bg.addColorStop(.6, '#050a1c'); bg.addColorStop(1, '#02040c');
      x.fillStyle = bg; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 26; i++) { const t = r(); glowDot(x, S * (.05 + t * .9), S * (.08 + (t * .7 + r() * .3) * .55), S * (.08 + r() * .16), r() < .7 ? 'rgba(60,110,230,A)' : 'rgba(120,80,220,A)', .10 + r() * .12); }
      for (let i = 0; i < 160; i++) { const a = .3 + r() * .7; x.fillStyle = `rgba(255,255,255,${a})`; x.fillRect(r() * S, r() * S, r() < .9 ? 1 : 2, r() < .9 ? 1 : 2); }
      for (let i = 0; i < 3; i++) glowDot(x, r() * S, r() * S * .6, S * .03, 'rgba(255,255,255,A)', .9);
      // 行星边缘
      const pcx = S * (.75 + r() * .2), pcy = S * 1.55, pr = S * .78;
      const pg = x.createRadialGradient(pcx, pcy - pr * .3, pr * .2, pcx, pcy, pr); pg.addColorStop(0, '#0a1430'); pg.addColorStop(.92, '#13306b'); pg.addColorStop(.985, '#7fb4ff'); pg.addColorStop(1, 'rgba(127,180,255,0)');
      x.fillStyle = pg; x.beginPath(); x.arc(pcx, pcy, pr, 0, 7); x.fill();
      x.save(); x.globalCompositeOperation = 'lighter'; glowDot(x, pcx - pr * .55, pcy - pr * .83, S * .35, 'rgba(90,150,255,A)', .35); x.restore();
      // 轨道光弧
      x.save(); x.translate(S / 2, S * .5); x.rotate(-.28); x.strokeStyle = 'rgba(190,215,255,.75)'; x.lineWidth = S * .006; x.beginPath(); x.ellipse(0, 0, S * .44, S * .17, 0, Math.PI * 1.05, Math.PI * 2.02); x.stroke(); x.restore();
      const fx = S * .5 + Math.cos(-.28) * S * .44 * .995, fy = S * .5 + Math.sin(-.28) * S * .44 - S * .02;
      x.save(); x.globalCompositeOperation = 'lighter'; glowDot(x, fx, fy, S * .09, 'rgba(200,225,255,A)', .9); x.fillStyle = 'rgba(200,225,255,.55)'; x.fillRect(fx - S * .2, fy - 1, S * .4, 2); x.restore();
      const m = fitText(x, name, S, SANS, 700, S * .8, S * .3, .12);
      const gr = x.createLinearGradient(0, S * .5 - m.size / 2, 0, S * .5 + m.size / 2); gr.addColorStop(0, '#ffffff'); gr.addColorStop(.48, '#e4ecf8'); gr.addColorStop(.52, '#a9bbd8'); gr.addColorStop(1, '#f4f8ff');
      drawText(x, name, S / 2, S * .5, m, (ch, px, py) => { x.shadowColor = 'rgba(70,130,255,.9)'; x.shadowBlur = S * .025; x.fillStyle = gr; x.fillText(ch, px, py); x.shadowBlur = 0; });
      x.save(); x.globalCompositeOperation = 'lighter'; const lg = x.createLinearGradient(0, 0, S, 0); lg.addColorStop(0, 'rgba(120,170,255,0)'); lg.addColorStop(.5, 'rgba(160,200,255,.8)'); lg.addColorStop(1, 'rgba(120,170,255,0)'); x.fillStyle = lg; x.fillRect(0, S * .5 + m.size * .56, S, 1.5); x.restore();
    },
    // 极光：夜空中流动的绿紫光带，白字
    aurora(x, S, name, r) {
      const bg = x.createLinearGradient(0, 0, 0, S); bg.addColorStop(0, '#020812'); bg.addColorStop(.7, '#061a24'); bg.addColorStop(1, '#030a0e');
      x.fillStyle = bg; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(255,255,255,${.2 + r() * .6})`; x.fillRect(r() * S, r() * S * .7, 1, 1); }
      x.save(); x.globalCompositeOperation = 'lighter';
      const bands = [['rgba(60,255,170,A)', .0], ['rgba(40,200,255,A)', .12], ['rgba(170,90,255,A)', .24]];
      for (const [col, off] of bands) {
        const y0 = S * (.25 + off + r() * .08), amp = S * (.06 + r() * .06), ph = r() * 6;
        for (let k = 0; k < S; k += 3) { const y = y0 + Math.sin(k / S * 5 + ph) * amp; const h = S * (.18 + .12 * Math.sin(k / S * 9 + ph)); const g = x.createLinearGradient(0, y - h, 0, y); g.addColorStop(0, col.replace('A', 0)); g.addColorStop(.85, col.replace('A', .2)); g.addColorStop(1, col.replace('A', .04)); x.fillStyle = g; x.fillRect(k, y - h, 3, h); }
      }
      x.restore();
      // 远山剪影
      x.fillStyle = '#01050a'; x.beginPath(); x.moveTo(0, S); let y = S * .86; x.lineTo(0, y); for (let k = 0; k <= S; k += S / 12) { y = S * (.8 + r() * .1); x.lineTo(k, y); } x.lineTo(S, S); x.fill();
      const m = fitText(x, name, S, SANS, 600, S * .78, S * .28, .14);
      drawText(x, name, S / 2, S * .55, m, (ch, px, py) => { x.shadowColor = 'rgba(80,255,200,.55)'; x.shadowBlur = S * .05; x.fillStyle = '#f3fffb'; x.fillText(ch, px, py); x.shadowBlur = 0; });
    },
    // 极简几何：米色纸面 + 包豪斯色块，深色字
    bauhaus(x, S, name, r) {
      const pal = [['#f1ebe0', '#d9483b', '#2b4c7e', '#e7b33c', '#1e1e1e'], ['#efeee9', '#e06c4f', '#3b7f6b', '#f0c05a', '#222'], ['#ece6dc', '#c44536', '#197278', '#e0b04a', '#1d2424'], ['#f4f1ea', '#7d8cc4', '#e0a458', '#c1666b', '#1f2041']][Math.floor(r() * 4)];
      x.fillStyle = pal[0]; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 1800; i++) { x.fillStyle = `rgba(0,0,0,${r() * .04})`; x.fillRect(r() * S, r() * S, 1, 1); }
      const shapes = [
        () => { x.fillStyle = pal[1]; x.beginPath(); x.arc(S * (.15 + r() * .2), S * (.15 + r() * .2), S * (.2 + r() * .1), 0, 7); x.fill(); },
        () => { x.fillStyle = pal[2]; x.beginPath(); const cx = S * (.6 + r() * .25), cy = S; x.arc(cx, cy, S * (.28 + r() * .1), Math.PI, 0); x.fill(); },
        () => { x.fillStyle = pal[3]; x.save(); x.translate(S * (.7 + r() * .15), S * (.15 + r() * .15)); x.rotate(r() * .8 - .4); x.fillRect(-S * .18, -S * .04, S * .36, S * .08); x.restore(); },
        () => { x.strokeStyle = pal[4]; x.lineWidth = S * .008; x.beginPath(); x.arc(S * (.2 + r() * .15), S * (.75 + r() * .12), S * (.1 + r() * .05), 0, 7); x.stroke(); },
      ];
      shapes.sort(() => r() - .5).slice(0, 3).forEach(f => f());
      const m = fitText(x, name, S, SANS, 800, S * .8, S * .3, .06);
      drawText(x, name, S / 2, S * .5, m, (ch, px, py) => { x.fillStyle = pal[4]; x.fillText(ch, px, py); });
    },
    // 流光：柔和的多色光斑渐变（像手机壁纸），白字
    flow(x, S, name, r) {
      const sets = [['#ff7eb3', '#ff758c', '#7a5cff', '#4fc3f7'], ['#f6d365', '#fda085', '#f093fb', '#5ee7df'], ['#43cea2', '#185a9d', '#a18cd1', '#fbc2eb'], ['#ff9a8b', '#ff6a88', '#ff99ac', '#8ec5fc'], ['#0f2027', '#2c5364', '#00c6ff', '#f7797d']];
      const c = sets[Math.floor(r() * sets.length)];
      x.fillStyle = c[1]; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 7; i++) { const col = c[i % 4]; const g = x.createRadialGradient(0, 0, 0, 0, 0, S * (.45 + r() * .3)); const rgb = parseInt(col.slice(1), 16); const rr = rgb >> 16, gg = (rgb >> 8) & 255, bb = rgb & 255; g.addColorStop(0, `rgba(${rr},${gg},${bb},.9)`); g.addColorStop(1, `rgba(${rr},${gg},${bb},0)`); x.save(); x.translate(r() * S, r() * S); x.scale(1, .6 + r() * .6); x.fillStyle = g; x.fillRect(-S, -S, S * 2, S * 2); x.restore(); }
      for (let i = 0; i < 2500; i++) { x.fillStyle = `rgba(255,255,255,${r() * .05})`; x.fillRect(r() * S, r() * S, 1, 1); }
      const m = fitText(x, name, S, SANS, 700, S * .8, S * .3, .1);
      drawText(x, name, S / 2, S * .5, m, (ch, px, py) => { x.shadowColor = 'rgba(0,0,0,.25)'; x.shadowBlur = S * .03; x.shadowOffsetY = S * .008; x.fillStyle = '#fff'; x.fillText(ch, px, py); x.shadowBlur = 0; x.shadowOffsetY = 0; });
    },
    // 水墨：宣纸 + 远近山峦 + 朱红印章，楷体字
    ink(x, S, name, r) {
      x.fillStyle = '#f3efe4'; x.fillRect(0, 0, S, S);
      for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(120,100,60,${r() * .05})`; x.fillRect(r() * S, r() * S, 1 + r() * 2, 1); }
      glowDot(x, S * (.7 + r() * .15), S * (.2 + r() * .08), S * .12, 'rgba(210,80,60,A)', .25);
      const layers = [[.62, 'rgba(60,60,60,.16)'], [.7, 'rgba(40,40,40,.28)'], [.8, 'rgba(25,25,25,.5)']];
      for (const [base, col] of layers) {
        x.fillStyle = col; x.beginPath(); x.moveTo(0, S); let px = 0, py = S * base;
        x.lineTo(0, py);
        while (px < S) { const w = S * (.1 + r() * .2), h = S * (.06 + r() * .14); x.quadraticCurveTo(px + w * .5, py - h, px + w, S * (base + r() * .06 - .03)); px += w; }
        x.lineTo(S, S); x.fill();
        for (let k = 0; k < 40; k++) { x.fillStyle = col.replace(/[\d.]+\)$/, '.06)'); x.fillRect(r() * S, S * (base - .05) + r() * S * .1, 2 + r() * 8, 1); }
      }
      const vertical = /[\u3400-\u9fff]/.test(name) && [...name].length <= 4;
      if (vertical) {
        const chars = [...name]; const size = Math.min(S * .26, S * .72 / chars.length);
        x.font = `600 ${size}px ${KAI}`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#161412';
        const top = S * .14 + (S * .72 - size * chars.length) / 2;
        chars.forEach((ch, i) => x.fillText(ch, S * .42, top + size * (i + .5)));
        const ss = S * .12; x.fillStyle = '#b8322a'; x.fillRect(S * .6, top + size * chars.length - ss, ss, ss);
        x.font = `600 ${ss * .7}px ${KAI}`; x.fillStyle = '#f3efe4'; x.fillText(chars[0], S * .6 + ss / 2, top + size * chars.length - ss / 2);
      } else {
        const m = fitText(x, name, S, KAI, 600, S * .8, S * .26, .05);
        drawText(x, name, S / 2, S * .4, m, (ch, px, py) => { x.fillStyle = '#161412'; x.fillText(ch, px, py); });
      }
    },
    // 霓虹：暗色砖墙 + 霓虹圆环，发光字
    neon(x, S, name, r) {
      const pairs = [['#ff3fa4', '#35e6ff'], ['#ffb000', '#ff3f6c'], ['#7cff5b', '#00d9ff'], ['#b36bff', '#ff5ec4']];
      const [c1, c2] = pairs[Math.floor(r() * pairs.length)];
      x.fillStyle = '#0b0a12'; x.fillRect(0, 0, S, S);
      x.strokeStyle = 'rgba(255,255,255,.035)'; x.lineWidth = 1;
      for (let yy = 0, row = 0; yy < S; yy += S / 14, row++) { x.beginPath(); x.moveTo(0, yy); x.lineTo(S, yy); x.stroke(); for (let xx = (row % 2) * S / 14; xx < S; xx += S / 7) { x.beginPath(); x.moveTo(xx, yy); x.lineTo(xx, yy + S / 14); x.stroke(); } }
      const glow = (col, blur, draw) => { x.save(); x.shadowColor = col; x.shadowBlur = blur; draw(); x.restore(); };
      glow(c2, S * .06, () => { x.strokeStyle = c2; x.lineWidth = S * .014; x.beginPath(); x.arc(S / 2, S / 2, S * .38, 0, 7); x.stroke(); });
      glow(c2, S * .02, () => { x.strokeStyle = '#ffffff'; x.globalAlpha = .6; x.lineWidth = S * .004; x.beginPath(); x.arc(S / 2, S / 2, S * .38, 0, 7); x.stroke(); });
      const m = fitText(x, name, S, SANS, 600, S * .62, S * .26, .08);
      drawText(x, name, S / 2, S * .5, m, (ch, px, py) => { glow(c1, S * .07, () => { x.fillStyle = c1; x.fillText(ch, px, py); }); x.fillStyle = 'rgba(255,255,255,.85)'; x.fillText(ch, px, py); });
    },
  };

  // 画到给定画布上；style 省略时按名字随机，seed 控制背景细节
  function paint(canvas, name, style, seed) {
    const S = canvas.width, x = canvas.getContext('2d');
    name = String(name || '').trim() || '签到';
    const chars = [...name]; if (chars.length > 8) name = chars.slice(0, 8).join('');
    const st = STYLES.includes(style) ? style : STYLES[hash(name) % STYLES.length];
    x.save(); draw[st](x, S, name, rng(seed ?? hash(name + st))); x.restore();
    return st;
  }
  const api = { STYLES, LABELS, paint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NameCard = api;
})(typeof window !== 'undefined' ? window : globalThis);
