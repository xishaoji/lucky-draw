// 自动生成头像：动物 / 风景 / 名字（纯 SVG，无外部图片、无版权问题）
(function () {
  const R = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const BG = ['#ffd6e0', '#ffe8c2', '#d4f0d8', '#cfe6ff', '#e3d9ff', '#fff1b8', '#c9f2ee', '#ffd9c7'];
  const svg = body => `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">${body}</svg>`;
  const eyes = (y, dx, r = 7, col = '#2b2233') => `<circle cx="${100 - dx}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${100 + dx}" cy="${y}" r="${r}" fill="${col}"/><circle cx="${100 - dx + r * .35}" cy="${y - r * .35}" r="${r * .32}" fill="#fff"/><circle cx="${100 + dx + r * .35}" cy="${y - r * .35}" r="${r * .32}" fill="#fff"/>`;
  const blush = (y, dx, c = '#ff8fa3') => `<ellipse cx="${100 - dx}" cy="${y}" rx="11" ry="6" fill="${c}" opacity=".45"/><ellipse cx="${100 + dx}" cy="${y}" rx="11" ry="6" fill="${c}" opacity=".45"/>`;
  const smile = (y, w = 9) => `<path d="M${100 - w} ${y} q${w / 2} ${w * .7} ${w} 0 q${w / 2} ${w * .7} ${w} 0" fill="none" stroke="#2b2233" stroke-width="3" stroke-linecap="round"/>`;

  const ANIMALS = {
    cat(bg) { const c = pick(['#f4a261', '#9a8c98', '#f6f1e9', '#4a4e69', '#e9c46a']);
      return `<rect width="200" height="200" fill="${bg}"/><path d="M48 88 L58 34 L92 66 Z M152 88 L142 34 L108 66 Z" fill="${c}"/><path d="M58 76 L62 48 L82 66 Z M142 76 L138 48 L118 66 Z" fill="#ffb4c2"/>
      <ellipse cx="100" cy="112" rx="62" ry="56" fill="${c}"/>${eyes(104, 24)}${blush(124, 38)}<path d="M94 118 h12 l-6 7 z" fill="#ff7b93"/>${smile(127, 7)}
      <path d="M40 116 h26 M40 128 l26 -5 M160 116 h-26 M160 128 l-26 -5" stroke="#2b2233" stroke-width="2" stroke-linecap="round" opacity=".55"/>`; },
    fox(bg) { return `<rect width="200" height="200" fill="${bg}"/><path d="M44 96 L52 30 L94 70 Z M156 96 L148 30 L106 70 Z" fill="#f08a4b"/><path d="M56 80 L59 46 L82 68 Z M144 80 L141 46 L118 68 Z" fill="#3b2a2a"/>
      <path d="M38 96 Q100 30 162 96 Q150 150 100 172 Q50 150 38 96 Z" fill="#f08a4b"/><path d="M52 112 Q78 118 100 172 Q122 118 148 112 Q130 150 100 172 Q70 150 52 112 Z" fill="#fff6ec"/>
      ${eyes(108, 26, 6.5)}<ellipse cx="100" cy="160" rx="8" ry="6" fill="#2b2233"/>`; },
    bear(bg) { const c = pick(['#a47148', '#8d6346', '#c99b6d']);
      return `<rect width="200" height="200" fill="${bg}"/><circle cx="54" cy="64" r="22" fill="${c}"/><circle cx="146" cy="64" r="22" fill="${c}"/><circle cx="54" cy="64" r="11" fill="#e8c4a0"/><circle cx="146" cy="64" r="11" fill="#e8c4a0"/>
      <circle cx="100" cy="112" r="64" fill="${c}"/>${eyes(100, 26)}<ellipse cx="100" cy="132" rx="26" ry="20" fill="#f1dcc3"/><ellipse cx="100" cy="124" rx="9" ry="6.5" fill="#2b2233"/>${smile(136, 6)}${blush(120, 44)}`; },
    panda(bg) { return `<rect width="200" height="200" fill="${bg}"/><circle cx="52" cy="62" r="22" fill="#2b2233"/><circle cx="148" cy="62" r="22" fill="#2b2233"/><circle cx="100" cy="112" r="64" fill="#fff"/>
      <ellipse cx="72" cy="104" rx="16" ry="20" transform="rotate(-25 72 104)" fill="#2b2233"/><ellipse cx="128" cy="104" rx="16" ry="20" transform="rotate(25 128 104)" fill="#2b2233"/>
      <circle cx="74" cy="102" r="6" fill="#fff"/><circle cx="126" cy="102" r="6" fill="#fff"/><circle cx="75" cy="102" r="3" fill="#2b2233"/><circle cx="125" cy="102" r="3" fill="#2b2233"/>
      <ellipse cx="100" cy="126" rx="8" ry="5.5" fill="#2b2233"/>${smile(134, 6)}${blush(128, 46)}`; },
    rabbit(bg) { const c = pick(['#ffffff', '#f3e9dc', '#d9d4e7']);
      return `<rect width="200" height="200" fill="${bg}"/><ellipse cx="74" cy="46" rx="15" ry="40" fill="${c}"/><ellipse cx="126" cy="46" rx="15" ry="40" fill="${c}"/><ellipse cx="74" cy="48" rx="7" ry="30" fill="#ffb4c2"/><ellipse cx="126" cy="48" rx="7" ry="30" fill="#ffb4c2"/>
      <ellipse cx="100" cy="122" rx="60" ry="54" fill="${c}"/>${eyes(114, 24, 6.5)}${blush(132, 38)}<path d="M95 128 h10 l-5 6 z" fill="#ff7b93"/>${smile(136, 6)}`; },
    penguin(bg) { return `<rect width="200" height="200" fill="${bg}"/><ellipse cx="100" cy="112" rx="68" ry="64" fill="#2f3a56"/><path d="M100 70 Q60 60 52 110 Q56 160 100 168 Q144 160 148 110 Q140 60 100 70 Z" fill="#fff"/>
      ${eyes(108, 22, 6.5)}<path d="M88 124 Q100 116 112 124 Q100 136 88 124 Z" fill="#ffb347"/>${blush(130, 40)}`; },
    frog(bg) { const c = pick(['#7bc96f', '#8fd694', '#5fb37a']);
      return `<rect width="200" height="200" fill="${bg}"/><circle cx="66" cy="70" r="24" fill="${c}"/><circle cx="134" cy="70" r="24" fill="${c}"/><circle cx="66" cy="70" r="14" fill="#fff"/><circle cx="134" cy="70" r="14" fill="#fff"/><circle cx="68" cy="72" r="7" fill="#2b2233"/><circle cx="136" cy="72" r="7" fill="#2b2233"/>
      <ellipse cx="100" cy="122" rx="70" ry="50" fill="${c}"/><path d="M64 130 Q100 160 136 130" fill="none" stroke="#2b2233" stroke-width="3.5" stroke-linecap="round"/>${blush(130, 50)}`; },
    owl(bg) { const c = pick(['#9c6b4e', '#7d5a50', '#b08968']);
      return `<rect width="200" height="200" fill="${bg}"/><path d="M42 70 L60 40 L80 64 Z M158 70 L140 40 L120 64 Z" fill="${c}"/><ellipse cx="100" cy="112" rx="64" ry="64" fill="${c}"/><ellipse cx="100" cy="140" rx="40" ry="34" fill="#e9d5b7"/>
      <circle cx="74" cy="100" r="22" fill="#fff8e7"/><circle cx="126" cy="100" r="22" fill="#fff8e7"/><circle cx="74" cy="100" r="10" fill="#2b2233"/><circle cx="126" cy="100" r="10" fill="#2b2233"/><circle cx="78" cy="96" r="3.5" fill="#fff"/><circle cx="130" cy="96" r="3.5" fill="#fff"/>
      <path d="M92 116 L108 116 L100 130 Z" fill="#f4a261"/>`; },
  };

  const SCENES = {
    mountains() { const s = pick([['#ffd7a8', '#ff9a8b'], ['#a1c4fd', '#c2e9fb'], ['#fbc2eb', '#a6c1ee']]);
      return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${s[1]}"/><stop offset="1" stop-color="${s[0]}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <circle cx="${R(60, 140)}" cy="${R(60, 80)}" r="22" fill="#fff6d5" opacity=".95"/><path d="M0 150 L50 92 L86 128 L126 74 L200 146 V200 H0 Z" fill="#6c7fa8"/><path d="M118 82 L126 74 L136 84 L128 88 Z" fill="#fff"/>
      <path d="M0 170 L40 136 L80 160 L130 124 L200 168 V200 H0 Z" fill="#3e4c6d"/>`; },
    sea() { return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1e2a5a"/><stop offset=".6" stop-color="#5b5fa8"/><stop offset="1" stop-color="#f6a6b2"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <circle cx="${R(50, 150)}" cy="56" r="18" fill="#fff8e1"/>${Array.from({ length: 14 }, () => `<circle cx="${R(0, 200)}" cy="${R(0, 90)}" r="${R(.6, 1.6)}" fill="#fff" opacity=".8"/>`).join('')}
      <path d="M0 128 Q25 120 50 128 T100 128 T150 128 T200 128 V200 H0 Z" fill="#3d4d8f"/><path d="M0 150 Q25 142 50 150 T100 150 T150 150 T200 150 V200 H0 Z" fill="#2c3a75"/><path d="M0 174 Q25 166 50 174 T100 174 T150 174 T200 174 V200 H0 Z" fill="#1f2b5e"/>`; },
    dunes() { return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffcf8b"/><stop offset="1" stop-color="#ff8a65"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <circle cx="${R(60, 140)}" cy="88" r="28" fill="#fff1c1"/><path d="M0 140 Q60 100 120 136 T200 128 V200 H0 Z" fill="#e8905a"/><path d="M0 168 Q70 132 140 166 T200 160 V200 H0 Z" fill="#c96b3f"/>`; },
    forest() { const tree = (x, y, s, c) => `<path d="M${x} ${y - 46 * s} L${x + 18 * s} ${y} H${x - 18 * s} Z" fill="${c}"/>`;
      return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#bfe9ff"/><stop offset="1" stop-color="#e8f8e8"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <circle cx="150" cy="54" r="16" fill="#fff3b0"/><path d="M0 140 Q100 100 200 140 V200 H0 Z" fill="#9ed39a"/>${[20, 52, 84, 116, 148, 180].map(x => tree(x + R(-6, 6), 150 + R(-6, 6), R(.8, 1.15), '#4f9a6a')).join('')}
      <path d="M0 168 Q100 146 200 168 V200 H0 Z" fill="#5fae6f"/>${[36, 100, 164].map(x => tree(x, 186, 1.2, '#2f7550')).join('')}`; },
    aurora() { return `<defs><linearGradient id="a" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5ef2c9" stop-opacity="0"/><stop offset=".5" stop-color="#5ef2c9" stop-opacity=".8"/><stop offset="1" stop-color="#b38cff" stop-opacity="0"/></linearGradient></defs>
      <rect width="200" height="200" fill="#0f1733"/>${Array.from({ length: 22 }, () => `<circle cx="${R(0, 200)}" cy="${R(0, 120)}" r="${R(.6, 1.5)}" fill="#fff" opacity=".85"/>`).join('')}
      <path d="M-10 90 Q50 40 100 80 T210 60 L210 90 Q150 110 100 100 T-10 120 Z" fill="url(#a)"/><path d="M0 160 L40 120 L70 148 L110 106 L150 144 L200 116 V200 H0 Z" fill="#0a0f22"/>`; },
    lake() { return `<defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb199"/><stop offset=".55" stop-color="#ffd3a5"/><stop offset=".56" stop-color="#7fa7d6"/><stop offset="1" stop-color="#4a6fa5"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <path d="M70 111 A30 30 0 0 1 130 111 Z" fill="#fff0c9"/>${[118, 128, 138, 150].map((y, i) => `<rect x="${78 + i * 4}" y="${y}" width="${44 - i * 8}" height="3" rx="1.5" fill="#fff0c9" opacity="${.8 - i * .15}"/>`).join('')}
      <path d="M0 111 L30 92 L56 111 Z M140 111 L172 86 L200 111 Z" fill="#7b6f9a"/>`; },
  };

  function nameAvatar(name) {
    const ch = [...(name || '').trim()].slice(-2).join('') || '?';
    const g = pick([['#ff9a9e', '#fad0c4'], ['#a18cd1', '#fbc2eb'], ['#84fab0', '#8fd3f4'], ['#f6d365', '#fda085'], ['#89f7fe', '#66a6ff'], ['#c2e59c', '#64b3f4']]);
    return svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g[0]}"/><stop offset="1" stop-color="${g[1]}"/></linearGradient></defs><rect width="200" height="200" fill="url(#g)"/>
      <text x="100" y="${ch.length > 1 ? 124 : 130}" font-size="${ch.length > 1 ? 70 : 92}" text-anchor="middle" fill="#fff" font-weight="600" font-family="PingFang SC,Microsoft YaHei,Noto Sans CJK SC,sans-serif">${ch.replace(/[<&>]/g, '')}</text>`);
  }
  function make(kind, name) {
    if (kind === 'name') return nameAvatar(name);
    if (kind === 'scene') return svg(pick(Object.values(SCENES))());
    return svg(pick(Object.values(ANIMALS))(pick(BG)));
  }
  // SVG → JPEG dataURL（上传前转成位图，服务器只收位图）
  function toJpeg(svgText, size = 360) {
    return new Promise((ok, no) => {
      const img = new Image();
      img.onload = () => { const c = document.createElement('canvas'); c.width = c.height = size; c.getContext('2d').drawImage(img, 0, 0, size, size); ok(c.toDataURL('image/jpeg', .9)); };
      img.onerror = no;
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgText);
    });
  }
  window.AutoAvatar = { make, toJpeg };
})();
