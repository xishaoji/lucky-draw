// 名字头像：背景用内置图片（seed/namebg），名字用纯白字居中写上去，不加特效
// 浏览器和 Node（@napi-rs/canvas，仅用于出预览图）通用
(function (root) {
  const SANS = '"PingFang SC","HarmonyOS Sans SC","MiSans","Microsoft YaHei","Noto Sans SC","Helvetica Neue",Arial,sans-serif';

  // bg：已加载的图片；会按正方形居中裁切铺满画布
  function paint(canvas, name, bg) {
    const S = canvas.width, x = canvas.getContext('2d');
    let text = String(name || '').trim() || '你的名字';
    if ([...text].length > 8) text = [...text].slice(0, 8).join('');
    x.save();
    x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
    if (bg && bg.width) { const m = Math.min(bg.width, bg.height); x.drawImage(bg, (bg.width - m) / 2, (bg.height - m) / 2, m, m, 0, 0, S, S); }
    // 名字：按宽度自动缩放，短的中文名加一点字距
    const chars = [...text], cjk = /[\u3400-\u9fff]/.test(text);
    let size = S * .3, gap = 0, width = 0;
    const measure = () => { x.font = `600 ${size}px ${SANS}`; gap = cjk && chars.length <= 4 ? size * .1 : 0; width = chars.reduce((w, ch) => w + x.measureText(ch).width, 0) + gap * (chars.length - 1); };
    measure(); while (size > 12 && width > S * .8) { size -= 2; measure(); }
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle';
    let px = (S - width) / 2;
    for (const ch of chars) { x.fillText(ch, px, S / 2); px += x.measureText(ch).width + gap; }
    x.restore();
  }
  const api = { paint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NameCard = api;
})(typeof window !== 'undefined' ? window : globalThis);
