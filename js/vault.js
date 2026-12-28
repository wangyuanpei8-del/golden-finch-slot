// 宝藏库：金库大门、金山、宝箱，五座展台上各立一根能真拉的摇杆
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { MAT, LITE, std, phys, mesh, group, ball, lathe, ext, gemOf, bake, coinGeometry } from './models.js';

const PI = Math.PI, GAP = 3.5, HY = 2.02, HZ = .5;
const brass = std({ color: 0xc98f3a, metalness: 1, roughness: .27 }), steel = std({ color: 0x4c5562, metalness: 1, roughness: .38 }), dark = std({ color: 0x2b2f38, metalness: 1, roughness: .4 }),
  wall = phys({ color: 0x06332b, roughness: .5, clearcoat: .6, clearcoatRoughness: .2 }), wood = phys({ color: 0x4a1a0c, roughness: .45, clearcoat: .7, clearcoatRoughness: .2 }), velvet = std({ color: 0x8a0a1c, roughness: .85 });
const ring = (r, t, m, p, n = 72) => mesh(new THREE.TorusGeometry(r, t, 12, n), m, p), cyl = (a, b, h, m, p, r, n = 48) => mesh(new THREE.CylinderGeometry(a, b, h, n), m, p, r);
let seed = 11; const rnd = (a, b) => a + ((seed = seed * 16807 % 2147483647) / 2147483647) * (b - a);

function door() { // 圆形金库门
  const g = new THREE.Group(), flat = [PI / 2, 0, 0];
  g.add(cyl(4.25, 4.35, .5, dark, null, flat, 80), ring(4.1, .16, brass, [0, 0, .28]), cyl(3.7, 3.8, .5, steel, [0, 0, .25], flat, 80), ring(3.3, .07, brass, [0, 0, .52]), cyl(2.35, 2.45, .3, dark, [0, 0, .5], flat, 64), ring(2.4, .09, brass, [0, 0, .64]), cyl(1.25, 1.35, .3, steel, [0, 0, .72], flat, 56), ring(1.22, .05, brass, [0, 0, .88]));
  for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; g.add(cyl(.17, .2, .22, brass, [Math.cos(a) * 2.88, Math.sin(a) * 2.88, .58], flat, 18), ball(.12, brass, [Math.cos(a) * 3.9, Math.sin(a) * 3.9, .34], null, 14)); }
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; g.add(mesh(new RoundedBoxGeometry(.16, 1.0, .12, 2, .04), brass, [Math.cos(a) * 1.85, Math.sin(a) * 1.85, .7], [0, 0, a - PI / 2])); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + .3; g.add(mesh(new THREE.CapsuleGeometry(.07, 1.7, 4, 12), brass, [Math.cos(a) * .85, Math.sin(a) * .85, 1.05], [0, 0, a - PI / 2]), ball(.17, MAT.gold, [Math.cos(a) * 1.85, Math.sin(a) * 1.85, 1.05], null, 18)); }
  g.add(ball(.36, MAT.gold, [0, 0, 1.0], [1, 1, .6], 30)); return g;
}
const ingotGeo = (() => { const s = new THREE.Shape(); s.moveTo(-.2, 0); s.lineTo(.2, 0); s.lineTo(.14, .17); s.lineTo(-.14, .17); s.closePath(); return ext(s, .62, .02, 2); })();
function shelf(s) {
  const g = new THREE.Group(); for (const x of [-1.75, 1.75]) g.add(mesh(new RoundedBoxGeometry(.18, 7, .9, 2, .04), wood, [x, 3.4, 0]), ball(.16, MAT.gold, [x, 7.05, 0], null, 18)); g.add(mesh(new THREE.BoxGeometry(3.5, 7, .06), wood, [0, 3.4, -.45]));
  for (let l = 0; l < 4; l++) {
    const y = .55 + l * 1.65; g.add(mesh(new RoundedBoxGeometry(3.6, .12, 1, 2, .03), wood, [0, y, 0]), mesh(new THREE.BoxGeometry(3.6, .05, .04), brass, [0, y, .51]));
    if ((l + (s > 0 ? 1 : 0)) % 2) for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) g.add(mesh(ingotGeo, MAT.gold, [-1.0 + r * .26 + i * .52, y + .07 + r * .2, -.3]));
    else for (let i = 0; i < 4; i++) { const x = -1.2 + i * .8, m = [MAT.ruby, MAT.gem, MAT.grape, MAT.gemLight][(i + l) % 4], q = gemOf(.27, m); q.position.set(x, y + .5, .05); g.add(q, mesh(lathe([[0, 0], [.2, 0], [.1, .06], [.06, .16], [.14, .24], [0, .24]], 20), brass, [x, y + .06, .05])); }
  }
  return g;
}
function chest() {
  const g = new THREE.Group(); g.add(mesh(new RoundedBoxGeometry(1.7, .85, 1.1, 3, .06), wood, [0, .43, 0]));
  const lid = new THREE.Group(); lid.position.set(0, .85, -.55); lid.rotation.x = -1.15; const L = new THREE.CylinderGeometry(.55, .55, 1.68, 28, 1, false, 0, PI); lid.add(mesh(L, wood, [0, 0, .55], [0, PI / 2, PI / 2]), ...[-.6, 0, .6].map(x => mesh(new THREE.TorusGeometry(.56, .035, 8, 28, PI), brass, [x, 0, .55], [0, PI / 2, 0]))); g.add(lid);
  for (const x of [-.6, 0, .6]) g.add(mesh(new THREE.BoxGeometry(.13, .88, 1.14), brass, [x, .43, 0])); g.add(mesh(new RoundedBoxGeometry(.3, .32, .1, 2, .03), MAT.gold, [0, .62, .58]), ball(.62, MAT.gold, [0, .72, 0], [1.15, .42, .75], 24)); return g;
}
export function buildVault(LV) {
  const root = new THREE.Group(), stat = new THREE.Group();
  const d = door(); d.position.set(0, 4.9, -6.9); stat.add(d, mesh(new THREE.BoxGeometry(110, 34, .4), wall, [0, 14, -7.5]));
  for (let i = -9; i <= 9; i++) if (i) { const x = i * 4.75; stat.add(mesh(new RoundedBoxGeometry(.7, 32, .5, 2, .08), wall, [x, 14, -7.1])); for (const o of [-.26, 0, .26]) stat.add(mesh(new THREE.CylinderGeometry(.045, .045, 31, 10), brass, [x + o, 14, -6.82])); }
  stat.add(mesh(new THREE.BoxGeometry(110, .3, .3), brass, [0, 10.6, -7.2]), mesh(new THREE.BoxGeometry(110, .5, .3), brass, [0, -.7, -7.2]));
  for (const s of [-1, 1]) { const h = shelf(s); h.position.set(s * 7.4, -.9, -4.6); h.rotation.y = -s * .32; const c = chest(); c.position.set(s * 4.1, -.9, -2.3); c.rotation.y = -s * .45; c.scale.setScalar(1.15); stat.add(h, c); }
  stat.add(cyl(3.1, 3.25, .3, MAT.ink, [0, -.75, .3], null, 80), ring(3.12, .05, brass, [0, -.61, .3], 90)); stat.children.at(-1).rotation.x = PI / 2;
  const b = bake(stat, true); b.traverse(o => o.castShadow = false); root.add(b);
  const fl = mesh(new THREE.PlaneGeometry(110, 70), phys({ color: 0x0a1f1b, roughness: .16, metalness: .35, clearcoat: 1, clearcoatRoughness: .08 }), [0, -.9, 26], [-PI / 2, 0, 0]); fl.receiveShadow = true; root.add(fl);
  // 金山：一堆真的金币
  const N = LITE ? 420 : 900, coins = new THREE.InstancedMesh(coinGeometry(), MAT.gold, N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), one = new THREE.Vector3(1.25, 1.25, 1.25), p = new THREE.Vector3();
  const hills = [[-2.9, -3.6, 1.7, 1.5], [2.9, -3.6, 1.7, 1.5], [-5.2, -.6, 1.5, 1.0], [5.2, -.6, 1.5, 1.0], [0, -4.6, 2.2, 1.0]];
  for (let i = 0; i < N; i++) { const [x, z, r, h] = hills[i % 5], a = rnd(0, 6.283), k = Math.sqrt(rnd(0, 1.15)); p.set(x + Math.cos(a) * k * r, -.88 + h * Math.max(0, 1 - k) ** 1.1, z + Math.sin(a) * k * r * .8); const s = k < 1 ? .75 : .1; coins.setMatrixAt(i, m.compose(p, q.setFromEuler(e.set(rnd(-s, s), rnd(0, 6), rnd(-s, s))), one)); }
  coins.frustumCulled = false; coins.receiveShadow = true; root.add(coins);
  for (const [x, z, r, h] of hills) { const o = mesh(new THREE.ConeGeometry(r * .97, h, 28, 1), MAT.gold, [x, -.92 + h / 2, z], null, [1, 1, .8]); root.add(o); }
  // 展台
  const stands = new THREE.Group(); stands.visible = false;
  const base = group(mesh(lathe([[0, -.62], [1.02, -.62], [1.02, -.5], [.86, -.42], [.62, -.2], [.56, .5], [.62, 1.0], [.86, 1.2], [.92, 1.3], [.92, 1.42], [0, 1.42]], 48), MAT.jade.clone()), ring(.95, .045, brass, [0, 1.36, 0], 60), ring(.6, .035, brass, [0, -.1, 0], 48), ring(1.0, .04, brass, [0, -.52, 0], 60), mesh(new RoundedBoxGeometry(1.25, .2, 1.05, 4, .09), velvet, [0, 1.52, 0]));
  for (const k of [1, 2, 3]) base.children[k].rotation.x = PI / 2; for (const s of [-1, 1]) base.add(mesh(new RoundedBoxGeometry(.1, .72, .5, 3, .05), brass, [s * .3, 1.86, 0]), cyl(.17, .17, .12, MAT.gold, [s * .36, HY, 0], [0, 0, PI / 2], 28)); base.add(cyl(.09, .09, .66, steel, [0, HY, 0], [0, 0, PI / 2], 20));
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; base.add(ball(.055, i % 2 ? MAT.gold : MAT.ruby, [Math.cos(a) * .9, 1.36, Math.sin(a) * .9], null, 12)); }
  const proto = bake(base, true), arms = [null], spots = [null];
  LV.forEach((v, i) => { if (!v) return; const g = new THREE.Group(), arm = new THREE.Group(), o = v.o.clone(); o.visible = true; g.add(proto.clone()); arm.position.set(0, HY, 0); arm.rotation.x = -.18; arm.add(o); g.add(arm); g.position.set((i - 1) * GAP, 0, HZ); stands.add(g); arms[i] = arm; spots[i] = g; });
  root.visible = false;
  return { root, proto, stands, arms, spots, hub: [0, HY, HZ], GAP };
}
