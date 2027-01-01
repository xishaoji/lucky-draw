// 名字头像：背景用内置图片（seed/namebg），名字用纯白圆润字体写在下方三分之一处，不加特效
// 浏览器和 Node（@napi-rs/canvas，仅用于出预览图）通用
(function (root) {
  // 偏圆润的字体：苹果 ui-rounded / 圆体，Windows 幼圆，其余退回系统黑体
  const SANS = 'ui-rounded,"SF Pro Rounded","Yuanti SC","YouYuan","幼圆","Varela Round","HarmonyOS Sans SC","PingFang SC","MiSans","Microsoft YaHei","Noto Sans SC",sans-serif';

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
    let size = S * .15, gap = 0, width = 0;
    const measure = () => { x.font = `500 ${size}px ${SANS}`; gap = cjk && chars.length <= 4 ? size * .12 : size * .02; width = chars.reduce((w, ch) => w + x.measureText(ch).width, 0) + gap * (chars.length - 1); };
    measure(); while (size > 12 && width > S * .72) { size -= 2; measure(); }
    x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'middle';
    let px = (S - width) / 2;  // 名字写在下方三分之一（纵向 76% 处）
    for (const ch of chars) { x.fillText(ch, px, S * .76); px += x.measureText(ch).width + gap; }
    x.restore();
  }
  const api = { paint };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.NameCard = api;
})(typeof window !== 'undefined' ? window : globalThis);
