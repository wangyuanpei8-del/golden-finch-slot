// 剧院以外的三处场景。背景只用顶点颜色和一层天空着色器，不算灯光，所以比红幕布还省。
// 竖屏时能看见的主要是机台上方和两侧窄条，好看的东西要放在那里。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TOUCH, text3d, std, bake, group } from './models.js';
import { weld } from './gpu.js';

let seed = 5; const rnd = (a, b) => a + ((seed = seed * 16807 % 2147483647) / 2147483647) * (b - a), C = c => new THREE.Color(c), mix = (a, b, k) => a.clone().lerp(b, Math.min(1, Math.max(0, k)));
// 给模型刷颜色：f 拿到顶点位置和法线，返回颜色
function tint(g, m4, f) {
  g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k); if (m4) g.applyMatrix4(m4); g.computeVertexNormals();
  const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3), P = new THREE.Vector3(), N = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) f(P.fromBufferAttribute(p, i), N.fromBufferAttribute(n, i)).toArray(a, i * 3); g.deleteAttribute('normal'); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const at = (x, y, z, s = 1, ry = 0, rx = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
const flat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false }), join = L => new THREE.Mesh(weld(mergeGeometries(L)), flat);
const sky = (body, z = -13) => { const m = new THREE.ShaderMaterial({ uniforms: { t: { value: 0 } }, vertexShader: 'varying vec2 p;void main(){p=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 p;uniform float t;float h(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453);}void main(){vec3 c;${body}gl_FragColor=vec4(c,1.);}` }), o = new THREE.Mesh(new THREE.PlaneGeometry(64, 30), m); o.position.set(0, 9, z); return { o, u: m.uniforms }; };
// 雪、气泡、雨：位置全在显卡上算，不占脚本时间
function drift(n, { size, vel, sway = 0, box = [22, 14, 13], body, col, blend = THREE.NormalBlending }) {
  const g = new THREE.BufferGeometry(), a = []; for (let i = 0; i < n; i++) a.push(rnd(0, 1), rnd(0, 1), rnd(0, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(a, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: blend, uniforms: { t: { value: 0 }, px: { value: 1 } },
    vertexShader: `uniform float t,px;varying float a;void main(){vec3 b=vec3(${box.map(v => v.toFixed(1))}),s=position;float v=.6+.8*fract(s.x*37.);vec3 q=vec3(s.x,fract(s.y+t*${vel.toFixed(3)}*v),s.z)*b+vec3(-.5*b.x,-1.2,-8.);q.x+=sin(t*(.5+v)+s.z*40.)*${sway.toFixed(2)};vec4 e=modelViewMatrix*vec4(q,1.);gl_Position=projectionMatrix*e;gl_PointSize=px*${size.toFixed(3)}*(.5+v)*projectionMatrix[1][1]/-e.z;a=smoothstep(0.,.08,fract(s.y+t*${vel.toFixed(3)}*v))*smoothstep(1.,.9,fract(s.y+t*${vel.toFixed(3)}*v));}`,
    fragmentShader: `varying float a;void main(){vec2 u=gl_PointCoord*2.-1.;float r=length(u);float k;${body}gl_FragColor=vec4(vec3(${col}),k*a);}` });
  const o = new THREE.Points(g, m); o.frustumCulled = false; return { o, u: m.uniforms };
}

/* ---------- 雪夜小镇 ---------- */
function snow() {
  const g = new THREE.Group(), L = [], night = C(0x0a1a3c), pale = C(0xbcd4ff), deep = C(0x06281f);
  const s = sky(`float y=(p.y+15.)/30.;c=mix(vec3(.05,.13,.27),vec3(.006,.012,.05),smoothstep(.25,.85,y));c+=vec3(.05,.1,.13)*exp(-abs(p.y+2.5)*.45);
    vec2 g=p*2.6,i=floor(g),f=fract(g)-.5;float r=h(i);c+=vec3(.75,.85,1.)*smoothstep(.13,.0,length(f-vec2(h(i+3.)-.5,h(i+7.)-.5)*.6))*step(.86,r)*(.5+.5*sin(t*(1.+r*2.)+r*40.))*1.2;
    float w=0.;for(int k=0;k<2;k++){float j=float(k);float b=p.y-1.2-j*2.4-sin(p.x*.32+t*.11+j*2.)*1.3-sin(p.x*.9-t*.17+j)*.35;float ray=.6+.4*sin(p.x*4.+sin(p.x*.7+t*.3)*3.+j*5.);float a=smoothstep(0.,.25,b)*exp(-max(b,0.)*.62)*ray*(.55+.45*sin(p.x*.25+t*.13+j*3.));w+=a;c+=a*mix(vec3(.05,.75,.42),vec3(.42,.12,.7),clamp(b*.28,0.,1.))*(.5-.14*j);}
    vec2 m=p-vec2(-3.1,1.5);float d=length(m);c=mix(c,vec3(1.35,1.3,1.1)*(1.-.12*smoothstep(.2,.5,length(m-vec2(.2,.12)))),smoothstep(.78,.74,d));c+=vec3(.35,.4,.5)*exp(-max(d-.76,0.)*1.5)*.5;`); g.add(s.o);
  for (const [z, h0, a, col] of [[-11.5, 6.2, 1.9, 0x122a54], [-10, 3.6, 1.3, 0x0a1c3a]]) { // 山：山脊往下铺雪
    const n = 90, q = new THREE.PlaneGeometry(56, 1, n, 5), p = q.attributes.position, top = x => h0 + Math.abs(Math.sin(x * .31 + z)) * a * 1.6 + Math.abs(Math.sin(x * .83 + z * 2)) * a * .7 + Math.sin(x * 2.7) * .22; for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = p.getY(i) + .5; p.setXYZ(i, x + (k < 1 && k > 0 ? Math.sin(x * 5 + k * 9) * .2 : 0), k * (top(x) + 1.5) - 1.5, z + (1 - k) * 1.4); }
    L.push(tint(q, null, (P, N) => { const k = (P.y + 1.5) / (top(P.x) + 1.5); return mix(C(col), pale, (k > .7 + Math.sin(P.x * 3.1) * .1 + Math.sin(P.x * 7.3) * .05 ? .62 : .05) * Math.max(.12, .45 - N.x * .9)); }));
  }
  const tree = (x, z, k) => { for (let i = 0; i < 5; i++) L.push(tint(new THREE.ConeGeometry(1.15 - i * .2, 1.5, 9, 2), at(x, -.6 + k * (1.0 + i * .82), z, k, x * 3 + i), (P, N) => { const lit = N.y * .5 + .35 - N.x * .35, f = (P.y / k + 9) % .82; const snow = Math.sin(P.x * 7 + P.z * 5 + i * 2.1) > .1 - N.y * .5; return mix(mix(night, deep, .8), snow ? pale : C(0x2f7a5a), snow ? Math.max(.06, lit * .62) : Math.max(0, lit * .45)); })); L.push(tint(new THREE.CylinderGeometry(.14 * k, .18 * k, k, 7), at(x, -.6, z), () => C(0x1a0f0c))); };
  for (const [x, z, k] of [[-3.9, -5.6, 1.75], [4.2, -6.2, 1.9], [-5.6, -4.6, 1.3], [6.6, -4.4, 1.35], [-8.6, -6.4, 1.8], [9.4, -6.6, 1.7], [-10.6, -4.6, 1.2], [11.6, -4.8, 1.3], [-13.5, -7, 1.9], [14, -7, 1.8], [2.6, -8.6, 1.35], [-2.4, -8.8, 1.2]]) tree(x, z, k);
  for (const [x, k] of [[-7.4, 1], [8, -1]]) { // 木屋，窗里亮着灯
    const w = C(0x3a1d10), y0 = -.9; for (let i = 0; i < 6; i++) L.push(tint(new THREE.CylinderGeometry(.2, .2, 3, 7), at(x, y0 + .2 + i * .36, -3.6, 1, 0, 0, Math.PI / 2), (P, N) => mix(w, C(0x7a86a8), N.y * .3 + .05)));
    L.push(tint(new THREE.CylinderGeometry(0, 2.5, 1.5, 4, 1), at(x, 2, -3.9, [1, 1, .75], Math.PI / 4), (P, N) => mix(C(0x8ea6d8), C(0xe6f0ff), N.y * .6 - N.x * .2)), tint(new THREE.BoxGeometry(.4, 1.2, .4), at(x + k * .8, 2.5, -4), () => C(0x2a2230)));
    for (const o of [-.75, .75]) L.push(tint(new THREE.PlaneGeometry(.62, .62), at(x + o, .35, -3.36), () => C(0xffa040).multiplyScalar(2.1)), tint(new THREE.BoxGeometry(.05, .66, .04), at(x + o, .35, -3.33), () => w), tint(new THREE.BoxGeometry(.66, .05, .04), at(x + o, .35, -3.33), () => w));
  }
  g.add(join(L)); const d = drift(TOUCH ? 170 : 300, { size: .085, vel: -.05, sway: .3, col: '.86,.92,1.', body: 'k=smoothstep(1.,.25,r)*.85;' }); g.add(d.o); return { o: g, u: [s.u, d.u], px: d.u.px };
}

/* ---------- 深海遗迹 ---------- */
function sea() {
  const g = new THREE.Group(), L = [], stone = C(0x1d5a66), dark = C(0x03202e), lite = C(0x8fe0d8);
  const s = sky(`float y=(p.y+15.)/30.;c=mix(vec3(.004,.05,.1),vec3(.03,.34,.42),smoothstep(.2,.95,y));float a=(p.x+1.5)/(16.-p.y),r=0.;r+=pow(.5+.5*sin(a*24.+t*.16),4.);r+=pow(.5+.5*sin(a*41.-t*.23+1.7),6.)*.8;r+=pow(.5+.5*sin(a*67.+t*.31),8.)*.5;c+=vec3(.16,.62,.62)*r*smoothstep(-9.,10.,p.y)*.42;
    vec2 q=vec2(p.x*.9,p.y*2.6);float w=sin(q.x*1.7+t*.7+sin(q.y+t*.5))+sin(q.x*2.9-t*.6+sin(q.y*1.7-t*.4));c+=vec3(.3,.7,.65)*smoothstep(5.,14.,p.y)*pow(max(0.,1.-abs(w)),3.)*.7;`); g.add(s.o);
  const shade = (P, N) => mix(mix(dark, stone, .35 + N.y * .3 - N.z * -.25), lite, Math.max(0, N.y * .8 + .12) * .5 + Math.max(0, P.y / 16) * .3 + Math.sin(P.x * 9 + P.y * 6) * .02);
  const column = (x, z, h, r, tilt = 0) => { const M = at(x, -.9, z, 1, 0, 0, tilt), n = 20, c = new THREE.CylinderGeometry(r * .88, r, h, n, 6), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 - .09 * (Math.round(a / (Math.PI * 2) * n) & 1); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } c.translate(0, h / 2, 0); L.push(tint(c, M, shade)); for (const [y, k] of [[.18, 1.35], [h - .1, 1.25], [h + .22, 1.5]]) L.push(tint(new THREE.CylinderGeometry(r * k, r * k * .92, .34, 14).translate(0, y, 0), M, shade)); };
  column(-3.7, -5.2, 9.6, .62); column(3.9, -5.8, 10.6, .66); column(-6.7, -6.8, 11, .7); column(7.2, -7, 7.2, .7, .05); column(-10.4, -6.2, 6, .65, -.06); column(11, -6.4, 10.4, .7); column(-14, -8, 11, .75); column(14.6, -8, 9, .75);
  L.push(tint(new THREE.BoxGeometry(4.6, .9, 1.4), at(-5.2, 10.7, -6, 1, .2), shade), tint(new THREE.TorusGeometry(2.6, .42, 7, 22, Math.PI), at(0, 7.4, -9.5, [1.5, 1.45, 1]), shade), tint(new THREE.BoxGeometry(.9, 10, .9), at(-3.9, 2.4, -9.5), shade), tint(new THREE.BoxGeometry(.9, 10, .9), at(3.9, 2.4, -9.5), shade), tint(new THREE.CylinderGeometry(.7, .7, 5, 16), at(9.2, -.5, -3.4, 1, .5, 0, 1.5), shade));
  for (let i = 0; i < 26; i++) { const x = (i % 2 ? 1 : -1) * rnd(3.1, 13), z = rnd(-6, -2.8), k = rnd(.4, 1.1), col = C([0xff5a6a, 0xff9a4a, 0xc05aff, 0xffd05a][i % 4]); for (let b = 0; b < 5; b++) L.push(tint(new THREE.ConeGeometry(.16 * k, 1.5 * k, 6), at(x, -.9 + .6 * k, z, 1, b * 1.3, rnd(-.6, .6), rnd(-.6, .6)), (P, N) => mix(col.clone().multiplyScalar(.28), col, (P.y + .9) / (1.7 * k) * .7 + N.y * .2))); }
  g.add(join(L));
  { // 海草：在顶点里摆动
    const K = []; for (let i = 0; i < 34; i++) { const x = (i % 2 ? 1 : -1) * rnd(2.9, 12), z = rnd(-6.5, -3), h = rnd(3.5, 9), w = rnd(.12, .24), q = new THREE.PlaneGeometry(w, h, 1, 14); q.translate(0, h / 2, 0); const c0 = C(0x05382e), c1 = C(i % 3 ? 0x3fbf6a : 0x9fd84a); K.push(tint(q, at(x, -1, z, 1, rnd(-.6, .6)), P => mix(c0, c1, (P.y + 1) / 9))); }
    const u = { t: { value: 0 } }, m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.DoubleSide, vertexColors: true, vertexShader: 'uniform float t;varying vec3 c;void main(){c=color;vec3 p=position;float k=p.y+1.;p.x+=sin(t*.8+p.y*.55+p.z*3.)*k*.05+sin(p.y*2.2+t*1.3)*.05;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}' });
    g.add(new THREE.Mesh(weld(mergeGeometries(K)), m)); g.userData.k = u;
  }
  const N = TOUCH ? 34 : 60, f = new THREE.InstancedBufferGeometry(), S = []; f.setAttribute('position', new THREE.Float32BufferAttribute([.5, 0, 0, .1, .17, 0, .1, -.17, 0, .1, 0, .07, .1, 0, -.07, -.32, 0, 0, -.56, .16, 0, -.56, -.16, 0], 3)); f.setIndex([0, 1, 3, 0, 3, 2, 0, 4, 1, 0, 2, 4, 5, 3, 1, 5, 2, 3, 5, 1, 4, 5, 4, 2, 5, 6, 7]);
  for (let i = 0; i < N; i++) S.push(rnd(0, 1), rnd(0, 1), rnd(0, 1), i % 3); f.setAttribute('s', new THREE.InstancedBufferAttribute(new Float32Array(S), 4)); f.instanceCount = N; const fu = { t: { value: 0 } };
  const fish = new THREE.Mesh(f, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: fu, vertexShader: 'uniform float t;attribute vec4 s;varying vec3 c;void main(){float R=3.2+s.x*4.2+s.w*1.2,w=(.16+.05*s.y)*(s.w>1.5?-1.:1.),a=t*w+s.w*2.1+s.x*1.6;vec3 o=vec3(cos(a)*R,8.4+s.w*1.1+(s.y-.5)*1.8+sin(t*.6+s.x*9.)*.2,-6.4+sin(a)*2.6);vec2 d=normalize(vec2(-sin(a)*R,cos(a)*2.6))*sign(w);vec3 p=position*(.55+.5*s.z);p.z+=sin(t*9.+s.x*40.-position.x*5.)*.09*(.5-position.x);vec3 q=vec3(p.x*d.x-p.z*d.y,p.y,p.x*d.y+p.z*d.x);vec3 b=s.w<.5?vec3(1.,.55,.12):s.w<1.5?vec3(.55,.9,1.):vec3(1.,.85,.3);c=b*(.35+.75*smoothstep(-.2,.2,position.y));gl_Position=projectionMatrix*modelViewMatrix*vec4(o+q,1.);}', fragmentShader: 'varying vec3 c;void main(){gl_FragColor=vec4(c,1.);}' })); fish.frustumCulled = false; g.add(fish);
  const d = drift(TOUCH ? 60 : 110, { size: .17, vel: .05, sway: .22, col: '.65,1.,1.', blend: THREE.AdditiveBlending, body: 'k=smoothstep(1.,.9,r)*(smoothstep(.55,.95,r)*.55+.05)+smoothstep(.3,.0,length(u-vec2(-.35,-.4)))*.7;' }); g.add(d.o); return { o: g, u: [s.u, d.u, g.userData.k, fu], px: d.u.px };
}

/* ---------- 霓虹雨街 ---------- */
function neon() {
  const g = new THREE.Group(), B = [];
  const s = sky(`float y=(p.y+15.)/30.;c=mix(vec3(.3,.05,.26),vec3(.012,.01,.05),smoothstep(.22,.8,y));c+=vec3(.02,.1,.16)*exp(-abs(p.x-2.)*.25)*smoothstep(12.,-4.,p.y);float n=sin(p.x*.6+t*.05)+sin(p.x*1.3-t*.04+p.y*.8);c+=vec3(.1,.02,.1)*(n*.25+.5)*smoothstep(10.,0.,p.y);`, -24); s.o.scale.setScalar(1.7); g.add(s.o);
  const box = (x, z, w, h, d) => B.push(new THREE.BoxGeometry(w, h, d).translate(x, h / 2 - 1, z)); // 楼：越远越高，留出中间一条街
  for (const [x, z, w, h, d] of [[-6.1, -6, 3.4, 9.2, 4], [6.3, -6.4, 3.4, 10.4, 4], [-5.6, -11.5, 3.6, 13, 5], [6, -12, 3.8, 11.4, 5], [-10.4, -7, 4.4, 13.5, 5], [10.8, -7.4, 4.6, 12.4, 5], [-4.7, -18, 3.6, 15.5, 5], [4.4, -18.5, 3.2, 17, 5], [0, -22, 3.6, 13.4, 3], [-15.6, -9, 5, 11, 5], [16, -9, 5, 14, 5], [-1.9, -20.5, 1.8, 10.4, 2], [2.1, -20.8, 1.7, 11.6, 2]]) box(x, z, w, h, d);
  const bu = { t: { value: 0 } }, bm = new THREE.ShaderMaterial({ uniforms: bu, vertexShader: 'varying vec3 w,n;void main(){w=position;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 w,n;uniform float t;float h(vec2 q){return fract(sin(dot(q,vec2(41.3,289.1)))*43758.5453);}void main(){float far=smoothstep(-4.,-22.,w.z);vec3 c=mix(vec3(.018,.015,.045),vec3(.13,.04,.15),far);if(abs(n.y)<.5){vec2 q=vec2(abs(n.z)>.5?w.x:w.z,w.y)*vec2(2.5,1.9),i=floor(q),f=fract(q);float r=h(i+floor(n.x*7.)+floor(w.z*.12)*17.);float on=step(.52,r);vec2 e=smoothstep(vec2(.16,.2),vec2(.22,.26),f)*smoothstep(vec2(.84,.8),vec2(.78,.74),f);float fl=step(.985,r)*step(.5,fract(t*.7+r*30.));vec3 k=r>.9?vec3(.15,.8,1.):r>.78?vec3(1.,.25,.6):vec3(1.,.6,.24);c+=k*e.x*e.y*on*(1.-fl)*(.1+.42*fract(r*17.)*fract(r*17.))*(1.-far*.4);c+=vec3(.01,.012,.03)*step(.94,f.y);c*=.75+.25*abs(n.z);}else c+=vec3(.03,.02,.05);c+=vec3(.22,.03,.16)*exp(-(w.y+1.)*.55);gl_FragColor=vec4(c,1.);}` });
  g.add(new THREE.Mesh(mergeGeometries(B), bm));
  // 招牌：立体字加灯管框
  const tube = (c, k) => std({ color: 0x050308, emissive: c, emissiveIntensity: k, roughness: .4 }), mats = [tube(0xff2a78, 2.6), tube(0x20d8ff, 2.2), tube(0xffa020, 2.4)], back = new THREE.MeshBasicMaterial({ color: 0x07040d, fog: false }), signs = [];
  const sign = (str, m, x, y, z, k, col, ry = 0) => { const G = new THREE.Group(), n = str.length, w = col ? 1.3 : n * 1.02 + .4, h = col ? n * 1.08 + .4 : 1.45; [...str].forEach((ch, i) => { const o = text3d(ch, .92, { front: m, back: null, depth: .06 }); o.position.set(col ? 0 : (i - (n - 1) / 2) * 1.02, (col ? ((n - 1) / 2 - i) * 1.08 : 0) - .34, .1); G.add(o); }); const bar = (a, b, px, py) => { const o = new THREE.Mesh(new THREE.BoxGeometry(a, b, .07), mats[(mats.indexOf(m) + 1) % 3]); o.position.set(px, py, .1); G.add(o); }; bar(w, .05, 0, h / 2); bar(w, .05, 0, -h / 2); bar(.05, h, w / 2, 0); bar(.05, h, -w / 2, 0); const p = new THREE.Mesh(new THREE.BoxGeometry(w + .14, h + .14, .14), back); G.add(p); G.position.set(x, y, z); G.rotation.y = ry; G.scale.setScalar(k); signs.push(G); };
  sign('金雀', mats[0], -2.95, 8.5, -4.4, .95, true, .25); sign('大赢', mats[1], 3.05, 8.7, -4.8, .95, true, -.25); sign('头奖', mats[2], 7.4, 5.6, -3.9, 1.1, false, -.2); sign('777', mats[1], -7.6, 5.2, -3.6, 1.1, false, .2); sign('三连', mats[2], -10.6, 7.4, -4.2, 1.2, true, .3); sign('狂', mats[0], 11, 7.8, -4.4, 1.5, true, -.3);
  for (const [r0, m] of [[2.9, mats[0]], [2.55, mats[1]]]) { const o = new THREE.Mesh(new THREE.TorusGeometry(r0, .06, 8, 72), m); o.position.set(0, 10.6, -13); signs.push(o); } // 金雀身后的灯圈
  const b = bake(group(...signs)); b.traverse(o => o.castShadow = o.receiveShadow = false); g.add(b);
  const R = TOUCH ? 130 : 220, q = new THREE.BufferGeometry(), a = [], e = []; for (let i = 0; i < R; i++) { const v = [rnd(0, 1), rnd(0, 1), rnd(0, 1)]; a.push(...v, ...v); e.push(0, 1); } q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.setAttribute('e', new THREE.Float32BufferAttribute(e, 1)); const ru = { t: { value: 0 } };
  const rain = new THREE.LineSegments(q, new THREE.ShaderMaterial({ uniforms: ru, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'uniform float t;attribute float e;varying float a;void main(){vec3 s=position;float v=1.1+.5*fract(s.x*37.);vec3 p=vec3(s.x*24.-12.,14.-fract(s.y+t*v*.9)*16.,s.z*12.-9.);p.y+=e*.75;p.x+=e*.05;a=e*.35+.05;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}', fragmentShader: 'varying float a;void main(){gl_FragColor=vec4(vec3(.55,.7,1.)*a,1.);}' })); rain.frustumCulled = false; g.add(rain);
  return { o: g, u: [s.u, bu, ru], tick(t) { mats[0].emissiveIntensity = 2.6 * (Math.sin(t * 1.7) > -.96 ? 1 : .25); mats[1].emissiveIntensity = 2.2 * (.88 + .12 * Math.sin(t * 5)); mats[2].emissiveIntensity = 2.4 * (Math.floor(t * 1.5) % 7 ? 1 : .35); } };
}

/* 每个场景的灯光色调。warm 是平时，free 旋转时统一偏紫，由 main.js 过渡 */
export const MOODS = [null,
  { key: 0xffe2bd, l: 0xff5a38, r: 0x59d8c0, back: 0xff9a60, fog: 0x1c0508, bg: 0x120305 },
  { key: 0xf2ecff, l: 0x5a9cff, r: 0xffa860, back: 0x6aa8ff, fog: 0x0a1630, bg: 0x060d20, floor: [0xb9cdf0, .85, 0] },
  { key: 0xdafff2, l: 0x18d0d0, r: 0x3a8cff, back: 0x30c8c0, fog: 0x04303c, bg: 0x021a24, floor: [0x3a7a70, .9, 0] },
  { key: 0xffe6f0, l: 0xff2f8e, r: 0x1fc8ff, back: 0xff4aa0, fog: 0x160a26, bg: 0x08040f, floor: [0x0b0a14, .12, .55] },
];
export function buildScenes() {
  const root = new THREE.Group(), list = [null, null, snow(), sea(), neon()], floorMat = std({ color: 0xffffff, roughness: .9 }), floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 34), floorMat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -.93, 3); floor.receiveShadow = true; root.add(floor);
  for (const s of list) if (s) { s.o.visible = false; root.add(s.o); }
  return { root,
    show(n) { list.forEach((s, i) => { if (s) s.o.visible = i === n; }); floor.visible = n > 1; const f = MOODS[n].floor; if (f) { floorMat.color.set(f[0]); floorMat.roughness = f[1]; floorMat.metalness = f[2]; } },
    update(n, t, h) { const s = list[n]; if (!s) return; for (const u of s.u) u.t.value = t; if (s.px) s.px.value = h; s.tick?.(t); } };
}
