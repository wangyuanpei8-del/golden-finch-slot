import * as THREE from 'three';
import * as M from './math.js';
import { sfx, unlock, prepare, warmLever, audioStats, setSound, setMusic, setFree, setTense, setStyle, suspend, audioInfo, setVoice } from './audio.js';
import { makeSparks, makeShock, makeTrail, makeBolt, makePillars, makeSlash, makeFoil } from './fx.js';
import { buildVault } from './vault.js';
import { DIM, MAT, buildMachine, buildRoom, buildSymbol, symbolProto, reelTexture, coinGeometry, text3d, texts, buildUpgrades, makeFeather, LOOKS, LITE, TOUCH, phys, smallCoin, makeEgg } from './models.js';
import * as Save from './save.js';
import * as Stats from './stats.js';
import { buildLevers, makeBlade } from './levers.js';
import { buildScenes, MOODS } from './scenes.js';
import { makeCurtain, buildNest } from './show.js';
import { shadowSize } from './gpu.js';
import { buildPost, buildEnv } from './post.js';

const $ = id => document.getElementById(id), NF = new Intl.NumberFormat('en-US'), fmt = n => NF.format(Math.round(n));
const { F, yc, R, zc, step: ST, N, pitch, rw } = DIM, DA = Math.PI * 2 / N;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), rnd = (a, b) => a + Math.random() * (b - a);
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches ? .2 : 1;
const nextFrame = () => new Promise(r => setTimeout(r, 0));

/* ---------- 存档 ---------- */
const S = Save.load(), save = Save.save;
const bet = () => M.BETS[S.bet];

/* ---------- 渲染器与场景 ---------- */
const stage = $('stage'), canvas = $('gl');
const progress = async p => { $('load').querySelector('i').style.setProperty('--p', p + '%'); await nextFrame(); };
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' }); }
catch (e) { $('load').querySelector('p').textContent = '这台设备的浏览器没有开启 WebGL，画面无法显示。换一个浏览器试试。'; throw e; }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(26, 1, .5, 80);
scene.background = new THREE.Color(0x120305); scene.fog = new THREE.Fog(0x1c0508, 26, 60);
await progress(12);
scene.environment = buildEnv(renderer); scene.environmentIntensity = .72;
await progress(25);
const names = Object.keys(M.SYM);
for (const [i, n] of names.entries()) { buildSymbol(n); if (i % 3 === 2) await progress(25 + i * 3); }
const thumbC = {}, leverPic = [], skillPic = {}, dexPic = {}; thumbs(); skillThumbs();
await progress(58);
const { root: machine, parts: P } = buildMachine();
// 会跟着手机转的部分：机台、金币、火花都挂在 rig 上，灯光和房间不动，高光才会在黄铜上流动
const rig = new THREE.Group(); scene.add(rig); rig.add(machine);
const UP = buildUpgrades(P, machine); let lookN = S.look, look = UP.show(lookN);
const LV = buildLevers(P.arm.children[0]); LV.forEach((v, i) => { if (v) { if (i > 1) { P.arm.add(v.o); v.o.scale.setScalar(1.2); v.tip *= 1.2; } v.o.visible = i === S.lever; } });
leverThumbs(); const VT = buildVault(LV); scene.add(VT.root); rig.add(VT.stands); const NS = buildNest(VT, LV[2].o); rig.add(NS.root); // 金库不跟着机台转
await progress(75);
const { root: room, parts: RM } = buildRoom(), SC = buildScenes(); room.add(SC.root); scene.add(room);
await progress(85);

const key = new THREE.SpotLight(0xffe2bd, 1200, 40, .42, .6, 2); key.position.set(-5, 14, 13); key.target.position.set(0, 3.2, 0);
key.castShadow = true; shadowSize(key, LITE ? 2048 : 3072); key.shadow.bias = -.0003; key.shadow.normalBias = .03; key.shadow.camera.near = 8; key.shadow.camera.far = 30;
const rimL = new THREE.SpotLight(0xff5a38, 700, 30, .7, .8, 2), rimR = new THREE.SpotLight(0x59d8c0, 420, 30, .7, .8, 2);
rimL.position.set(-9, 7, -3.5); rimR.position.set(9, 8, -3.5); rimL.target.position.set(0, 4, 0); rimR.target.position.set(0, 4, 0);
const back = new THREE.SpotLight(0xff9a60, 420, 30, .9, 1, 2); back.position.set(0, 1, -1.5); back.target.position.set(0, 9, -7);
const reelLight = new THREE.PointLight(0xffe0b0, 3.2, 7, 2); reelLight.position.set(0, yc + .4, F + 2.6);
const signLight = new THREE.PointLight(0xffd090, 9, 5, 2); signLight.position.set(0, 6.6, F + 2);
const winLight = new THREE.PointLight(0xffb040, 0, 12, 2); winLight.position.set(0, yc, F + 2.6);
if (LITE) key.shadow.autoUpdate = false;
scene.add(key, key.target, rimL, rimL.target, rimR, rimR.target, reelLight, ...(LITE ? [] : [signLight]), winLight, new THREE.HemisphereLight(0xffd9b0, 0x2a0a0a, .35));

// 幕布单独烤：只在颜色变化时重画一次
const bake = { scene: new THREE.Scene(), cam: new THREE.OrthographicCamera(-23, 23, 11, -11, .1, 40), key: '' };
bake.cam.position.set(0, 8, 12); bake.scene.environment = scene.environment; bake.scene.environmentIntensity = .72; bake.lights = [key, rimL, rimR, back].map(l => { const c = l.clone(); c.castShadow = false; c.target = l.target.clone(); bake.scene.add(c, c.target); return c; }); bake.scene.add(RM.bakeMesh, new THREE.HemisphereLight(0xffd9b0, 0x2a0a0a, .35));
function bakeCurtain(tag) { if (tag === bake.key) return; bake.key = tag; [key, rimL, rimR, back].forEach((l, i) => bake.lights[i].color.copy(l.color)); const old = renderer.getRenderTarget(); renderer.setRenderTarget(RM.curtainMap); renderer.render(bake.scene, bake.cam); renderer.setRenderTarget(old); }

/* ---------- 滚轮 ---------- */
const reelTex = reelTexture(), drumGeo = new THREE.CylinderGeometry(R, R, rw, 96, 1, true), ringGeo = new THREE.TorusGeometry(R, .035, 10, 96);
const drumMat = phys({ map: reelTex, roughness: .4, clearcoat: .6, clearcoatRoughness: .2, emissive: 0xffd9a0, emissiveMap: reelTex, emissiveIntensity: .04 });
{ // 圆柱贴图旋转 90 度，让格线横着走
  const uv = drumGeo.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i));
}
const haloMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 u;uniform float k,t;void main(){float r=length(u),a=atan(u.y,u.x);float g=exp(-r*r*4.5)+.35*exp(-r*r*3.)*(.5+.5*sin(a*12.+t*2.5));gl_FragColor=vec4(vec3(1.7,.95,.3)*g*k*smoothstep(1.,.6,r),1.);}' });
function streakTex(r) {
  const w = 128, s = 128, h = s * N, a = document.createElement('canvas'), b = document.createElement('canvas'); a.width = b.width = w; a.height = b.height = h; const x = a.getContext('2d'), y = b.getContext('2d');
  x.fillStyle = '#f7e8c6'; x.fillRect(0, 0, w, h); for (let i = 0; i < N; i++) x.drawImage(thumbC[M.STRIPS[r][(i * 5 + r) % 32]], -w * .09, (i - .09) * s, w * 1.18, s * 1.18);
  for (let i = 0; i < 40; i++) { const o = Math.round((i / 39 - .5) * s * 1.5); y.globalAlpha = 1 / (i + 1); for (const k of [-h, 0, h]) y.drawImage(a, 0, o + k); }
  const t = new THREE.CanvasTexture(b); t.colorSpace = THREE.SRGBColorSpace; t.wrapT = THREE.RepeatWrapping; return t;
}
const reels = [0, 1, 2].map(r => {
  const g = new THREE.Group(); g.position.set((r - 1) * pitch, yc, zc);
  const drum = new THREE.Mesh(drumGeo, drumMat); drum.rotation.z = Math.PI / 2; drum.receiveShadow = true;
  const spin = new THREE.Group(); spin.add(drum); for (const s of [-1, 1]) { const o = new THREE.Mesh(ringGeo, MAT.gold); o.rotation.y = Math.PI / 2; o.position.x = s * rw / 2; spin.add(o); }
  g.add(spin);
  const slots = Array.from({ length: 7 }, () => {
    const o = new THREE.Group(), model = new THREE.Group(), kinds = {};
    for (const n of names) { kinds[n] = symbolProto[n].clone(); kinds[n].traverse(o => o.receiveShadow = false); } // 窗框的硬影子不落在符号上； 用到哪个才挂上去
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.9), haloMat); halo.visible = false; halo.position.z = .1;
    o.add(model, halo); g.add(o); return { o, model, kinds, halo, idx: null, sym: null, pop: 0, popTo: 0, turn: 0 };
  });
  // 高速时换成一只贴着“糊掉的符号”的滚筒，又顺滑又省
  const map = streakTex(r), fast = new THREE.Mesh(drumGeo, new THREE.MeshStandardMaterial({ map, transparent: true, roughness: .5, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: .05 })); fast.rotation.z = Math.PI / 2; fast.scale.set(1 + .26 / R, .985, 1 + .26 / R); fast.visible = false; const fg = new THREE.Group(); fg.add(fast); g.add(fg);
  machine.add(g);
  return { fast, fg, r, g, spin, slots, p: M.rand(32), v: 0, mode: 'idle', target: 0, jolt: 0, last: 0, vmax: 21 };
});
{ const show = [2, 9, 5]; reels.forEach((q, r) => q.p = show[r]); }

const ovr = [new Map(), new Map(), new Map()], symAt = (r, i) => ovr[r].get(i) || M.at(r, i); // 羽毛和发威会临时改写某些格子
// 每种符号按自己的外形放大到刚好填满一格
const fit = {}; for (const n of names) { const b = new THREE.Box3().setFromObject(symbolProto[n]), w = b.max.x - b.min.x, h = b.max.y - b.min.y; fit[n] = { k: clamp(Math.min(1.17 / w, .96 / h), .92, 1.25), y: (b.max.y + b.min.y) / 2 }; }
function updateReel(q, dt) {
  if (q.mode === 'spin') { q.v = damp(q.v, q.vmax, q.v < 0 ? 16 : 9, dt); q.p += q.v * dt; }
  else if (q.mode === 'land') {
    if (q.slow && slamReq) { q.slow = false; q.v = q.v0 = 34; q.p = Math.max(q.p, q.target - 3 - (q.p % 1 ? 1 - q.p % 1 : 0)); } // 慢慢落的时候也能拍停
    const left = q.target - q.p, v = q.slow ? Math.max(2.4, Math.min(q.v, 1.9 * Math.sqrt(Math.max(left, 0)) + 1.6)) : 0;
    q.v = q.slow ? damp(q.v, v, 14, dt) : 10 + (q.v0 - 10) * Math.sqrt(clamp(left / 2.6)); q.p += q.v * dt; // 最后两格半顺着减速，再咬住
    if (q.p >= q.target) { q.p = q.target; q.mode = 'settle'; q.x = 0; q.vx = q.slow ? 3.4 : 5.6; q.v = 0; q.onLand(); }
  } else if (q.mode === 'settle') { // 砸停后的弹簧回弹
    const h = dt / 3; for (let i = 0; i < 3; i++) { q.vx += (-720 * q.x - 21 * q.vx) * h; q.x += q.vx * h; }
    q.p = q.target + q.x; if (Math.abs(q.x) < .0008 && Math.abs(q.vx) < .03) { q.p = q.target; q.mode = 'idle'; }
  }
  const c = Math.floor(q.p + .5);
  if (c !== q.last) { if (q.slow && q.v > 1 && q.v < 13) sfx.tick(); q.last = c; }
  q.jolt = Math.max(0, q.jolt - dt * 3.2);
  q.spin.rotation.x = q.p * DA + DA / 2;
  // 糊滚筒和真符号之间淡入淡出，看不出换了
  const fk = q.mode === 'spin' ? clamp((q.v - 9) / 5) : q.mode === 'land' && q.v > 9 ? clamp((q.target - q.p - 1.1) / 1.3) * clamp((q.v - 9) / 5) : 0; q.fast.visible = fk > .01; q.fast.material.opacity = fk * fk * (3 - 2 * fk); q.fg.rotation.x = q.spin.rotation.x;
  if (fk >= 1) { for (const s of q.slots) s.o.visible = false; return; }
  for (let i = c - 3; i <= c + 3; i++) {
    const s = q.slots[((i % 7) + 7) % 7], n = symAt(q.r, i);
    if (s.sym !== n) { if (s.sym) s.model.remove(s.kinds[s.sym]); s.model.add(s.kinds[n]); s.sym = n; }
    s.idx = i; const a = (i - q.p) * DA; s.o.visible = Math.abs(a) < 1.15; if (!s.o.visible) continue;
    s.pop = damp(s.pop, s.popTo, s.popTo ? 15 : 9, dt); const k = s.pop, rr = R + .15;
    s.o.position.set(0, Math.sin(a) * (rr + k * .02), Math.cos(a) * rr + k * (F + .34 - zc - Math.cos(a) * rr)); s.o.rotation.x = -a * (1 - k);
    const j = Math.sin(q.jolt * 26) * q.jolt * q.jolt * .16; const ft = fit[n], sz = ft.k * (1 + k * .16); s.model.scale.set(sz * (1 - j * .6), sz * (1 + j), Math.min(sz, 1.1));
    s.turn = s.popTo ? s.turn + dt * 3.4 : damp(s.turn, 0, 10, dt); s.model.rotation.y = Math.sin(s.turn) * .55 * k; s.model.rotation.z = Math.sin(s.turn * 2.1) * .07 * k; s.model.position.y = Math.abs(Math.sin(s.turn * 1.6)) * .06 * k - ft.y * sz * .9;
    s.halo.visible = k > .02;
  }
}
const slotAt = (r, row) => { const q = reels[r], i = q.target + 1 - row; return q.slots[((i % 7) + 7) % 7]; };

/* ---------- 中奖线光束 ---------- */
const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, k: { value: 0 } },
  vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: 'varying vec2 u;uniform float t,k;void main(){float y=abs(u.y*2.-1.),c=exp(-y*y*30.)*2.4+exp(-y*y*5.)*.5;float p=.65+.6*pow(.5+.5*sin(u.x*16.-t*14.),4.);gl_FragColor=vec4(vec3(1.,.55,.16)*c*p*k,1.);}' });
const beams = M.LINES.map(ln => {
  const y = ln.map(r => yc + (1 - r) * .97), pts = [[-1.92, y[0]], [-pitch, y[0]], [0, y[1]], [pitch, y[2]], [1.92, y[2]]], pos = [], uv = [], ix = [];
  pts.forEach(([x, yy], i) => { pos.push(x, yy - .16, F + .1, x, yy + .16, F + .1); uv.push(i / 4, 0, i / 4, 1); if (i) { const b = i * 2; ix.push(b - 2, b, b - 1, b, b + 1, b - 1); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const o = new THREE.Mesh(g, beamMat); o.visible = false; o.renderOrder = 5; machine.add(o); return o;
});

/* ---------- 拨动机台：有惯性，松手后会晃几下再站稳 ---------- */
const VIEW = { yaw: 0, pitch: 0, roll: 0, vy: 0, drag: null, dy: 0, dp: 0, ry: 0, rp: 0, slide: 0, jolt: 0, rest: 0, spin: 0 };
function updateView(dt) {
  const soft = (x, m) => m * Math.tanh(x / m), d = VIEW, h = dt / 4;
  if (d.drag) { if (!d.drag.swipe && !d.drag.bird) { d.ry = damp(d.ry, (d.dy - d.ly) / Math.max(dt, .004), 18, dt); d.rp = 0; } }
  else if (VA.on) { d.ry = d.rp = 0; d.dy = damp(d.dy, 0, 1.6, dt); d.dp = damp(d.dp, 0, 1.6, dt); } // 宝库里慢慢转回来，方便细看
  else for (let i = 0; i < 4; i++) { d.ry += (-30 * d.dy - 3.1 * d.ry) * h; d.dy += d.ry * h; d.rp += (-40 * d.dp - 7 * d.rp) * h; d.dp += d.rp * h; }
  d.ry = clamp(d.ry, -11, 11); d.ly = d.dy; const f = d.yaw;
  d.yaw = damp(d.yaw, soft(d.dy, 1.05), 24, dt); d.pitch = damp(d.pitch, soft(d.dp, .3), 20, dt); d.vy = damp(d.vy, (d.yaw - f) / Math.max(dt, .001), 16, dt);
  d.roll = damp(d.roll, soft(-d.vy * .022 * calm, .075), 13, dt); d.slide = soft(-d.vy * .16, .7);
  // 甩得猛：机台一震，金币跳起来，金雀吓一跳
  d.rest -= dt; if (Math.abs(d.vy) > 4.6 && d.rest < 0 && !VA.on) { d.rest = .8; d.jolt = clamp(Math.abs(d.vy) / 9, .4, 1); sfx.whoosh(); buzz(14); FX.kickV += Math.sign(d.vy) * 1.1; bird.hopV = 3.6; bird.flap = 1; reels.forEach(q => q.jolt = .35); for (let i = 0; i < 4; i++) setTimeout(() => sfx.coin(.7, rnd(-.6, .6)), 60 + i * 45); }
  rig.rotation.set(0, d.yaw + d.spin, 0);
}

/* ---------- 金币 ---------- */
const CN = LITE ? 260 : 420, coinMesh = new THREE.InstancedMesh(smallCoin(), MAT.gold, CN); coinMesh.receiveShadow = true; coinMesh.frustumCulled = false; coinMesh.count = 0; rig.add(coinMesh);
const TZ = F + .92, TX = 1.93, TD = .66, GX = 26, GZ = 9, pile = new Float32Array(GX * GZ), coins = [], m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), eu = new THREE.Euler(), v3 = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
for (let i = 0; i < CN; i++) { coins.push({ on: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), e: new THREE.Euler(), w: new THREE.Vector3(), cell: -1 }); coinMesh.setMatrixAt(i, m4.makeScale(0, 0, 0)); }
let coinI = 0, queue = [], lastRain = 0;
const cellOf = (x, z) => clamp(Math.floor((x + TX) / (2 * TX) * GX), 0, GX - 1) + GX * clamp(Math.floor((z - TZ + TD) / (2 * TD) * GZ), 0, GZ - 1);
function throwCoin(rain) {
  const c = coins[coinI = (coinI + 1) % CN]; coinMesh.count = Math.max(coinMesh.count, coinI + 1); if (c.cell >= 0) { pile[c.cell] = Math.max(0, pile[c.cell] - .05); c.cell = -1; }
  c.on = 1; c.rest = 0; c.in = !rain;
  if (rain) { c.p.set(rnd(-2.2, 2.2), 7, F + rnd(-.2, .5)); c.v.set(c.p.x * rnd(.2, 1.3), rnd(4, 9), rnd(1.4, 5.5)); }
  else { c.p.set(rnd(-.55, .55), rnd(.35, .62), F + .2); c.v.set(rnd(-2.6, 2.6), rnd(.8, 3), rnd(.8, 3.1)); }
  c.e.set(rnd(0, 6), rnd(0, 6), rnd(0, 6)); c.w.set(rnd(-16, 16), rnd(-9, 9), rnd(-16, 16));
}
function pay(n, dur, rain = 0) { for (let i = 0; i < n; i++) queue.push([T + dur * i / n, 0]); for (let i = 0; i < rain; i++) queue.push([T + dur * .7 * i / rain, 1]); queue.sort((a, b) => a[0] - b[0]); }
function updateCoins(dt) {
  const G = VIEW.slide * 13, stir = Math.abs(G) > 2.2 ? Math.abs(G) * dt * .5 : 0; // 歪着拿，盘里的金币往低处滑
  while (queue.length && queue[0][0] <= T) throwCoin(queue.shift()[1]);
  let dirty = false;
  coins.forEach((c, i) => {
    if (c.on === 2 && c.cell >= 0 && (VIEW.jolt || (stir && Math.random() < stir && c.p.x * Math.sign(G) < TX * .9))) {
      pile[c.cell] = Math.max(0, pile[c.cell] - .05); c.cell = -1; c.on = 1; c.rest = 0; const j = VIEW.jolt;
      c.v.set(G * .16 + rnd(-1, 1) * (.2 + j * 1.6), .5 + j * rnd(1.5, 4.5), rnd(-1, 1) * (.15 + j)); c.w.set(rnd(-6, 6) * (j + .2), 0, rnd(-6, 6) * (j + .2)); if (!j && Math.random() < .1) sfx.coin(.35, clamp(c.p.x / 4, -1, 1));
    }
    if (c.on !== 1) return; dirty = true; const h = Math.min(dt, .03);
    c.v.y -= 17 * h; c.v.x += G * h; c.p.addScaledVector(c.v, h); c.e.x += c.w.x * h; c.e.y += c.w.y * h; c.e.z += c.w.z * h;
    const inX = Math.abs(c.p.x) < TX, inZ = Math.abs(c.p.z - TZ) < TD, inside = inX && inZ;
    if (c.in && c.p.y < .42 && !inside) { if (!inX) { c.p.x = Math.sign(c.p.x) * TX * .995; c.v.x *= -.5; } if (!inZ) { c.p.z = TZ + Math.sign(c.p.z - TZ) * TD * .99; c.v.z *= -.45; } }
    else c.in = inside;
    if (!c.in && c.p.y < 1 && Math.abs(c.p.x) < 3 && c.p.z < F + 1.95 && c.p.z > F) { c.p.z += h * 3; }
    const cell = cellOf(c.p.x, c.p.z), rad = Math.hypot(c.p.x, c.p.z - .2), ground = c.in ? .2 + Math.min(pile[cell], .7) : rad < 5.55 ? -.33 : -.9;
    if (c.p.y < ground) {
      c.p.y = ground; const e = -c.v.y; if (e > .9) { sfx.coin(e / 6, clamp(c.p.x / 4, -1, 1)); if (c.in) { FX.squashV -= Math.min(.09, e * .014); FX.kickV += c.p.x * .012; } }
      c.v.y = e * .42; if (e < 1.1 && c.in && c.rest < 9) { // 堆高了就往低处滚
        const cx = cell % GX, cz = Math.floor(cell / GX); let bx = 0, bz = 0, lo = pile[cell] - .06; for (const [ax, az] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = cx + ax, z = cz + az; if (x < 0 || z < 0 || x >= GX || z >= GZ) continue; const h2 = pile[x + z * GX] + Math.random() * .01; if (h2 < lo) { lo = h2; bx = ax; bz = az; } }
        if (bx || bz) { c.rest++; c.v.set(bx * 1.5 + rnd(-.3, .3), 1.2, bz * 1.5 + rnd(-.3, .3)); m4.compose(c.p, qt.setFromEuler(c.e), one); coinMesh.setMatrixAt(i, m4); return; }
      }
      c.v.x *= .66; c.v.z *= .66; c.w.multiplyScalar(.6);
      if (e < 1.1) { c.on = 2; c.e.set(rnd(-.12, .12) + (c.in && pile[cell] > .08 ? rnd(-.35, .35) : 0), c.e.y, rnd(-.12, .12)); if (c.in) { c.cell = cell; pile[cell] += .05; } }
    }
    m4.compose(c.p, qt.setFromEuler(c.e), one); coinMesh.setMatrixAt(i, m4);
  });
  VIEW.jolt = 0;
  if (dirty) coinMesh.instanceMatrix.needsUpdate = true;
}

/* ---------- 火花与浮尘 ---------- */
const dot = (() => { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, '#fff'); g.addColorStop(.3, '#ffffff99'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c); })();
const SP = makeSparks(LITE ? 640 : 1100), burst = SP.burst; rig.add(SP.o); const foil = makeFoil(LITE ? 150 : 280); scene.add(foil.o);
const dg = new THREE.BufferGeometry(); { const a = []; for (let i = 0; i < 160; i++) a.push(rnd(-8, 8), rnd(0, 11), rnd(-4, 6)); dg.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
const dust = new THREE.Points(dg, new THREE.PointsMaterial({ size: .045, map: dot, color: new THREE.Color(1, .75, .5), opacity: .5, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(dust);
const coneMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { c: { value: new THREE.Color(1, .7, .42) }, k: { value: .11 } },
  vertexShader: 'varying float h;varying vec3 n,v;void main(){h=uv.y;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
  fragmentShader: 'varying float h;varying vec3 n,v;uniform vec3 c;uniform float k;void main(){gl_FragColor=vec4(c*k*pow(abs(dot(n,v)),2.5)*h*h,1.);}' });
const cones = [-1, 1].map(s => { const o = new THREE.Mesh(new THREE.CylinderGeometry(.25, 3.2, 15, 48, 1, true), coneMat); o.geometry.translate(0, -7.5, 0); o.position.set(s * 6, 13.5, -2.4); o.rotation.z = -s * .42; scene.add(o); return o; });

/* ---------- 砸屏大字 ---------- */
const ov = new THREE.Group(); ov.visible = false; scene.add(ov);
const rayMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, k: { value: 0 }, c: { value: new THREE.Color(1, .4, .08) } },
  vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec2 u;uniform float t,k;uniform vec3 c;void main(){float r=length(u),a=atan(u.y,u.x);float s=pow(.5+.5*sin(a*9.+t*.6),5.)*.8+pow(.5+.5*sin(a*14.-t*.42),9.)*.7+pow(.5+.5*sin(a*5.-t*.23),3.)*.25;
    float f=pow(max(0.,1.-r),1.5);vec3 l=c*s*f*1.25+mix(c,vec3(1.,.8,.5),.4)*exp(-r*r*22.)*.55;gl_FragColor=vec4(l,(1.-smoothstep(.55,1.,r))*k*.8);}` });
const rays = new THREE.Mesh(new THREE.PlaneGeometry(15, 15), rayMat); rays.position.z = -.7; ov.add(rays);
const bigShock = makeShock(); bigShock.o.scale.setScalar(8); bigShock.o.position.z = -.3; ov.add(bigShock.o);
const TINT = [[1.7, 1, .35], [1.8, 1.05, .35], [2, .7, .25], [1.7, .5, 1.5], [2.1, 1.5, .7]], PARTY = [[1.9, 1.1, .35], [1.9, .35, .3], [.3, 1.6, 1.1], [.4, .9, 2.1], [1.6, .45, 1.7]];
// 烟花：拖着尾巴升空，在机台后上方炸开
function fireworks(n, dur, tier) {
  for (let i = 0; i < n; i++) wait(.15 + dur * i / n + rnd(0, .12)).then(async () => {
    const x = (i % 2 ? 1 : -1) * rnd(.6, 3.6), y = rnd(6, 9), z = F - rnd(1, 3), c = PARTY[Math.random() * PARTY.length | 0]; sfx.rocket(); await tween(.38, k => { if (k < 1) burst(x * (.8 + .2 * k), 2 + (y - 2) * (1 - (1 - k) ** 2), z, 1, .8, [1.8, 1.3, .7], .3); });
    sfx.firework(); FX.pulse = Math.max(FX.pulse, .6); burst(x, y, z, LITE ? 42 : 70, 9 + tier, c, 1.3, { g: 3.2, size: 1.5 }); burst(x, y, z, 14, 4, [2, 2, 1.8], .6);
  });
}
const titles = {}, title = s => { if (!titles[s]) { const t = titles[s] = text3d(s, Math.min(2.15, 6.1 / s.length), { front: MAT.shout, back: MAT.wine, depth: .22, outline: .06, gap: .1 }); t.visible = false; ov.add(t); } return titles[s]; };
const numG = new THREE.Group(); ov.add(numG); const pool = {}; let numShown = '';
function setNum(n) {
  const s = n === null ? '' : typeof n === 'string' ? n : fmt(n); if (s === numShown) return; numShown = s; numG.children.forEach(c => c.visible = false);
  const used = {}, sz = Math.min(1.05, 5.6 / Math.max(1, s.length) / .7), list = [...s].map(ch => { const a = pool[ch] ||= []; const k = used[ch] = (used[ch] ?? -1) + 1; if (!a[k]) { a[k] = text3d(ch, 1, { front: MAT.shout, back: MAT.wine, depth: .2, outline: .05 }); numG.add(a[k]); } return a[k]; });
  const W = list.reduce((a, o) => a + o.userData.w + .09, 0) * sz; let x = -W / 2; for (const o of list) { const w = (o.userData.w + .09) * sz; o.visible = true; o.scale.setScalar(sz); o.position.set(x + w / 2, 0, 0); x += w; }
}
let curTitle = null;
async function slam(str, num, tier) {
  if (curTitle) curTitle.visible = false; const t = curTitle = title(str); t.visible = true; setNum(null); numG.position.set(0, -1.35, 0); t.position.set(0, .1, 0); ov.visible = true; rayMat.uniforms.k.value = 0; 
  FX.dim = 1; sfx.riser(.22);
  await tween(.2, k => { const e = k * k * k; t.scale.setScalar(5 - 4 * e); t.position.z = 5 * (1 - e); t.rotation.z = (1 - e) * .5; });
  sfx.boom(1 + tier * .15); sfx.choir(tier); hit(.85 + tier * .12, .1); FX.flash = .5 * calm; FX.ca = .7; bigShock.o.visible = true; bigShock.u.c.value.setRGB(...TINT[tier]); const { x: ox, y: oy, z: oz } = ov.position;
  tween(.8, k => bigShock.u.k.value = k).then(() => bigShock.o.visible = false); burst(ox, oy, oz + .3, 110, 13, TINT[tier], 1.2, { size: 1.5 }); foil.pop(30 + tier * 34, ox, oy - 1, oz, 9 + tier); fireworks(tier * 3, 1.2 + tier * .7, tier);
  if (tier > 2) for (let i = 1; i < tier; i++) wait(i * .5).then(() => { foil.pop(50, rnd(-2, 2), oy - 2, oz, 12); hit(.35); FX.pulse = 1; });
  tween(.55, k => { rayMat.uniforms.k.value = Math.min(1, k * 3); });
  spring(t, .32); if (num !== null) setNum(num);
}
function spring(o, a, s0 = 1) { return tween(.55, k => { const e = Math.exp(-k * 6) * Math.sin(k * 26) * a; o.scale.set(s0 * (1 + e), s0 * (1 - e * .8), s0); }); }
async function hideOv() { const t = curTitle; FX.dim = 0; await tween(.22, k => { const e = k * k; if (t) t.scale.setScalar(1 - e * .98); numG.scale.setScalar(1 - e * .98); rayMat.uniforms.k.value = 1 - k; }); ov.visible = false; if (t) t.visible = false; setNum(null); numG.scale.setScalar(1); }

/* ---------- 时间：顿帧、等待、补间 ---------- */
let T = 0, real = 0, freeze = 0; const waits = new Set(), tweens = new Set();
const wait = s => new Promise(r => waits.add({ t: T + s, r }));
const tween = (d, f) => new Promise(r => { tweens.add({ s: T, d, f, r }); f(0); });
const FX = { trauma: 0, ca: 0, flash: 0, dim: 0, dimV: 0, zoom: 0, zoomV: 0, freeV: S.free ? 1 : 0, kick: 0, kickV: 0, squash: 0, squashV: 0, win: 0, pulse: 0 };
const hit = (t, f = 0) => { FX.trauma = Math.min(1.3, FX.trauma + t); freeze = Math.max(freeze, f); };

/* ---------- 金雀 ---------- */
const B = P.bird, BU = B.userData, bird = { flap: 0, hop: 0, hopV: 0, look: 0, lookY: 0, tx: 0, ty: 0, next: 1, tense: 0, sad: 0, yaw: 0, act: 0, fx: 0, fy: 0, fz: 0, pet: 0, n: 0, last: -9 };
// 没人理它的时候：歪头、低头偷看滚轮、抖抖羽毛，久了打瞌睡
const rest = { t: 0, next: 6, k: '', d: 0, z: 0, x: 0, doze: false };
function idleBird(dt) {
  const b = bird, r = rest; if (busy || VA.on || b.act || VIEW.drag || L.drag || b.pet > 0) { if (r.doze) { r.doze = false; cheer(.3); } r.t = 0; r.next = 6; r.d = 0; r.k = ''; }
  else { r.t += dt; if (r.d > 0) r.d -= dt; else r.k = ''; if (r.t > 40 && !r.doze) { r.doze = true; r.next = r.t; } if (r.t > r.next) { if (r.doze) { talk('Zzz…', 2200); r.next = r.t + 7; } else { r.k = ['tilt', 'peek', 'fluff'][Math.random() * 3 | 0]; r.d = 1.7; r.s = Math.random() < .5 ? 1 : -1; r.next = r.t + rnd(5, 10); if (r.k === 'fluff') { b.flap = .5; const [x, y, z] = birdAt(); burst(x, y - .5, z + .3, 4, 1.4, [1.6, 1.1, .4], .9, { g: 1.6 }); } } } }
  r.z = damp(r.z, r.k === 'tilt' ? r.s * .34 : 0, 7, dt); r.x = damp(r.x, r.doze ? .2 + Math.sin(T * 1.5) * .05 : r.k === 'peek' ? .42 : 0, 6, dt);
}
function updateBird(dt) {
  idleBird(dt);
  const b = bird; b.next -= dt; const spinning = reels.findIndex(q => q.mode === 'spin' || q.mode === 'land');
  if (b.pet > 0) { b.pet -= dt; b.tx = Math.sin(T * 9) * .25; b.ty = .32; } else if (b.tense) { b.tx = .32; b.ty = .75; } else if (spinning >= 0) { b.tx = (spinning - 1) * .3; b.ty = .55; }
  else if (b.next < 0) { b.next = rnd(.8, 2.8); b.tx = rnd(-.7, .7); b.ty = rnd(-.15, .35); if (Math.random() < .12 && machine.visible) sfx.chirp(1); }
  b.look = damp(b.look, b.tx, 11, dt); b.lookY = damp(b.lookY, b.ty + b.sad * .3, 11, dt); b.sad = damp(b.sad, 0, .9, dt); b.flap = damp(b.flap, 0, .9, dt);
  b.hopV -= 26 * dt; b.hop += b.hopV * dt; if (b.hop < 0) { b.hop = 0; b.hopV = b.flap > .35 ? 3.2 : 0; }
  const f = Math.sin(T * 34) * b.flap, br = Math.sin(T * 2.4) * .015, tr = b.tense ? Math.sin(T * 60) * .015 : 0;
  BU.head.rotation.set(b.lookY, b.look + tr, b.look * .25 + Math.sin(T * 1.3) * .04); BU.head.position.y = 1.0 - b.sad * .1;
  BU.wings.forEach((w, i) => { const s = i ? 1 : -1; w.rotation.z = s * (.1 + b.flap * 1.25 + f * .7 + (b.tense ? .12 : 0)); });
  BU.tail.rotation.x = Math.sin(T * 3) * .06 + b.flap * .3 * Math.sin(T * 20);
  const sq = br - clamp(b.hopV * .015, -.06, .08) * (b.hop > 0 ? 1 : 0); BU.body.scale.set(1 - sq * .6 + b.sad * .03, 1 + sq - b.sad * .05, 1); BU.body.position.x = tr; B.position.set(b.fx, 7.39 + b.hop + b.fy, F - .9 + b.fz); B.rotation.y = b.look * .3 - VIEW.yaw * .45 + b.yaw; B.rotation.x = rest.x + (b.nod || 0); B.rotation.z = rest.z - VIEW.roll * .9 - clamp(VIEW.vy * .09, -.3, .3); if (Math.abs(VIEW.vy) > 2.6) b.flap = Math.max(b.flap, .55); // 站不稳就往回找平衡
}
const cheer = k => { bird.flap = Math.max(bird.flap, k); bird.hopV = 2 + k * 2.6; sfx.chirp(1 + Math.round(k * 3)); };

/* 点金雀：每次反应不一样；一直戳会生气；按住来回蹭是摸头 */
const talk = (t, ms = 1500) => { const e = $('bubble'); e.firstElementChild.textContent = t; e.hidden = false; bub.on = false; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(talk.t); talk.t = setTimeout(() => e.hidden = true, ms); };
// 气泡默认在头顶；上面放不下就挪到身旁，箭头始终指着金雀
const bub = { x: 0, y: 0, on: false };
function placeBubble(dt) {
  const e = $('bubble'), sp = e.firstElementChild, W = box.width, pj = (x, y) => { v3.set(x, y, 0).applyMatrix4(B.matrixWorld).project(camera); return [(v3.x * .5 + .5) * W, (.5 - v3.y * .5) * box.height]; };
  B.updateWorldMatrix(true, false); const h = pj(0, 2.05), m = pj(0, 1), r = Math.abs(pj(0, 0)[1] - m[1]) * .85 + 6, w = sp.offsetWidth, t = sp.offsetHeight, safe = 12;
  const mode = h[1] - t - 14 >= safe ? 'top' : m[0] + r + w + 12 + safe <= W ? 'right' : 'left', x = mode === 'top' ? h[0] : m[0] + (mode === 'right' ? r : -r), y = mode === 'top' ? h[1] : clamp(m[1], safe + t / 2, box.height);
  if (!bub.on || bub.mode !== mode) { bub.on = true; bub.mode = e.dataset.side = mode; bub.x = x; bub.y = y; } bub.x = damp(bub.x, x, 16, dt); bub.y = damp(bub.y, y, 16, dt);
  const s = mode === 'top' ? clamp(bub.x, safe + w / 2, W - safe - w / 2) - bub.x : 0; e.style.setProperty('--dx', s.toFixed(1) + 'px'); e.style.transform = `translate(${bub.x.toFixed(1)}px,${bub.y.toFixed(1)}px)`;
}
// 摇杆旁的小牌子：本事攒到第几次了
function placeCharge() {
  const e = $('charge'), on = !VA.on && !inFree && !EG.on; if (e.hidden === on) e.hidden = !on; if (!on) return; const n = S.lever, c = chV[n], k = n * 100 + c; if (e.k !== k) { e.k = k; const all = M.CHARGE[n]; e.innerHTML = `${M.LEVERS[n - 1].perk}<b class="num">${c}/${all}</b>`; e.style.setProperty('--p', c / (all - 1) * 100 + '%'); e.dataset.full = c >= all - 1; placeCharge.w = 0; }
  if (!placeCharge.w) placeCharge.w = e.offsetWidth; v3.set(home[0], home[1] - .4 * armK - .02, home[2]).applyMatrix4(machine.matrixWorld).project(camera); const x = clamp((v3.x * .5 + .5) * box.width, 10 + placeCharge.w / 2, box.width - 10 - placeCharge.w / 2), y = (.5 - v3.y * .5) * box.height; e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateX(-50%)`;
}
const one1 = a => a[Math.random() * a.length | 0], birdAt = () => [b0(), 8.4 + bird.fy, F - .5 + bird.fz], b0 = () => bird.fx;
async function poke() {
  const b = bird; if (b.act) return; b.n = T - b.last < 1.6 ? b.n + 1 : 1; b.last = T; const k = b.n >= 6 ? 'angry' : b.turn ? [ 'hop', 'spin', 'sing', 'fly'][b.turn % 4] : 'hop'; b.turn = (b.turn || 0) + 1; b.act = 1; buzz(12);
  try {
    if (k === 'hop') { cheer(.7); talk(one1(['啾！', '你好呀', '今天手气不错', '叫我干嘛']), 1400); burst(...birdAt(), 10, 3, [1.7, 1.1, .4], .6); await wait(.5); }
    if (k === 'spin') { sfx.whoosh(); talk(one1(['看我转圈', '呼呼呼']), 1400); b.flap = 1; b.hopV = 6; await tween(.75, k => b.yaw = (1 - (1 - k) ** 3) * Math.PI * 4); b.yaw = 0; b.hopV = 2.4; sfx.chirp(2); burst(...birdAt(), 16, 4, [1.7, 1.1, .4], .6); await wait(.25); }
    if (k === 'sing') { talk('♪ 啾啾啾～ ♪', 1600); sfx.sing(b.turn); for (let i = 0; i < 6; i++) { b.hopV = 2.2; const [x, y, z] = birdAt(); burst(x + rnd(-.3, .3), y + .2, z, 4, 1.6, one1(PARTY), .9, { g: -1.5, up: 1.2 }); await wait(.13); } await wait(.3); }
    if (k === 'fly') { sfx.whoosh(); talk('兜一圈！', 1500); let q = 0; await tween(1.9, k => { const a = k * Math.PI * 2, e = Math.sin(k * Math.PI); b.flap = 1; b.fx = Math.sin(a) * 2.3 * e; b.fz = (1 - Math.cos(a)) * 1.1 * e; b.fy = e * 1.25 + Math.sin(k * 30) * .06; b.yaw = Math.cos(a) * 1.1 * e; if (k * 24 > q) { q++; const [x, y, z] = birdAt(); burst(x, y - .4, z, 2, 1, [1.8, 1.2, .4], .8, { g: 1.5 }); } }); b.fx = b.fy = b.fz = b.yaw = 0; b.hopV = 2.5; sfx.chirp(3); hit(.12); }
    if (k === 'angry') { sfx.huff(); talk('哼！不理你了', 2000); b.n = 0; b.hopV = 3; await tween(.3, k => b.yaw = k * Math.PI); await wait(1.5); talk('……好啦', 1100); await tween(.4, k => b.yaw = Math.PI * (1 + k)); b.yaw = 0; cheer(.4); }
  } finally { b.act = 0; }
}
function petBird() { const b = bird; if (b.pet <= 0) talk(one1(['好舒服～', '再摸摸', '咕噜咕噜']), 1300); if (T - (b.pt || -9) > .32) { b.pt = T; sfx.purr(); const [x, y, z] = birdAt(); burst(x + rnd(-.4, .4), y + .4, z + .3, 3, 1, [2, .5, .7], 1, { g: -1.8, size: 1.3, up: .8 }); } b.pet = .5; }

/* ---------- 拉杆 ---------- */
let arm = P.arm; const L = { a: 0, v: 0, drag: false, fired: false, notch: 0, auto: false, snap: false, goal: 0, glow: 0, flash: 0, sv: 0, tail: -.18, idle: 3, at: [0, 0, 0] }, AMAX = 1.45, HUB = [3.37, 3, .5]; let btnT = 0, btn = 0;
const buzz = p => { try { navigator.vibrate?.(p); } catch { /* 不支持就算了 */ } };
const shock = makeShock(), trail = makeTrail(), bolt = makeBolt(); const fxG = new THREE.Group(); fxG.add(shock.o, trail.o, bolt.o); machine.add(fxG); trail.o.position.set(...HUB);
const hue = (V, k = 1) => { const m = Math.max(...V.spark); return V.spark.map(v => v / m * k); }; // 每款摇杆自己的光色
const VA = { on: false, tab: 'levers', lever: S.lever, skin: S.look, scene: S.scene, x: 0, dx: 0, dolly: 0 }, LN = () => VA.on && VA.tab === 'levers' ? VA.lever : S.lever; // 现在手里握着哪根
const tip = () => { const t = reach(), a = arm.rotation.x; return [HUB[0] - Math.sin(arm.rotation.z) * t, HUB[1] + Math.cos(a) * t, HUB[2] + Math.sin(a) * t]; };
// 摇杆装在哪：竖屏装正面右柱，横屏装侧面
let home = [3.37, 3, .5], armK = 1;
function seatArm(front) {
  P.seatFront.visible = front; P.seatSide.visible = !front; home = front ? [2.58, 3, F + .46] : [3.37, 3, .5]; armK = front ? .84 : 1;
  P.arm.position.set(...home); P.arm.scale.setScalar(armK); if (arm === P.arm) { HUB.splice(0, 3, ...home); trail.o.position.set(...HUB); }
}
/* 每根摇杆的外形取样：用来做触摸判定，也用来保证拉到底时不伸出屏幕 */
const verts = LV.map((v, n) => { if (!v) return null; const a = [], p = new THREE.Vector3(), o = v.o, m = new THREE.Matrix4(); o.updateMatrixWorld(true); const inv = P.arm.matrixWorld.clone().invert(); o.traverse(q => { const g = q.isMesh && q.geometry.attributes.position; if (!g) return; m.multiplyMatrices(inv, q.matrixWorld); for (let i = 0; i < g.count; i += 2) a.push(p.fromBufferAttribute(g, i).applyMatrix4(m).toArray()); }); return { a, b: new THREE.Box3().setFromPoints(a.map(q => new THREE.Vector3(...q))) }; });
let lean = 0;
function fitHit() { const { b } = verts[LN()], g = TOUCH ? .3 : .12; b.getCenter(hitArm.position); b.getSize(hitArm.scale); hitArm.scale.x += g * 2; hitArm.scale.y += g; hitArm.scale.z += g; hitArm.position.y += g * .3; }
function fitArm(w) { // 竖屏：支点往里收，下拉时杆身往里偏一点，四周至少留 10 像素
  lean = 0; if (!seatArm.v) return; const { a } = verts[S.lever], z0 = F + .46, half = z => Math.tan(camera.fov * Math.PI / 360) * camera.aspect * (camBase.z * .96 - z) * (1 - 20 / w); let x = 2.58;
  const over = (ang, rz) => { let m = -9; const c = Math.cos(ang), s0 = Math.sin(ang), cz = Math.cos(rz), sz = Math.sin(rz); for (const [px, py, pz] of a) { const X = px * cz - py * sz, Y = px * sz + py * cz, Z = Y * s0 + pz * c; m = Math.max(m, x + X * armK - half(z0 + Z * armK)); } return m; };
  x -= Math.max(0, over(-.18, 0)); for (let i = 2; i <= 8; i++) { const f = i / 8; let rz = 0; while (rz < .4 && over(-.18 + AMAX * f, rz) > 0) rz += .02; lean = Math.max(lean, rz / f); }
  home = [x, 3, z0]; P.seatFront.position.x = x; P.arm.position.set(...home); if (arm === P.arm) { HUB.splice(0, 3, ...home); trail.o.position.set(...HUB); }
}
const reach = () => LV[LN()].tip * (arm === P.arm ? armK : 1);
function wave(w, [x, y, z], V, size, d) { w.o.position.set(x, y, z); w.o.scale.setScalar(size); w.u.c.value.setRGB(...hue(V, 1.15)); w.o.visible = true; w.u.k.value = 0; const id = w.id = (w.id || 0) + 1; tween(d, k => { if (w.id === id) w.u.k.value = k; }).then(() => { if (w.id === id) w.o.visible = false; }); }
function strike() { // 拉到底的那一下
  const V = LV[LN()], t = tip(), [x, y, z] = t; sfx.leverHit(LN()); buzz([35, 25, 70]); hit(.42, .03); FX.kickV += 2.4; FX.squashV -= 1.9; FX.ca = Math.max(FX.ca, .2 * calm); FX.pulse = Math.max(FX.pulse, .7); L.glow = L.flash = 1; winLight.color.setRGB(...hue(V)); L.at = [x, y, z + .9];
  wave(shock, [x, y, z + .35], V, 1.7, .42);
  { const c = hue(V, 1.7); burst(x, y, z + .2, 34, 10, c, .75); burst(HUB[0], HUB[1], HUB[2] + .4, 12, 5, c, .5); } bird.hopV = 3.4; bird.flap = Math.max(bird.flap, .5);
  if (LN() === 2) { bolt.o.visible = true; bolt.strike(x, y, z + .3); let n = 0; tween(.5, k => { if (!n && k > .34) { n = 1; bolt.strike(x, y, z + .3); L.flash = Math.max(L.flash, .7); } bolt.u.grow.value = n ? 1 : clamp(k / .07); bolt.u.k.value = n ? .8 * Math.exp(-(k - .34) * 8) * (1 - k) * 1.5 : Math.exp(-k * 9); }).then(() => bolt.o.visible = false); }
  if (LN() === 5) for (let i = 0; i < 9; i++) wait(i * .035).then(() => burst(x - .25, y, z + .6, 9, 5, [1.9, .5 + i * .09, .08], .75, { g: -2.5, size: 1.9 - i * .1, up: 1.5 }));
}
function updateLever(dt) {
  const was = L.a; L.glow = damp(L.glow, 0, 3.4, dt); L.flash = damp(L.flash, 0, 7, dt);
  if (L.drag || L.auto) {
    L.v = 0; if (L.snap) { L.sv = Math.min(24, Math.max(L.sv, 3) + dt * LV[LN()].feel.drop); L.a = Math.min(AMAX, L.a + L.sv * dt); } else { L.sv = 0; L.a = damp(L.a, L.goal, LV[LN()].feel.follow, dt); } // 前半段有阻力，过了临界点越坠越快
    if (L.snap && L.a >= AMAX * .97 && was < AMAX * .97) { strike(); if (L.auto) { L.auto = L.snap = false; } }
  } else { L.sv = 0; const h = dt / 4; for (let i = 0; i < 4; i++) { L.v += (-LV[LN()].feel.k * L.a - LV[LN()].feel.c * L.v) * h; L.a += L.v * h; if (L.a < 0 && L.v < 0) { if (L.v < -3) { sfx.leverBack(); hit(.1); FX.kickV -= .5; } L.a = 0; L.v *= -.3; } } } // 弹回去会磕一下
  if (L.idle > 7 && !L.drag && !busy && !VA.on) { L.idle = 0; L.v = 2.1; L.glow = .8; } L.idle = L.drag || busy ? 0 : L.idle + dt; // 闲久了自己点点头，提醒可以拉
  const n = Math.floor(L.a / LV[LN()].feel.notch); if (n > L.notch && L.a > was) { const k = L.a / AMAX; sfx.ratchet(k, LN()); buzz(LN() === 2 ? 16 : 8); if (n % 2) burst(HUB[0], HUB[1] + .1, HUB[2] + .45, 2, 1.8 + k * 2, LV[LN()].spark, .3); } L.notch = Math.max(0, n);
  const cf = Math.max(L.a / AMAX, L.glow, VA.on ? 0 : chV[LN()] / (M.CHARGE[LN()] - 1)); for (const m of LV[LN()].glow) m.emissiveIntensity = m.userData.base * (1 + L.a * 1.1 + L.glow * 1.8) * (m.userData.step > cf ? .12 : 1); // 战锤的符文随蓄力一段段亮起来
  if (LN() === 5 && !L.drag && T > (L.puff || 0)) { L.puff = T + 2.6; const [x, y, z] = tip(); for (let i = 0; i < 5; i++) wait(i * .07).then(() => { if (LN() === 5) burst(x - .16, y - .02, z + .55, 1, .5, [.34, .24, .2], 1.5, { g: -.9, size: 4.5 }); }); } // 龙鼻子冒烟
  const sh = LV[LN()].feel.shiver * (L.drag ? clamp(L.a * 3) : 0); arm.rotation.x = -.18 + L.a + Math.sin(real * 95) * sh; arm.rotation.z = Math.sin(real * 71) * sh + (arm === P.arm ? lean * L.a / AMAX : 0) + (VA.on ? 0 : clamp(VIEW.vy * .035, -.22, .22));
  // 光轨的尾巴慢半拍跟上，甩得越快拖得越长
  L.tail = damp(L.tail, arm.rotation.x, 11, dt); { const w = Math.abs(arm.rotation.x - L.tail), V = LV[LN()], u = trail.u; trail.o.visible = w > .02; u.a0.value = L.tail; u.a1.value = arm.rotation.x; u.len.value = reach(); u.k.value = clamp(w * 1.5) * (L.snap || L.drag || L.auto ? 1 : .45); u.c.value.setRGB(...hue(V, 2.6)); }
  btn = damp(btn, btnT, 30, dt); P.button.position.z = .12 - btn * .09;
}
function setLever(n) { LV[S.lever].o.visible = false; S.lever = n; LV[n].o.visible = true; warmLever(n); L.auto = L.snap = true; fitArm(box.width); fitHit(); save(); }

/* ---------- 界面 ---------- */
let shownCredit = S.credit, busy = false, slamReq = false, skip = false, winTotal = 0, winShown = 0, phase = 'idle', force = null;
const ui = () => {
  $('bet').textContent = fmt(bet()); $('less').disabled = busy || S.free > 0 || S.bet === 0; $('more').disabled = busy || S.free > 0 || S.bet >= M.maxBet(S.skin);
  for (const [i, v] of [['turbo', S.turbo], ['sound', S.sound], ['music', S.music]]) $(i).setAttribute('aria-pressed', v);
  uiPower(); badge(); if (VA.on) renderVault(); $('free').hidden = !inFree; $('free').firstChild.textContent = `免费旋转，还剩 ${S.free} 次`;
};
const uiPower = () => { const n = M.skill(S.lv, 'power'), b = $('power'), full = n && S.energy >= n; b.hidden = !n || !(full || S.armed); if (!n) return; b.style.setProperty('--e', Math.min(1, S.energy / n) * 100 + '%'); b.dataset.on = S.armed ? 'armed' : full ? 'full' : ''; b.querySelector('small').textContent = S.armed ? '下把发动' : full ? '可发动' : `${S.energy}/${n}`; };
const say = t => $('say').textContent = t; let hintT; const hint = (t, keep, ms = 3200) => { const h = $('hint'); h.firstElementChild.textContent = t; h.style.opacity = 1; clearTimeout(hintT); if (!keep) hintT = setTimeout(() => h.style.opacity = 0, ms); };
let heatV = 0, held = 0, later = 0, rush = false, chV = [...S.ch]; const avail = () => S.credit - held; // held：这把赢了但还没演到的钱，先不显示也不能花；later 是其中排在最后才给的（金雀给的、金蛋里的）
const setHeat = h => { heatV = h; for (const k in P.multi) P.multi[k].visible = +k === M.HEAT[h]; };
let inFree = S.free > 0;

/* ---------- 一局流程 ---------- */
// 只有拉摇杆能开转。点滚轮、红按钮、空格只管拍停和跳过演出
function press() { if (EG.on) { if (EG.on === 1 && EG.pick < 0) EG.pick = Math.random() * 3 | 0; else skip = true; return; } if (phase === 'spin') { slamReq = true; return; } if (busy) { skip = rush = true; return; } hint('往下拉右边的摇杆开转'); if (!L.drag) { L.v = 2.4; L.glow = 1; } }
// 筹码不够押注就立刻补，一次 1 万，补到够为止
const GIFT = 10000;
function topUp() {
  if (busy || inFree || S.free > 0 || S.credit >= bet()) return; let n = 0; while (S.credit < bet()) { S.credit += GIFT; n++; }
  shownTo = S.credit; save(); ui(); cheer(1); pay(26, .7); for (let i = 0; i < 6; i++) setTimeout(() => sfx.coin(1, rnd(-.5, .5)), i * 70); hint(`筹码不够这一注，金雀送你 ${fmt(n * GIFT)}`); const c = $('credit'); c.classList.remove('gain'); void c.offsetWidth; c.classList.add('gain');
}
async function play() {
  if (busy) return; topUp(); busy = true; $('hint').style.opacity = 0; if (!S.pulled) { S.pulled = true; }
  try { let again; do { again = await round(); if (inFree || again) await wait(S.turbo ? .12 : .35); } while (inFree); }
  finally { busy = rush = false; held = later = 0; shownTo = S.credit; chV = [...S.ch]; phase = 'idle'; ui(); topUp(); }
}
// 宝藏库里的试拉：照样转、照样响，不花筹码也不给奖
async function trial() {
  if (busy) return; busy = true; slamReq = false; FX.win = 0; reels.forEach(q => q.slots.forEach(s => s.popTo = 0)); beams.forEach(b => b.visible = false); phase = 'spin'; sfx.spinStart(); wildReel = false;
  try {
    for (const q of reels) { Object.assign(q, { mode: 'spin', v: -5, slow: false, vmax: 21 }); await wait(.05); } await waitOr(.6);
    let st = M.spinStops(), n = 0; while (n++ < 60 && !M.evaluate(M.windowOf(st)).pay) st = M.spinStops(); const ev = M.evaluate(M.windowOf(st)); // 试玩多半给看一次三连
    for (const q of reels) { land(q, st[q.r], 4); await until(() => q.mode === 'settle' || q.mode === 'idle'); await waitOr(.15); }
    sfx.spinStop(); phase = 'show'; await wait(.1); if (ev.lines.length) { await triple(ev, 1); cheer(.6); await wait(.7); }
  } finally { reels.forEach(q => q.slots.forEach(s => s.popTo = 0)); beams.forEach(b => b.visible = false); FX.win = 0; phase = 'idle'; busy = false; ui(); }
}
async function round() {
  const free = inFree, B0 = bet(); slamReq = skip = rush = false; winTotal = winShown = 0; FX.win = 0;
  reels.forEach(q => q.slots.forEach(s => s.popTo = 0)); beams.forEach(b => b.visible = false);
  if (!free) S.credit -= B0; const f0 = force || {}; force = null;
  // 结果在这里一次算完并存好，后面全是演出。中途刷新、改设置都不会影响这一把
  const out = M.settle(S, B0, { stops: f0.stops, sure: f0.sure, full: !!(f0.zap || f0.sure?.perk || f0.sure?.slash) }), { ev, armed, heat0, heat, rev, fire, prize, jp, more, refund, bonus, gift } = out;
  const creditBefore = S.credit; held = prize + refund + bonus; later = bonus; S.credit += held; save(); wildReel = armed;
  shownTo = creditBefore; ui();
  if (out.pity) hint('保底到了，这把必中'); if (armed) { hint('金雀发威，中间整轮变百搭'); cheer(1); hit(.4, .05); sfx.fanfare(0); }
  // 起转：先往回一顿再甩出去
  phase = 'spin'; sfx.spinStart();
  for (const q of reels) { q.mode = 'spin'; q.v = -5; q.slow = false; q.vmax = 21; if (!S.turbo) await wait(.05); }
  await waitOr(S.turbo ? .18 : .7);
  const sus = M.suspense(out.firstWin);
  for (const q of reels) {
    if (q.r === 2 && sus && !slamReq) await anticipate(q, sus);
    land(q, out.first[q.r], q.slow ? 9 : 4); await until(() => q.mode === 'settle' || q.mode === 'idle');
    if (q.r < 2) await waitOr(S.turbo ? .03 : slamReq ? .045 : .17);
  }
  sfx.spinStop(); phase = 'show'; bird.tense = 0; FX.zoom = 0; setTense(false);
  await wait(.12);
  if (out.respin) { // 好运再转：第三轮再来一次
    const q = reels[2]; hint('好运再转，第三轮免费再来'); sfx.heat(2); cheer(.5); burst(pitch, yc, F + .4, 40, 5, [1, 2.4, 3.5], .7); await wait(.35);
    slamReq = false; phase = 'spin'; sfx.spinStart(); Object.assign(q, { mode: 'spin', v: -5, slow: false, vmax: 21 }); await waitOr(S.turbo ? .2 : .6);
    land(q, out.stops[2], 4); await until(() => q.mode === 'settle' || q.mode === 'idle'); sfx.spinStop(); phase = 'show'; await wait(.12);
  }
  if (out.slash) { // 斩击：差的那一格被一剑带到位
    const q = reels[2]; hint('斩击！一剑斩到位'); await ult(3); slash.o.visible = true; slash.o.position.set(pitch * .6, yc, F + .55); slash.o.rotation.z = -.5 * out.slash; tween(.45, k => slash.u.k.value = k).then(() => slash.o.visible = false); hit(.35, .05); await wait(.09);
    q.target += out.slash; q.x = -out.slash; q.vx = 0; q.mode = 'settle'; q.jolt = 1; burst(pitch, yc, F + .5, 40, 8, [.5, 1.8, 1.5], .7); sfx.stop(2, true); await wait(.3);
  }
  if (out.zap) { // 落雷
    const [r, row] = out.zap, x = (r - 1) * pitch, y = yc + (1 - row) * .97; hint('落雷！劈出一格百搭'); await ult(2, [x, y]); bolt.o.visible = true; bolt.strike(x, y, F + .5); bolt.u.grow.value = 1; sfx.thunder(); hit(.55, .05); wave(shock, [x, y, F + .5], LV[2], 1.5, .45); burst(x, y, F + .5, 50, 9, [.6, 1.2, 2.2], .8); FX.pulse = 1;
    ovr[r].set(reels[r].target + 1 - row, 'bird'); const s = slotAt(r, row); s.popTo = .8; tween(.5, k => bolt.u.k.value = Math.exp(-k * 5) * (k > .3 && k < .4 ? 1.6 : 1)).then(() => bolt.o.visible = false); await wait(.4); s.popTo = 0;
  }
  if (out.feather) await throwFeather(...out.feather);
  if (out.prank && !out.prank.tip) await prankMove(out.prank);
  if (sus && !ev.pay && !ev.free) { sfx.near(); bird.sad = 1; }
  if (!ev.free) reels.forEach(q => q.slots.forEach(s => s.popTo = 0));
  if (!ev.pay) { if (heat < heat0) { sfx.cool(); setHeat(heat); if (!sus) { bird.sad = .6; sfx.sad(); } } if (!ev.free) say('未中奖'); }
  if (refund) { hint(`老主顾：押注 ${fmt(B0)} 退给你`); await ult(1); held = later; pay(8, .3); for (let i = 0; i < 4; i++) sfx.coin(1, 0); shownTo = S.credit - held; await waitOr(.3); }
  if (ev.pay) await celebrate(ev, prize, jp, heat, B0, rev, fire);
  if (out.tip) await prankGift(out.prank, B0);
  if (ev.free) await freeIn(ev, free, more, gift, bonus);
  chV = [...S.ch]; if (out.last) await freeOut(out.won); if (out.fresh.length) found(out.fresh);
  return ev.pay > 0 || ev.free;
}
const until = f => new Promise(r => waits.add({ f, r }));
const waitOr = s => { const t = T + s; return until(() => T >= t || slamReq); };
let wildReel = false;
function land(q, stop, dist) {
  // 高速转动时画面是糊的，把位置接到离目标 dist 格处，看不出跳变
  const len = M.STRIPS[q.r].length, base = Math.ceil(q.p) + dist, tgt = base + ((stop - base) % len + len) % len, d = q.slow ? dist : slamReq ? 2 : dist;
  ovr[q.r].clear(); if (wildReel && q.r === 1) for (let k = 0; k < 3; k++) ovr[1].set(tgt + 1 - k, 'bird');
  q.p = tgt - d - (1 - (q.p % 1)); q.last = Math.floor(q.p + .5); q.target = tgt; q.mode = 'land'; if (!q.slow) q.v = q.v0 = Math.max(q.v, 20);
  q.onLand = () => {
    const hard = slamReq; sfx.stop(q.r, hard); hit(q.slow ? .55 : hard ? .42 : .26, q.slow ? .07 : hard ? .05 : .028); q.jolt = 1; FX.kickV += (q.r - 1) * .5 + .12; FX.squashV -= hard || q.slow ? 1.5 : .9; FX.ca = Math.max(FX.ca, hard ? .6 : .3);
    const x = (q.r - 1) * pitch; for (const y of [-1.35, 1.35]) burst(x, yc + y, F + .15, hard ? 16 : 9, hard ? 5 : 3.4, [3, 1.5, .5], .45);
    if (wildReel && q.r === 1) { sfx.boom(.9); hit(.6, .1); FX.flash = .4 * calm; burst(0, yc, F + .5, 110, 7, [4, 2.2, .6], .9); for (let k = 0; k < 3; k++) slotAt(1, k).popTo = .8; }
    sfx.spinLevel([.7, .4, 0][q.r]);
    for (let row = 0; row < 3; row++) { const s = slotAt(q.r, row); if (symAt(q.r, tgt + 1 - row) === 'egg') { s.popTo = .55; sfx.egg(q.r); } }
  };
}
const plumeObj = makeFeather(); plumeObj.visible = false; machine.add(plumeObj);
async function throwFeather(r, row) {
  const x = (r - 1) * pitch, y = yc + (1 - row) * .97; hint('金雀丢下一根幸运羽毛'); cheer(.8); plumeObj.visible = true; sfx.whoosh();
  await tween(S.turbo ? .25 : .5, k => { const e = k * k * (3 - 2 * k); plumeObj.position.set(x * e + Math.sin(k * 9) * .5 * (1 - k), 8 + (y - 8) * e, F - .6 + 1.7 * Math.sin(Math.min(1, k * 3.5) * Math.PI / 2)); plumeObj.scale.setScalar(2.4 - k * 1.2); plumeObj.rotation.set(k * 3, k * 9, -1.2 + Math.sin(k * 10) * .8); });
  plumeObj.visible = false; ovr[r].set(reels[r].target + 1 - row, 'bird'); const s = slotAt(r, row); s.popTo = .8; reels[r].jolt = .8; sfx.egg(r); hit(.35, .05); burst(x, y, F + .5, 50, 5, [4, 2.4, .8], .7); await wait(.22); s.popTo = 0;
}
async function anticipate(q, sus) {
  q.slow = true; FX.zoom = 1; FX.dim = .55; bird.tense = 1; setTense(true); sfx.spinLevel(.8);
  hint(sus === 'egg' ? '再来一颗金蛋' : `再来一个${M.SYM[sus].name}`, true);
  const n = S.turbo ? 2 : 4; q.vmax = 12; for (let i = 0; i < n && !slamReq; i++) { sfx.heart(i / n); FX.pulse = 1; hit(.1); await waitOr(.48); }
  $('hint').style.opacity = 0; if (slamReq) q.slow = false; FX.dim = 0;
}
const slash = makeSlash(), pillars = makePillars([-pitch, 0, pitch], F + .42, yc + 1.6, 9.5); slash.o.visible = false; machine.add(slash.o, pillars.o);
const GLOW = { bird: [2, 1.4, .4], seven: [2.1, .35, .3], gem: [.4, 1.1, 2.2], bell: [2, 1.2, .3], bar: [1.9, 1, .4], melon: [1.6, .5, .4], grape: [1.2, .4, 2], lemon: [2, 1.6, .3], cherry: [2.1, .3, .3] };
// 拍在机台前面的立体字，一次只留一个
let onText = null; function popText(o, d) {
  if (onText && onText !== o) onText.visible = false; onText = o; o.visible = true; const id = o.id2 = (o.id2 || 0) + 1;
  return tween(d, k => { if (o.id2 !== id || onText !== o) return; const a = Math.min(1, k / .13), z = Math.max(0, (k - .8) / .2), e = a < 1 ? 2.6 - 1.6 * a * a : 1 + Math.exp(-(k - .13) * 14) * Math.sin((k - .13) * 48) * .22; o.scale.setScalar(Math.max(.001, e * (1 - z * z)) * camBase.k); o.position.set(0, 5.35 + z * .6, F + 1.25); o.rotation.set(-.08, Math.sin(k * 9) * .16, (1 - a) * -.3); }).then(() => { if (o.id2 === id) o.visible = false; });
}
const tri = text3d('三连', 1.05, { front: MAT.shout, back: MAT.wine, depth: .2, outline: .06, gap: .08 }); tri.visible = false; machine.add(tri);
/* ---------- 摇杆大招：摇杆本尊飞进画面，配一块全屏光幕。返回时正好是打中的那一下 ---------- */
const CT = makeCurtain(); scene.add(CT.o); const UG = LV.map((v, i) => { if (!v) return null; const g = new THREE.Group(), o = i === 3 ? makeBlade() : v.o.clone(); o.visible = true; o.position.y = -(i === 3 ? .8 : v.tip); g.add(o); g.visible = false; machine.add(g); return g; });
const NAME = M.LEVERS.map(q => { const t = text3d(q.perk, q.perk.length > 2 ? .98 : 1.3, { front: MAT.shout, back: MAT.wine, depth: .2, outline: .06, gap: .08 }); t.visible = false; machine.add(t); return t; });
async function ult(n, at = [0, yc]) {
  const g = UG[n], u = CT.u, tb = S.turbo ? .65 : 1, id = ult.id = (ult.id || 0) + 1, z = F + 1.9, c = hue(LV[n], 1.7), fly = (d, f) => tween(d * tb, f); u.m.value = n; u.s.value = Math.random() * 9; CT.o.visible = calm === 1 && !eco && tier < TIERS().length - 1; // 最低画质和省电模式只留摇杆本尊，不铺光幕 g.visible = true; L.glow = 1;
  tween((n === 5 ? 1.25 : n === 1 ? 1.3 : 1.05) * tb, k => { if (ult.id !== id) return; u.k.value = k; u.t.value = T; u.a.value = camera.aspect; }).then(() => { if (ult.id === id) CT.o.visible = false; });
  const leave = f => fly(.32, k => { f?.(k); g.scale.setScalar(Math.max(.001, (1 - k * k) * 1.5)); }).then(() => g.visible = false); g.rotation.set(0, 0, 0); g.scale.setScalar(1.5);
  if (n === 1) { // 红球从天上弹下来
    sfx.leverHit(1); await fly(.36, k => { g.position.set(0, 9 - (9 - yc) * k * k, z); g.rotation.z = (1 - k) * 1.2; }); hit(.4, .05); sfx.boom(.5); burst(0, yc, z, 40, 8, c, .8); leave(k => { g.position.y = yc + Math.sin(k * 2.4) * 1.6; g.rotation.z = -k * 2; });
  } else if (n === 2) { // 战锤打着转砸向那一格
    sfx.whoosh(); sfx.riser(.5); const [x, y] = at; await fly(.55, k => { const e = k * k * k; g.position.set(x + (1 - e) * 1.4, y + (1 - e) * 5.2 + .2, z + (1 - e) * 1.2); g.rotation.z = (1 - e) * -7.4 + .35; g.scale.setScalar(1.1 + e * .7); }); sfx.leverHit(2); hit(.5, .06); burst(x, y, z, 44, 11, c, .8); leave(k => { g.position.y = y + .2 + k * 2.4; g.rotation.z = .35 - k * 1.5; });
  } else if (n === 3) { // 剑斜着划过屏幕，画面错开一道口子再合上
    sfx.slash(); g.rotation.z = Math.PI * 2 / 3; const cut = post.fin.cut.value, A = camera.aspect, l = Math.hypot(.5 * A, .866); await fly(.2, k => { const e = 1 - (1 - k) ** 2; g.position.set(-3.4 + 6.8 * e, yc - 2 + 4 * e, z); g.scale.setScalar(1.7); }); FX.flash = .35 * calm; hit(.3, .07); for (let i = -3; i < 4; i++) burst(i * .8, yc + i * .46, z, 7, 5, c, .6);
    tween(.55 * tb, k => cut.set(-.5 * A / l, .866 / l, 0, .034 * calm * (k < .08 ? k / .08 : Math.exp(-(k - .08) * 5) * (1 - k)))).then(() => cut.w = 0); g.visible = false;
  } else if (n === 4) { // 骷髅怼到脸上，轰一脚油门
    sfx.leverHit(4); await fly(.5, k => { const e = k * k; g.position.set(Math.sin(real * 80) * .05 * k, yc + .5 + Math.cos(real * 67) * .04 * k, z - 1 + e * 1.6); g.rotation.set(.1 - k * .2, .28 + Math.sin(k * 5) * .15, Math.sin(k * 30) * .05); g.scale.setScalar(.7 + e * 1.7); }); hit(.55, .05); FX.ca = .8 * calm; burst(0, yc + .4, z + .6, 60, 13, c, .7, { size: 1.3 }); leave();
  } else { // 赤金龙从左到右掠过滚轮，边飞边喷火
    sfx.flame(); sfx.leverHit(5); let m = 0; await fly(.85, k => { const x = -4.6 + 9.2 * k, y = yc + .3 + Math.sin(k * 7) * .5; g.position.set(x, y, z - .3); g.rotation.set(0, 1.75, -.35 + Math.cos(k * 7) * .25); g.scale.setScalar(1.75); if (k * 26 > m) { m++; burst(x + .8, y - .1, z, LITE ? 5 : 8, 5, [1.9, .5 + Math.random() * .6, .1], .7, { g: -3.5, size: 2.1, up: 1 }); } }); hit(.45, .04); g.visible = false;
  }
  popText(NAME[n - 1], S.turbo ? .7 : 1);
}

/* ---------- 金雀捣乱 ---------- */
const goldEgg = makeEgg(); goldEgg.visible = false; machine.add(goldEgg);
const flyTo = (x, y, z, d, yaw = 0, arc = .7) => { const b = bird, f = [b.fx, b.fy, b.fz, b.yaw]; sfx.whoosh(); return tween(S.turbo ? d * .6 : d, k => { const e = k * k * (3 - 2 * k), h = Math.sin(k * Math.PI) * arc; b.flap = 1; b.hop = b.hopV = 0; b.fx = f[0] + (x - f[0]) * e; b.fy = f[1] + (y - f[1]) * e + h; b.fz = f[2] + (z - f[2]) * e + h * .5; b.yaw = f[3] + (yaw - f[3]) * e; }); };
async function prankMove({ k, r, d, row, sym }) { // 啄一口、叼一排：在算奖之前改动滚轮
  const b = bird, out = 1.75; await until(() => !b.act); b.act = 1;
  try {
    if (k === 'peck') {
      hint('金雀捣乱！看它要干嘛'); sfx.chirp(2); await flyTo((r - 1) * pitch, yc - 6.55, out + .1, .55, r === 2 ? -2.2 : 2.2); // 转身对着滚轮
      const q = reels[r];
      for (let i = 0; i < 2; i++) { await tween(S.turbo ? .09 : .14, k => b.nod = Math.sin(k * Math.PI) * .95); sfx.peck(); q.jolt = .6; hit(.14); burst((r - 1) * pitch, yc + .7, F + .7, 8, 4, [2, 1.3, .5], .4); }
      q.target += d; q.x = -d; q.vx = 0; q.mode = 'settle'; q.jolt = 1; sfx.stop(r, true); hit(.3, .04); FX.squashV -= 1.2; hint(`啄了一口，第${'一二三'[r]}轮动了一格`);
    } else {
      hint('金雀捣乱！叼来一整排'); sfx.chirp(3); const y = yc + (1 - row) * .97 - 8.15; await flyTo(-2.5, y, out, .5, 1.2); let n = 0;
      await tween(S.turbo ? .4 : .62, k => { b.flap = 1; b.hop = b.hopV = 0; b.fx = -2.5 + 5 * k; b.fy = y + Math.sin(k * 14) * .08; while (n < 3 && b.fx > (n - 1) * pitch) { ovr[n].set(reels[n].target + 1 - row, sym); slotAt(n, row).popTo = .8; reels[n].jolt = .7; sfx.egg(n); burst((n - 1) * pitch, yc + (1 - row) * .97, F + .6, 26, 5, GLOW[sym], .7); n++; } }); hit(.2);
    }
    await Promise.all([flyTo(0, 0, 0, .5), wait(.2)]);
  } finally { Object.assign(b, { act: 0, fx: 0, fy: 0, fz: 0, yaw: 0, nod: 0, hopV: 2.4 }); reels.forEach(q => q.slots.forEach(s => s.popTo = 0)); }
}
async function prankGift({ k, tip }, B0) { // 下金蛋、金币雨：算完奖再给
  const b = bird, v = Math.round(tip * B0); await until(() => !b.act); b.act = 1;
  try {
    if (k === 'egg') {
      hint('金雀捣乱！它好像要下蛋'); talk('嘿……咻！', 1300); for (let i = 0; i < 2; i++) { b.hopV = 3.4; b.flap = .6; sfx.huff(); await wait(S.turbo ? .16 : .3); } sfx.egg(1); goldEgg.visible = true; goldEgg.scale.setScalar(1.7); let y0 = 7.2; const y1 = yc + .1;
      await tween(.42, k => { goldEgg.position.set(0, y0 + (y1 - y0) * k * k, F + 1.1); goldEgg.rotation.set(0, k * 3, k * .5); }); sfx.boom(.5); hit(.35, .04); await tween(.26, k => { goldEgg.position.y = y1 + Math.sin(k * Math.PI) * .35; goldEgg.rotation.z = .5 - k * .5; }); await tween(S.turbo ? .12 : .3, k => goldEgg.rotation.z = Math.sin(k * 40) * .1); sfx.crack(); goldEgg.visible = false; hit(.4, .05); FX.flash = .2 * calm; burst(0, y1, F + 1.2, LITE ? 50 : 80, 9, [2, 1.3, .4], .9, { size: 1.3 }); foil.pop(26, 0, y1, F + 1.2, 8);
    } else {
      hint('金雀捣乱！撒钱啦'); talk('接住！', 1300); let m = 0; pay(0, 1.1, LITE ? 60 : 90); await tween(S.turbo ? .8 : 1.35, k => { const a = k * Math.PI * 2, e = Math.sin(k * Math.PI); b.flap = 1; b.hop = b.hopV = 0; b.fx = Math.sin(a) * 2.1 * e; b.fz = (1 - Math.cos(a)) * .9 * e; b.fy = e * .9; b.yaw = Math.cos(a) * 1.1 * e; if (k * 16 > m) { m++; const [x, y, z] = birdAt(); burst(x, y - .5, z, 3, 2, [1.9, 1.3, .4], .8, { g: 5 }); sfx.coin(.8, clamp(x / 4, -1, 1)); } });
    }
    sfx.tada(); cheer(1); hint(`${k === 'egg' ? '金蛋里有' : '金币雨撒了'} ${fmt(v)} 筹码`); pay(Math.min(40, 10 + tip * 3), .6); await bonusIn(v, S.turbo ? .3 : .6); await waitSkip(S.turbo ? .1 : .3);
  } finally { Object.assign(b, { act: 0, fx: 0, fy: 0, fz: 0, yaw: 0 }); goldEgg.visible = false; }
}

/* ---------- 砸金蛋 ---------- */
const EG = { on: 0, pick: -1 };
function nestScene(on) {
  EG.on = on ? 1 : 0; machine.visible = coinMesh.visible = room.visible = !on; cones.forEach(c => c.visible = !on && sceneN === 1); dust.visible = !on && sceneN === 1; VT.root.visible = NS.root.visible = on; NS.reset(); FX.zoomV = 0;
  $('nest').hidden = !on; $('hud').hidden = on; $('hint').style.opacity = 0; $('bubble').hidden = true; VIEW.dy = VIEW.dp = VIEW.yaw = VIEW.ry = 0; resize(); key.shadow.needsUpdate = true;
}
const eggAt = i => { v3.set(NS.eggs[i].x, 2.1, NS.eggs[i].z).applyMatrix4(rig.matrixWorld).project(camera); return [(v3.x * .5 + .5) * box.width, (.5 - v3.y * .5) * box.height]; };
const eggTap = (x, y) => { if (EG.on !== 1 || EG.pick >= 0) return; let b = -1, d = Math.max(90, box.width * .2); for (let i = 0; i < 3; i++) { const p = eggAt(i), q = Math.hypot((p[0] - x) * 1.4, p[1] - y); if (q < d) { d = q; b = i; } } if (b >= 0) { EG.pick = b; sfx.click(); buzz(12); } };
async function smash(gift, cash) {
  EG.pick = -1; sfx.door(); await veil(() => nestScene(true)); rush = false; say('点一颗金蛋砸开'); const t0 = T, auto = S.turbo ? 4 : 8, m = NS.mallet; await until(() => EG.pick >= 0 || T - t0 > auto); const i = EG.pick >= 0 ? EG.pick : Math.random() * 3 | 0, q = NS.eggs[i], s = i === 2 ? -1 : 1; EG.on = 2; $('nest').hidden = true;
  m.visible = true; m.position.set(q.x + s * 2.3, 2.35, q.z + .5); sfx.whoosh(); await tween(S.turbo ? .3 : .46, k => { const a = k < .5 ? -.2 - .6 * Math.sin(k * Math.PI) : -.8 + 2.1 * ((k - .5) / .5) ** 3; m.rotation.z = s * a; });
  sfx.crack(); sfx.leverHit(2); buzz([30, 20, 60]); hit(.8, .09); FX.flash = .4 * calm; FX.ca = .5 * calm; NS.crack(i, LITE ? 28 : 46, 6); burst(q.x, 2.3, q.z + .4, 90, 11, [2, 1.3, .4], 1, { size: 1.4 }); foil.pop(50, q.x, 2, q.z + .3, 9); tween(.3, k => { m.rotation.z = s * (1.3 - k * 1.1); m.position.y = 2.35 + k * 1.4; }).then(() => m.visible = false);
  const put = (g, j, k0, y) => { const o = NS.show(g, j, 1), e = NS.eggs[j]; tween(.45, k => { const a = 1 + Math.exp(-k * 6) * Math.sin(k * 24) * .3; o.scale.setScalar(k0 * Math.min(1, k * 7) * a); o.position.set(e.x, y + .5 * (1 - (1 - k) ** 3), e.z + .45); }); };
  put(`${gift.n}次`, i, 1.12, gift.cash ? 2.45 : 1.9); if (gift.cash) put(`${gift.cash}倍`, i, .84, 1.35); sfx.tada(); sfx.choir(gift.n > 8 || gift.cash ? 3 : 1); hint(`砸中 ${gift.n} 次免费旋转${gift.cash ? `，外加 ${fmt(cash)} 筹码` : ''}`, true); await wait(S.turbo ? .4 : .8);
  const rest = M.GIFTS.filter(g => g !== gift && !(g.n === gift.n && !gift.cash && g.cash)).sort(() => Math.random() - .5); let c = 0; for (let j = 0; j < 3; j++) if (j !== i) { const g = rest[c++ % rest.length]; sfx.crack(); NS.crack(j, 12, 3); hit(.15); put(`${g.n}次`, j, .66, g.cash ? 2.1 : 1.7); if (g.cash) put(`${g.cash}倍`, j, .5, 1.4); await wait(.14); }
  if (cash) { foil.pop(60, 0, 2, 2, 11); await bonusIn(cash, .8); } await waitSkip(S.turbo ? .8 : 1.5); await veil(() => nestScene(false));
}
// 三连：三个格子依次砸亮，光柱跟着拔起，最后“三连”拍出来
async function triple(ev, heat) {
  const q = S.turbo ? .05 : .1; tween(.18 + q * 2, k => beamMat.uniforms.k.value = .2 + 2.4 * k).then(() => tween(.3, k => beamMat.uniforms.k.value = 2.6 - 1.9 * k)); for (const l of ev.lines) beams[l.id].visible = true; FX.win = 1;
  for (let i = 0; i < 3; i++) {
    const L0 = ev.lines[0], c = GLOW[L0.sym], p = pillars.list[i]; p.u.c.value.setRGB(...c); p.u.y.value = .5 + (((1 - L0.cells[i]) * .97) - 1.6) / 9.5; p.o.visible = true; const id = p.id = (p.id || 0) + 1; tween(.95, k => { if (p.id === id) { p.u.k.value = k; p.u.t.value = T; } }).then(() => { if (p.id === id) p.o.visible = false; });
    for (const l of ev.lines) { const y = yc + (1 - l.cells[i]) * .97; slotAt(i, l.cells[i]).popTo = 1; reels[i].jolt = .7; burst((i - 1) * pitch, y, F + .6, LITE ? 16 : 26, 7, GLOW[l.sym], .8, { size: 1.2 }); }
    sfx.tri(i, heat); hit(.16 + i * .1, i === 2 ? .06 : .02); FX.pulse = .5 + i * .25; FX.kickV += (i - 1) * .7; await wait(q);
  }
  FX.squashV -= 1.8; foil.pop(18, 0, yc + .5, F + 1, 7); 
  popText(tri, S.turbo ? .7 : 1.15);
}
async function celebrate(ev, prize, jp, heat, B0, rev, fire) {
  const ratio = prize / B0, tier = jp ? 4 : ratio >= 80 ? 3 : ratio >= 25 ? 2 : ratio >= 8 ? 1 : 0;
  await triple(ev, heat); setHeat(heat); FX.pulse = 1; spring(P.medal, .3 + heat * .06); if (heat > 1) { sfx.heat(heat); burst(0, 5.78, F + .4, 20 * heat, 4 + heat, [1.9, .7, .25], .7); hit(.1 * heat); }
  sfx.win(heat, Math.min(9, 3 + Math.ceil(ratio))); cheer(clamp(.3 + ratio / 20)); say(`赢得 ${fmt(prize)}${heat > 1 ? `，${M.HEAT[heat]} 倍` : ''}`);
  const names2 = [...new Set(ev.lines.map(l => M.SYM[l.sym].name))].join('、'); hint(`${names2}三连${ev.lines.some(l => l.wild) ? '，金雀顶替' : ''}${heat > 1 ? `，热度 ×${M.HEAT[heat]}` : ''}`);
  if (rev) { hint(`狂飙！热度直接冲到 ×${M.HEAT[heat]}`); await ult(4); await wait(.25); }
  if (fire) { hint('龙焰！奖金翻倍'); await ult(5); for (let i = 0; i < 12; i++) wait(i * .04).then(() => { for (const x of [-1.9, 1.9]) burst(x, 2.1 + i * .3, F + .7, 7, 3.5, [1.9, .6 + i * .05, .1], .8, { g: -4, size: 2, up: 2.5 }); }); hit(.4, .04); await wait(.35); }
  if (!tier) { pay(Math.min(36, 5 + Math.ceil(ratio * 5)), .55); await countTo(prize, S.turbo ? .3 : .65); await waitSkip(S.turbo ? .1 : .4); return; }
  await wait(.45);
  const names3 = ['', '大赢', '狂赢', '暴赢', '头奖']; if (tier > 1) { FX.zoom = 1; FX.dim = .7; sfx.riser(.7); bird.tense = 1; for (let i = 0; i < 4; i++) { hit(.12 + i * .08); FX.pulse = 1; await wait(.16); } FX.zoom = 0; bird.tense = 0; } // 先屏住一口气
  await slam(names3[tier], 0, tier); sfx.fanfare(tier); cheer(1);
  pay(50 + tier * 35, 1.4 + tier * .5, 30 + tier * 55); skip = false;
  await countTo(prize, 1.3 + tier * .8, true); sfx.boom(.6); sfx.choir(tier); hit(.5, .06); FX.flash = .2 * calm; spring(numG, .3); burst(0, ov.position.y - 1.2, ov.position.z + .3, 90, 11, TINT[tier], 1, { size: 1.4 }); foil.pop(40 + tier * 20, 0, ov.position.y - 2, ov.position.z, 11); fireworks(tier * 2, 1, tier); if (tier > 2) pay(30, 1, 90);
  await waitSkip(1.1 + tier * .4); await hideOv();
}
async function countTo(v, d, big) {
  const t0 = T; let last = 0; skip = false; held = later;
  await until(() => { const k = skip ? 1 : clamp((T - t0) / d), e = 1 - (1 - k) ** 2; winShown = v * e; if (big) { setNum(Math.floor(winShown)); numG.scale.setScalar(1 + .06 * Math.abs(Math.sin(T * 22)) * (1 - k)); } shownTo = S.credit - later - v * (1 - e); if (T - last > .055 && k < 1) { sfx.count(k); last = T; } return k >= 1; });
  winShown = v; shownTo = S.credit - later; if (big) setNum(v);
}
// 金雀给的和金蛋里的筹码，单独数一遍
async function bonusIn(v, d) { const w0 = winShown, t0 = T; let last = 0; later = held = 0; skip = false; await until(() => { const k = skip ? 1 : clamp((T - t0) / d); winShown = w0 + v * k; shownTo = S.credit - v * (1 - k); if (T - last > .055 && k < 1) { sfx.count(k); last = T; } return k >= 1; }); }
const waitSkip = s => { const t = T + s; skip = false; return until(() => T >= t || skip); };
async function freeIn(ev, again, more, gift, cash) {
  ev.eggs.forEach((row, r) => slotAt(r, row).popTo = 1); for (let i = 0; i < 3; i++) { sfx.egg(i); FX.pulse = 1; hit(.25, .03); burst((i - 1) * pitch, yc + (1 - ev.eggs[i]) * .97, F + .5, 30, 5, [4, 2.4, .8], .8); await wait(.22); }
  if (gift) await smash(gift, cash);
  inFree = true; setFree(true); ui(); await slam('免费旋转', '+' + more, 2); sfx.fanfare(1); cheer(1); say(`进入免费旋转，共 ${S.free} 次`); await waitSkip(1.9); await hideOv(); await wait(.2);
}
async function freeOut(won) {
  await wait(.3); await slam('免费大赢', 0, 2); sfx.fanfare(2); pay(60, 1.4, won > bet() * 5 ? 90 : 20);
  const t0 = T; skip = false; await until(() => { const k = skip ? 1 : clamp((T - t0) / 1.4); setNum(Math.floor(won * (1 - (1 - k) ** 2))); return k >= 1; }); setNum(won); hit(.4, .05); sfx.boom(.5); spring(numG, .25);
  await waitSkip(1.6); await hideOv(); inFree = false; setFree(false); setHeat(0); sfx.cool(); save(); ui();
}

/* ---------- 每帧更新 ---------- */
let frameN = 0, shownTo = S.credit; const post = buildPost(renderer, scene, camera, LITE), bulbC = new THREE.Color(), colA = new THREE.Color(), px = { x: 0, y: 0, tx: 0, ty: 0 };
const camBase = { z: 20, y: 4.9, ty: 4.2, x: .3, off: 0 };
const warm = { cur: new THREE.Color(0x6d0713), key: new THREE.Color(), l: new THREE.Color(), r: new THREE.Color(), back: new THREE.Color(), glow: new THREE.Color(1.0, .5, .17) },
  cool = { cur: new THREE.Color(0x2c0a5c), key: new THREE.Color(0xffd9f0), l: new THREE.Color(0xff2fa8), r: new THREE.Color(0x30b8ff), back: new THREE.Color(0xc060ff), glow: new THREE.Color(.7, .28, 1.2) };
// 换场景：背景、地面、灯光颜色、雾和音乐一起换。同一时间只有一处场景在画
let sceneN = 0; function setScene(n) {
  if (sceneN === n) return; sceneN = n; const m = MOODS[n], th = n === 1; RM.theater.visible = RM.lamps.visible = dust.visible = th; cones.forEach(c => c.visible = th && !VA.on); SC.show(n); scene.background.setHex(m.bg); scene.fog.color.setHex(m.fog); for (const k of ['key', 'l', 'r', 'back']) warm[k].setHex(m[k]); setStyle(n); bake.key = ''; key.shadow.needsUpdate = true;
}
function update(dt0) {
  real += dt0; let dt = dt0; if (freeze > 0) { freeze -= dt0; dt = dt0 * .04; }
  T += dt * (phase === 'show' ? rush ? 4 : S.turbo ? 1.7 : 1 : 1); // 点一下跳过：剩下的演出四倍速走完
  for (const w of [...waits]) if (w.f ? w.f() : T >= w.t) { waits.delete(w); w.r(); }
  for (const t of [...tweens]) { const k = clamp((T - t.s) / t.d); t.f(k); if (k >= 1) { tweens.delete(t); t.r(); } }
  updateView(dt0); updateLever(dt); reels.forEach(q => updateReel(q, q.mode === 'spin' || q.mode === 'land' ? dt0 : dt)); /* 顿帧只停住砸下来的那一轮，别的轮子照转 */ updateCoins(dt); SP.update(dt); foil.update(dt, T); updateBird(dt);
  FX.trauma = Math.max(0, FX.trauma - dt0 * 2.1); FX.ca = damp(FX.ca, 0, 7, dt0); FX.flash = damp(FX.flash, 0, 11, dt0); FX.dimV = damp(FX.dimV, FX.dim, 9, dt0); FX.zoomV = damp(FX.zoomV, Math.max(FX.zoom, busy && !ov.visible && !EG.on ? .16 : 0), FX.zoom ? 1.7 : 4, dt0); FX.freeV = damp(FX.freeV, inFree ? 1 : 0, 2.4, dt0); FX.pulse = damp(FX.pulse, 0, 5, dt);
  FX.kickV += (-260 * FX.kick - 12 * FX.kickV) * dt; FX.kick += FX.kickV * dt; FX.squashV += (-420 * FX.squash - 17 * FX.squashV) * dt; FX.squash += FX.squashV * dt;
  machine.rotation.z = -(FX.kick * .035 + L.a * .012) * calm + VIEW.roll * .5; machine.scale.set(1 - FX.squash * .1, 1 + FX.squash * .2, 1);
  // 灯光情绪
  const f = FX.freeV, d = 1 - FX.dimV * .72, W = P.tubeMat.uniforms; key.color.lerpColors(warm.key, cool.key, f); key.intensity = 1200 * (1 - FX.dimV * .55); rimL.color.lerpColors(warm.l, cool.l, f); rimR.color.lerpColors(warm.r, cool.r, f); rimL.intensity = 700 * (1 + f * .6); back.color.lerpColors(warm.back, cool.back, f); back.intensity = 420 * d; UP.update(T, bird.flap, lookN); warm.cur.set(look.curtain); RM.curtain.color.lerpColors(warm.cur, cool.cur, f); RM.swag.color.copy(RM.curtain.color); RM.curtainShow.color.setScalar(1 - FX.dimV * .66); SC.update(sceneN, real, post.rt.height / 2); if ((++frameN % 3 === 0 || !bake.key) && sceneN === 1) bakeCurtain(lookN + ':' + f.toFixed(2)); if (LITE && frameN % (L.a > .01 || Math.abs(VIEW.vy) > .1 ? 2 : busy ? 3 : 5) === 0) key.shadow.needsUpdate = true; RM.globe.emissive.lerpColors(warm.glow, cool.glow, f).multiplyScalar(d); RM.halo.color.setRGB(1 - f * .3, 1 - f * .4, 1 + f * 1.6).multiplyScalar(d); scene.environmentIntensity = .72 * (1 - FX.dimV * .35); coneMat.uniforms.k.value = .11 * d + f * .08; coneMat.uniforms.c.value.lerpColors(warm.back, cool.back, f);
  if (L.flash > .02 && !FX.win && !ov.visible) { winLight.position.set(...L.at); winLight.intensity = 4 * L.flash * L.flash; } else { winLight.position.set(0, yc, F + 2.6); winLight.color.set(0xffb040); if (ov.visible) winLight.position.set(Math.sin(T * 2.4) * 4.2, ov.position.y + .7, ov.position.z + 1.7); winLight.intensity = damp(winLight.intensity, (ov.visible ? 13 : FX.win * 7) * (1 + .3 * Math.sin(T * 14)), 10, dt); } reelLight.intensity = 3.2 + FX.pulse * 9;
  const lv = [0, .25, .5, .75, 1.05][heatV]; W.level.value = damp(W.level.value, lv, lv ? 6 : 2.6, dt); W.time.value = T; W.pulse.value = FX.pulse; W.free.value = f;
  haloMat.uniforms.t.value = T; haloMat.uniforms.k.value = .5; beams.forEach(b => b.material.visible = !ov.visible); beamMat.uniforms.t.value = T; rayMat.uniforms.t.value = T; rayMat.uniforms.c.value.setRGB(1 - f * .3, .4 - f * .25, .08 + f * .8);
  const speed = phase === 'spin' ? 16 : FX.win ? 11 : 4; for (let i = 0; i < P.bulbs.count; i++) { const o = FX.win ? (Math.floor(T * 8) + i) % 2 : ((i - T * speed) % 4 + 4) % 4 < 1.3 ? 1 : 0; bulbC.setRGB(2.6, 1.35, .45).lerp(colA.setRGB(1.2, .8, 3), f).multiplyScalar(o ? 1.15 : .16); P.bulbs.setColorAt(i, bulbC); } P.bulbs.instanceColor.needsUpdate = true;
  P.btnMat.emissiveIntensity = phase === 'idle' ? .22 + .16 * Math.sin(T * 4) : phase === 'spin' ? .5 : .06;
  P.lineLamps.forEach((o, i) => o.material.emissiveIntensity = beams.some((b, n) => b.visible && M.LINES[n][i < 3 ? 0 : 2] === (i % 3)) ? 3 : .2);
  room.rotation.y = 0; dust.rotation.y = Math.sin(T * .05) * .3; dust.position.y = Math.sin(T * .2) * .3; cones[0].rotation.z = .42 + Math.sin(T * .4) * .06; cones[1].rotation.z = -.42 + Math.cos(T * .37) * .06;
  // 数字
  shownCredit = Math.abs(shownTo - shownCredit) < 1 ? shownTo : damp(shownCredit, shownTo, 16, dt0); const cs = fmt(shownCredit); if ((frameN & 1 || shownCredit === shownTo) && $('credit').textContent !== cs) $('credit').textContent = cs; if (frameN % 3 === 0 || !busy) P.win.set(fmt(winShown)); P.jack.set(fmt(S.jack * bet()));
  updateVault(dt0); if (NS.root.visible) NS.update(dt, T, EG.on === 1);
  // 镜头
  px.x = damp(px.x, px.tx, 4, dt0); px.y = damp(px.y, px.ty, 4, dt0); const z = FX.zoomV, sh = FX.trauma ** 2 * calm, n = s => Math.sin(real * 47 * s + s * 9) * .6 + Math.sin(real * 83 * s) * .4;
  const dist = (camBase.z + VA.dolly * 9) * (1 - z * .24) * (1 + Math.abs(Math.sin(VIEW.yaw)) * .07), pc = VIEW.pitch > 0 ? VIEW.pitch : VIEW.pitch * .45, still = VIEW.drag ? 0 : 1;
  camera.position.set(camBase.x - (VA.on ? 0 : Math.sin(VIEW.yaw) * 1.9 * calm) + px.x * .6 * still + n(1) * sh * .34, camBase.y + px.y * .5 * still + n(1.13) * sh * .34 - z * .35 + Math.sin(pc) * dist, dist * Math.cos(pc)); camera.lookAt(camBase.x * (1 - z) + n(.9) * sh * .1, camBase.ty * (1 - z) + (yc + camBase.off) * z + n(1.07) * sh * .1, 0); camera.rotation.z += n(.83) * sh * .022;
  ov.position.set(camBase.x * .6, 4.7 + camBase.off * .5, F + 2.4); ov.lookAt(camera.position); ov.scale.setScalar(camBase.k); rays.rotation.z = T * .1;
  if (!$('bubble').hidden) placeBubble(dt0); placeCharge();
  // 滚轮模糊的屏幕区域
  camera.updateMatrixWorld(); const u = post.fin; rig.updateMatrixWorld(); const pj = (x, y) => { v3.set(x, y, F - .3).applyMatrix4(machine.matrixWorld).project(camera); return [v3.x * .5 + .5, v3.y * .5 + .5]; };
  reels.forEach((q, r) => { const x = (r - 1) * pitch, lt = pj(x - .56, yc + 1.38), lb = pj(x - .56, yc - 1.38), rt = pj(x + .56, yc + 1.38), rb = pj(x + .56, yc - 1.38), y0 = Math.max(lb[1], rb[1]), y1 = Math.min(lt[1], rt[1]); u.rect.value[r].set(Math.max(lt[0], lb[0]), y0, Math.min(rt[0], rb[0]), y1); u.len.value.setComponent(r, q.fast.visible && q.fast.material.opacity > .99 ? 0 : (y1 - y0) / 2.76 * clamp(Math.max(0, Math.abs(q.v) - 3) / 18) * 1.25 * (q.mode === 'spin' || q.mode === 'land' ? 1 : 0)); });
  post.fin.time.value = real; post.fin.ca.value = FX.ca * calm; post.fin.flash.value = FX.flash; post.fin.vig.value = 1 + FX.dimV * .5; post.bloom.strength = .34 + FX.pulse * .12 + FX.dimV * .1;
}
/* 清晰度：画布永远等于屏幕的真实像素，玩的过程中从不改动。
   差别只在底图：普通屏先画大再缩小；显卡弱就少一点抗锯齿。自动档在加载时量一次，玩的时候还会盯着，见 watch()；也能在设置里自己选。 */
const TKEY = 'finch-slot-view', MAXPX = TOUCH ? 6.2e6 : 9e6, dense = () => TOUCH || devicePixelRatio >= 1.5;
const TIERS = () => dense() ? [{ ss: 1, aa: 4 }, { ss: 1, aa: 2, lim: 9 }, { ss: .85, aa: 2, lim: 12 }, { ss: .75, aa: 2, lim: 14 }, { ss: .65, aa: 2, lim: 17 }] : [{ ss: 2, aa: 4 }, { ss: 1.5, aa: 4 }, { ss: 1, aa: 4 }, { ss: 1, aa: 2, lim: 12 }, { ss: .8, aa: 2, lim: 15 }];
const wideQ = matchMedia('(min-aspect-ratio:5/4)'); // 和样式表用同一个条件
let tier = 1, dev = null, box = canvas.getBoundingClientRect();
function resize() {
  const w = stage.clientWidth || 1, h = stage.clientHeight || 1, pr = devicePixelRatio || 1; box = canvas.getBoundingClientRect();
  let W = Math.round(box.width * pr), Y = Math.round(box.height * pr); if (dev && Math.abs(dev[0] - W) < 3 && Math.abs(dev[1] - Y) < 3) [W, Y] = dev; // 浏览器肯报准确的像素数就用它，差一个像素都会发虚
  const cap = Math.min(1, TOUCH ? 3 / pr : 1, Math.sqrt(MAXPX / (W * Y))); if (cap < 1) { W = Math.round(W * cap); Y = Math.round(Y * cap); } W = Math.max(1, W); Y = Math.max(1, Y);
  const q = TIERS()[Math.min(tier, TIERS().length - 1)], ss = Math.min(q.ss, Math.max(1, Math.sqrt(MAXPX / (W * Y))));
  if (canvas.width !== W || canvas.height !== Y) { renderer.setPixelRatio(1); renderer.setSize(W, Y, false); } post.setSize(W, Y, ss, q.aa);
  if (seatArm.v !== !wideQ.matches) seatArm(seatArm.v = !wideQ.matches);
  // 把要看的东西放进上下控件之间的空当里
  camera.aspect = w / h; if (EG.on) { const t = Math.tan(camera.fov * Math.PI / 360), H = Math.max(5.6 / Math.max(.4, (h - 150) / h), 5.5 / camera.aspect); camBase.off = 0; camBase.z = H / 2 / t + 1; camBase.ty = 2.5; camBase.y = 3.2; camBase.x = 0; scene.fog.near = camBase.z + 7; scene.fog.far = camBase.z + 44; camBase.k = Math.min(1, H * camera.aspect / 7.7, H / 11); camera.updateProjectionMatrix(); return; }
  const t = Math.tan(camera.fov * Math.PI / 360), va = VA.on, lev = va && VA.tab === 'levers', lk = lookN, wide = wideQ.matches, top = va ? (h < 480 ? 40 : 104) : wide ? 4 : 14, side = va && matchMedia('(min-width:700px) and (min-aspect-ratio:5/4)').matches ? $('card').offsetWidth + 24 : 0, bot = side ? 16 : va ? $('card').offsetHeight + 14 : wide ? 0 : $('hud').offsetHeight * .85, ch = lev ? 6.2 : (va ? 10.6 : wide ? 8.8 : 9.4) + (lk > 3 ? 1.1 : 0), cw = lev ? 3.9 : va ? 7.9 + (lk > 2 ? .5 : 0) : wide ? 7.4 : 6.1, cy = lev ? 2.6 : (va ? 4.3 : wide ? 4.75 : 4.45) + (lk > 3 ? .5 : 0), H = Math.max(ch / Math.max(.3, (h - top - bot) / h), cw / (camera.aspect * (1 - side / w)));
  camBase.off = (top - bot) / 2 / h * H; camBase.z = H / 2 / t + F; camBase.ty = cy + camBase.off; camBase.y = camBase.ty + (lev ? 1.1 : .7); camBase.x = side / 2 / h * H; scene.fog.near = camBase.z + 7; scene.fog.far = camBase.z + 44; camBase.k = Math.min(1, H * camera.aspect / 7.7, H / 11); camera.updateProjectionMatrix(); fitArm(w); placeCharge.w = 0;
}
const ro = new ResizeObserver(es => { const b = es[0].devicePixelContentBoxSize?.[0]; if (b) dev = [b.inlineSize, b.blockSize]; resize(); }); try { ro.observe(canvas, { box: 'device-pixel-content-box' }); } catch { ro.observe(canvas); } addEventListener('resize', resize); resize();

/* ---------- 赔率表里的符号缩图：直接用同一批模型渲染 ---------- */
function thumbs() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, .1, 20), l = new THREE.DirectionalLight(0xffffff, 2.4); l.position.set(-2, 4, 5); s.add(l); s.environment = scene.environment; s.background = new THREE.Color(0xf7e8c6); c.position.set(0, 0, 2.7);
  renderer.setPixelRatio(1); renderer.setSize(504, 504, false);
  for (const n of names) { const o = symbolProto[n].clone(); s.add(o); renderer.render(s, c); const v = document.createElement('canvas'); v.width = v.height = 168; { const g = v.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, 168, 168); } thumbC[n] = v; s.remove(o);
    const box = document.createElement('div'), b = document.createElement('b'), t = document.createElement('span'); b.textContent = M.SYM[n].pay ? '×' + M.SYM[n].pay : '免费'; t.textContent = n === 'bird' ? '金雀' : M.SYM[n].name; box.append(v, b, t); $('pays').append(box); }
  $('lines').innerHTML = M.LINES.map(q => `<svg viewBox="0 0 72 72" aria-hidden="true">${[0, 1, 2].flatMap(x => [0, 1, 2].map(y => `<rect x="${x * 24 + 2}" y="${y * 24 + 2}" width="20" height="20" rx="4" fill="${q[x] === y ? '#d9a14a' : '#5c1520'}"/>`)).join('')}<polyline points="${q.map((y, x) => `${x * 24 + 12},${y * 24 + 12}`).join(' ')}" fill="none" stroke="#fff3d0" stroke-width="3"/></svg>`).join('');
  $('rtp').textContent = '不算摇杆和技能，长期返还率约 99%，每把中奖率约 28%，金雀捣乱和金蛋里的筹码都算在内。五款摇杆的本事分别把它提高到约 110%、115%、106%、113%、115%。技能页会显示你这台机器的估算值。筹码是虚拟的，不能充值也不能兑换。';
}

function leverThumbs() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, .1, 20), l = new THREE.DirectionalLight(0xffe8d0, 3), g = new THREE.Group(); l.position.set(-2, 3, 5); s.add(l, g); s.environment = scene.environment; s.background = new THREE.Color(0x3a0c14); c.position.set(0, 1.62, 4.6); c.lookAt(0, 1.62, 0);
  renderer.setPixelRatio(1); renderer.setSize(288, 288, false); LV.forEach((v, i) => { if (!v) return; const o = v.o.clone(); o.visible = true; g.add(o); renderer.render(s, c); leverPic[i] = dexPic['l' + i] = canvas.toDataURL('image/jpeg', .85); g.remove(o); });
}

// 技能图标也用机台上的模型
function skillThumbs() {
  const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(24, 1, .1, 20), l = new THREE.DirectionalLight(0xffe8d0, 3); l.position.set(-2, 3, 5); s.add(l); s.environment = scene.environment; s.background = new THREE.Color(0x3a0c14); c.position.set(0, 0, 3);
  renderer.setPixelRatio(1); renderer.setSize(288, 288, false); const f = makeFeather(); f.scale.setScalar(1.35); f.rotation.z = .8; const x3 = text3d('×3', .72, { front: MAT.sign, back: MAT.wine }); x3.position.y = -.26;
  for (const [k, o] of Object.entries({ feather: f, respin: symbolProto.cherry.clone(), power: symbolProto.bird.clone(), pity: symbolProto.bell.clone(), warm: x3, nest: symbolProto.egg.clone() })) { s.add(o); renderer.render(s, c); skillPic[k] = canvas.toDataURL('image/jpeg', .88); s.remove(o); }
  // 图鉴的小图
  renderer.setSize(152, 152, false); const T3 = (t, k) => { const o = text3d(t, k, { front: MAT.sign, back: MAT.wine }); o.position.y = -k * .36; return o; }, coin = new THREE.Mesh(smallCoin(), MAT.gold); coin.scale.setScalar(2.7); coin.rotation.set(1.1, 0, .35);
  for (const [k, o] of Object.entries({ peck: symbolProto.bird.clone(), swap: T3('三连', .5), egg: symbolProto.egg.clone(), rain: coin, ...Object.fromEntries(names.filter(n => M.SYM[n].pay).map(n => [n, symbolProto[n].clone()])), heat: T3('×5', .72), free: makeEgg(), w1: T3('大赢', .5), w2: T3('狂赢', .5), w3: T3('暴赢', .5), w4: T3('头奖', .5) })) { s.add(o); renderer.render(s, c); dexPic[k] = canvas.toDataURL('image/jpeg', .85); s.remove(o); }
}

/* ---------- 操作 ---------- */
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), hitBtn = new THREE.Mesh(new THREE.SphereGeometry(.55), new THREE.MeshBasicMaterial({ visible: false })), hitReel = new THREE.Mesh(new THREE.BoxGeometry(4, 3, .2), hitBtn.material), hitArm = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), hitBtn.material);
hitBtn.position.set(0, 1.75, F + .4); hitReel.position.set(0, yc, F + .1); machine.add(hitBtn, hitReel); arm.add(hitArm); const hitBird = new THREE.Mesh(new THREE.SphereGeometry(.95), hitBtn.material); hitBird.position.y = .8; B.add(hitBird); fitHit();
const pick = e => { const r = box; mouse.set((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2); ray.setFromCamera(mouse, camera); return ray.intersectObjects(VA.on && VA.tab === 'levers' ? [hitArm] : [hitArm, hitBird, hitBtn, hitReel], false)[0]?.object; };
let vBusy = false, grab = null; // 正在拖的那根手指，别的手指抬起或移动都不算
canvas.addEventListener('pointerdown', e => {
  unlock(); if (EG.on === 1) { eggTap(e.clientX - box.left, e.clientY - box.top); return; } if (L.drag || VIEW.drag || vBusy) return; grab = e.pointerId; const o = pick(e); if (VA.on && VA.tab === 'levers' && o !== hitArm) { if (e.isPrimary) { VIEW.drag = { x: e.clientX, y: e.clientY, moved: 0, swipe: 1 }; canvas.setPointerCapture(e.pointerId); } return; }
  if (o === hitBird && !busy) { VIEW.drag = { x: e.clientX, y: e.clientY, moved: 0, bird: 1, lx: e.clientX, s: 0 }; canvas.setPointerCapture(e.pointerId); return; }
  if (busy) { if (o === hitBtn) btnT = 1; press(); return; }
  if (o === hitArm && !busy) { L.drag = true; L.snap = L.fired = false; L.goal = 0; L.y = L.py = e.clientY; L.pt = e.timeStamp; L.moved = 0; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; }
  else if (o === hitBtn) { btnT = 1; sfx.click(); if (!VA.on) press(); } else if (e.isPrimary) { VIEW.drag = { x: e.clientX, y: e.clientY, dy: VIEW.dy, dp: VIEW.dp, tap: o === hitReel, moved: 0 }; canvas.setPointerCapture(e.pointerId); }
});
canvas.addEventListener('pointermove', e => {
  if ((L.drag || VIEW.drag) && e.pointerId !== grab) return;
  const r = box; if (e.pointerType === 'mouse') { px.tx = (e.clientX - r.left) / r.width * 2 - 1; px.ty = 1 - (e.clientY - r.top) / r.height * 2; } // 手指点过的地方不能让镜头一直歪着
  if (VIEW.drag) { const g = VIEW.drag, dx = e.clientX - g.x, dy = e.clientY - g.y; g.moved = Math.max(g.moved, Math.hypot(dx, dy)); if (g.swipe) VA.dx = dx; else if (g.bird) { g.s += Math.abs(e.clientX - g.lx); g.lx = e.clientX; if (g.s > 26) petBird(); } else if (g.moved > 7) { VIEW.dy = g.dy + dx / Math.min(r.width, 700) * 2.4; VIEW.dp = g.dp + dy / r.height * 1.1; canvas.style.cursor = 'grabbing'; } }
  else if (L.drag) { const k = (e.clientY - L.y) / clamp(r.height * .155, 84, 122), now = e.timeStamp, dy = e.clientY - (L.py ?? e.clientY), sp = dy / Math.max(1, now - (L.pt ?? now)); L.py = e.clientY; L.pt = now; const flick = sp > 1.1 && e.clientY - L.y > 34; L.moved = Math.max(L.moved, Math.abs(e.clientY - L.y)); if (!L.snap) { L.goal = AMAX * .72 * clamp(k) ** LV[LN()].feel.curve; if (k > .78 || flick) { L.snap = true; if (!L.fired) { L.fired = true; if (vBusy) return; if (!VA.on) play(); else if (VA.tab !== 'levers') trial(); } } } }
  else if (e.pointerType === 'mouse') canvas.style.cursor = pick(e) ? 'pointer' : '';
});
const up = e => { btnT = 0; if (e.pointerId !== grab) return; grab = null; if (VIEW.drag) { const g = VIEW.drag; VIEW.drag = null; canvas.style.cursor = ''; if (g.swipe) { if (g.moved > 40) vaultGo(VA.dx < 0 ? 1 : -1); else if (g.moved < 8) { const k = (g.x - box.left) / box.width; if (k < .3) vaultGo(-1); else if (k > .7) vaultGo(1); } VA.dx = 0; } else if (g.bird) { if (g.s < 26) poke(); } else if (g.tap && g.moved <= 7 && !VA.on) press(); } if (L.drag) { L.drag = false; canvas.style.cursor = ''; if (L.fired) { if (L.a < AMAX * .97) L.auto = true; else { L.snap = false; sfx.spring(); } } else { if (L.moved < 6) { hint('按住摇杆往下拉到底'); L.v = 2.4; L.glow = 1; } sfx.spring(); } L.fired = false; } };
addEventListener('pointerup', up); addEventListener('pointercancel', up);
addEventListener('keydown', e => { if (document.querySelector('dialog[open]') || e.repeat || e.target.closest?.('button') || !['Space', 'Enter'].includes(e.code)) return; if (!busy) return; e.preventDefault(); btnT = 1; press(); });
addEventListener('keyup', () => btnT = 0);
const on = (id, f) => $(id).addEventListener('click', () => { unlock(); sfx.click(); f(); ui(); save(); });
on('less', () => { if (!busy && S.bet > 0) S.bet--; }); on('more', () => { if (!busy && S.bet < M.maxBet(S.skin)) { S.bet++; topUp(); } });
on('turbo', () => S.turbo = !S.turbo); on('sound', () => setSound(S.sound = !S.sound)); on('music', () => setMusic(S.music = !S.music));
/* ---------- 升级 ---------- */
// 面板：滑入滑出都只动位移和透明度；打开时停掉后面的 3D，手机才能滑得顺
let awake = 0; const wake = ms => awake = Math.max(awake, performance.now() + ms), panel = () => document.querySelector('dialog[open]');
function openDlg(d) { d.classList.remove('out'); if (!d.open) { d.tabIndex = -1; d.showModal(); d.focus({ preventScroll: true }); } d.querySelector('.body').scrollTop = 0; }
function closeDlg(d) { if (!d.open || d.classList.contains('out')) return Promise.resolve(); d.classList.add('out'); return Promise.race([Promise.allSettled(d.getAnimations().map(a => a.finished)), new Promise(r => setTimeout(r, 320))]).then(() => { d.close(); d.classList.remove('out'); }); }
for (const d of document.querySelectorAll('dialog')) { d.addEventListener('cancel', e => { e.preventDefault(); closeDlg(d); }); d.addEventListener('click', e => { if (e.target === d) closeDlg(d); }); }
$('menub').addEventListener('click', () => { sfx.click(); renderShop(); openDlg($('shop')); }); $('shopx').addEventListener('click', () => { sfx.click(); closeDlg($('shop')); });
$('tabs').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sfx.click(); setTab(b.dataset.t); });
function setTab(t) { let i = 0, n = 0; for (const b of $('tabs').querySelectorAll('button')) { const on = b.dataset.t === t; b.setAttribute('aria-selected', on); $(b.dataset.t).hidden = !on; if (on) n = i; i++; } $('tabs').style.setProperty('--i', n); $('shop').querySelector('.body').scrollTop = 0; }
$('power').addEventListener('click', () => { unlock(); const n = M.skill(S.lv, 'power'); if (S.energy < n) { sfx.click(); hint(`再转 ${n - S.energy} 把就能发威`); return; } S.armed = !S.armed; if (S.armed) { cheer(1); sfx.heat(3); } save(); ui(); if (S.armed) hint('准备好了，拉下摇杆就发威'); });
$('shop').addEventListener('click', e => { const b = e.target.closest('button[data-k]'); if (b && !b.disabled) buySkill(b.dataset.k); });

document.addEventListener('visibilitychange', () => suspend(document.hidden)); addEventListener('pageshow', () => suspend(document.hidden)); addEventListener('focus', () => { if (audioInfo().state !== 'running') suspend(document.hidden); });
let lastTouch = performance.now(); for (const n of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(n, e => { lastTouch = performance.now(); if (e.isTrusted) unlock(); }, { capture: true, passive: true });
// 双击放大：按钮靠样式里的 touch-action，其余地方连点第二下时拦掉
let tapT = 0; document.addEventListener('touchend', e => { const now = e.timeStamp, dbl = now - tapT < 350; tapT = now; if (dbl && e.cancelable && !e.target.closest?.('button,textarea,a')) e.preventDefault(); }, { passive: false }); document.addEventListener('dblclick', e => { if (!e.target.closest?.('textarea')) e.preventDefault(); });

/* ---------- 存档 ---------- */
function refresh() { // 换了一份存档，把画面整个对齐
  LV.forEach((v, i) => { if (v) v.o.visible = i === S.lever; }); lookN = S.look; look = UP.show(lookN); setVoice(lookN); for (let i = 2; i <= 5; i++) UP.pop(i, 1); resize(); inFree = S.free > 0; setFree(inFree); setScene(S.scene); setHeat(S.heat); chV = [...S.ch]; winShown = 0; shownTo = shownCredit = S.credit; estKey = ''; ui(); if ($('shop').open) renderShop();
}
$('perks').innerHTML = M.LEVERS.map(q => `<div><dt>${q.name}：${q.perk}</dt><dd>${q.does}。手感：${q.note}。${q.cost ? fmt(q.cost) + ' 筹码。' : '免费。'}</dd></div>`).join('');
$('looks').innerHTML = M.SKINS.map((q, i) => `<div><dt>${q.name}</dt><dd>${q.note}。${i ? `奖金 +${i * 5}%，` : ''}押注上限 ${fmt(M.BETS[M.maxBet(i + 1)])}，${q.cost ? fmt(q.cost) + ' 筹码' : '自带'}。</dd></div>`).join('');
const SAY = { full: '这个浏览器不让保存进度，关掉页面就会丢。请关闭无痕模式，或者先复制存档码。', local: '进度存在这台设备的浏览器里。', saving: '正在存到云端。', cloud: '进度已存到云端，换手机或电脑打开同一个页面会接着玩。', error: '云端暂时连不上，进度先存在这台设备，稍后自动重试。' };
const showSave = () => { const v = Save.saveState(); $('savest').textContent = SAY[v]; if (v === 'full' && !showSave.told) { showSave.told = true; hint('这个浏览器不让保存进度，关掉页面会丢', false, 6000); } }; showSave();
$('copy').addEventListener('click', async () => { const c = Save.code(); $('code').value = c; try { await navigator.clipboard.writeText(c); $('codemsg').textContent = '存档码已复制。'; } catch { $('code').select(); $('codemsg').textContent = '请手动复制上面的存档码。'; } });
$('paste').addEventListener('click', () => { if (busy) return; $('codemsg').textContent = !$('code').value.trim() ? '先把存档码粘贴到框里。' : Save.readCode($('code').value) ? '读取成功。' : '这串存档码不完整，请重新复制。'; });
let sure = 0; $('reset').addEventListener('click', () => { if (busy) return; if (Date.now() - sure > 4000) { sure = Date.now(); $('reset').textContent = '再点一次清空'; setTimeout(() => $('reset').textContent = '重新开始', 4000); return; } sure = 0; $('reset').textContent = '重新开始'; Save.reset(); $('codemsg').textContent = '已经重新开始。'; });

const statUI = () => { const m = Stats.muted(); $('nostat').setAttribute('aria-pressed', m); $('statmsg').textContent = m ? '这台设备不计入统计。' : ''; }; statUI(); $('nostat').addEventListener('click', () => { sfx.click(); Stats.mute(!Stats.muted()); statUI(); });

/* ---------- 升级面板 ---------- */
const nextSkill = k => M.SKILLS[k].cost[S.lv[k]], nextSkin = () => M.SKINS[S.skin]?.cost, afford = a => a.some(c => c && c <= avail());
function badge() { $('menub').dataset.can = afford(Object.keys(M.SKILLS).map(nextSkill)) || M.DEX.some(claimable); $('vaultb').dataset.can = afford([nextSkin(), ...M.LEVERS.filter((_, i) => !S.levers.includes(i + 1)).map(q => q.cost), ...M.SCENES.filter((_, i) => !S.scenes.includes(i + 1)).map(q => q.cost)]); if ($('shop').open) renderShop(); }
function spend(c) { if (!c || avail() < c) return false; S.credit -= c; shownTo = avail(); return true; }
function buySkill(k) {
  if (!spend(nextSkill(k))) return; S.lv[k]++; if (k === 'power' && S.lv[k] === 1) S.energy = M.skill(S.lv, 'power'); // 刚买就先送一次
  sfx.heat(S.lv[k]); sfx.coin(1); cheer(.7); save(); topUp(); ui(); say(`${M.SKILLS[k].name}升到 ${S.lv[k]} 级`);
}
async function buySkin() {
  if (busy || !spend(nextSkin())) return; S.skin++; S.look = S.skin; save(); await closeVault(); busy = true; ui();
  try { // 机台转一圈，转到背面时换装，新部件弹出来
    sfx.whoosh(); cheer(1); let done = false; const n = S.skin; UP.pop(n, 0);
    await tween(1.25, k => { const e = k < .5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2; VIEW.spin = e * Math.PI * 2; if (e > .5 && !done) { done = true; lookN = n; look = UP.show(n); setVoice(n); resize(); FX.flash = .8 * calm; sfx.boom(.8); } }); VIEW.spin = 0;
    hit(.6, .05); sfx.stop(1, true); FX.squashV -= 2; burst(0, 5, F + 1, 140, 9, [4, 2.4, 1], 1.1); tween(.8, k => UP.pop(n, 1 - Math.exp(-k * 7) * Math.cos(k * 16)));
    await wait(.7); await slam('升级', null, 2); sfx.fanfare(2); pay(0, 0, 60); await waitSkip(1.3); await hideOv(); hint(`${M.SKINS[n - 1].name}外观：奖金 +${Math.round(M.skinBonus(n) * 100)}%，押注上限 ${fmt(M.BETS[M.maxBet(n)])}`, false, 5000);
  } finally { UP.pop(S.skin, 1); busy = false; ui(); topUp(); }
}
/* ---------- 宝藏库 ---------- */
const veil = async f => { const v = $('veil'); v.classList.add('on'); await new Promise(r => setTimeout(r, 230)); f(); await new Promise(r => setTimeout(r, 60)); v.classList.remove('on'); };
function vaultScene() { // 同一个场景，只切换谁看得见
  const on = VA.on, lev = on && VA.tab === 'levers', sc = on && VA.tab === 'scenes'; machine.visible = coinMesh.visible = !lev; room.visible = !on || sc; VT.root.visible = on && !sc; VT.stands.visible = lev; setScene(on ? sc ? VA.scene : 1 : S.scene); cones.forEach(c => c.visible = room.visible && sceneN === 1);
  arm.rotation.set(-.18, 0, 0); Object.assign(L, { a: 0, v: 0, drag: false, fired: false, auto: false, snap: false, notch: 0, goal: 0, tail: -.18, flash: 0 }); shock.o.visible = bolt.o.visible = trail.o.visible = false;
  arm = lev ? VT.arms[VA.lever] : P.arm; arm.add(hitArm); fitHit(); HUB.splice(0, 3, ...(lev ? VT.hub : home)); trail.o.position.set(...HUB); (lev ? rig : machine).add(fxG); VIEW.dy = VIEW.dp = 0; VA.x = (VA.lever - 1) * VT.GAP;
  const n = on && !sc ? VA.skin : S.look; if (n !== lookN) { lookN = n; look = UP.show(n); for (let i = 2; i <= 5; i++) UP.pop(i, 1); setVoice(n); }
  $('vault').hidden = !on; $('hud').hidden = $('hint').hidden = on; $('bubble').hidden = true; if (on) renderVault(); resize(); if (lev) updateVault(.016); key.shadow.needsUpdate = true; bake.key = '';
}
async function openVault() { if (busy || vBusy || VA.on) return; vBusy = true; sfx.door(); await veil(() => { VA.on = true; VA.lever = S.lever; VA.skin = S.look; VA.scene = S.scene; VA.dolly = 1; vaultScene(); }); vBusy = false; }
async function closeVault() { if (vBusy || !VA.on) return; vBusy = true; slamReq = true; for (let i = 0; i < 60 && busy; i++) await new Promise(r => setTimeout(r, 50)); await veil(() => { VA.on = false; vaultScene(); VA.dolly = .5; ui(); }); vBusy = false; topUp(); }
async function vaultTab(t) { if (VA.tab === t || busy || vBusy) return; vBusy = true; sfx.click(); await veil(() => { VA.tab = t; VA.dolly = .5; vaultScene(); }); vBusy = false; }
const VK = { levers: 'lever', skins: 'skin', scenes: 'scene' }, VN = () => VA.tab === 'scenes' ? M.SCENES.length : 5;
function vaultPick(n) {
  if (busy || vBusy || n < 1 || n > VN()) return; const k = VK[VA.tab]; if (VA[k] === n) return; VA[k] = n; sfx.whoosh();
  if (k === 'scene') { vBusy = true; veil(() => { setScene(n); renderVault(); VA.dolly = .4; }).then(() => vBusy = false); return; }
  if (k === 'lever') { const x = VA.x; vaultScene(); VA.x = x; } // 展台滑过去
  else { VIEW.dy += n % 2 ? .9 : -.9; lookN = n; look = UP.show(n); setVoice(n); for (let i = 2; i <= 5; i++) UP.pop(i, 1); burst(0, 4.5, F + 1, 60, 8, [1.8, 1.2, .5], .8); FX.pulse = 1; sfx.stop(1, false); renderVault(); resize(); }
}
const vaultGo = d => vaultPick(VA[VK[VA.tab]] + d);
function updateVault(dt) {
  VA.dolly = damp(VA.dolly, 0, 3.6, dt); if (!VA.on || VA.tab !== 'levers') return; VA.x = damp(VA.x, (VA.lever - 1) * VT.GAP - VA.dx / box.width * 4, VA.dx ? 30 : 9, dt); VT.stands.position.x = -VA.x;
  VT.spots.forEach((g, i) => { if (g) { const d = Math.abs((i - 1) * VT.GAP - VA.x), k = clamp(1 - d / VT.GAP); g.visible = d < VT.GAP * 2.4; g.scale.setScalar(.84 + .16 * k); g.position.z = VT.hub[2] - (1 - k) * 1.1; g.rotation.y = clamp((VA.x - (i - 1) * VT.GAP) / VT.GAP, -1, 1) * .35; } });
}
function vaultAct() {
  if (busy) return; if (VA.tab === 'levers') { const n = VA.lever; if (n === S.lever) return; if (!S.levers.includes(n)) { if (!spend(M.LEVERS[n - 1].cost)) return; S.levers.push(n); sfx.coin(1); sfx.fanfare(0); foil.pop(60, 0, 2.5, 2.5, 9); burst(0, 3.6, 1.4, 70, 9, hue(LV[n], 1.8), 1); } else sfx.click(); setLever(n); ui(); topUp(); return; }
  if (VA.tab === 'scenes') { const n = VA.scene; if (n === S.scene) return; if (!S.scenes.includes(n)) { if (!spend(M.SCENES[n - 1].cost)) return; S.scenes.push(n); sfx.coin(1); sfx.fanfare(0); foil.pop(60, 0, 4, 3, 10); } else sfx.click(); S.scene = n; cheer(1); save(); ui(); topUp(); return; }
  const n = VA.skin; if (n <= S.skin) { if (n === S.look) return; S.look = n; sfx.click(); cheer(1); save(); ui(); } else if (n === S.skin + 1) buySkin();
}
const VTABS = ['levers', 'skins', 'scenes'];
function renderVault() {
  const t = VA.tab, lev = t === 'levers', sc = t === 'scenes', n = VA[VK[t]], all = { levers: M.LEVERS, skins: M.SKINS, scenes: M.SCENES }[t], q = all[n - 1], has = m => lev ? S.levers.includes(m) : sc ? S.scenes.includes(m) : m <= S.skin, own = has(n), use = (lev ? S.lever : sc ? S.scene : S.look) === n, next = lev || sc || n === S.skin + 1;
  for (const b of $('vtabs').querySelectorAll('button')) b.setAttribute('aria-selected', b.dataset.t === t); $('vtabs').style.setProperty('--i', VTABS.indexOf(t)); $('vcredit').textContent = fmt(avail());
  $('vname').textContent = q.name; $('vnote').textContent = q.note; $('vperk').innerHTML = lev ? `<b>${q.perk}</b>${q.does}` : sc ? `<b>场景</b>${n > 1 ? `也可以集满图鉴的“${M.DEX.find(p => p.gift.scene === n).name}”免费领` : '出厂自带'}` : `<b>加成</b>${n > 1 ? `奖金 +${Math.round(M.skinBonus(n) * 100)}%，` : ''}押注上限 ${fmt(M.BETS[M.maxBet(n)])}`;
  const a = $('vact'); a.disabled = use || (!own && (!next || avail() < q.cost)); a.textContent = use ? '使用中' : own ? '换上' : next ? `${fmt(q.cost)} 筹码` : '先解锁上一级'; $('vtry').textContent = lev ? '往下拉摇杆，试手感和音效' : sc ? '灯光和音乐会一起换，先看看再决定' : '拉摇杆试转，不花筹码。左右拖可以转着看';
  $('vprev').disabled = n === 1; $('vnext').disabled = n === all.length;
  const html = all.map((v, i) => { const m = i + 1, w = lev || sc ? 0 : LOOKS[m].sw; return `<button data-n="${m}" aria-label="${v.name}${has(m) ? '' : '，未解锁'}" aria-current="${m === n}" class="${has(m) ? '' : 'lock'}">${lev ? `<img src="${leverPic[m]}" alt="">` : sc ? `<img src="img/scene${m}.jpg" alt="">` : `<i style="--a:${w[0]};--b:${w[1]}"></i>`}</button>`; }).join(''); if ($('vstrip').dataset.h !== html) { $('vstrip').innerHTML = html; $('vstrip').dataset.h = html; }
}
$('vaultb').addEventListener('click', openVault); $('vx').addEventListener('click', () => { sfx.click(); closeVault(); }); $('vact').addEventListener('click', vaultAct); $('vprev').addEventListener('click', () => vaultGo(-1)); $('vnext').addEventListener('click', () => vaultGo(1));
$('vtabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) vaultTab(b.dataset.t); }); $('vstrip').addEventListener('click', e => { const b = e.target.closest('button'); if (b) vaultPick(+b.dataset.n); });
addEventListener('keydown', e => { if (!VA.on || panel()) return; if (e.key === 'Escape') closeVault(); if (e.key === 'ArrowLeft') vaultGo(-1); if (e.key === 'ArrowRight') vaultGo(1); });

/* ---------- 技能 ---------- */
let estN = 0, estKey = '', estW = null; const had = {};
// 只换掉真正变了的那几行，滑动和点按不会被打断
function fill(id, rows) { const ul = $(id), old = had[id] || []; rows.forEach((h, i) => { if (old[i] === h) return; const t = document.createElement('template'); t.innerHTML = h; ul.children[i] ? ul.children[i].replaceWith(t.content) : ul.append(t.content); }); had[id] = rows; }
function renderShop() {
  const cost = fmt;
  fill('skills', Object.entries(M.SKILLS).map(([k, q]) => { const l = S.lv[k], c = q.cost[l], v = q.val; return `<li><img src="${skillPic[k]}" alt=""><div><b>${q.name}</b><span class="pips" role="img" aria-label="${l} 级，共 5 级">${v.map((_, i) => `<i class="${i < l ? 'on' : ''}"></i>`).join('')}</span><p>${q.note(v[Math.max(0, l - 1)])}${l && c ? `。下一级：${k === 'power' ? `${v[l]} 把` : k === 'pity' ? `${v[l]} 把` : k === 'nest' ? `${v[l]} 次` : Math.round(v[l] * 100) + '%'}` : ''}</p></div><button class="k buy" data-k="${k}" ${!c || avail() < c ? 'disabled' : ''}>${c ? cost(c) : '已满级'}</button></li>`; }));
  renderDex(); $('wallet').textContent = fmt(avail()); const key = JSON.stringify([S.lv, S.skin, S.lever]); if (key === estKey) return; estKey = key; const id = ++estN;
  $('est').textContent = '正在估算返还率'; try { if (!estW) { estW = new Worker(new URL('./est.js', import.meta.url), { type: 'module' }); estW.onmessage = e => { if (e.data.id === estN) $('est').textContent = `长期返还率约 ${Math.round(e.data.rtp * 100)}%`; }; estW.onerror = () => $('est').textContent = ''; } estW.postMessage({ id, lv: { ...S.lv }, skin: S.skin, lever: S.lever }); } catch { $('est').textContent = ''; }
}

/* ---------- 图鉴 ---------- */
const dexName = Object.fromEntries(M.DEX.flatMap(p => p.list.map(([k, n]) => [k, n]))), claimable = p => !S.pages.includes(p.id) && M.dexDone(S.dex, p);
let toastT = 0; function found(keys) { // 点亮新格子：上方小条提示，不挡演出
  save(); const done = M.DEX.find(p => claimable(p) && p.list.some(([k]) => keys.includes(k))), e = $('toast'); e.firstElementChild.textContent = done ? `“${done.name}”集满了，去菜单的图鉴领奖` : `图鉴点亮：${keys.slice(0, 2).map(k => dexName[k]).join('、')}${keys.length > 2 ? ` 等 ${keys.length} 个` : ''}`; $('hint').style.opacity = 0; e.hidden = false; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); clearTimeout(toastT); toastT = setTimeout(() => e.hidden = true, done ? 4200 : 2400); sfx.heat(2); if (done) sfx.tada();
}
function renderDex() {
  $('dexn').textContent = `${Object.keys(S.dex).length}/${Object.keys(dexName).length}`;
  fill('pages', M.DEX.map(p => { const n = p.list.filter(([k]) => S.dex[k]).length, got = S.pages.includes(p.id), g = p.gift, what = g.scene ? `场景“${M.SCENES[g.scene - 1].name}”` : `${fmt(g.chips)} 筹码`; return `<li class="page"><div class="ptop"><div><b>${p.name}</b><span class="cnt">${n}/${p.list.length}</span><p>集满送${g.scene ? '' : ' '}${what}</p></div><button class="k buy" data-p="${p.id}" ${claimable(p) ? '' : 'disabled'}>${got ? '已领取' : '领取'}</button></div><div class="cells${p.list.length === 4 ? ' four' : ''}">${p.list.map(([k, a, d]) => `<div class="${S.dex[k] ? 'on' : ''}"><img src="${dexPic[k]}" alt=""><b>${a}</b><span>${d}</span></div>`).join('')}</div></li>`; }));
}
function claim(id) {
  const p = M.DEX.find(q => q.id === id); if (!p || busy || !claimable(p)) return; S.pages.push(id); const g = p.gift; sfx.tada(); sfx.coin(1); cheer(1);
  if (g.scene && !S.scenes.includes(g.scene)) { S.scenes.push(g.scene); $('dexmsg').textContent = `拿到场景“${M.SCENES[g.scene - 1].name}”，去宝库的场景页换上。`; } else { const v = g.chips || M.SCENES[g.scene - 1].cost; S.credit += v; shownTo = S.credit; $('dexmsg').textContent = `${g.scene ? '这个场景你已经有了，换成' : '拿到'} ${fmt(v)} 筹码。`; }
  save(); ui();
}
$('pages').addEventListener('click', e => { const b = e.target.closest('button[data-p]'); if (b && !b.disabled) claim(b.dataset.p); });

/* ---------- 启动 ---------- */
setSound(S.sound); setMusic(S.music); setHeat(S.heat); setFree(inFree); setVoice(lookN); setScene(S.scene); ui();
const refont = () => Promise.all(['700 40px "Finch Text"', '700 40px "Finch Num"'].map(f => document.fonts.load(f, '百搭免费赢得头奖0123'))).then(() => texts.forEach(t => t.redraw())).catch(() => {});
refont();
/* 预热：把所有平时藏着的东西（大字、闪电、光圈、九种符号、糊滚筒）先真画一遍，
   着色器和贴图提前进显卡。以前是第一次出现时才编译，会卡一下。 */
for (const s of ['大赢', '狂赢', '暴赢', '头奖', '免费旋转', '免费大赢', '升级']) title(s); setNum('+0123456789,'); setNum('000,000,000'); setNum(null);
update(.016); await progress(92);
function warmUp() {
  const all = new THREE.Group(), was = []; for (const n of names) all.add(symbolProto[n].clone()); all.position.set(0, yc, F); rig.add(all);
  scene.traverse(o => { was.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; }); SP.o.geometry.instanceCount = 1; coinMesh.count = 1; for (let i = 0; i < 2; i++) { key.shadow.needsUpdate = true; post.render(); } // 影子的着色器要到第二遍才定型
  for (const [o, v, f] of was) { o.visible = v; o.frustumCulled = f; } rig.remove(all); coinMesh.count = 0; SP.o.geometry.instanceCount = 0; key.shadow.needsUpdate = true;
}
warmUp();
/* 画质档位。自动：开场前量一次显卡，玩的时候不变 */
const TK = () => `c${devicePixelRatio}:${Math.round(canvas.width * canvas.height / 4e5)}`, look2 = { mode: 'auto', ...(() => { try { return JSON.parse(localStorage.getItem(TKEY)); } catch { return null; } })() };
const keepLook = () => { try { localStorage.setItem(TKEY, JSON.stringify(look2)); } catch { /* 隐私模式 */ } };
async function bench() {
  const gl = renderer.getContext(), one = new Uint8Array(4), draw = n => { const t = performance.now(); for (let i = 0; i < n; i++) { if (i & 1) key.shadow.needsUpdate = true; post.render(); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one); return (performance.now() - t) / n; };
  const all = TIERS(), old = look2.k === TK() ? look2.t : -1;
  // 每档先空跑几帧让显卡升到工作频率，再量。目标是给 60 帧（16.7 毫秒）留出余量；上次用的档位宽松一点，免得每次打开来回跳
  for (tier = 0; tier < all.length - 1; tier++) { resize(); if (draw(1) > 150 && draw(1) > 150) { await nextFrame(); continue; } draw(4); const ms = draw(6); if (ms <= (all[tier + 1].lim || 11) * (tier === old ? 1.2 : 1)) break; await nextFrame(); }
  Object.assign(look2, { k: TK(), t: tier, at: Date.now() }); keepLook();
}
let eco = false;
async function applyLook(force) {
  const n = TIERS().length, m = look2.mode; eco = m === 'eco';
  if (m === 'auto') { if (!force && look2.k === TK() && Date.now() - look2.at < 14 * 864e5) tier = Math.min(look2.t, n - 1); else if (navigator.webdriver && !force) tier = 1; else await bench(); }
  else tier = { ultra: 0, high: 1, smooth: TOUCH ? 2 : 3, eco: n - 1 }[m] ?? 1;
  const sm = eco ? 1024 : LITE ? 2048 : 3072; shadowSize(key, sm); key.shadow.needsUpdate = true; resize(); lookUI();
}
const lookUI = () => { let i = 0; for (const b of $('qual').querySelectorAll('button')) { const on = b.dataset.q === look2.mode; b.setAttribute('aria-pressed', on); if (on) $('qual').style.setProperty('--i', i); i++; } $('qualmsg').textContent = { auto: '自动：选能跑顺的最高画质。玩着发现卡，会在机台停下来时调低一点。', eco: '省电：每秒 30 帧，影子和抗锯齿降低。手机发烫时用。', smooth: '流畅：优先帧率，精细度略低一点。', high: '高清：屏幕原生像素。', ultra: '极致：抗锯齿开满，显卡要好。' }[look2.mode]; $('retest').hidden = look2.mode !== 'auto'; };
$('qual').addEventListener('click', async e => { const b = e.target.closest('button'); if (!b) return; sfx.click(); look2.mode = b.dataset.q; keepLook(); await applyLook(); wake(600); });
$('retest').addEventListener('click', async () => { if (busy) return; sfx.click(); $('qualmsg').textContent = '正在检测'; await nextFrame(); await applyLook(true); $('qualmsg').textContent = '检测完成，已经选好合适的画质。'; wake(600); });
/* 真正玩的时候也量：连着几秒掉帧超过一成，就在机台停下来时把底图精细度降一档，转动和演出时绝不动。
   只降不升，所以不会忽高忽低。降了却没变快，说明是手机自己限了帧率（比如省电模式），就换回来，不再试 */
const duty = { n: 0, slow: 0, sum: 0, bad: 0, want: false, base: 0, test: 0, stop: false, t0: performance.now() };
function watch(ms) {
  const d = duty; if (d.stop || eco || look2.mode !== 'auto' || ms > 250 || document.hidden || !beat.ref || beat.ref < 11 || performance.now() - d.t0 < 5000) return;
  const goal = beat.ref > 25 ? 16.7 : beat.ref; d.n++; d.sum += ms; if (ms > goal * 1.45) d.slow++; if (d.n < 120) return;
  const avg = d.sum / d.n, bad = d.slow > 14; d.n = d.sum = d.slow = 0;
  if (d.test) { d.sumT = (d.sumT || 0) + avg; if (++d.test < 4) return; const now = d.sumT / 3; d.test = d.sumT = 0; if (now > d.base * .94 && d.base > 18) { d.stop = true; d.want = -1; return; } }
  d.bad = bad ? d.bad + 1 : 0; if (d.bad > 1) { d.want = 1; d.base = avg; d.bad = 0; }
}
function adapt() { // 只在完全停下时调用
  const w = duty.want; if (!w) return; duty.want = false; const t = clamp(tier + w, 0, TIERS().length - 1); if (t === tier) { duty.stop = true; return; }
  tier = t; resize(); key.shadow.needsUpdate = true; Object.assign(look2, { t, at: Date.now() }); keepLook(); duty.test = w > 0 ? 1 : 0; duty.t0 = performance.now() - 4000;
}
await progress(96); await applyLook(); await progress(100); warmLever(S.lever); prepare(); Stats.begin();
$('load').style.opacity = 0; setTimeout(() => $('load').remove(), 750);
let prev = 0;
/* 帧间隔对齐到屏幕刷新节拍：浏览器给的时间戳有一两毫秒的抖动，直接拿来算位移，匀速转动会显得一顿一顿 */
const beat = { a: [], ref: 0 };
function pace(ms) {
  if (ms < 60) { beat.a.push(ms); if (beat.a.length >= 40) { beat.a.sort((x, y) => x - y); beat.ref = beat.a[14]; beat.a.length = 0; } }
  if (!beat.ref) return ms; const n = Math.max(1, Math.round(ms / beat.ref)), s = n * beat.ref; return Math.abs(ms - s) < beat.ref * .3 ? s : ms;
}
/* 高刷屏跟不满 120 帧时，帧间隔会在 8 和 16 毫秒之间来回跳，看着比稳定 60 帧还卡。
   两秒里掉帧超过一成，就改成稳稳的隔帧画 */
const rate = { n: 0, miss: 0, half: false };
function steady(ms) {
  if (rate.half || !beat.ref || beat.ref > 11 || ms > 100) return; if (ms > beat.ref * 1.5) rate.miss++;
  if (++rate.n >= 240) { if (rate.miss > 24) { rate.half = true; beat.a.length = 0; beat.ref *= 2; } rate.n = rate.miss = 0; }
}
let nf = 0;
function loop(t) {
  requestAnimationFrame(loop);
  if (panel() && !busy && performance.now() > awake) { prev = t; return; } // 面板盖着就不画
  // 手机放着一分钟没人碰，才隔帧画省电；一碰就恢复满帧
  const lazy = TOUCH && !busy && phase === 'idle' && performance.now() - lastTouch > 60000;
  if (eco && t - prev < 30) return;
  if (rate.half && t - prev < beat.ref * .75) return;
  if (lazy && !VA.on && ++nf % 2 && t - prev < 25) return;
  const ms = t - prev; prev = t; update(Math.min(.05, (lazy ? ms : pace(ms)) / 1000 || .016)); post.render(); if (!lazy) { watch(ms); steady(ms); } if (duty.want && !busy && phase === 'idle' && !L.drag && !VIEW.drag && !VA.on) adapt();
}
topUp(); Save.connect({ adopted: () => { refresh(); hint('已接上你的云端进度'); }, state: showSave, idle: () => until(() => !busy) });
if (navigator.webdriver) window.__slot = { hitAt: (x, y) => { const o = pick({ clientX: x + box.left, clientY: y + box.top }); return o === hitArm ? 'arm' : o ? 'x' : ''; }, pt: n => { const o = { arm: hitArm, reel: hitReel, btn: hitBtn, bird: hitBird }[n], p = new THREE.Vector3(); camera.updateMatrixWorld(); o.updateWorldMatrix(true, false); o.localToWorld(p.set(0, n === 'arm' ? .15 : 0, 0)).project(camera); return [(p.x + 1) / 2 * box.width, (1 - p.y) / 2 * box.height]; }, run: () => requestAnimationFrame(loop), Save, post, scene, VIEW, coins, verts, fitArm, look2, applyLook, avail: () => avail(), hitArm, camera, box: () => box, charge: () => chV, Mset: M, setTier: t => { tier = t; resize(); }, q: () => ({ tier, ss: post.rt.width / canvas.width, aa: post.rt.samples, dev, w: canvas.width, h: canvas.height }), S, FX, reels, press, play, trial, openVault, closeVault, vaultTab, vaultPick, vaultAct, VA, setScene, setFree, SC, NS, EG, CT, eggAt, ult, claim, found, held: () => [held, later], poke, petBird, topUp, bird, foil, update, render: () => post.render(), audioInfo, audioStats, duty, watch, adapt, beat, sfx, strike, wake, setTab, panel, bolt, SP, L, setLever, feather: () => plumeObj.visible, force: s => force = Array.isArray(s) ? { stops: s } : s, buySkin, buySkill, UP, state: () => ({ phase, busy, inFree, T, winShown, credit: S.credit, heat: S.heat }), M, renderer };
else requestAnimationFrame(loop);
