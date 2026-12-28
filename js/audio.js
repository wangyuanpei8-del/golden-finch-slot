// 所有声音都由代码合成，没有音频文件。
// 合成一次大奖音效要几百个音频节点，放在开奖那一帧做会顿一下，手机上还会爆音。
// 所以音效和背景音乐都在后台先渲染成一段段录音，游戏里只负责播放；还没渲染好的才现场合成。
let ctx, master, fx, verb, music, noiseBuf, spinNode, on = true, musicOn = true, timer = 0, stuck = false, probing = false, woke = 0;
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
let baking = false; const idle0 = () => !ctx || (ctx.state !== 'running' && performance.now() - woke > 600);
const mute = () => !baking && idle0(); // 停着的时候别攒声音，免得恢复时一起炸出来
const buf = (n, rate, ch) => new AudioBuffer({ length: Math.ceil(n), sampleRate: rate, numberOfChannels: ch });
const irs = {}; function makeIR(rate) { // 混响用的房间回声，每种采样率做一份
  if (irs[rate]) return irs[rate]; const b = irs[rate] = buf(rate * 1.9, rate, 2);
  for (let c = 0; c < 2; c++) { const a = b.getChannelData(c); let lp = 0; for (let i = 0; i < a.length; i++) { const k = i / a.length; lp += ((Math.random() * 2 - 1) - lp) * (.75 - .6 * k); a[i] = lp * (1 - k) ** 3.2; } } return b;
}
function initNoise() { if (noiseBuf) return; noiseBuf = buf(88200, 44100, 1); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
function build() {
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); initNoise(); loops = []; woke = performance.now(); lastCoin = 0; playing = ''; { const c = ctx; c.onstatechange = () => { if (c === ctx && c.state !== 'running' && c.state !== 'closed' && !document.hidden) revive(); }; }
  master = ctx.createGain(); master.gain.value = on ? .85 : 0;
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16;
  const lim = ctx.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; cv[i] = Math.tanh(x * 1.6) * .97; } lim.curve = cv; lim.oversample = '2x';
  master.connect(comp).connect(lim).connect(ctx.destination); // 软限幅，重击时不破音
  fx = ctx.createGain(); fx.connect(master);
  verb = ctx.createConvolver(); verb.buffer = makeIR(ctx.sampleRate); const vg = ctx.createGain(); vg.gain.value = .5; verb.connect(vg).connect(master);
  music = ctx.createGain(); music.gain.value = musicOn ? .5 : 0; music.connect(master); 
  timer ||= setInterval(schedule, 60); prepare(); startMusic();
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
let skin = 1;
function voice(r, k, pan) {
  const f = [392, 494, 587][r], o = { pan, wet: .3 };
  if (skin === 1) metal(f, .075 * k, .4, o);
  if (skin === 2) [2, 3.01, 5.2].forEach((m, i) => tone({ f: f * m * 1.5, d: .9 - i * .2, v: .1 * k / (i + 1), ...o, wet: .7 })); // 水晶杯
  if (skin === 3) [0, 4, 7].forEach((s, i) => tone({ f: f * 2 * 2 ** (s / 12), t: i * .035, d: .45, v: .09 * k, type: 'triangle', ...o, wet: .5 })); // 八音盒
  if (skin === 4) { [1, 1.48, 2.1, 2.9].forEach((m, i) => tone({ f: f * .33 * m, d: 1.5 - i * .25, v: .2 * k / (i + 1), ...o, wet: .7 })); tone({ f: 60, f2: 36, d: .4, v: .5 * k }); } // 大铜锣
  if (skin === 5) for (const m of [1, 1.5, 2.01, 3]) tone({ f: f * m, f2: f * m * 1.03, t: .01, a: .05, d: 1, v: .065 * k, type: 'triangle', ...o, wet: .8 }); // 极光合成音
}
let lastCoin = 0;
const raw = {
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
  coin(e = 1, pan = 0) { const f = R(2300, 3500), v = e * .11; tone({ f, d: .1, v, pan }); tone({ f: f * 1.51, d: .16, v: v * .7, pan, wet: .15 }); tone({ f: f * 2.38, d: .07, v: v * .5, pan }); },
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
  thunder() { raw.boom(.8); for (let i = 0; i < 4; i++) tone({ f: R(1500, 3200), f2: R(130, 320), t: i * .03, d: R(.04, .1), v: .18, type: 'sawtooth', wet: .4 }); },
  flame() { noise({ f: 500, f2: 1600, a: .1, d: .6, v: .6, q: .8, wet: .4 }); for (const f of [1, 1.26, 1.51]) tone({ f: 150 * f, f2: 62 * f, a: .06, d: .7, v: .2, type: 'sawtooth', lp: 1400, wet: .4 }); },
  sing(k) { const S = [[76, 79, 83, 81, 79, 84], [79, 76, 79, 84, 83, 88], [83, 81, 79, 76, 79, 91]][k % 3]; S.forEach((m, i) => { const f = mtof(m + 12); tone({ f, f2: f * 1.02, t: i * .13, a: .012, d: .12, v: .1, wet: .35 }); tone({ f: f * 1.5, f2: f * 1.3, t: i * .13, d: .04, v: .035, wet: .3 }); }); },
  huff() { tone({ f: 900, f2: 520, a: .02, d: .16, v: .1, type: 'triangle', wet: .2 }); tone({ f: 780, f2: 430, t: .2, a: .02, d: .24, v: .1, type: 'triangle', wet: .2 }); },
  purr() { for (let i = 0; i < 4; i++) tone({ f: 1500 + i * 60, f2: 1700, t: i * .06, a: .01, d: .045, v: .04, wet: .3 }); },
  door() { tone({ f: 70, f2: 40, a: .05, d: .7, v: .6, type: 'triangle', wet: .4 }); [0, .1, .2].forEach(t => { noise({ t, f: 1400, d: .03, v: .4 }); metal(240, .06, .3, { t, wet: .4 }); }); metal(520, .1, 1.4, { t: .35, wet: .7 }); },
  sad() { tone({ f: 1900, f2: 1150, d: .22, a: .02, v: .05, wet: .2 }); },
  egg(i) { const f = mtof(76 + i * 5); [1, 2, 3.01].forEach((k, j) => tone({ f: f * k, d: .9, v: .16 / (j + 1), wet: .6 })); tone({ f: 90, f2: 40, d: .25, v: .6 }); },
  // 金雀啄木头、蛋壳裂开、砸开金蛋
  peck() { tone({ f: 820, f2: 300, d: .05, v: .5, type: 'triangle' }); noise({ f: 2600, d: .02, v: .5, q: 2 }); tone({ f: 190, f2: 90, d: .09, v: .5 }); },
  crack() { for (let i = 0; i < 6; i++) noise({ t: i * .028 + R(0, .015), f: R(2200, 5200), d: .02, v: .4 - i * .05, q: 3, wet: .15 }); tone({ f: 240, f2: 90, d: .1, v: .5 }); metal(880, .06, .5, { t: .06, wet: .5 }); },
  tada() { [72, 76, 79, 84, 88].forEach((m, i) => { tone({ f: mtof(m), t: i * .06, d: i === 4 ? 1 : .3, v: .15, type: 'triangle', wet: .5 }); tone({ f: mtof(m + 12), t: i * .06, d: .3, v: .05, wet: .6 }); }); },
  mar() { tone({ f: 440, d: .16, v: .13, wet: .12 }); tone({ f: 1729, d: .035, v: .045 }); tone({ f: 620, f2: 330, d: .022, v: .06, type: 'triangle' }); },
};

/* ---------- 提前录好 ---------- */
const RATE = 44100, clips = new Map(), jobs = []; let working = false;
// 在后台录一段：把合成函数接到离线设备上跑一遍
async function bounce(dur, f) {
  const c = new OfflineAudioContext(2, Math.ceil(dur * RATE), RATE), keep = [ctx, fx, verb, music]; initNoise();
  ctx = c; fx = music = c.createGain(); fx.connect(c.destination); verb = c.createConvolver(); verb.buffer = makeIR(RATE); const g = c.createGain(); g.gain.value = .5; verb.connect(g).connect(c.destination); baking = true;
  try { f(); } finally { baking = false; [ctx, fx, verb, music] = keep; }
  return c.startRendering();
}
// 长的声音减半采样存，省一半内存，听不出差别
function half(b, n, ch, on) { const k = on ? 2 : 1, m = Math.floor(n / k), o = buf(m, RATE / k, ch); for (let c = 0; c < ch; c++) { const s = b.getChannelData(c), d = o.getChannelData(c); if (k === 1) d.set(s.subarray(0, m)); else for (let i = 0; i < m; i++) d[i] = (s[i * 2] + s[i * 2 + 1]) / 2; } return o; }
function trim(b) { // 剪掉尾巴上的静音，左右一样就存单声道
  const l = b.getChannelData(0), r = b.getChannelData(1); let n = l.length - 1, same = true; while (n > 400 && Math.abs(l[n]) < .0006 && Math.abs(r[n]) < .0006) n -= 8;
  for (let i = 0; i < n && same; i += 7) if (Math.abs(l[i] - r[i]) > .0004) same = false;
  const o = half(b, n + 1, same ? 1 : 2, n > RATE * 1.2); for (let c = 0; c < o.numberOfChannels; c++) { const d = o.getChannelData(c), e = d.length - 1; for (let i = 0; i < 200; i++) d[e - i] *= i / 200; } return o;
}
const near = (v, a) => a.reduce((x, y) => Math.abs(y - v) < Math.abs(x - v) ? y : x);
/* 每种音效的参数归并成有限几档。v 是同一档录几个版本，轮着放才不机械；live 里的参数在播放时调 */
const PLAN = {
  ratchet: a => [near(a[0], [0, .2, .4, .6, .8, 1]), a[1]], heart: a => [near(a[0], [0, .25, .5, .75])], boom: a => [near(a[0] ?? 1, [.5, .8, 1, 1.15, 1.3, 1.45, 1.6])], win: a => [a[0], near(a[1], [4, 6, 9])], riser: a => [near(a[0] ?? .5, [.22, .5, .7])],
  stop: a => [a[0], !!a[1]], coin: () => [1, 0], count: () => [.5], sing: a => [a[0] % 3], heat: a => [Math.min(5, a[0])], tri: a => [a[0], a[1] || 0], choir: a => [a[0]], fanfare: a => [a[0]], chirp: a => [a[0] ?? 1], egg: a => [a[0]], leverHit: a => [a[0]],
}, VARY = { coin: 4, firework: 3, chirp: 2, click: 1 }, LONG = { fanfare: 5, choir: 6, boom: 4.5, leverHit: 4.5, door: 4.5, thunder: 4.5, firework: 3.5 };
const plan = (n, a) => { const p = PLAN[n] ? PLAN[n](a) : []; return { p, k: `${n}|${p.join()}${n === 'stop' ? '|' + skin : ''}` }; };
function want(n, a, first) { const { p, k } = plan(n, a); if (clips.has(k)) return; clips.set(k, []); const j = { n, p, k, sk: skin, left: VARY[n] || 1 }; first ? jobs.unshift(j) : jobs.push(j); work(); }
const breathe = () => new Promise(r => (window.requestIdleCallback ? requestIdleCallback(r, { timeout: 200 }) : setTimeout(r, 24)));
async function work() {
  if (working || !window.OfflineAudioContext) return; working = true;
  while (jobs.length) { const j = jobs[0]; await breathe(); if (j.f) { jobs.splice(jobs.indexOf(j), 1); try { await j.f(); } catch { /* 录不了就现场合成 */ } continue; }
    try { const s0 = skin; const b = await bounce(LONG[j.n] || 2.6, () => { skin = j.sk; raw[j.n](...j.p); skin = s0; }); clips.get(j.k).push(trim(b)); } catch { j.left = 1; }
    if (--j.left <= 0) jobs.splice(jobs.indexOf(j), 1); }
  working = false;
}
function shot(b, v, pan, rate, t = 0) { const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = v; s.connect(g); out(g, pan); s.start(ctx.currentTime + t); }
let turn = 0; export const sfx = {};
for (const n of Object.keys(raw)) sfx[n] = ['spinStart', 'spinLevel', 'spinStop'].includes(n) ? raw[n] : (...a) => {
  if (idle0()) return; if (n === 'coin') { if (ctx.currentTime - lastCoin < .03) return; lastCoin = ctx.currentTime; }
  const { k } = plan(n, a), c = clips.get(k); if (!c?.length) { if (!c) want(n, a, true); raw[n](...(n === 'coin' ? [Math.min(1, a[0] ?? 1), a[1]] : a)); return; }
  const b = c[turn++ % c.length]; if (n === 'coin') shot(b, Math.min(1, a[0] ?? 1), a[1] || 0, R(.88, 1.12)); else if (n === 'count') shot(b, 1, 0, .7 + a[0] * .65); else shot(b, 1, 0, n === 'ratchet' || n === 'tick' || n === 'firework' ? R(.97, 1.03) : 1);
};
// 进游戏后在空闲时录好，常用的排前面
let prepared = false; export function prepare() {
  if (prepared) return; prepared = true; const q = (n, ...L) => (L.length ? L : [[]]).forEach(a => want(n, a));
  { const st = style; jobs.push({ m: st, f: () => loop(st, false) }); } q('click'); q('mar'); q('coin', [1]); stops(); for (const l of [1, 2, 3, 4, 5]) q('leverHit', [l]); q('leverBack'); q('spring'); q('tick'); q('count', [.5]); q('whoosh'); q('chirp', [1], [2], [3], [4]); q('cool'); q('near'); q('sad');
  for (let l = 1; l < 5; l++) { q('tri', [0, l], [1, l], [2, l]); q('win', [l, 4], [l, 6], [l, 9]); q('heat', [l]); } q('egg', [0], [1], [2]); q('heart', [0], [.25], [.5], [.75]); q('boom', [.5], [1], [1.15], [1.3], [1.45], [1.6]); q('riser', [.22], [.7]); q('fanfare', [0], [1], [2], [3], [4]); q('choir', [1], [2], [3], [4]); q('rocket'); q('firework'); q('thunder'); q('slash'); q('flame'); q('peck'); q('crack'); q('tada');
  { const st = style; jobs.push({ m: st + '+', f: () => loop(st, true) }); } q('door'); q('sing', [0], [1], [2]); q('purr'); q('huff');
}
export const warmLever = n => { for (const k of [0, .2, .4, .6, .8, 1]) want('ratchet', [k, n]); want('leverHit', [n]); };
function stops() { for (const r of [0, 1, 2]) for (const h of [false, true]) want('stop', [r, h]); }
export const setVoice = n => { if (skin === n) return; skin = n; if (prepared) stops(); };
export const audioStats = () => ({ loud: Object.fromEntries(Object.entries(tracks).map(([k, b]) => { const d = b.getChannelData(0); let q = 0, p = 0; for (let i = 0; i < d.length; i += 3) { q += d[i] * d[i]; p = Math.max(p, Math.abs(d[i])); } return [k, `${Math.sqrt(q / (d.length / 3)).toFixed(3)}/${p.toFixed(2)}`]; })), clips: [...clips.values()].filter(c => c.length).length, left: jobs.length, mb: +([...clips.values()].flat().concat(Object.values(tracks)).reduce((a, b) => a + b.length * b.numberOfChannels * 4, 0) / 1e6).toFixed(1) });

/* 背景音乐：每个场景一首，免费旋转时换成快节奏。八小节录成一段循环播放
   ch 是四小节的和弦（低音、和弦音），bpm 是平时和免费旋转时的速度 */
let style = 'jazz', free = false, tense = false, loops = [], playing = ''; const tracks = {}, BARS = 8;
const STY = {
  jazz: { bpm: [96, 148], ch: [[43, [58, 62, 65, 69]], [48, [58, 62, 64, 69]], [41, [57, 60, 64, 67]], [38, [54, 60, 63, 66]]] },
  snow: { bpm: [84, 132], ch: [[41, [57, 60, 64, 67]], [43, [59, 62, 65, 67]], [40, [55, 59, 62, 64]], [45, [57, 60, 64, 67]]] },
  sea: { bpm: [72, 128], ch: [[38, [57, 60, 64, 65]], [46, [57, 62, 65, 69]], [43, [58, 62, 65, 69]], [45, [55, 61, 64, 67]]] },
  neon: { bpm: [108, 150], ch: [[45, [57, 60, 64, 67]], [41, [57, 60, 64, 69]], [48, [55, 60, 64, 67]], [43, [55, 59, 62, 69]]] },
}, NAMES = [null, 'jazz', 'snow', 'sea', 'neon'], beatOf = (f, st = style) => 30 / STY[st].bpm[f ? 1 : 0];
export const setStyle = n => { const v = NAMES[n]; if (!v || v === style) return; style = v; for (const k of Object.keys(tracks)) if (!k.startsWith(v) && !k.startsWith('jazz')) delete tracks[k]; startMusic(); if (prepared && !tracks[v + '+']) { jobs.push({ m: v + '+', f: () => style === v && loop(v, true) }); work(); } };
export const setTense = v => { tense = v; if (ctx && musicOn) music.gain.setTargetAtTime(v ? .1 : .5, ctx.currentTime, .15); };
export const setFree = v => { free = v; startMusic(); };
function score(st, fr) {
  const e = beatOf(fr, st), sw = fr || st !== 'jazz' ? 0 : .3, CH = STY[st].ch, bus = music; let t = .02;
  const kick = v => tone({ f: 130, f2: 45, t, d: .13, v, bus }), hat = (v, d = .035) => noise({ t, f: 7200, d, v, type: 'highpass', bus }), snare = v => noise({ t, f: 1900, d: .13, v, q: .6, bus });
  for (let step = 0; step < BARS * 8; step++) {
    const b = step % 8, bar = (step >> 3) % 4, late = step >= 32, [root, ch] = CH[bar];
    if (st === 'snow') { // 八音盒：高音拨片走旋律，底下是很软的和弦，偶尔一声雪铃
      const mel = [[12, 7, 9, 7], [11, 7, 5, 2], [9, 11, 12, 16], [16, 14, 12, 9]][bar], n = 72 + mel[b >> 1] - (late && b === 6 ? 5 : 0);
      if (b % 2 === 0) { tone({ f: mtof(n + 12), t, a: .001, d: .9, v: .075, wet: .5, bus }); tone({ f: mtof(n + 12) * 3.01, t, a: .001, d: .12, v: .025, wet: .4, bus }); }
      else if (late || fr) tone({ f: mtof(ch[(b >> 1) % 4] + 12), t, a: .001, d: .5, v: .04, wet: .5, bus });
      if (b === 0) ch.forEach((m, i) => tone({ f: mtof(m), t: t + i * .03, a: .25, d: 1.9, v: .035, type: 'triangle', lp: 1500, wet: .4, bus })); if (b % 4 === 0) tone({ f: mtof(root + (b ? 7 : 0)), t, a: .01, d: .7, v: .26, type: 'triangle', lp: 600, bus });
      if (b === 4 || (fr && b % 2 === 0)) for (const m of [1, 1.34]) tone({ f: 5200 * m, t, d: .09, v: .02, bus }); if (fr) { if (b % 4 === 0) kick(.5); if (b % 4 === 2) snare(.16); }
    } else if (st === 'sea') { // 海底：缓慢起伏的长音、滴水一样的拨奏、很深的低音
      if (b === 0) { ch.forEach((m, i) => { for (const d of [-.003, .003]) tone({ f: mtof(m) * (1 + d), t: t + i * .05, a: .7, d: 2.4, v: .03, type: 'sawtooth', lp: 900, pan: d * 160, wet: .7, bus }); }); tone({ f: mtof(root), t, a: .05, d: 2.2, v: .34, bus }); }
      const p = [0, 2, 1, 3, 2, 3, 1, 2][b]; if (fr || [0, 3, 6].includes(b) || (late && b === 5)) { const f = mtof(ch[p] + 12 + (b === 6 ? 12 : 0)); tone({ f: f * .94, f2: f, t, a: .004, d: .55, v: .075, pan: (b % 3 - 1) * .5, wet: .7, bus }); }
      if (b === 7 && bar % 2) tone({ f: 420, f2: 1100, t, a: .01, d: .1, v: .04, wet: .6, bus }); if (fr) { if (b % 4 === 0) kick(.55); if (b % 4 === 2) hat(.05, .06); }
    } else if (st === 'neon') { // 霓虹：八分音符合成低音、四拍底鼓、带尾音的主旋律
      tone({ f: mtof(root - (b % 2 ? 0 : 12) + (b === 7 ? 7 : 0)), t, a: .004, d: .16, v: .26, type: 'sawtooth', lp: fr ? 1300 : 800, bus }); if (b % 4 === 0 || (fr && b % 2 === 0)) kick(fr ? .6 : .42); if (b % 4 === 2 && (fr || late || b === 6)) snare(fr ? .24 : .15); if (b % 2) hat(.045);
      if (b === 0 || b === 3) ch.forEach((m, i) => tone({ f: mtof(m) * (1 + (i % 2 ? .003 : -.003)), t, a: .02, d: b ? .5 : .3, v: .035, type: 'sawtooth', lp: 1900, pan: (i - 1.5) * .3, wet: .45, bus }));
      const mel = [[0, 0, 7, 0, 3, 0, 0, 0], [0, 0, 5, 0, 3, 0, 0, 2], [0, 0, 7, 0, 10, 0, 0, 0], [0, 7, 0, 5, 0, 2, 0, 0]][bar][b]; if (mel && late) for (const d of [-.004, .004]) tone({ f: mtof(69 + mel) * (1 + d), t, a: .01, d: .5, v: .04, type: 'square', lp: 2600, wet: .5, bus });
    } else { // 剧院：走路低音、刷子鼓、电钢
      if (b % 2 === 0) { const nx = CH[(bar + 1) % 4][0], n = [root, root + 7, root + (bar === 2 ? 4 : 3), nx + 1][b / 2]; tone({ f: mtof(n), t, d: fr ? .2 : .42, a: .008, v: .42, type: 'triangle', lp: 700, bus }); }
      hat(b % 2 ? .035 : .06, b % 4 === 2 ? .09 : .035); if (b === 2 || b === 6) snare(fr ? .28 : .07); if (fr && b % 4 === 0) kick(.6);
      if (fr ? [0, 3, 6].includes(b) : (b === 0 || (b === 5 && bar % 2))) ch.forEach((n, i) => { tone({ f: mtof(n + (fr ? 12 : 0)), t: t + i * .008, d: fr ? .16 : 1.1, a: .01, v: .07, wet: .35, bus }); tone({ f: mtof(n + 12), t, d: .25, v: .02, bus }); });
      if (!fr && Math.random() < .2) tone({ f: mtof(ch[Math.random() * 4 | 0] + 12), t, d: .5, a: .01, v: .05, type: 'triangle', wet: .35, bus });
    }
    t += e * (b % 2 ? 1 - sw : 1 + sw);
  }
}
async function loop(st, fr) {
  const k = st + (fr ? '+' : ''); if (tracks[k]) return; const n = Math.round(BARS * 4 * beatOf(fr, st) * RATE) * 2, b = await bounce(n / RATE + 2, () => score(st, fr)), o = buf(n, RATE, 2);
  for (let c = 0; c < 2; c++) { const d = o.getChannelData(c), s = b.getChannelData(c); d.set(s.subarray(0, n)); for (let i = n; i < s.length; i++) d[i - n] += s[i]; } // 尾音叠回开头，循环处听不出接缝
  { let q = 0, p = 0; const c = [o.getChannelData(0), o.getChannelData(1)]; for (const d of c) for (let i = 0; i < n; i += 2) { q += d[i] * d[i]; const a = Math.abs(d[i]); if (a > p) p = a; } const g = Math.min((fr ? .07 : .057) / Math.sqrt(q / n || 1), 1.4 / (p || 1)); for (const d of c) for (let i = 0; i < n; i++) d[i] *= g; } // 几首曲子调到一样响
  tracks[k] = half(o, n, 2, true); startMusic();
}
function startMusic() {
  if (!ctx || !prepared) return; const k = style + (free ? '+' : ''); if (!tracks[k]) { if (!jobs.some(j => j.m === k)) { const st = style, fr = free; jobs.unshift({ m: k, f: () => loop(st, fr) }); work(); } return; } if (playing === k && loops.length) return;
  const T = ctx.currentTime; for (const l of loops) { l.g.gain.setTargetAtTime(0, T, .12); l.s.stop(T + .8); } const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = tracks[k]; s.loop = true; g.gain.setValueAtTime(0, T); g.gain.linearRampToValueAtTime(1, T + .25); s.connect(g).connect(music); s.start(T + .03); loops = [{ s, g, t0: T + .03 }]; playing = k;
}
// 滚轮转动时的琶音：每个音只放一小段录好的马林巴，跟着背景音乐的和弦走
function schedule() {
  if (!ctx || ctx.state !== 'running') return;
  for (const n = spinNode; n && n.next < ctx.currentTime + .16;) {
    const bar = loops[0] ? Math.floor((ctx.currentTime - loops[0].t0) / (beatOf(free) * 8)) & 3 : 0, ch = STY[style].ch[bar][1], pat = [0, 2, 1, 3, 2, 4, 3, 5], i = pat[n.k % 8], f = mtof(ch[i % 4] + 12 + (i > 3 ? 12 : 0) + (free ? 5 : 0)), t = Math.max(0, n.next - ctx.currentTime), v = .5 + .5 * n.level;
    const c = clips.get('mar|'); if (c?.length) shot(c[0], v, (n.k % 3 - 1) * .3, f / 440, t); else { if (!c) want('mar', []); tone({ f, t, d: .16, v: .13 * v, wet: .12 }); }
    n.k++; n.next += .078 / (.5 + .5 * n.level);
  }
}
