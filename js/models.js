// 全部模型都是代码建模：挤出、车削、放样，没有外部素材。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import GLYPHS from './glyphs.js';
import { hookShadow, weld } from './gpu.js';

const V2 = (x, y) => new THREE.Vector2(x, y), V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// 手机走精简路线：少切面、不用清漆层，画面差别很小，但省下大半开销
export { std, phys, mesh, group, ball, lathe, tube, ext, gemOf, seg };
export const TOUCH = matchMedia('(pointer:coarse)').matches;
// 电脑也走这条路线：很多笔记本是集成显卡，清漆层要多算两遍反射，肉眼几乎看不出
export const LITE = true;
const seg = n => Math.max(8, Math.round(n * (TOUCH ? .62 : .8)));
const phys = o => { if (!LITE) return new THREE.MeshPhysicalMaterial(o); const { clearcoat, clearcoatRoughness, iridescence, iridescenceIOR, sheen, sheenRoughness, sheenColor, ...r } = o; if (clearcoat) r.roughness = Math.max(.08, (r.roughness ?? .4) * .6); return new THREE.MeshStandardMaterial(r); };
const std = o => new THREE.MeshStandardMaterial(o);

export const MAT = {
  brass: std({ color: 0xc98f3a, metalness: 1, roughness: .27 }),
  gold: std({ color: 0xffbf4d, metalness: 1, roughness: .17, emissive: 0xff8a18, emissiveIntensity: .07 }),
  sign: std({ color: 0xffc860, metalness: 1, roughness: .3, emissive: 0xff8a1c, emissiveIntensity: .22 }),
  shout: std({ color: 0xffd266, metalness: .9, roughness: .28, emissive: 0xff9a1a, emissiveIntensity: .75 }),
  wine: phys({ color: 0x3a0109, roughness: .35, clearcoat: 1, clearcoatRoughness: .1 }),
  jade: phys({ color: 0x07493c, roughness: .42, metalness: .15, clearcoat: 1, clearcoatRoughness: .06 }),
  jadeDark: phys({ color: 0x032a24, roughness: .45, clearcoat: 1, clearcoatRoughness: .1 }),
  ruby: phys({ color: 0xb00a1c, roughness: .28, clearcoat: 1, clearcoatRoughness: .04 }),
  ink: phys({ color: 0x120c12, roughness: .3, clearcoat: 1, clearcoatRoughness: .08 }),
  cavity: std({ color: 0x0a0506, roughness: 1 }),
  cherry: phys({ color: 0xc4061a, roughness: .2, clearcoat: 1, clearcoatRoughness: .03 }),
  leaf: phys({ color: 0x2c8a2c, roughness: .4, clearcoat: .6 }),
  stem: std({ color: 0x5c7a22, roughness: .6 }),
  lemon: phys({ color: 0xffc908, roughness: .38, clearcoat: .7, clearcoatRoughness: .25 }),
  grape: phys({ color: 0x5b1391, roughness: .28, clearcoat: .7, clearcoatRoughness: .12 }),
  rind: phys({ color: 0x0c6b26, roughness: .3, clearcoat: 1 }),
  pith: std({ color: 0xe9f5c8, roughness: .6 }),
  flesh: phys({ color: 0xf0263a, roughness: .6, clearcoat: .12, clearcoatRoughness: .5 }),
  gemLight: phys({ color: 0xd6f6ff, metalness: .35, roughness: .04, emissive: 0x3fb4ff, emissiveIntensity: .25, envMapIntensity: 2.4 }),
  gem: phys({ color: 0x4cc0ff, metalness: .45, roughness: .04, emissive: 0x0a7cff, emissiveIntensity: .25, envMapIntensity: 2.4 }),
  gemDeep: phys({ color: 0x1667d8, metalness: .5, roughness: .04, emissive: 0x0430a0, emissiveIntensity: .3, envMapIntensity: 2.4 }),
  plum: phys({ color: 0x1d1030, roughness: .25, clearcoat: 1, clearcoatRoughness: .05 }),
  cream: phys({ color: 0xfff0cf, roughness: .4, clearcoat: .5 }),
  feather: phys({ color: 0xffa90f, metalness: .35, roughness: .3, clearcoat: 1, clearcoatRoughness: .1 }),
  beak: phys({ color: 0xff7a2b, roughness: .3, clearcoat: 1 }),
  eye: phys({ color: 0x050308, roughness: .05, clearcoat: 1, clearcoatRoughness: .01 }),
};

const mesh = (g, m, p, r, s) => {
  const o = new THREE.Mesh(g, m);
  if (p) o.position.set(...p); if (r) o.rotation.set(...r);
  if (s) typeof s === 'number' ? o.scale.setScalar(s) : o.scale.set(...s);
  return o;
};
const group = (...c) => { const g = new THREE.Group(); g.add(...c); return g; };
const ball = (r, m, p, s, n = 28) => mesh(new THREE.SphereGeometry(r, seg(n), Math.round(seg(n) * .7)), m, p, null, s);
// 车削轮廓统一从下往上，法线才朝外
const lathe = (pts, n = 40) => new THREE.LatheGeometry((pts[0][1] > pts.at(-1)[1] ? [...pts].reverse() : pts).map(p => V2(...p)), seg(n));
const tube = (pts, r, n = 24) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), seg(n), r, LITE ? 7 : 10);
const spline = (pts, n = 40) => new THREE.SplineCurve(pts.map(p => V2(...p))).getPoints(n).map(p => [Math.max(p.x, 0), p.y]);

/* 把颜色、粗糙度、金属度、清漆写进顶点，一个符号的十几种材质就能一次画完，看起来不变 */
const FUSE = (LITE ? std : o => new THREE.MeshPhysicalMaterial(o))(LITE ? {} : { clearcoat: 1, clearcoatRoughness: .1 });
FUSE.onBeforeCompile = s => {
  hookShadow(s);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC,aM,aE;varying vec4 vM;varying vec3 vC,vE;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvM=aM;vC=aC.rgb;vE=aE.rgb*8.;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vM;varying vec3 vC,vE;').replace('#include <color_fragment>', 'diffuseColor.rgb*=vC;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor=vM.x;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance=vE;')
    .replace('#include <lights_physical_fragment>', THREE.ShaderChunk.lights_physical_fragment.replace('material.clearcoat = clearcoat;', 'material.clearcoat = vM.z;').replace('material.clearcoatRoughness = clearcoatRoughness;', 'material.clearcoatRoughness = vM.w;'));
};
// 会随外观变色、会发光变化、带贴图的不能并
const canFuse = m => m.isMeshStandardMaterial && !m.map && !m.transparent && m.envMapIntensity === 1 && !m.userData.base && !m.iridescence && ![MAT.jade, MAT.jadeDark, MAT.brass].includes(m);
// 顶点数据压紧：法线、颜色用 16 位，材质用 8 位，体积约为原来的一半
function paint(g, m) {
  const n = g.attributes.position.count, c = m.color, e = m.emissive, i = m.emissiveIntensity / 8;
  const fill = (k, T, v) => { const top = T === Uint8Array ? 255 : 65535, q = v.map(x => Math.round(Math.min(1, Math.max(0, x)) * top)), a = new T(n * 4); for (let j = 0; j < a.length; j++) a[j] = q[j & 3]; g.setAttribute(k, new THREE.BufferAttribute(a, 4, true)); };
  fill('aC', Uint16Array, [c.r, c.g, c.b, 1]); fill('aM', Uint8Array, [m.roughness, m.metalness, m.clearcoat ?? 0, m.clearcoatRoughness ?? 0]); fill('aE', Uint16Array, [e.r * i, e.g * i, e.b * i, 1]);
  const f = g.attributes.normal, w = new THREE.BufferAttribute(new Int16Array(n * 4), 4, true); for (let j = 0; j < n; j++) w.setXYZ(j, f.getX(j), f.getY(j), f.getZ(j)); g.setAttribute('normal', w); g.deleteAttribute('uv');
}

// 按材质合并，减少绘制次数
export function bake(src, fuse = false) {
  src.updateMatrixWorld(true);
  const by = new Map(), inv = src.matrixWorld.clone().invert();
  src.traverse(o => {
    if (!o.isMesh) return;
    const g = o.geometry.clone();
    for (const k of Object.keys(g.attributes)) if (!(o.material === FUSE ? ['position', 'normal', 'aC', 'aM', 'aE'] : ['position', 'normal', 'uv']).includes(k)) g.deleteAttribute(k);
    weld(g).applyMatrix4(inv.clone().multiply(o.matrixWorld));
    let m = o.material; if (fuse && m !== FUSE && canFuse(m)) { paint(g, m); m = FUSE; }
    by.has(m) || by.set(m, []); by.get(m).push(g);
  });
  const out = new THREE.Group();
  for (const [m, gs] of by) { const o = new THREE.Mesh(mergeGeometries(gs), m); o.castShadow = o.receiveShadow = true; out.add(o); }
  return out;
}

/* ---------- 立体字 ---------- */
const shapeCache = {};
function glyphShapes(ch) {
  if (shapeCache[ch]) return shapeCache[ch];
  const sp = new THREE.ShapePath(), k = .01;
  for (const [, t, a] of GLYPHS[ch].p.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
    const n = a.trim().split(' ').map((v, i) => +v * (i % 2 ? -k : k));
    if (t === 'M') sp.moveTo(...n); if (t === 'L') sp.lineTo(...n);
    if (t === 'Q') sp.quadraticCurveTo(...n); if (t === 'C') sp.bezierCurveTo(...n);
  }
  return shapeCache[ch] = sp.toShapes();
}
const geoCache = {};
function glyphGeo(ch, depth, bevel, grow) {
  const key = [ch, depth, bevel, grow].join();
  return geoCache[key] ||= weld(new THREE.ExtrudeGeometry(glyphShapes(ch), { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel + grow, bevelOffset: 0, bevelSegments: LITE ? 2 : 3, curveSegments: LITE ? 2 : 6 }));
}
// 金色正面 + 外扩一圈的底色，底边居中
export function text3d(str, size, { front = MAT.gold, back = MAT.ruby, depth = .14, outline = .05, gap = 0, bevel = .018 } = {}) {
  const g = new THREE.Group(); let x = 0;
  for (const ch of str) {
    const w = GLYPHS[ch].w + gap;
    g.add(mesh(glyphGeo(ch, depth, bevel, 0), front, [x, 0, .05]));
    if (back) g.add(mesh(glyphGeo(ch, depth * .7, bevel, outline), back, [x, 0, -.06]));
    x += w;
  }
  g.children.forEach(c => { c.position.x -= (x - gap) / 2; c.castShadow = true; });
  const o = group(g); g.scale.setScalar(size); o.userData.w = x * size; return o;
}

/* ---------- 标签小牌 ---------- */
export const texts = []; // 字体加载好后统一重画
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.redraw = () => { const x = c.getContext('2d', { willReadFrequently: w === 640 }); x.clearRect(0, 0, w, h); draw(x, w, h); t.needsUpdate = true; };
  t.redraw(); texts.push(t); return t;
}
function plaque(txt) {
  const t = canvasTex(256, 96, (x, w, h) => {
    x.fillStyle = '#8f0716'; x.fillRect(0, 0, w, h);
    x.fillStyle = '#ffe9b8'; x.font = '700 70px "Finch Text",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, w / 2, h / 2 + 2);
  });
  return group(mesh(new RoundedBoxGeometry(.66, .28, .1, 3, .04), MAT.gold, [0, 0, 0]),
    mesh(new THREE.PlaneGeometry(.58, .21), std({ map: t, roughness: .35 }), [0, 0, .056]));
}

/* ---------- 符号 ---------- */
function leaf(len, m = MAT.leaf) {
  const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(len * .5, len * .42, len, 0); s.quadraticCurveTo(len * .5, -len * .42, 0, 0);
  return new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .02, bevelEnabled: true, bevelSize: .015, bevelThickness: .025, bevelSegments: 3, curveSegments: 12 }), m);
}
const put = (o, p, r = [0, 0, 0], s = 1) => { o.position.set(...p); o.rotation.set(...r); o.scale.setScalar(s); return o; };

const GLINT = std({ color: 0, emissive: 0xffffff, roughness: 1 });
export function makeBird() {
  // 朝 +z，脚底在 y=0，高约 1.5
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  body.add(ball(.56, MAT.feather, [0, .6, 0], [1, .98, .96], 44), ball(.46, MAT.cream, [0, .46, .17], [.88, .8, .9], 40));
  for (let i = 0; i < 7; i++) body.add(ball(.09, i % 2 ? MAT.gold : MAT.feather, [Math.sin((i - 3) * .3) * .46, .84 - Math.cos((i - 3) * .3) * .05, .24 + Math.cos((i - 3) * .3) * .22], [1, 1.3, .7], 14));
  const tail = new THREE.Group(); tail.position.set(0, .42, -.46);
  for (let i = -2; i <= 2; i++) tail.add(put(ball(.1, i % 2 ? MAT.gold : MAT.ink, [0, 0, 0], null, 16), [i * .09, .12, -.2], [-1.0, 0, -i * .2]));
  tail.children.forEach(c => c.scale.set(.8, 3.2, .4));
  head.position.set(0, 1.0, .07);
  head.add(ball(.46, MAT.feather, [0, .06, 0], [1, .93, .97], 40), ball(.36, MAT.ruby, [0, .03, .15], [1, .82, .9], 36));
  head.add(mesh(new THREE.ConeGeometry(.1, .24, 20), MAT.beak, [0, -.01, .55], [Math.PI / 2 + .12, 0, 0], [1.15, 1, .8]));
  for (const s of [-1, 1]) {
    head.add(ball(.105, MAT.cream, [s * .19, .13, .385], [1, 1, .55], 22), ball(.078, MAT.eye, [s * .185, .13, .432], [1, 1, .6], 22));
    head.add(ball(.02, GLINT, [s * .185 + .025, .165, .474], null, 8));
    body.add(mesh(tube([[s * .17, .12, .1], [s * .18, .02, .14]], .03, 4), MAT.beak));
    for (let i = -1; i <= 1; i++) body.add(ball(.035, MAT.beak, [s * .18 + i * .06, .02, .2], [1, .7, 2.2], 10));
  }
  const crest = new THREE.Group(); crest.position.set(0, .44, 0);
  for (let i = -1; i <= 1; i++) { const f = ball(.06, i ? MAT.gold : MAT.ruby, [i * .07, .1, -.02], [.8, 2.4, .6], 14); f.rotation.z = -i * .45; crest.add(f); }
  head.add(crest);
  const wings = [-1, 1].map(s => {
    const w = new THREE.Group(); w.position.set(s * .5, .82, -.02);
    [[.17, MAT.feather, 0, .5], [.13, MAT.ink, -.02, .66], [.12, MAT.gold, .03, .6], [.12, MAT.ink, -.09, .6]].forEach(([r, m, z, l], i) => {
      const f = ball(r, m, [s * (.05 - i * .012), -l * .42 - i * .03, -.02 - i * .1], null, 20); f.scale.set(.42, l * 2.4, 1 - i * .1); f.rotation.x = .16 + i * .16; w.add(f);
    });
    return w;
  });
  const b2 = bake(body, true), h2 = bake(head, true), t2 = bake(tail, true); t2.position.copy(tail.position); h2.position.copy(head.position);
  b2.add(h2, t2);
  const ws = wings.map(w => { const b = bake(w, true); b.position.copy(w.position); b2.add(b); return b; });
  root.add(b2); root.userData = { body: b2, head: h2, wings: ws, tail: t2 };
  return root;
}

const BUILD = {
  cherry() {
    const g = new THREE.Group(), prof = lathe(spline([[0, -.23], [.15, -.19], [.235, -.02], [.2, .14], [.09, .2], [0, .155]]), 40);
    g.add(mesh(prof, MAT.cherry, [-.21, -.2, .03], [0, 0, .16]), mesh(prof, MAT.cherry, [.2, -.25, -.02], [0, 0, -.14]));
    g.add(mesh(tube([[-.23, -.04, .03], [-.17, .2, .02], [.06, .42, 0]], .021), MAT.stem), mesh(tube([[.22, -.09, -.02], [.2, .16, 0], [.06, .42, 0]], .021), MAT.stem));
    g.add(ball(.042, MAT.stem, [.06, .42, 0]), put(leaf(.42), [.05, .41, 0], [.35, .25, -.18]), put(leaf(.3), [.05, .41, 0], [.3, 0, 2.75]));
    return g;
  },
  lemon() {
    const g = new THREE.Group();
    const geo = lathe(spline([[0, -.5], [.05, -.47], [.09, -.4], [.24, -.26], [.33, 0], [.25, .25], [.1, .38], [.06, .44], [0, .46]], 48), 48);
    g.add(mesh(geo, MAT.lemon, [0, -.05, 0], [0, 0, -1.02], .92), put(leaf(.36), [.32, .2, .05], [.2, .2, 2.3]), put(leaf(.26), [.34, .2, .05], [.2, -.2, .9]));
    return g;
  },
  grape() {
    const g = new THREE.Group();
    [[4, .16], [5, .0], [4, -.14], [3, -.28], [1, -.4]].forEach(([n, y], r) => { for (let i = 0; i < n; i++) { const k = i - (n - 1) / 2; g.add(ball(.118, MAT.grape, [k * .175, y + (i % 2) * .02, .12 - Math.abs(k) * .06], null, 22)); if (i < n - 1) g.add(ball(.115, MAT.grape, [(k + .5) * .175, y - .03, -.02], null, 14)); } });
    g.add(mesh(tube([[0, .2, .02], [.01, .36, 0], [.09, .47, 0]], .03), MAT.stem), put(leaf(.34), [.01, .3, .1], [.4, .1, .25]), put(leaf(.32), [-.01, .3, .1], [.4, -.1, 2.75]));
    return g;
  },
  melon() {
    const g = new THREE.Group();
    const arc = (r0, r1, d, m, z) => { const s = new THREE.Shape(); s.absarc(0, 0, r1, Math.PI, Math.PI * 2, false); if (r0) s.absarc(0, 0, r0, Math.PI * 2, Math.PI, true); s.closePath(); return mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .015, bevelThickness: .02, bevelSegments: 3, curveSegments: 40 }), m, [0, 0, z]); };
    g.add(arc(.44, .5, .26, MAT.rind, -.13), arc(.39, .435, .25, MAT.pith, -.125), arc(0, .385, .27, MAT.flesh, -.135));
    [[-.2, -.1], [0, -.1], [.2, -.1], [-.11, -.22], [.11, -.22], [0, -.31]].forEach(([x, y]) => g.add(ball(.027, MAT.ink, [x, y, .155], [.8, 1.4, .5], 12)));
    g.position.y = .24; g.rotation.z = .16;
    return group(g);
  },
  bell() {
    const g = new THREE.Group();
    g.add(mesh(lathe(spline([[.04, .37], [.15, .34], [.21, .2], [.24, 0], [.31, -.17], [.42, -.27], [.43, -.31], [.4, -.33], [.3, -.28], [0, -.2]], 60), 48), MAT.gold));
    g.add(mesh(new THREE.TorusGeometry(.415, .028, 12, 48), MAT.gold, [0, -.3, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(.262, .026, 12, 48), MAT.ruby, [0, -.04, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(.232, .016, 10, 48), MAT.gold, [0, .08, 0], [Math.PI / 2, 0, 0]));
    g.add(ball(.105, MAT.brass, [0, -.38, 0]), mesh(new THREE.TorusGeometry(.065, .026, 12, 24), MAT.gold, [0, .43, 0]));
    g.rotation.set(.12, 0, .12); return group(g);
  },
  bar() {
    const t = text3d('BAR', .42, { front: MAT.sign, back: null, depth: .16, bevel: .02 }); t.position.set(0, -.15, .12);
    return group(mesh(new RoundedBoxGeometry(.98, .54, .2, 5, .07), MAT.gold), mesh(new RoundedBoxGeometry(.88, .44, .23, 5, .05), MAT.plum), t);
  },
  gem() {
    const ps = [V3(0, -.47, 0)], ringOf = (n, r, y, o) => { for (let i = 0; i < n; i++) { const a = (i + o) / n * Math.PI * 2; ps.push(V3(Math.sin(a) * r, y, Math.cos(a) * r)); } };
    ringOf(8, .27, .33, 0); ringOf(8, .41, .235, .5); ringOf(16, .49, .11, 0); ringOf(16, .485, .07, 0); ringOf(8, .27, -.2, .5);
    // 按切面朝向分三种深浅，小尺寸下也能看出棱角
    const pos = new ConvexGeometry(ps).attributes.position, tri = new THREE.Triangle(), nm = V3(), out = [[], [], []], o = new THREE.Group();
    for (let i = 0; i < pos.count; i += 3) { tri.setFromAttributeAndIndices(pos, i, i + 1, i + 2); tri.getNormal(nm); const k = nm.y > .98 ? 0 : Math.abs(Math.round(Math.atan2(nm.x, nm.z) / Math.PI * 8) + Math.round(nm.y * 4)) % 3; out[k].push(...tri.a, ...tri.b, ...tri.c); }
    out.forEach((v, k) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(v.length / 3 * 2).fill(0), 2)); g.computeVertexNormals(); o.add(mesh(g, [MAT.gemLight, MAT.gem, MAT.gemDeep][k])); });
    o.position.y = .04; o.rotation.set(.22, .39, 0); return group(o);
  },
  seven() {
    const t = text3d('Ⅶ', 1.12, { front: MAT.ruby, back: MAT.gold, depth: .15, outline: .055, bevel: .03 }); t.position.set(0, -.4, -.05); return group(t);
  },
  bird() {
    const b = makeBird(); b.scale.setScalar(.6); b.position.set(0, -.36, -.06); b.rotation.y = -.3;
    const p = plaque('百搭'); p.position.set(0, -.36, .34); return group(b, p);
  },
  egg(bare) {
    const g = new THREE.Group(), prof = spline([[0, -.36], [.17, -.32], [.3, -.12], [.28, .1], [.16, .34], [0, .43]], 48);
    g.add(mesh(lathe(prof, 48), MAT.gold));
    const rad = y => { let b = 0; for (let i = 1; i < prof.length; i++) if (prof[i - 1][1] <= y && prof[i][1] >= y) { const k = (y - prof[i - 1][1]) / (prof[i][1] - prof[i - 1][1]); b = prof[i - 1][0] * (1 - k) + prof[i][0] * k; } return b; };
    for (const y of [.17, -.03]) g.add(mesh(new THREE.TorusGeometry(rad(y) + .002, .014, 10, 48), MAT.ruby, [0, y, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = rad(.07); g.add(ball(.038, MAT.ruby, [Math.sin(a) * r, .07, Math.cos(a) * r], null, 14)); }
    g.position.y = .04; g.scale.setScalar(1.06); if (bare) return group(g); const p = plaque('免费'); p.position.set(0, -.37, .3); p.scale.setScalar(.85); return group(g, p);
  },
};
export const makeEgg = () => bake(BUILD.egg(true), true);
export const symbolProto = {};
export function buildSymbol(k) { return symbolProto[k] = bake(BUILD[k](), true); }

/* ---------- 机台 ---------- */
export const DIM = { W: 2.75, F: 1.3, yc: 3.6, step: 1, N: 12, R: 12 / (Math.PI * 2), pitch: 1.28, rw: 1.2 };
DIM.zc = DIM.F - .5 - DIM.R;
const { W, F, yc, R } = DIM;

function outline(d, y0 = 0, S = THREE.Shape) {
  const s = new S(), w = W - d; s.moveTo(-w, y0); s.lineTo(w, y0); s.lineTo(w, 5.2);
  s.absellipse(0, 5.2, w, 1.9 - d, 0, Math.PI, false); s.closePath(); return s;
}
function rrect(w, h, r, P = THREE.Shape, cx = 0, cy = 0) {
  const s = new P(), x = cx - w / 2, y = cy - h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5); return s;
}
const ext = (s, depth, b = .04, n = 48) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: LITE ? 3 : 5, curveSegments: seg(n) });
function archCurve(d, y0, z) {
  const pts = [], w = W - d; for (let i = 0; i < 14; i++) pts.push(V3(-w, y0 + (5.2 - y0) * i / 14, z));
  for (let i = 0; i <= 40; i++) { const a = Math.PI * (1 - i / 40); pts.push(V3(Math.cos(a) * w, 5.2 + Math.sin(a) * (1.9 - d), z)); }
  for (let i = 13; i >= 0; i--) pts.push(V3(w, y0 + (5.2 - y0) * i / 14, z));
  return new THREE.CatmullRomCurve3(pts);
}

export function heatTubeMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { level: { value: 0 }, time: { value: 0 }, pulse: { value: 0 }, free: { value: 0 } },
    vertexShader: 'varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',
    fragmentShader: `varying vec2 u;varying vec3 n,v;uniform float level,time,pulse,free;
      float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}
      void main(){float s=1.-abs(u.x*2.-1.);float f=clamp(dot(normalize(n),normalize(v)),0.,1.);
        vec3 lo=mix(vec3(1.,.3,.03),vec3(.1,.75,1.),free),hi=mix(vec3(1.,.04,.02),vec3(.75,.1,1.),free);
        vec3 c=mix(lo,hi,smoothstep(.1,1.,s));
        float on=smoothstep(level+.012,level-.012,s)*step(.001,level);
        float b=0.;for(int i=0;i<3;i++){float k=float(i);vec2 g=vec2(s*70.-time*(2.+k),u.y*5.+k*1.7);vec2 id=floor(g);vec2 q=fract(g)-.5;b+=smoothstep(.32,.05,length(q))*step(.72,h(id+k*7.));}
        float edge=exp(-abs(s-level)*60.)*step(.001,level);
        vec3 glass=vec3(.05,.014,.01)+vec3(.22,.11,.05)*pow(1.-f,3.);
        vec3 lit=c*(.55+.85*pow(f,1.5)+b*.9+pulse*2.)+vec3(1.,.7,.3)*edge*2.;
        gl_FragColor=vec4(mix(glass,lit,on)+vec3(.2,.12,.07)*pow(f,40.),1.);}`,
  });
}

export function buildMachine() {
  const m = new THREE.Group(), stat = new THREE.Group(), parts = {};
  const add = (...a) => stat.add(...a);
  // 机身
  const shell = outline(.0), hole = rrect(4.5, 3.9, .2, THREE.Path, 0, yc); shell.holes.push(hole);
  add(mesh(ext(shell, 4.4, .05), MAT.jadeDark, [0, 0, F - 4.8]), mesh(ext(outline(.12), .1, .04), MAT.jade, [0, 0, F - 4.9]));
  const face = outline(.05); face.holes.push(rrect(3.98, 2.92, .22, THREE.Path, 0, yc));
  add(mesh(ext(face, .28, .06), MAT.jade, [0, 0, F - .34]));
  add(mesh(new THREE.PlaneGeometry(4.6, 4), MAT.cavity, [0, yc, F - 4.6]));
  // 黄铜包边
  add(mesh(new THREE.TubeGeometry(archCurve(.02, .02, F - .02), 160, .075, 12), MAT.brass), mesh(new THREE.TubeGeometry(archCurve(.6, 2.1, F + .06), 160, .03, 10), MAT.brass), mesh(new THREE.TubeGeometry(archCurve(.18, 2.1, F + .06), 160, .03, 10), MAT.brass));
  for (const z of [-.5, -1.6, -2.7]) add(mesh(new THREE.TubeGeometry(archCurve(-.05, 0, z), 120, .045, 8), MAT.brass));
  // 灯管（热度计）
  parts.tubeMat = heatTubeMaterial();
  m.add(mesh(new THREE.TubeGeometry(archCurve(.39, 2.2, F + .11), 200, .115, 18), parts.tubeMat));
  for (const s of [-1, 1]) for (const [y, r] of [[2.2, .17], [3.6, .14], [5.0, .14]]) add(mesh(new THREE.CylinderGeometry(r, r, .16, 24), MAT.gold, [s * (W - .39), y, F + .11]));
  // 视窗框
  const fr = rrect(4.16, 3.1, .3); fr.holes.push(rrect(3.86, 2.8, .18, THREE.Path));
  add(mesh(ext(fr, .1, .045), MAT.gold, [0, yc, F - .02]));
  const inn = rrect(4.0, 2.94, .22); inn.holes.push(rrect(3.84, 2.78, .16, THREE.Path));
  add(mesh(ext(inn, .42, .01), MAT.brass, [0, yc, F - .46]));
  for (const x of [-.64, .64]) { add(mesh(new THREE.CylinderGeometry(.045, .045, 2.9, 16), MAT.gold, [x, yc, F - .06]), mesh(new THREE.BoxGeometry(.05, 2.9, .5), MAT.brass, [x, yc, F - .33])); for (const y of [-1.3, 1.3]) add(ball(.085, MAT.gold, [x, yc + y, F - .03])); }
  // 线号小灯
  parts.lineLamps = [];
  const lampGeo = new THREE.SphereGeometry(.07, 18, 12);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const mat = std({ color: 0x5a1010, emissive: 0xff3a18, emissiveIntensity: .15, roughness: .25 });
    const o = mesh(lampGeo, mat, [s * 1.94 + s * .02, yc + (1 - i) * .95, F + .1]); parts.lineLamps.push(o); m.add(o);
    add(mesh(new THREE.TorusGeometry(.075, .02, 8, 24), MAT.brass, [s * 1.96, yc + (1 - i) * .95, F + .09]));
  }
  // 招牌：放射光芒 + 立体字 + 倍率圆章
  const rays = new THREE.Shape(), n = 19;
  for (let i = 0; i < n; i++) { const a0 = Math.PI * (i + .12) / n, a1 = Math.PI * (i + .88) / n, L = a => { const w = W - .78, h = 1.9 - .74; return 1 / Math.hypot(Math.cos(a) / w, Math.sin(a) / h); };
    const s = new THREE.Shape(); s.moveTo(Math.cos(a0) * .5, Math.sin(a0) * .5); s.lineTo(Math.cos(a0) * L(a0), Math.sin(a0) * L(a0)); s.lineTo(Math.cos(a1) * L(a1), Math.sin(a1) * L(a1)); s.lineTo(Math.cos(a1) * .5, Math.sin(a1) * .5);
    add(mesh(ext(s, .02, .014, 2), i % 2 ? MAT.brass : MAT.jadeDark, [0, 5.32, F + .03])); }
  const signs = [['金', -1.02], ['雀', 1.02]].map(([c, x]) => { const t = text3d(c, .86, { front: MAT.sign, depth: .16, outline: .045, back: MAT.ink }); const o = bake(t, true); o.position.set(x, 5.42, F + .16); m.add(o); return o; });
  parts.signs = signs;
  const med = new THREE.Group(); med.position.set(0, 5.78, F + .1);
  med.add(bake(group(mesh(new THREE.CylinderGeometry(.46, .5, .12, 48), MAT.gold, null, [Math.PI / 2, 0, 0]), mesh(new THREE.CylinderGeometry(.39, .39, .16, 48), MAT.ink, null, [Math.PI / 2, 0, 0])), true));
  parts.multi = { 1: '×1', 2: '×2', 3: '×3', 5: '×5' };
  for (const k in parts.multi) { const t = text3d(parts.multi[k], .44, { front: MAT.sign, back: null, depth: .16 }); const o = bake(t, true); o.position.set(0, -.16, .08); o.visible = k === '1'; med.add(o); parts.multi[k] = o; }
  parts.medal = med; m.add(med);
  // 走马灯泡
  const bulbPos = [], c1 = archCurve(.69, 5.28, F + .1); for (let i = 0; i <= 26; i++) bulbPos.push(c1.getPointAt(i / 26));
  for (let i = 0; i < 17; i++) bulbPos.push(V3(-2.4 + i * .3, 1.2, F + .59));
  const bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(.052, seg(14), seg(10)), new THREE.MeshBasicMaterial(), bulbPos.length);
  bulbPos.forEach((p, i) => { bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(p)); bulbs.setColorAt(i, new THREE.Color(1, .6, .2)); }); parts.bulbs = bulbs; m.add(bulbs);
  // 操作台
  const pr = new THREE.Shape(); [[0, 2.05], [.55, 1.34], [.55, 1.06], [.45, 1.0], [-.2, 1.0], [-.2, 2.05]].forEach(([a, b], i) => i ? pr.lineTo(a, b) : pr.moveTo(a, b));
  add(mesh(ext(pr, 5.2, .035), MAT.jade, [2.6, 0, F], [0, -Math.PI / 2, 0]));
  add(mesh(new THREE.BoxGeometry(5.34, .05, .06), MAT.brass, [0, 1.36, F + .57]), mesh(new THREE.BoxGeometry(5.34, .05, .06), MAT.brass, [0, 1.06, F + .57]), mesh(new THREE.BoxGeometry(5.3, .06, .1), MAT.brass, [0, 2.09, F + .04]));
  const slope = new THREE.Group(); slope.position.set(0, 1.72, F + .31); slope.rotation.x = -Math.atan2(.55, .71); // 斜面法线
  const mkDisp = (label, x) => {
    const st = { v: '0' };
    const tex = canvasTex(640, 220, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a0508'); g.addColorStop(1, '#2c090c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#f0b27a'; c.font = '700 58px "Finch Text",sans-serif'; c.textAlign = 'center'; c.fillText(label, w / 2, 62);
      c.fillStyle = '#ffe2a6'; let f = 138; do c.font = `${f -= 6}px "Finch Num",sans-serif`; while (c.measureText(st.v).width > w - 50); c.textBaseline = 'middle'; c.fillText(st.v, w / 2, 148); c.textBaseline = 'alphabetic';
    });
    const g = group(mesh(new RoundedBoxGeometry(1.86, .72, .1, 4, .05), MAT.gold), mesh(new THREE.PlaneGeometry(1.72, .59), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(1.25, 1.25, 1.25) }), [0, 0, .052]));
    g.position.set(x, 0, .02); slope.add(g); return { set(v) { v = String(v); if (v !== st.v) { st.v = v; tex.redraw(); } } };
  };
  parts.win = mkDisp('赢得', -1.52); parts.jack = mkDisp('头奖', 1.52);
  const btn = new THREE.Group(); parts.btnMat = phys({ color: 0xb80414, roughness: .35, clearcoat: .6, clearcoatRoughness: .1, emissive: 0xff1a10, emissiveIntensity: .5 });
  btn.add(mesh(lathe([[0, .2], [.16, .19], [.28, .14], [.34, .05], [.34, -.15]], 48), parts.btnMat, null, [Math.PI / 2, 0, 0]));
  slope.add(mesh(new THREE.CylinderGeometry(.42, .47, .1, 48), MAT.gold, [0, 0, .04], [Math.PI / 2, 0, 0]), btn); btn.position.z = .12; parts.button = btn; m.add(slope);
  // 出币口与托盘
  const mouth = new THREE.Shape(); mouth.moveTo(-.8, 0); mouth.lineTo(.8, 0); mouth.lineTo(.8, .3); mouth.absellipse(0, .3, .8, .45, 0, Math.PI); mouth.closePath();
  const mr = new THREE.Shape(); mr.moveTo(-.92, 0); mr.lineTo(.92, 0); mr.lineTo(.92, .3); mr.absellipse(0, .3, .92, .57, 0, Math.PI); mr.closePath(); mr.holes.push(new THREE.Path(mouth.getPoints(24)));
  add(mesh(new THREE.ShapeGeometry(mouth, 24), MAT.cavity, [0, .08, F + .075]), mesh(ext(mr, .1, .03, 24), MAT.gold, [0, .08, F + .06]));
  const tr = rrect(4.3, 1.75, .5); tr.holes.push(rrect(4.06, 1.51, .4, THREE.Path));
  add(mesh(ext(tr, .42, .04, 16), MAT.brass, [0, 0, F + .92], [-Math.PI / 2, 0, 0]), mesh(ext(rrect(4.2, 1.65, .48), .17, 0, 16), MAT.jadeDark, [0, 0, F + .92], [-Math.PI / 2, 0, 0]));
  for (let i = 0; i < 25; i++) add(mesh(new THREE.CapsuleGeometry(.025, .24, 4, 8), MAT.gold, [-1.62 + i * .135, .21, F + 1.835]));
  // 底座
  add(mesh(new RoundedBoxGeometry(6.0, .16, 6.9, 4, .06), MAT.brass, [0, -.1, F - 1.7]), mesh(new RoundedBoxGeometry(6.4, .16, 7.3, 4, .06), MAT.ink, [0, -.24, F - 1.65]));
  // 拉杆
  const seat = r => { const g = group(mesh(new THREE.CylinderGeometry(.42, .5, .3, 40), MAT.brass, [.16, 0, 0], [0, 0, -Math.PI / 2]), mesh(new THREE.CylinderGeometry(.3, .3, .5, 40), MAT.gold, [.24, 0, 0], [0, 0, -Math.PI / 2])); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; g.add(ball(.045, MAT.gold, [.33, Math.sin(a) * .37, Math.cos(a) * .37], null, 12)); } g.rotation.y = r; return bake(group(g), true); };
  parts.seatSide = seat(0); parts.seatSide.position.set(W, 3, .5); // 横屏：装在机身右侧
  parts.seatFront = seat(-Math.PI / 2); parts.seatFront.scale.set(.82, .82, .7); parts.seatFront.position.set(2.58, 3, F); m.add(parts.seatSide, parts.seatFront); // 竖屏：装在正面右柱上，机台才能居中又放得大
  const arm = new THREE.Group(); arm.position.set(W + .62, 3.0, .5);
  arm.add(bake(group(ball(.2, MAT.gold), mesh(new THREE.CylinderGeometry(.055, .085, 1.9, 20), MAT.brass, [0, .95, 0]), mesh(new THREE.CylinderGeometry(.11, .11, .1, 24), MAT.gold, [0, 1.72, 0]), mesh(new THREE.CylinderGeometry(.12, .085, .1, 24), MAT.gold, [0, .28, 0]), ball(.3, MAT.ruby, [0, 2.05, 0], null, 40))));
  parts.arm = arm; m.add(arm);
  // 顶座与金雀
  add(mesh(lathe([[0, .22], [.42, .22], [.46, .17], [.4, .1], [.62, .02], [.7, -.1], [.7, -.3], [0, -.3]], 48), MAT.gold, [0, 7.18, F - .9]));
  const bird = makeBird(); bird.position.set(0, 7.39, F - .9); bird.scale.setScalar(.95); parts.bird = bird; m.add(bird);
  m.add(bake(stat, true));
  return { root: m, parts };
}

export function reelTexture() {
  return canvasTex(64, 1536, (x, w, h) => {
    const s = h / DIM.N;
    for (let i = 0; i < DIM.N; i++) { const g = x.createLinearGradient(0, i * s, 0, (i + 1) * s); g.addColorStop(0, '#d9c190'); g.addColorStop(.12, '#f3e4bf'); g.addColorStop(.5, '#fdf3d8'); g.addColorStop(.88, '#f3e4bf'); g.addColorStop(1, '#d9c190'); x.fillStyle = g; x.fillRect(0, i * s, w, s); x.fillStyle = '#a8742c'; x.fillRect(0, i * s - 2, w, 4); }
    x.fillStyle = '#9d1420'; x.fillRect(0, 0, 3, h); x.fillRect(w - 3, 0, 3, h);
  });
}
export const coinGeometry = () => { const g = lathe([[0, .012], [.115, .012], [.125, .022], [.155, .022], [.165, .01], [.165, -.01], [.155, -.022], [.125, -.022], [.115, -.012], [0, -.012]], 24); return g; };
// 盘里会堆两百多枚，每枚都要省
export const smallCoin = () => lathe([[0, .013], [.14, .02], [.165, 0], [.14, -.02], [0, -.013]], 20);

/* ---------- 场景 ---------- */
export function buildRoom() {
  const root = new THREE.Group(), g = new THREE.Group(), parts = { theater: g, lamps: new THREE.Group() }; root.add(g, parts.lamps);
  const cg = new THREE.PlaneGeometry(46, 22, 420, 24), p = cg.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), k = (y + 11) / 22; p.setZ(i, Math.sin(x * 2.3 + Math.sin(x * .7) * 1.4) * .5 + Math.sin(x * 5.1 + y * .12) * .16 + Math.sin(x * .45) * .5 - k * .3); }
  cg.computeVertexNormals();
  parts.curtain = new THREE.MeshPhysicalMaterial({ color: 0x6d0713, roughness: .85, sheen: 1, sheenRoughness: .35, sheenColor: new THREE.Color(0xff4a3a) });
  // 幕布占了大半个画面：先把光照烤成一张图，平时只贴图，不再逐像素算灯光
  parts.bakeMesh = mesh(cg, parts.curtain, [0, 8, -6.5]); parts.curtainMap = new THREE.WebGLRenderTarget(LITE ? 1024 : 2048, LITE ? 490 : 980, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  parts.curtainShow = new THREE.MeshBasicMaterial({ map: parts.curtainMap.texture }); parts.swag = std({ color: 0x6d0713, roughness: .8 });
  g.add(mesh(cg, parts.curtainShow, [0, 8, -6.5]));
  // 帷幔垂花
  for (let i = -3; i <= 3; i++) { const sw = new THREE.SphereGeometry(2.6, 40, 20, 0, Math.PI * 2, Math.PI * .5, Math.PI * .5), q = sw.attributes.position; for (let k = 0; k < q.count; k++) { const y = q.getY(k), f = 1 + .06 * Math.sin(y * 13); q.setXYZ(k, q.getX(k) * 1.02, y * .6 * f, q.getZ(k) * .35 * f); } sw.computeVertexNormals(); g.add(mesh(sw, parts.swag, [i * 4.6, 12.4, -5])); }
  const marble = canvasTex(1024, 1024, (x, w) => {
    const n = 8, s = w / n; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = (i + j) % 2; x.fillStyle = d ? '#0b2a26' : '#cdbb98'; x.fillRect(i * s, j * s, s, s); x.save(); x.beginPath(); x.rect(i * s, j * s, s, s); x.clip(); x.strokeStyle = d ? 'rgba(120,190,170,.25)' : 'rgba(110,80,50,.25)'; for (let k = 0; k < 5; k++) { x.lineWidth = rnd() * 2 + .4; x.beginPath(); let a = i * s + rnd() * s, b = j * s; x.moveTo(a, b); while (b < (j + 1) * s) { a += (rnd() - .5) * 40; b += rnd() * 25; x.lineTo(a, b); } x.stroke(); } x.restore(); x.strokeStyle = '#8a6430'; x.lineWidth = 2; x.strokeRect(i * s, j * s, s, s); }
  });
  marble.wrapS = marble.wrapT = THREE.RepeatWrapping; marble.repeat.set(4, 4);
  const fl = mesh(new THREE.PlaneGeometry(44, 44), phys({ map: marble, roughness: .22, metalness: .1, clearcoat: 1, clearcoatRoughness: .08 }), [0, -.92, 4], [-Math.PI / 2, 0, .785]); fl.receiveShadow = true; g.add(fl);
  root.add(bake(group(mesh(new THREE.CylinderGeometry(5.6, 5.7, .5, 96), MAT.ink, [0, -.6, .2]), mesh(new THREE.TorusGeometry(5.62, .06, 12, 120), MAT.brass, [0, -.36, .2], [Math.PI / 2, 0, 0]), mesh(new THREE.TorusGeometry(5.72, .06, 12, 120), MAT.brass, [0, -.82, .2], [Math.PI / 2, 0, 0]))));
  // 落地灯
  parts.globe = std({ color: 0xffe0b0, roughness: .35, emissive: 0xffffff }); parts.halo = new THREE.SpriteMaterial({ map: canvasTex(128, 128, (x) => { const q = x.createRadialGradient(64, 64, 6, 64, 64, 64); q.addColorStop(0, 'rgba(255,190,110,.75)'); q.addColorStop(.35, 'rgba(255,130,50,.22)'); q.addColorStop(1, 'rgba(255,90,30,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); }), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  for (const s of [-1, 1]) {
    const l = bake(group(mesh(lathe([[0, .3], [.2, .3], [.25, .2], [.7, .1], [.75, 0], [0, 0]], 40), MAT.brass), mesh(new THREE.CylinderGeometry(.07, .09, 6.2, 20), MAT.brass, [0, 3.2, 0]), ...[1.2, 3.2, 5.2].map(y => mesh(new THREE.TorusGeometry(.12, .05, 10, 24), MAT.gold, [0, y, 0], [Math.PI / 2, 0, 0])), mesh(lathe([[.05, 0], [.3, .1], [.42, .28], [.38, .3], [.08, .12]], 40), MAT.gold, [0, 6.2, 0])));
    l.position.set(s * 6.1, -.92, -2); parts.lamps.add(l, ball(.5, parts.globe, [s * 6.1, 6.0, -2], null, 32), ball(.24, parts.globe, [s * 6.1, 6.62, -2], null, 24)); const h = new THREE.Sprite(parts.halo); h.scale.setScalar(6); h.position.set(s * 6.1, 6.1, -1.6); parts.lamps.add(h);
  }
  return { root, parts };
}

/* ---------- 外观升级 ---------- */
// 每级：烤漆、暗部、包边金属、拉杆球、幕布；下标 1 起
export const LOOKS = [null,
  { jade: 0x07493c, dark: 0x032a24, trim: 0xc98f3a, ball: 0xb00a1c, curtain: 0x6d0713, metal: .15, rough: .42, iri: 0, sw: ['#0b5a4a', '#d9a14a'] },
  { jade: 0x0a2c96, dark: 0x061646, trim: 0xcfd8e6, ball: 0x1256e0, curtain: 0x4d0a2a, metal: .35, rough: .26, iri: 0, sw: ['#1a48c8', '#dfe6f0'] },
  { jade: 0xe6d3c8, dark: 0x5a2a2c, trim: 0xe8906c, ball: 0xe0507a, curtain: 0x6a1424, metal: .1, rough: .3, iri: .5, sw: ['#f2e4da', '#e8906c'] },
  { jade: 0x07070b, dark: 0x030305, trim: 0xffb63c, ball: 0xd01010, curtain: 0x3a0308, metal: .5, rough: .12, iri: 0, sw: ['#101016', '#ffc24d'] },
  { jade: 0x3a1a9c, dark: 0x120a40, trim: 0xffd27a, ball: 0x18c8c0, curtain: 0x1a1470, metal: .25, rough: .2, iri: 1, sw: ['#6a3cf0', '#28d8c8'] },
];
const BALL = MAT.ruby.clone(), WING = std({ color: 0xffbd70, metalness: 1, roughness: .24, emissive: 0xff8020, emissiveIntensity: .1 }), CROWN = std({ color: 0xffc648, metalness: 1, roughness: .16, emissive: 0xff8a10, emissiveIntensity: .18 });
const gemOf = (r, m) => { const ps = [V3(0, -r, 0), V3(0, r, 0)]; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; ps.push(V3(Math.sin(a) * r * .7, r * .25, Math.cos(a) * r * .7)); } const g = new ConvexGeometry(ps); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return new THREE.Mesh(g, m); };
const plume = (len, w, m) => { const s = new THREE.Shape(); s.moveTo(0, -w * .25); s.bezierCurveTo(len * .4, -w * .9, len * .9, -w * .6, len, 0); s.bezierCurveTo(len * .8, w * .8, len * .3, w * .6, 0, w * .25); s.closePath(); return new THREE.Mesh(ext(s, .03, .035, LITE ? 9 : 14), m); };

export function buildUpgrades(parts, root) {
  const lv = {}, anim = {}, F0 = F - .9;
  parts.arm.children[0].children.forEach(c => { if (c.material === MAT.ruby) c.material = BALL; });
  { // 2 级：宝石柱
    const g = new THREE.Group(); parts.pillarGem = [];
    for (const s of [-1, 1]) {
      g.add(mesh(lathe([[0, -.02], [.3, -.02], [.3, .06], [.2, .14], [.12, .3], [.17, .6], [.12, .9], [.1, 1.2], [.2, 1.32], [.24, 1.4], [0, 1.4]], 32), MAT.brass, [s * 2.72, 0, F + 1.4]));
    }
    const b = bake(g); lv[2] = group(b); for (const s of [-1, 1]) { const q = gemOf(.3, MAT.gemLight); q.position.set(s * 2.72, 1.78, F + 1.4); q.castShadow = true; lv[2].add(q); parts.pillarGem.push(q); }
  }
  { // 3 级：金羽翼
    lv[3] = new THREE.Group(); anim.wings = [-1, 1].map(s => {
      const w = new THREE.Group(), side = new THREE.Group();
      for (let i = 0; i < 8; i++) { const p = plume(2.5 - i * .17, .3, i % 2 ? MAT.gold : WING); p.rotation.z = 1.32 - i * .2; p.position.z = -i * .03; side.add(p); }
      for (let i = 0; i < 6; i++) { const p = plume(1.45 - i * .12, .24, i % 2 ? WING : CROWN); p.rotation.z = 1.2 - i * .24; p.position.z = .1 - i * .02; side.add(p); }
      const b = bake(side); w.add(b); w.position.set(s * 2.62, 4.7, -.35); if (s < 0) w.rotation.y = Math.PI; lv[3].add(w); return w;
    });
  }
  { // 4 级：放射光冠 + 王冠
    const g = new THREE.Group(); for (let i = -7; i <= 7; i++) { const a = Math.PI / 2 - i * .2, L = i % 2 ? 1.5 : 2.15, sp = plume(L, .17, i % 2 ? MAT.gold : CROWN); sp.position.set(Math.cos(a) * .75, 7.35 + Math.sin(a) * .75, F0 - .75); sp.rotation.z = a; g.add(sp); if (i % 2 === 0) g.add(ball(.09, MAT.ruby, [Math.cos(a) * (L + .85), 7.35 + Math.sin(a) * (L + .85), F0 - .7], null, 18)); }
    g.add(mesh(new THREE.TorusGeometry(.95, .06, 12, 64, Math.PI), CROWN, [0, 7.3, F0 - .7])); lv[4] = group(bake(g));
    const c = new THREE.Group(); c.add(mesh(new THREE.CylinderGeometry(.25, .22, .13, 32, 1, true), CROWN), mesh(new THREE.TorusGeometry(.225, .028, 10, 32), CROWN, [0, -.06, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2; c.add(mesh(new THREE.ConeGeometry(.06, .2, 10), CROWN, [Math.sin(a) * .24, .14, Math.cos(a) * .24]), ball(.032, i % 2 ? MAT.ruby : MAT.gemLight, [Math.sin(a) * .25, .25, Math.cos(a) * .25], null, 10), ball(.028, MAT.ruby, [Math.sin(a + .45) * .24, 0, Math.cos(a + .45) * .24], null, 10)); }
    const cb = bake(c, true); cb.position.set(0, .54, .0); cb.rotation.x = -.06; cb.visible = false; parts.bird.userData.head.add(cb); parts.crown = cb;
  }
  { // 5 级：环绕宝石
    const o = new THREE.Group(); o.position.set(0, 8.15, F0); o.rotation.set(.32, 0, .1); const spin = new THREE.Group(); o.add(spin);
    spin.add(mesh(new THREE.TorusGeometry(2.35, .028, 8, 96), CROWN, null, [Math.PI / 2, 0, 0]));
    const ms = [MAT.gemLight, MAT.ruby, MAT.gem, MAT.grape, MAT.gemDeep, CROWN]; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, q = gemOf(i % 2 ? .2 : .3, ms[i % 6]); q.position.set(Math.sin(a) * 2.35, 0, Math.cos(a) * 2.35); spin.add(q); }
    lv[5] = group(o); anim.orbit = spin;
  }
  for (const k in lv) { lv[k].visible = false; root.add(lv[k]); }
  return {
    show(n) {
      const L = LOOKS[n]; MAT.jade.color.set(L.jade); MAT.jadeDark.color.set(L.dark); MAT.brass.color.set(L.trim); BALL.color.set(L.ball);
      MAT.jade.metalness = L.metal; MAT.jade.roughness = L.rough; const was = MAT.jade.iridescence > 0; MAT.jade.iridescence = L.iri; MAT.jade.iridescenceIOR = 1.9; MAT.jade.iridescenceThicknessRange = [180, 620]; if (was !== L.iri > 0) MAT.jade.needsUpdate = true;
      for (const k in lv) lv[k].visible = +k <= n; parts.crown.visible = n >= 4; return L;
    },
    // 新部件从无到有弹出来
    pop(n, k) { const g = n === 4 ? parts.crown : null; lv[n]?.scale.setScalar(Math.max(.001, k)); g?.scale.setScalar(Math.max(.001, k)); },
    update(t, flap, n) {
      // 极光漆：在紫、蓝、青之间缓慢流动
      if (n === 5) { const h = .64 + Math.sin(t * .5) * .14; MAT.jade.color.setHSL(h, .85, .34); MAT.jade.emissive.setHSL(h + .06, .9, .07); MAT.jadeDark.color.setHSL(h - .08, .8, .14); } else MAT.jade.emissive.setRGB(0, 0, 0);
      parts.pillarGem.forEach((q, i) => { q.rotation.y = t * .9 + i; q.position.y = 1.8 + Math.sin(t * 1.8 + i) * .05; });
      anim.wings.forEach((w, i) => { w.rotation.z = (i ? 1 : -1) * 0 + Math.sin(t * 1.3) * .025 * (i ? 1 : 1) + flap * .22 * Math.sin(t * 13); });
      anim.orbit.rotation.y = t * .7; anim.orbit.children.forEach((c, i) => { if (i) c.rotation.y = t * 2 + i; });
    },
  };
}
export function makeFeather() { // 一根弯羽轴，两边排羽枝，根部留绒
  const g = new THREE.Group(), at = k => [k * .95 - .48, Math.sin(k * 2.6) * .1, 0]; g.add(mesh(tube([0, .3, .6, 1].map(at), .013, 20), CROWN));
  for (let i = 0; i < 15; i++) { const k = .16 + i / 14 * .8, L = .27 * Math.sin(Math.min(1, k * 1.15) * 2.5) + .05, [x, y] = at(k); for (const s of [-1, 1]) { const b = plume(L, .085, i % 3 ? CROWN : WING); b.position.set(x, y, i * .001); b.rotation.set(s * .3, 0, s * (.95 - k * .55)); b.scale.z = .35; g.add(b); } }
  return group(bake(g, true));
}
