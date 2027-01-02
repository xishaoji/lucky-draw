// 大屏音乐：内置合成音乐（WebAudio 现场生成，无版权）+ 可选自定义 MP3
// 场景：idle 待机（可关）· draw 抽奖中循环 · roll 停球鼓点 · win 揭晓号角
(function () {
  let ctx = null, master = null, cur = null, timer = null, on = true, idleOn = false, files = {}, vol = .8;
  const el = {}; // 自定义音频 <audio>
  function ensure() {
    if (ctx) return ctx;
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return null;
    ctx = new AC(); master = ctx.createGain(); master.gain.value = vol;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    return ctx;
  }
  const unlocked = () => ctx && ctx.state === 'running';
  function unlock() { if (!ensure()) return; ctx.resume().then(() => { window.dispatchEvent(new Event('music-unlocked')); if (want) play(want, true); }); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(e => addEventListener(e, unlock, { passive: true }));

  // ---------- 小乐器 ----------
  let noiseBuf = null;
  function noise() { if (noiseBuf) return noiseBuf; const b = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return noiseBuf = b; }
  function env(g, t, a, peak, d, sus = 0.0001) { g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(sus, t + a + d); }
  function kick(t, out) { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + .18); env(g, t, .004, .9, .28); o.connect(g); g.connect(out); o.start(t); o.stop(t + .35); }
  function hat(t, out, v = .18, len = .05) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); f.type = 'highpass'; f.frequency.value = 7000; env(g, t, .002, v, len); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + len + .05); }
  function snare(t, out, v = .35) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = .7; env(g, t, .002, v, .16); s.connect(f); f.connect(g); g.connect(out); s.start(t, Math.random()); s.stop(t + .25); }
  function tone(t, out, freq, { type = 'triangle', a = .005, d = .25, v = .2, cutoff = 4000, detune = 0 } = {}) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.value = freq; o.detune.value = detune;
    f.type = 'lowpass'; f.frequency.value = cutoff; env(g, t, a, v, d); o.connect(f); f.connect(g); g.connect(out); o.start(t); o.stop(t + a + d + .05);
  }
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  // ---------- 内置曲目 ----------
  // 抽奖中：128 BPM，Am–F–C–G，16 分音符琶音，滤波随时间慢慢打开，越转越紧张
  const PROG = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
  function drawLoop() {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master); out.gain.linearRampToValueAtTime(.9, ctx.currentTime + .6);
    const spb = 60 / 128 / 4; let step = 0, next = ctx.currentTime + .08; const t0 = next;
    const tick = () => {
      while (next < ctx.currentTime + .25) {
        const bar = Math.floor(step / 16) % 4, s = step % 16, ch = PROG[bar], open = Math.min(1, (next - t0) / 16);
        if (s % 4 === 0) kick(next, out);
        if (s % 4 === 2) hat(next, out, .16);
        if (s % 2 === 1) hat(next, out, .06, .03);
        if (s === 4 || s === 12) snare(next, out, .22);
        if (s % 2 === 0) tone(next, out, hz(ch[0] - 24), { type: 'sawtooth', d: .18, v: .16, cutoff: 500 + open * 500 });
        const arp = [0, 1, 2, 1, 0, 2, 1, 2][s % 8];
        tone(next, out, hz(ch[arp] + 12 + (s >= 8 ? 12 : 0)), { type: 'triangle', d: .14, v: .09, cutoff: 1400 + open * 4500 });
        next += spb; step++;
      }
    };
    tick(); const id = setInterval(tick, 50);
    return { stop(fade = .5) { clearInterval(id); const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => out.disconnect(), fade * 1000 + 200); } };
  }
  // 停球：越来越密的军鼓 + 上扬噪声，约 5 秒
  function roll() {
    const out = ctx.createGain(); out.gain.value = .9; out.connect(master); const t0 = ctx.currentTime + .02, len = 5;
    for (let t = 0; t < len;) { const k = t / len; snare(t0 + t, out, .12 + .25 * k); t += .16 - .12 * k; }
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); s.loop = true;
    f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(400, t0); f.frequency.exponentialRampToValueAtTime(6000, t0 + len);
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(.18, t0 + len); s.connect(f); f.connect(g); g.connect(out); s.start(t0); s.stop(t0 + len + .1);
    return { stop(fade = .2) { const t = ctx.currentTime; out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => out.disconnect(), 600); } };
  }
  // 揭晓：镲 + C 大调号角和弦 + 钟声琶音
  function win() {
    const out = ctx.createGain(); out.gain.value = 1; out.connect(master); const t = ctx.currentTime + .02;
    const c = ctx.createBufferSource(), cf = ctx.createBiquadFilter(), cg = ctx.createGain(); c.buffer = noise(); cf.type = 'highpass'; cf.frequency.value = 3000; env(cg, t, .005, .35, 2.2); c.connect(cf); cf.connect(cg); cg.connect(out); c.start(t); c.stop(t + 2.4);
    kick(t, out);
    [[60, 64, 67], [65, 69, 72], [67, 71, 74], [72, 76, 79]].forEach((chd, i) => chd.forEach(m => { const dt = [0, .28, .56, .84][i];
      tone(t + dt, out, hz(m), { type: 'sawtooth', a: .02, d: i === 3 ? 2.6 : .3, v: .07, cutoff: 2600, detune: -6 });
      tone(t + dt, out, hz(m), { type: 'sawtooth', a: .02, d: i === 3 ? 2.6 : .3, v: .07, cutoff: 2600, detune: 6 }); }));
    [84, 88, 91, 96, 91, 96, 100].forEach((m, i) => tone(t + .9 + i * .09, out, hz(m), { type: 'sine', d: 1.4, v: .1 }));
    return { stop(fade = 1) { const n = ctx.currentTime; out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0, n + fade); setTimeout(() => out.disconnect(), fade * 1000 + 300); } };
  }
  // 待机：很轻的氛围铺底
  function idleLoop() {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master); out.gain.linearRampToValueAtTime(.5, ctx.currentTime + 3);
    const chords = [[57, 64, 67, 72], [53, 60, 64, 69], [48, 55, 64, 67], [55, 62, 66, 71]]; let i = 0, next = ctx.currentTime + .1;
    const tick = () => { while (next < ctx.currentTime + 1) { chords[i % 4].forEach(m => { tone(next, out, hz(m), { type: 'sine', a: 1.6, d: 4.4, v: .05, cutoff: 1800 }); tone(next, out, hz(m), { type: 'triangle', a: 1.8, d: 4.2, v: .025, cutoff: 1200, detune: 8 }); }); next += 4; i++; } };
    tick(); const id = setInterval(tick, 400);
    return { stop(fade = 1.5) { clearInterval(id); const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => out.disconnect(), fade * 1000 + 300); } };
  }
  // 抽奖页待机：比签到墙亮一点，柔和铺底 + 轻拨琶音，等待开奖的期待感
  function stageLoop() {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master); out.gain.linearRampToValueAtTime(.5, ctx.currentTime + 2.5);
    const chords = [[60, 64, 67, 71], [57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 67]], bar = 2.8; let i = 0, next = ctx.currentTime + .1;
    const tick = () => { while (next < ctx.currentTime + 1.2) { const c = chords[i % 4];
      c.forEach(m => tone(next, out, hz(m), { type: 'sine', a: 1.2, d: 3.2, v: .04, cutoff: 2000 }));
      [0, 1, 2, 3, 2, 1, 2, 3].forEach((k, j) => tone(next + j * bar / 8, out, hz(c[k] + 12), { type: 'triangle', a: .01, d: .9, v: .022, cutoff: 3200 }));
      next += bar; i++; } };
    tick(); const id = setInterval(tick, 400);
    return { stop(fade = 1.5) { clearInterval(id); const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => out.disconnect(), fade * 1000 + 300); } };
  }
  // 颁奖：104 BPM 轻快大调，D–A–Bm–G，拨弦琶音 + 钟琴旋律 + 轻拍手和沙锤，暖垫底
  function awardLoop() {
    const out = ctx.createGain(); out.gain.value = 0; out.connect(master); out.gain.linearRampToValueAtTime(.7, ctx.currentTime + 1.5);
    const chords = [[50, 62, 66, 69], [45, 61, 64, 69], [47, 62, 66, 71], [43, 59, 62, 67]], mel = [78, 76, 74, 76, 78, 81, 78, 76, 73, 74, 76, 73, 71, 74, 78, 74];
    const spb = 60 / 104 / 2; let step = 0, next = ctx.currentTime + .08;
    const clap = t => { for (const d of [0, .012, .024]) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noise(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2; env(g, t + d, .001, .12, .09); s.connect(f); f.connect(g); g.connect(out); s.start(t + d, Math.random()); s.stop(t + d + .15); } };
    const tick = () => { while (next < ctx.currentTime + .3) {
      const bar = Math.floor(step / 8) % 4, s = step % 8, c = chords[bar];
      if (s === 0) { tone(next, out, hz(c[0] - 12), { type: 'triangle', a: .01, d: spb * 7, v: .18, cutoff: 600 }); c.slice(1).forEach(m => tone(next, out, hz(m), { type: 'sine', a: .3, d: spb * 7.5, v: .028, cutoff: 1800 })); }
      if (s === 4) tone(next, out, hz(c[0]), { type: 'triangle', a: .01, d: spb * 3, v: .1, cutoff: 700 });
      tone(next, out, hz(c[1 + [0, 1, 2, 1, 0, 2, 1, 2][s]]), { type: 'triangle', a: .004, d: .22, v: .06, cutoff: 3200 });
      if (s % 2 === 0) tone(next, out, hz(mel[(bar * 4 + s / 2) % 16]), { type: 'sine', a: .003, d: .7, v: .05 });
      if (s === 2 || s === 6) clap(next);
      hat(next, out, s % 2 ? .05 : .09, .04);
      next += spb; step++; } };
    tick(); const id = setInterval(tick, 50);
    return { stop(fade = 1) { clearInterval(id); const t = ctx.currentTime; out.gain.cancelScheduledValues(t); out.gain.setValueAtTime(out.gain.value, t); out.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => out.disconnect(), fade * 1000 + 300); } };
  }
  const BUILTIN = { draw: drawLoop, roll, win, idle: idleLoop, stage: stageLoop, award: awardLoop };
  // 颁奖音乐跟待机一样按画面切换，但不受「待机时也放轻音乐」开关影响
  const isIdle = n => n === 'idle' || n === 'stage' || n === 'award', gated = n => n === 'idle' || n === 'stage';
  let idleSlot = 'idle'; // 签到墙待机 idle / 抽奖页待机 stage / 颁奖 award，由大屏按当前画面设置

  // ---------- 自定义 MP3 ----------
  function fileTrack(name) {
    const a = el[name] || (el[name] = new Audio()); if (a.src !== new URL(files[name], location.href).href) a.src = files[name];
    a.loop = name === 'draw' || isIdle(name); a.currentTime = 0; a.volume = 0; a.play().catch(() => {});
    const target = vol, t0 = performance.now(); const fi = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / 600); a.volume = target * k; if (k >= 1) clearInterval(fi); }, 30);
    return { stop(fade = .6) { clearInterval(fi); const v0 = a.volume, s = performance.now(); const fo = setInterval(() => { const k = Math.min(1, (performance.now() - s) / (fade * 1000)); a.volume = v0 * (1 - k); if (k >= 1) { clearInterval(fo); a.pause(); } }, 30); } };
  }

  let want = null;
  function play(name, force) {
    if (name === 'idle') name = idleSlot;
    want = name;
    if (!on || (gated(name) && !idleOn)) { stopAll(); return; }
    if (!ensure() || !unlocked()) return; // 等第一次点击/按键后自动补播
    if (cur && cur.name === name && !force) return;
    if (cur) cur.h.stop(name === 'win' ? .15 : .6);
    const h = files[name] ? fileTrack(name) : BUILTIN[name] && BUILTIN[name]();
    cur = h ? { name, h } : null;
    if (name === 'win') { clearTimeout(timer); timer = setTimeout(() => { if (cur && cur.name === 'win') { cur = null; if (want === 'win') play('idle'); } }, 4500); }
    if (name === 'roll') { clearTimeout(timer); timer = setTimeout(() => { if (cur && cur.name === 'roll') { cur.h.stop(); cur = null; } }, 7500); }
  }
  function stopAll() { if (cur) { cur.h.stop(); cur = null; } }
  let lastKey = '';
  function config(m = {}) {
    on = m.on !== false; idleOn = !!m.idle; files = m.files || {}; vol = m.volume != null ? m.volume : .8;
    if (master) master.gain.value = vol;
    Object.values(el).forEach(a => { if (!a.paused) a.volume = vol; });
    const key = JSON.stringify([on, idleOn, files]); if (key === lastKey) return; lastKey = key;
    if (!on) stopAll(); else if (want) play(want, true);
  }
  function setIdle(n) { n = n === 'stage' || n === 'award' ? n : 'idle'; if (n === idleSlot) return; idleSlot = n; if (want && isIdle(want)) play('idle'); }
  window.Music = { play, stopAll, config, unlock, unlocked, setIdle, get on() { return on; } };
})();
