// 五款摇杆。支点在原点，杆身朝 +y，长约 2.1
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, std, mesh, group, ball, lathe, tube, ext, bake, gemOf } from './models.js';

const PI = Math.PI, glow = (c, k) => { const m = std({ color: 0x080808, emissive: c, emissiveIntensity: k, roughness: .3 }); m.userData.base = k; return m; };
const steel = std({ color: 0xaab4c4, metalness: 1, roughness: .24 }), dark = std({ color: 0x2a2c36, metalness: 1, roughness: .38 }), chrome = std({ color: 0xe8eefa, metalness: 1, roughness: .1 }),
  leather = std({ color: 0x4a2010, roughness: .75 }), black = std({ color: 0x050406, roughness: .8 }), red = std({ color: 0xc01808, metalness: .7, roughness: .22, emissive: 0x500400, emissiveIntensity: .4 }), bone = std({ color: 0xfff0cc, roughness: .35 });
const hub = m => ball(.2, m), rod = (r0, r1, y0, y1, m) => mesh(new THREE.CylinderGeometry(r1, r0, y1 - y0, 18), m, [0, (y0 + y1) / 2, 0]), ring = (r, t, y, m) => mesh(new THREE.TorusGeometry(r, t, 8, 28), m, [0, y, 0], [PI / 2, 0, 0]);
const wrap = (y0, y1, r, n, m) => Array.from({ length: n }, (_, i) => mesh(new THREE.TorusGeometry(r, .032, 7, 18), m, [0, y0 + (y1 - y0) * i / (n - 1), 0], [PI / 2 + .22, 0, 0]));

function hammer() {
  const g = new THREE.Group(), rune = glow(0x38b4ff, 1.5), steps = [.2, .55, .9].map(k => { const m = glow(0x38b4ff, 1.7); m.userData.step = k; return m; }); let bar = 0; // 符文分三段，攒得越多亮得越多
  g.add(hub(dark), rod(.07, .07, 0, 1.75, dark), ...wrap(.55, 1.3, .078, 13, leather), ring(.1, .035, .45, MAT.gold), ring(.1, .035, 1.4, MAT.gold), ring(.13, .03, .24, steel));
  g.add(mesh(new RoundedBoxGeometry(.6, .56, .56, 3, .05), steel, [0, 2, 0]));
  for (const s of [-1, 1]) g.add(mesh(new RoundedBoxGeometry(.2, .68, .68, 3, .06), steel, [s * .33, 2, 0]), mesh(new RoundedBoxGeometry(.06, .5, .5, 2, .02), dark, [s * .43, 2, 0]), mesh(new RoundedBoxGeometry(.05, .72, .72, 2, .02), MAT.gold, [s * .235, 2, 0]));
  // 锤面符文
  const z = .287; for (const [x0, y0, x1, y1] of [[0, -.2, 0, .2], [0, .2, .13, .07], [0, .02, .13, -.11], [0, .2, -.13, .07], [-.13, .07, 0, -.06]]) { const L = Math.hypot(x1 - x0, y1 - y0); for (const f of [1, -1]) g.add(mesh(new THREE.BoxGeometry(L + .03, .036, .03), steps[Math.min(2, bar >> 1)], [(x0 + x1) / 2, 2 + (y0 + y1) / 2, f * z], [0, 0, Math.atan2(y1 - y0, x1 - x0)])); bar++; }
  g.add(ring(.1, .022, 1.62, rune), mesh(new THREE.ConeGeometry(.1, .2, 6), MAT.gold, [0, 2.38, 0]));
  return { g, glow: [rune, ...steps], spark: [1, 2.4, 5], tip: 2 };
}
function sword(bare) { // bare：大招里飞出来的那把，没有支点球，剑尖是尖的
  const g = new THREE.Group(), core = glow(0x30ffe0, 1.1), s = new THREE.Shape();
  if (bare) { s.moveTo(0, -.85); s.lineTo(-.1, -.45); s.lineTo(-.085, 1.15); } else { s.moveTo(-.12, 0); s.lineTo(-.085, 1.15); } s.lineTo(.085, 1.15); s.lineTo(...(bare ? [.1, -.45] : [.12, 0])); s.closePath();
  if (!bare) g.add(hub(MAT.gold)); g.add(mesh(ext(s, .03, .03, 4), chrome, [0, .14, -.02]), mesh(new THREE.BoxGeometry(.035, .95, .1), core, [0, .76, 0]));
  const q = new THREE.Shape(); q.moveTo(-.46, .16); q.quadraticCurveTo(-.34, -.03, -.1, -.06); q.lineTo(.1, -.06); q.quadraticCurveTo(.34, -.03, .46, .16); q.quadraticCurveTo(.26, .1, .1, .12); q.lineTo(-.1, .12); q.quadraticCurveTo(-.26, .1, -.46, .16);
  g.add(mesh(ext(q, .12, .025, 12), MAT.gold, [0, 1.36, -.06])); for (const k of [-1, 1]) g.add(ball(.055, MAT.ruby, [k * .46, 1.53, 0], null, 16));
  g.add(rod(.065, .06, 1.45, 2.0, leather), ...wrap(1.52, 1.98, .068, 8, MAT.gold), mesh(new THREE.CylinderGeometry(.11, .08, .08, 20), MAT.gold, [0, 2.05, 0]));
  const gm = gemOf(.19, core); gm.position.y = 2.24; g.add(gm); const eye = gemOf(.1, core); eye.position.set(0, 1.4, .13); g.add(eye); for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; g.add(mesh(tube([[Math.sin(a) * .1, 2.07, Math.cos(a) * .1], [Math.sin(a) * .18, 2.2, Math.cos(a) * .18], [Math.sin(a) * .07, 2.42, Math.cos(a) * .07]], .02, 10), MAT.gold)); }
  return { g, glow: [core], spark: [.8, 4, 3.4], tip: 2.2 };
}
function skull() {
  const g = new THREE.Group(), fire = glow(0xff2a6a, 2.2);
  g.add(hub(chrome), rod(.075, .06, 0, 1.62, chrome)); for (let i = 0; i < 7; i++) g.add(ring(.095, .034, .34 + i * .17, i % 2 ? chrome : dark));
  const h = new THREE.Group(); h.position.y = 1.98;
  h.add(ball(.34, chrome, [0, .06, -.03], [.95, .95, 1.06], 34), ball(.25, chrome, [0, -.08, .13], [1.02, .78, .82], 28));
  for (const s of [-1, 1]) h.add(ball(.098, black, [s * .125, .035, .275], [1, 1.08, .7], 18), ball(.05, fire, [s * .125, .035, .325], null, 14), ball(.085, chrome, [s * .225, -.09, .17], [1, .7, 1], 16), mesh(tube([[s * .03, .15, .33], [s * .13, .165, .345], [s * .235, .1, .27]], .034, 10), chrome));
  h.add(mesh(new THREE.ConeGeometry(.045, .11, 3), black, [0, -.085, .335], [.1, 0, 0]), mesh(new RoundedBoxGeometry(.29, .11, .2, 3, .04), black, [0, -.215, .2]), mesh(new RoundedBoxGeometry(.3, .1, .26, 3, .045), chrome, [0, -.315, .165]));
  for (let i = -2; i <= 2; i++) for (const y of [-.185, -.25]) h.add(mesh(new RoundedBoxGeometry(.048, .06, .04, 2, .014), bone, [i * .054, y, .305 - Math.abs(i) * .012]));
  // 火焰形的鸡冠
  for (let i = 0; i < 6; i++) { const a = -.5 + i * .42; h.add(mesh(new THREE.ConeGeometry(.055, .26 - Math.abs(i - 2) * .03, 8), fire, [0, .06 + Math.cos(a) * .42, -.03 - Math.sin(a) * .42 + .1], [-a, 0, 0])); }
  h.rotation.y = -.28; g.add(h); return { g, glow: [fire], spark: [5, .8, 2.2], tip: 2 };
}
function dragon() {
  const g = new THREE.Group(), eye = glow(0xffa010, 2.6), throat = glow(0xff4a08, 1.6);
  g.add(hub(MAT.gold), rod(.09, .1, 0, 1.7, red)); for (let i = 0; i < 11; i++) { const y = .3 + i * .13; g.add(mesh(new THREE.TorusGeometry(.105, .034, 7, 20), i % 2 ? red : MAT.gold, [0, y, 0], [PI / 2 + .25, 0, 0]), mesh(new THREE.ConeGeometry(.045, .15, 5), MAT.gold, [0, y + .05, -.14], [-2, 0, 0])); }
  const h = new THREE.Group(); h.position.set(0, 1.94, -.04);
  h.add(ball(.27, red, [0, .05, 0], [.92, .88, 1.1], 28), mesh(new RoundedBoxGeometry(.34, .19, .5, 4, .08), red, [0, .03, .32], [.1, 0, 0]), mesh(new RoundedBoxGeometry(.28, .09, .44, 3, .04), red, [0, -.2, .23], [.42, 0, 0]), ball(.12, throat, [0, -.08, .24], [1, .6, 1.5], 14));
  h.add(mesh(new RoundedBoxGeometry(.13, .07, .42, 2, .03), MAT.gold, [0, .13, .32], [.1, 0, 0]));
  for (const s of [-1, 1]) {
    h.add(ball(.062, eye, [s * .185, .13, .16], [.7, 1, 1], 14), mesh(tube([[s * .08, .2, .3], [s * .2, .235, .18], [s * .26, .22, .02]], .04, 10), MAT.gold), ball(.055, MAT.gold, [s * .1, .09, .56], null, 12), ball(.024, black, [s * .11, .1, .605], null, 8));
    h.add(mesh(tube([[s * .13, .24, -.02], [s * .24, .44, -.14], [s * .22, .66, -.1], [s * .32, .8, .02]], .045, 18), MAT.gold), mesh(tube([[s * .21, .4, -.12], [s * .35, .46, -.12], [s * .42, .56, -.04]], .028, 10), MAT.gold));
    h.add(mesh(tube([[s * .14, .0, .52], [s * .36, -.06, .6], [s * .42, -.28, .5], [s * .5, -.32, .42]], .018, 18), MAT.gold));
    for (let i = 0; i < 4; i++) h.add(mesh(new THREE.ConeGeometry(.024, .085 - i * .008, 6), bone, [s * .13, -.09 - i * .006, .5 - i * .1], [PI, 0, 0]), mesh(new THREE.ConeGeometry(.02, .06, 6), bone, [s * .105, -.2 + i * .035 - .07, .42 - i * .09]));
    for (let i = 0; i < 4; i++) h.add(mesh(new THREE.ConeGeometry(.055, .32, 6), i % 2 ? MAT.gold : red, [s * (.2 + i * .012), .1 - i * .09, -.16], [-1.9, 0, s * -.65]));
  }
  h.rotation.y = -.55; h.scale.setScalar(1.06); g.add(h); return { g, glow: [eye, throat], spark: [5, 1.8, .4], tip: 2 };
}
/* 手感：notch 棘齿间距，follow 跟手快慢，curve 阻力曲线（大于 1 越拉越沉），drop 过临界点后的下坠力，k/c 弹簧和阻尼，shiver 拉动时的抖动 */
const FEEL = [null,
  { notch: .13, follow: 30, curve: .85, drop: 120, k: 170, c: 8, shiver: 0 },
  { notch: .24, follow: 12, curve: 1.5, drop: 260, k: 85, c: 7, shiver: 0 },
  { notch: .085, follow: 46, curve: .7, drop: 85, k: 300, c: 19, shiver: 0 },
  { notch: .065, follow: 26, curve: .95, drop: 140, k: 210, c: 4.2, shiver: .022 },
  { notch: .16, follow: 17, curve: 1.2, drop: 110, k: 110, c: 11, shiver: .005 },
];
export const makeBlade = () => { const o = bake(sword(true).g, true); return o; };
export function buildLevers(classic) {
  const out = [null, { o: classic, glow: [], spark: [4, 2, .7], tip: 2.05, feel: FEEL[1] }];
  for (const f of [hammer, sword, skull, dragon]) { const r = f(); out.push({ ...r, o: bake(r.g, true), feel: FEEL[out.length] }); }
  return out;
}
