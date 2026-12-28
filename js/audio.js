// 所有声音都用 Web Audio 现场合成，没有音频文件。
let ctx, master, fx, verb, music, noiseBuf, ir, spinNode, on = true, musicOn = true, timer = 0, stuck = false, probing = false, woke = 0;
const mtof = m => 440 * 2 ** ((m - 69) / 12), R = (a, b) => a + Math.random() * (b - a);

/* 切到别的应用再回来，iOS 会把声音打断（状态变成 interrupted，或者显示在播其实已经停了）。
   所以每次回到页面、每次点按都检查一遍：能恢复就恢复，恢复不了就在下一次点按时整个重建。 */
export function unlock() {
  if (!ctx || ctx.state === 'closed' || (stuck && !document.hidden)) { const old = ctx; ctx = null; spinNode = null; stuck = false; try { old?.close()?.catch?.(() => {}); } catch { /* 已经关了 */ } build(); }
  revive();
}
function revive() {
  if (!ctx || document.hidden) return; const c = ctx;
  if (c.state !== 'running') { woke = performance.now(); c.resume()?.catch?.(() => {}); }
  if (probing) return; probing = true; const t0 = c.currentTime;
  setTimeout(() => { probing = false; if (c === ctx && !document.hidden) stuck = c.state !== 'running' || c.currentTime <= t0; }, 400);
}
export function suspend(hidden) {
  if (!ctx) return; const c = ctx;
  if (hidden) { c.suspend()?.catch?.(() => {}); return; }
  stuck = false; // 先停再开，能唤醒“显示在播却没声音”的情况
  Promise.resolve(c.state === 'running' ? c.suspend() : 0).catch(() => {}).then(() => { if (c === ctx) revive(); });
}
export const audioInfo = () => ({ state: ctx?.state, stuck, t: ctx?.currentTime, ctx });
const mute = () => !ctx || (ctx.state !== 'running' && performance.now() - woke > 600); // 停着的时候别攒声音，免得恢复时一起炸出来
function build() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); woke = performance.now(); next = lastCoin = 0; { const c = ctx; c.onstatechange = () => { if (c === ctx && c.state !== 'running' && c.state !== 'closed' && !document.hidden) revive(); }; }
  master = ctx.createGain(); master.gain.value = on ? .85 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16;
  const lim = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.6) * .97; } lim.curve = cv; lim.oversample = '2x';
  master.connect(comp).connect(lim).connect(ctx.destination); // 软限幅，重击时不破音
  fx = ctx.createGain(); fx.connect(master);
  if (!noiseBuf) {
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  ir = ctx.createBuffer(2, ctx.sampleRate * 1.9, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); let lp = 0; for (let i = 0; i < a.length; i++) { const k = i / a.length; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * k); a[i] = lp * (1 - k) ** 3.2; } }
  }
  verb = ctx.createConvolver(); verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = .5; verb.connect(vg).connect(master);
  music = ctx.createGain(); music.gain.value = musicOn ? .5 : 0; music.connect(master); const ms = ctx.createGain(); ms.gain.value = .35; music.connect(ms).connect(verb);
  timer ||= setInterval(schedule, 60);
}
export function setSound(v) { on = v; if (ctx) { master.gain.setTargetAtTime(v ? .85 : 0, ctx.currentTime, .02); } }
export function setMusic(v) { musicOn = v; if (ctx) music.gain.setTargetAtTime(v ? .5 : 0, ctx.currentTime, .1); }

// 基础发声：t 相对时间，a 起音，d 衰减
function out(g, pan = 0, wet = 0, bus = fx) { let n = g; if (pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); n = p; } n.connect(bus); if (wet) { const w = ctx.createGain(); w.gain.value = wet; n.connect(w).connect(verb); } }
function tone({ f, f2, t = 0, a = .002, d = .2, v = .2, type = 'sine', pan = 0, wet = 0, bus, lp }) {
  if (mute()) return; const T = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type;
  o.frequency.setValueAtTime(f, T); if (f2) o.frequency.exponentialRampToValueAtTime(f2, T + d);
  g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + a); g.gain.exponentialRampToValueAtTime(.0001, T + a + d);
  if (lp) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.setValueAtTime(lp, T); q.frequency.exponentialRampToValueAtTime(Math.max(120, lp * .25), T + a + d); o.connect(q).connect(g); } else o.connect(g);
  out(g, pan, wet, bus); o.start(T); o.stop(T + a + d + .05);
}
function noise({ t = 0, a = .001, d = .1, v = .3, type = 'bandpass', f = 1500, f2, q = 1, pan = 0, wet = 0, bus }) {
  if (mute()) return; const T = ctx.currentTime + t, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf; s.loop = true;
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, T); if (f2) b.frequency.exponentialRampToValueAtTime(f2, T + d);
  g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(v, T + a); g.gain.exponentialRampToValueAtTime(.0001, T + a + d);
  s.connect(b).connect(g); out(g, pan, wet, bus); s.start(T, Math.random()); s.stop(T + a + d + .05);
}
const metal = (f, v, d, o = {}) => [1, 2.32, 4.25, 6.63].forEach((r, i) => tone({ f: f * r, v: v / (i + 1), d: d / (1 + i * .6), ...o }));

// 每套外观停轮时的余音不一样
let skin = 1; export const setVoice = n => skin = n;
function voice(r, k, pan) {
  const f = [392, 494, 587][r], o = { pan, wet: .3 };
  if (skin === 1) metal(f, .075 * k, .4, o);
  if (skin === 2) [2, 3.01, 5.2].forEach((m, i) => tone({ f: f * m * 1.5, d: .9 - i * .2, v: .1 * k / (i + 1), ...o, wet: .7 })); // 水晶杯
  if (skin === 3) [0, 4, 7].forEach((s, i) => tone({ f: f * 2 * 2 ** (s / 12), t: i * .035, d: .45, v: .09 * k, type: 'triangle', ...o, wet: .5 })); // 八音盒
  if (skin === 4) { [1, 1.48, 2.1, 2.9].forEach((m, i) => tone({ f: f * .33 * m, d: 1.5 - i * .25, v: .2 * k / (i + 1), ...o, wet: .7 })); tone({ f: 60, f2: 36, d: .4, v: .5 * k }); } // 大铜锣
  if (skin === 5) for (const m of [1, 1.5, 2.01, 3]) tone({ f: f * m, f2: f * m * 1.03, t: .01, a: .05, d: 1, v: .065 * k, type: 'triangle', ...o, wet: .8 }); // 极光合成音
}
let lastCoin = 0;
export const sfx = {
  click() { noise({ f: 3200, d: .025, v: .25 }); tone({ f: 900, f2: 500, d: .03, v: .12, type: 'square' }); },
  // 棘齿：越往下拉越沉、音越高
  ratchet(k, n = 1) {
    if (n === 2) { tone({ f: 120 + k * 60, f2: 48, d: .13, v: .8, type: 'square', lp: 700, pan: .3 }); noise({ f: 900, f2: 300, d: .06, v: .5, type: 'lowpass', pan: .3 }); tone({ f: R(1800, 3400), f2: R(300, 700), d: .05, v: .05 + k * .08, type: 'sawtooth', pan: .4 }); return; }
    if (n === 3) { const f = 1500 + k * 1900; tone({ f, f2: f * 1.04, a: .01, d: .16, v: .05, pan: .3, wet: .4 }); noise({ f: 4200 + k * 2600, a: .012, d: .05, v: .16, q: 5, pan: .3, wet: .2 }); return; }
    if (n === 4) { const f = 46 + k * 88; for (const m of [1, 1.5]) tone({ f: f * m, f2: f * m * .8, d: .085, v: .34, type: 'sawtooth', lp: 900 + k * 1500 }); noise({ f: 300, d: .05, v: .3, type: 'lowpass' }); return; }
    if (n === 5) { noise({ f: 700 + k * 500, f2: 380, a: .012, d: .09, v: .5, q: 2.5, pan: .3 }); tone({ f: 88 + k * 30, f2: 60, a: .02, d: .2, v: .24, type: 'sawtooth', lp: 500, wet: .3 }); metal(720 + k * 300, .035, .16, { pan: .35 }); return; }
    noise({ f: 2600, d: .012, v: .5, q: 2, pan: .4 }); tone({ f: 210 + k * 190, f2: 95 + k * 60, d: .06, v: .5, type: 'square', lp: 1500, pan: .4 }); tone({ f: 1150 + k * 700, d: .05, v: .12, type: 'triangle', pan: .4 });
  },
  // 拉到底的一击：公共的重击 + 每款摇杆自己的音色
  leverHit(n) {
    tone({ f: 105, f2: 27, d: .5, v: 1.15 }); tone({ f: 230, f2: 58, d: .14, v: .7, type: 'square', lp: 1100, pan: .3 }); noise({ f: 1700, f2: 260, d: .075, v: .95, type: 'lowpass', pan: .3 }); metal(330, .14, .5, { pan: .35, wet: .3 });
    if (n === 1) { metal(1046, .16, 1.1, { wet: .5 }); tone({ f: 2093, t: .06, d: .7, v: .07, wet: .5 }); }
    if (n === 2) { tone({ f: 62, f2: 30, t: .05, d: 1.3, v: .8, type: 'triangle', wet: .5 }); for (let i = 0; i < 5; i++) tone({ f: R(1500, 3200), f2: R(130, 320), t: i * .035 + R(0, .02), d: R(.04, .1), v: .2, type: 'sawtooth', pan: R(-.6, .8), wet: .4 }); [0, .16, .34].forEach((t, i) => noise({ t: t + .05, f: 260 - i * 50, f2: 60, a: .03, d: .55, v: .8 - i * .2, type: 'lowpass', wet: .6 })); }
    if (n === 3) { [2350, 3140, 4410, 5270].forEach((f, i) => tone({ f, f2: f * 1.05, t: .02, a: .02, d: 1.1 - i * .18, v: .085, wet: .7, pan: .2 })); tone({ f: 900, f2: 4200, a: .01, d: .13, v: .12, type: 'triangle', wet: .5 }); [79, 86, 91].forEach((m, i) => tone({ f: mtof(m), t: .1 + i * .05, d: .7, v: .08, wet: .6 })); }
    if (n === 4) { for (const [f, d] of [[1, 0], [1.5, .01], [2.01, 0]]) { tone({ f: 52 * f, f2: 128 * f, t: .03 + d, a: .03, d: .3, v: .34, type: 'sawtooth', lp: 1700 }); tone({ f: 128 * f, f2: 48 * f, t: .33 + d, a: .02, d: .5, v: .28, type: 'sawtooth', lp: 1100, wet: .2 }); } [0, .09, .18].forEach(t => tone({ f: 80, f2: 40, t: .6 + t, d: .08, v: .4 })); }
    if (n === 5) { for (const f of [1, 1.26, 1.51, 2.02]) tone({ f: 150 * f, f2: 58 * f, t: .03, a: .07, d: .85, v: .24, type: 'sawtooth', lp: 1500, wet: .5, pan: R(-.3, .3) }); noise({ t: .04, f: 620, f2: 210, a: .08, d: .7, v: .55, q: 1.4, wet: .5 }); tone({ f: 70, f2: 34, t: .05, d: .9, v: .7, type: 'triangle' }); }
  },
  leverBack() { tone({ f: 300, f2: 85, d: .08, v: .55, pan: .4 }); noise({ f: 2000, d: .02, v: .4, pan: .4 }); metal(560, .06, .3, { pan: .4, wet: .2 }); },
  spring() { for (let i = 0; i < 5; i++) tone({ f: 260 - i * 16, f2: 200 - i * 14, t: i * .05, d: .055, v: .13 * (1 - i / 6), type: 'triangle', pan: .5 }); },
  // 转动：跟着背景和弦走的马林巴琶音 + 很轻的低音，轮子停一个就慢一档
  spinStart() {
    if (!ctx || spinNode) return; const g = ctx.createGain(), o = ctx.createOscillator(), T = ctx.currentTime; o.type = 'sine'; o.frequency.setValueAtTime(58, T); o.frequency.exponentialRampToValueAtTime(87, T + .5);
    g.gain.value = 0; g.gain.setTargetAtTime(.13, T, .1); o.connect(g).connect(fx); o.start(); spinNode = { o, g, k: 0, next: T + .03, level: 1 }; schedule();
  },
  spinLevel(k) { if (spinNode) spinNode.level = k; },
  spinStop() { if (!spinNode) return; const n = spinNode; spinNode = null; n.g.gain.setTargetAtTime(0, ctx.currentTime, .05); n.o.stop(ctx.currentTime + .4); },
  tick() { tone({ f: 1250, f2: 620, d: .035, v: .28, type: "triangle" }); tone({ f: 310, f2: 180, d: .05, v: .3 }); },
  // 停轮：低频冲击 + 机械咬合 + 金属余音，三个轮子逐个升高
  stop(r, hard) {
    const k = hard ? 1.35 : 1, pan = (r - 1) * .35;
    tone({ f: 170 + r * 18, f2: 42, d: .17, v: .95 * k, pan }); noise({ f: 900, d: .05, v: .85 * k, type: 'lowpass', pan }); noise({ f: 3800, d: .018, v: .5 * k, pan });
    tone({ f: 240, f2: 110, t: .012, d: .06, v: .3, type: 'square', lp: 900, pan }); voice(r, k, pan);
  },
  near() { tone({ f: 330, f2: 220, d: .3, v: .12, type: 'triangle', wet: .3 }); tone({ f: 277, f2: 185, t: .14, d: .4, v: .12, type: 'triangle', wet: .3 }); },
  heart(k) { tone({ f: 72, f2: 40, d: .13, v: .9 }); tone({ f: 62, f2: 36, t: .17, d: .16, v: .7 }); tone({ f: 180 + k * 420, f2: 230 + k * 480, d: .3, a: .08, v: .05 + k * .06, type: 'sawtooth', lp: 1600, wet: .5 }); },
  heat(l) { [0, 4, 7, 12].forEach((s, i) => tone({ f: mtof(60 + l * 3 + s), t: i * .045, d: .22, v: .15, type: 'triangle', wet: .3 })); tone({ f: 300, f2: 1900, a: .1, d: .2, v: .05, type: 'triangle', wet: .4 }); },
  cool() { [67, 63, 60, 55].forEach((m, i) => tone({ f: mtof(m), t: i * .07, d: .22, v: .1, type: 'triangle', lp: 1400, wet: .3 })); },
  win(l, n) { const sc = [0, 4, 7, 9, 12, 16, 19, 21, 24], b = 67 + l * 2; for (let i = 0; i < n; i++) { const f = mtof(b + sc[i % 9]); tone({ f, t: i * .075, d: .5, v: .17, wet: .4 }); tone({ f: f * 2.76, t: i * .075, d: .16, v: .06, wet: .3 }); tone({ f: f * 2, t: i * .075, d: .3, v: .05, type: 'triangle' }); } },
  coin(e = 1, pan = 0) { if (!ctx || ctx.currentTime - lastCoin < .018) return; lastCoin = ctx.currentTime; const f = R(2300, 3500), v = Math.min(1, e) * .11; tone({ f, d: .1, v, pan }); tone({ f: f * 1.51, d: .16, v: v * .7, pan, wet: .15 }); tone({ f: f * 2.38, d: .07, v: v * .5, pan }); },
  count(k) { tone({ f: 700 + k * 900, d: .03, v: .07, type: 'square', lp: 5000 }); },
  boom(p = 1) {
    tone({ f: 120, f2: 26, d: .75 * p, v: 1.1 }); noise({ f: 2400, f2: 120, d: .4 * p, v: .95, type: 'lowpass', wet: .5 }); noise({ f: 6000, d: .05, v: .5, type: 'highpass' });
    metal(196, .13, 1.4, { wet: .6 }); metal(293, .08, 1.1, { wet: .6 });
  },
  whoosh() { noise({ f: 300, f2: 3800, a: .16, d: .06, v: .45, q: .8, wet: .2 }); },
  fanfare(l) {
    const seq = [[60, 64, 67], [60, 65, 69], [62, 67, 71], [64, 67, 72], [67, 72, 76]], n = 3 + l;
    for (let i = 0; i < n; i++) { const c = seq[Math.min(i + (5 - n > 0 ? 5 - n : 0), 4)], t = i * .17, last = i === n - 1;
      c.concat(c[0] - 12).forEach((m, j) => { for (const dt of [-1, 1]) tone({ f: mtof(m) * (1 + dt * .003), t, a: .015, d: last ? 1.5 : .2, v: .075, type: 'sawtooth', lp: 3600, pan: dt * .4, wet: .35 }); });
      tone({ f: 130, f2: 50, t, d: .18, v: .55 }); noise({ t, f: 5000, d: last ? .9 : .08, v: .12, type: 'highpass', wet: .3 }); }
  },
  chirp(k = 1) { for (let i = 0; i < k; i++) { const f = R(2500, 3100), t = i * .11; tone({ f, f2: f * 1.45, t, d: .05, a: .008, v: .075, wet: .25 }); tone({ f: f * 1.4, f2: f * .95, t: t + .05, d: .05, a: .005, v: .06, wet: .25 }); } },
  // 三连：三记往上走的重音，最后一记带和弦
  tri(i, l = 0) { const b = 60 + l * 2, m = [0, 4, 7][i]; tone({ f: 110 + i * 22, f2: 44, d: .22, v: .85 }); noise({ f: 5200, d: .05, v: .3, type: 'highpass', wet: .3 }); for (const o of i === 2 ? [0, -3, -7, 12] : [0, 12]) { tone({ f: mtof(b + m + o), d: .45 + i * .2, v: .13, type: 'triangle', wet: .5 }); tone({ f: mtof(b + m + o + 12), d: .3, v: .06, wet: .5 }); } },
  // 大奖前的抽气和落地时的合唱
  riser(d = .5) { noise({ f: 300, f2: 7000, a: d * .92, d: .05, v: .5, q: .7, wet: .3 }); tone({ f: 110, f2: 880, a: d * .9, d, v: .1, type: 'sawtooth', lp: 3000, wet: .4 }); },
  choir(l) { const c = [0, 7, 12, 16, 19, 24]; for (const s of c) for (const dt of [-.004, .004]) tone({ f: mtof(48 + s) * (1 + dt), a: .12, d: 1.8 + l * .4, v: .045, type: 'sawtooth', lp: 2400, pan: dt * 120, wet: .8 }); for (let i = 0; i < 10 + l * 5; i++) tone({ f: mtof(84 + [0, 4, 7, 12][i % 4] + (i >> 2) * 3 % 12), t: .1 + i * .055, d: .35, v: .05, wet: .7, pan: Math.sin(i) * .7 }); },
  rocket() { tone({ f: 500, f2: 1900, a: .05, d: .4, v: .035, wet: .4 }); },
  firework() { const p = R(-.7, .7); tone({ f: 130, f2: 34, d: .35, v: .55, pan: p }); noise({ f: 3200, f2: 500, d: .3, v: .4, type: 'lowpass', pan: p, wet: .6 }); for (let i = 0; i < 9; i++) noise({ t: .12 + R(0, .5), f: R(4000, 8000), d: .015, v: .14, pan: p + R(-.2, .2), wet: .3 }); },
  slash() { noise({ f: 7000, f2: 900, a: .01, d: .16, v: .6, q: 1.5, wet: .4 }); [2350, 3520, 5270].forEach((f, i) => tone({ f, f2: f * .97, t: .03, d: .7 - i * .15, v: .1, wet: .6 })); },
  thunder() { sfx.boom(.8); for (let i = 0; i < 4; i++) tone({ f: R(1500, 3200), f2: R(130, 320), t: i * .03, d: R(.04, .1), v: .18, type: 'sawtooth', wet: .4 }); },
  flame() { noise({ f: 500, f2: 1600, a: .1, d: .6, v: .6, q: .8, wet: .4 }); for (const f of [1, 1.26, 1.51]) tone({ f: 150 * f, f2: 62 * f, a: .06, d: .7, v: .2, type: 'sawtooth', lp: 1400, wet: .4 }); },
  sing(k) { const S = [[76, 79, 83, 81, 79, 84], [79, 76, 79, 84, 83, 88], [83, 81, 79, 76, 79, 91]][k % 3]; S.forEach((m, i) => { const f = mtof(m + 12); tone({ f, f2: f * 1.02, t: i * .13, a: .012, d: .12, v: .1, wet: .35 }); tone({ f: f * 1.5, f2: f * 1.3, t: i * .13, d: .04, v: .035, wet: .3 }); }); },
  huff() { tone({ f: 900, f2: 520, a: .02, d: .16, v: .1, type: 'triangle', wet: .2 }); tone({ f: 780, f2: 430, t: .2, a: .02, d: .24, v: .1, type: 'triangle', wet: .2 }); },
  purr() { for (let i = 0; i < 4; i++) tone({ f: 1500 + i * 60, f2: 1700, t: i * .06, a: .01, d: .045, v: .04, wet: .3 }); },
  door() { tone({ f: 70, f2: 40, a: .05, d: .7, v: .6, type: 'triangle', wet: .4 }); [0, .1, .2].forEach(t => { noise({ t, f: 1400, d: .03, v: .4 }); metal(240, .06, .3, { t, wet: .4 }); }); metal(520, .1, 1.4, { t: .35, wet: .7 }); },
  sad() { tone({ f: 1900, f2: 1150, d: .22, a: .02, v: .05, wet: .2 }); },
  egg(i) { const f = mtof(76 + i * 5); [1, 2, 3.01].forEach((k, j) => tone({ f: f * k, d: .9, v: .16 / (j + 1), wet: .6 })); tone({ f: 90, f2: 40, d: .25, v: .6 }); },
  beat() { noise({ f: 1500, d: .03, v: .2 }); },
};

/* 背景爵士：走路低音 + 刷子鼓 + 电钢，免费旋转时换成快节奏 */
let next = 0, step = 0, free = false, tense = false;
export const setFree = v => { free = v; step = 0; }; export const setTense = v => { tense = v; if (ctx && musicOn) music.gain.setTargetAtTime(v ? .1 : .5, ctx.currentTime, .15); };
const CH = [[43, [58, 62, 65, 69]], [48, [58, 62, 64, 69]], [41, [57, 60, 64, 67]], [38, [54, 60, 63, 66]]];
function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  for (const n = spinNode; n && n.next < ctx.currentTime + .16;) {
    const ch = CH[Math.floor(step / 8) % 4][1], pat = [0, 2, 1, 3, 2, 4, 3, 5], i = pat[n.k % 8], f = mtof(ch[i % 4] + 12 + (i > 3 ? 12 : 0) + (free ? 5 : 0)), t = Math.max(0, n.next - ctx.currentTime), v = .5 + .5 * n.level;
    tone({ f, t, d: .16, v: .13 * v, wet: .12, pan: (n.k % 3 - 1) * .3 }); tone({ f: f * 3.93, t, d: .035, v: .045 * v }); if (n.k % 2 === 0) tone({ f: 620, f2: 330, t, d: .022, v: .11 * v, type: 'triangle' });
    n.k++; n.next += .078 / (.5 + .5 * n.level);
  }
  if (next < ctx.currentTime) next = ctx.currentTime + .05;
  while (next < ctx.currentTime + .16) {
    const e = (free ? 60 / 148 : 60 / 96) / 2, sw = free ? 0 : .3, t = next - ctx.currentTime, b = step % 8, bar = Math.floor(step / 8) % 4, [root, ch] = CH[bar], bus = music;
    if (b % 2 === 0) { const nx = CH[(bar + 1) % 4][0], n = [root, root + 7, root + (bar === 2 ? 4 : 3), nx + 1][b / 2]; tone({ f: mtof(n), t, d: free ? .2 : .42, a: .008, v: .42, type: 'triangle', lp: 700, bus }); }
    noise({ t, f: 7200, d: b % 4 === 2 ? .09 : .035, v: b % 2 ? .035 : .06, type: 'highpass', bus });
    if (b === 2 || b === 6) noise({ t, f: 1900, d: .13, v: free ? .28 : .07, q: .6, bus });
    if (free && b % 4 === 0) tone({ f: 130, f2: 45, t, d: .13, v: .6, bus });
    if (free ? [0, 3, 6].includes(b) : (b === 0 || (b === 5 && bar % 2))) ch.forEach((n, i) => { tone({ f: mtof(n + (free ? 12 : 0)), t: t + i * .008, d: free ? .16 : 1.1, a: .01, v: .07, bus }); tone({ f: mtof(n + 12), t, d: .25, v: .02, bus }); });
    if (!free && Math.random() < .2) tone({ f: mtof(ch[Math.random() * 4 | 0] + 12), t, d: .5, a: .01, v: .05, type: 'triangle', bus });
    next += e * (b % 2 ? 1 - sw : 1 + sw); step++;
  }
}
