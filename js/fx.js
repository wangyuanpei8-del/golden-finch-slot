// 光效：拖尾火花、冲击波、摇杆光轨、闪电。全部在显卡上算形状，边缘是柔的，不会露出多边形。
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);
const glowMat = (uniforms, vertexShader, fragmentShader, side = THREE.DoubleSide) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, side, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });

/* ---------- 火花：沿着飞行方向拉长的光丝 ---------- */
export function makeSparks(N) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  const P = A('iP', 3), V = A('iV', 3), C = A('iC', 3), Z = A('iS', 1), all = [P, V, C, Z];
  const mat = glowMat({}, `attribute vec3 iP,iV,iC;attribute float iS;varying vec2 u;varying vec3 c;
    void main(){u=position.xy;c=iC;vec4 p=modelViewMatrix*vec4(iP,1.);vec2 v=(modelViewMatrix*vec4(iV,0.)).xy;float s=length(v);vec2 d=s>.05?v/s:vec2(0.,1.);
      float L=iS+min(s*.026,.42);p.xy+=d*(position.x*L-L*.6)+vec2(-d.y,d.x)*position.y*iS;gl_Position=projectionMatrix*p;}`,
  `varying vec2 u;varying vec3 c;void main(){float y=u.y,x=u.x;float t=smoothstep(-1.,.75,x)*(1.-smoothstep(.72,1.,x));float w=mix(.18,1.,t);float g=exp(-y*y*7./w)*t;float h=exp(-y*y*40./w)*t*t;gl_FragColor=vec4(c*g*.9+mix(c,vec3(dot(c,vec3(.33))),.55)*h*.8,1.);}`);
  const o = new THREE.Mesh(g, mat); o.frustumCulled = false; o.visible = false; g.instanceCount = 0;
  const S = Array.from({ length: N }, () => ({ l: 0 })); let I = 0;
  return { o,
    burst(x, y, z, n, v0, col = [3, 1.6, .5], life = .6, { g: grav = 7, size = 1, up = 0 } = {}) {
      for (let i = 0; i < n; i++) {
        const s = S[I = (I + 1) % N], a = rnd(0, 6.283), v = v0 * rnd(.25, 1) ** 1.2, ember = Math.random() < .22, m = life * rnd(.45, 1) * (ember ? 1.7 : 1);
        s.vx = Math.cos(a) * v * (ember ? .5 : 1); s.vy = Math.sin(a) * v * (ember ? .5 : 1) + up; s.vz = rnd(-.4, 1) * v * .6;
        const o = v0 > 4 ? .028 : 0; s.x = x + s.vx * o; s.y = y + s.vy * o; s.z = z + s.vz * o; // 一开始就散开，免得叠成一团白
        s.l = s.m = m; s.g = ember ? grav * .35 : grav; s.s = rnd(.022, .046) * size * (ember ? .8 : 1); s.c = col;
      }
    },
    update(dt) {
      const d = Math.exp(-2.4 * dt); let n = 0;
      for (const s of S) {
        if (s.l <= 0) continue; s.l -= dt; if (s.l <= 0) continue;
        s.vy -= s.g * dt; s.vx *= d; s.vy *= d; s.vz *= d; s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        const k = s.l / s.m, e = Math.min(1, k * 1.6), j = n * 3; // 由亮变暗，颜色往深处走
        P.array[j] = s.x; P.array[j + 1] = s.y; P.array[j + 2] = s.z; V.array[j] = s.vx; V.array[j + 1] = s.vy; V.array[j + 2] = s.vz;
        C.array[j] = s.c[0] * e; C.array[j + 1] = s.c[1] * e * (.35 + .65 * k); C.array[j + 2] = s.c[2] * e * (.35 + .65 * k); Z.array[n++] = s.s * (.4 + .6 * e);
      }
      o.visible = n > 0; g.instanceCount = n;
      if (n) for (const a of all) { a.clearUpdateRanges(); a.addUpdateRange(0, n * a.itemSize); a.needsUpdate = true; }
    } };
}

/* ---------- 冲击波：一圈由厚变薄的柔光，中心一闪 ---------- */
export function makeShock() {
  const u = { k: { value: 1 }, c: { value: new THREE.Color() } };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), glowMat(u, 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    `varying vec2 u;uniform float k;uniform vec3 c;void main(){float r=length(u),a=atan(u.y,u.x),q=1.-k,R=.08+.84*(1.-q*q*q),w=mix(.05,.012,k);
      float e=(r-R)/w,ring=(e>0.?exp(-e*e):exp(e*.55)*.55+exp(-e*e)*.45)*(.75+.25*sin(a*3.+c.r*4.))*pow(q,1.6);float in_=smoothstep(0.,R,r)*step(r,R)*.07*q*q;
      float core=exp(-r*r*46.)*pow(q,5.)*.7+exp(-r*r*9.)*pow(q,4.)*.12;gl_FragColor=vec4((c*(ring+in_)+mix(c,vec3(dot(c,vec3(.4))),.5)*core)*(1.-smoothstep(.9,1.,r)),1.);}`));
  o.visible = false; o.renderOrder = 4; return { o, u };
}

/* ---------- 光轨：跟着杆头划出来的弧 ---------- */
export function makeTrail() {
  const n = 40, p = [], ix = []; for (let i = 0; i <= n; i++) { p.push(-1, i / n, 0, 1, i / n, 0); if (i) { const b = i * 2; ix.push(b - 2, b - 1, b, b - 1, b + 1, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
  const u = { a0: { value: 0 }, a1: { value: 0 }, len: { value: 2 }, k: { value: 0 }, c: { value: new THREE.Color() } };
  const o = new THREE.Mesh(g, glowMat(u, 'uniform float a0,a1,len;varying vec2 u;void main(){u=position.xy;float a=mix(a0,a1,u.y),w=.06+.2*u.y*u.y;gl_Position=projectionMatrix*modelViewMatrix*vec4(u.x*w,cos(a)*len,sin(a)*len,1.);}',
    'varying vec2 u;uniform float k;uniform vec3 c;void main(){float x=u.x*u.x,s=u.y*u.y*(1.-smoothstep(.93,1.,u.y));gl_FragColor=vec4(c*k*s*(exp(-x*5.)*.35+exp(-x*50.)*.8),1.);}'));
  o.frustumCulled = false; o.visible = false; return { o, u };
}

/* ---------- 闪电：从天上劈到锤头，再溅出几道小电弧 ---------- */
export function makeBolt() {
  const B = 6, K = 33, pos = new Float32Array(B * K * 6), uv = new Float32Array(B * K * 4), ix = [];
  for (let b = 0; b < B; b++) for (let i = 0; i < K; i++) { const k = (b * K + i) * 2; uv.set([i / (K - 1), -1, i / (K - 1), 1], k * 2); if (i < K - 1) ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix);
  const u = { k: { value: 0 }, grow: { value: 1 } }, o = new THREE.Mesh(g, glowMat(u, 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    'varying vec2 u;uniform float k,grow;void main(){float y=u.y*u.y;gl_FragColor=vec4((vec3(1.6,2.2,3.)*exp(-y*130.)+vec3(.1,.35,1.1)*exp(-y*10.)*.4)*k*step(u.x,grow)*(1.-smoothstep(.8,1.,abs(u.y))),1.);}'));
  o.frustumCulled = false; o.visible = false; o.renderOrder = 4;
  // 中点位移：先折大弯，再折小弯，比随机锯齿自然
  const X = new Float32Array(K), Y = new Float32Array(K);
  const path = (b, x0, y0, z0, x1, y1, z1, amp, w0, w1) => {
    X[0] = x0; Y[0] = y0; X[K - 1] = x1; Y[K - 1] = y1;
    for (let s = K - 1, a = amp; s > 1; s >>= 1, a *= .56) for (let i = s >> 1; i < K; i += s) { X[i] = (X[i - (s >> 1)] + X[i + (s >> 1)]) / 2 + rnd(-a, a); Y[i] = (Y[i - (s >> 1)] + Y[i + (s >> 1)]) / 2 + rnd(-a, a) * .6; }
    for (let i = 0; i < K; i++) { const a = Math.max(0, i - 1), c = Math.min(K - 1, i + 1), dx = X[c] - X[a], dy = Y[c] - Y[a], L = Math.hypot(dx, dy) || 1, t = i / (K - 1), w = w0 + (w1 - w0) * t, z = z0 + (z1 - z0) * t; pos.set([X[i] + dy / L * w, Y[i] - dx / L * w, z, X[i] - dy / L * w, Y[i] + dx / L * w, z], (b * K + i) * 6); }
  };
  return { o, u, strike(x, y, z) {
    const sx = x + rnd(-1.6, .4); path(0, sx, y + 7.5, z - 1.6, x, y, z, .75, .13, .16);
    for (let b = 1; b < 3; b++) { const i = 8 + (Math.random() * 12 | 0), bx = X[i], by = Y[i], t = i / (K - 1); path0(b, bx, by, z - 1.6 * (1 - t)); }
    for (let b = 3; b < B; b++) { const a = rnd(1.8, 4.6), r = rnd(.9, 1.9); path(b, x, y, z + .1, x + Math.cos(a) * r, y + Math.sin(a) * r, z + rnd(0, .5), .2, .07, .012); }
    g.attributes.position.needsUpdate = true;
  } };
  function path0(b, x, y, z) { const kx = X.slice(), ky = Y.slice(), s = Math.random() < .5 ? -1 : 1; path(b, x, y, z, x + s * rnd(.7, 1.8), y - rnd(1, 2.4), z, .3, .13, .015); X.set(kx); Y.set(ky); }
}

/* ---------- 三连光柱：从中奖格子里拔起来 ---------- */
export function makePillars(xs, z, y0, h) {
  const g = new THREE.Group(), list = xs.map(x => {
    const u = { k: { value: 1 }, t: { value: 0 }, c: { value: new THREE.Color() }, y: { value: .5 } };
    const o = new THREE.Mesh(new THREE.PlaneGeometry(1.24, h), glowMat(u, 'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      `varying vec2 u;uniform float k,t,y;uniform vec3 c;float n(float x){return fract(sin(x*91.7)*4373.5);}
      void main(){float x=u.x*2.-1.,q=1.-k,d=(u.y-y),head=smoothstep(0.,.02,k);float reach=1.-pow(1.-min(1.,k*2.6),3.);float v=(1.-smoothstep(reach*.55,reach*1.02+.01,abs(d)));
        float w=mix(.95,.35,k),e=exp(-x*x*3.5/(w*w)),core=exp(-x*x*60./(w*w));float i=floor(u.x*14.),s=n(i),r=smoothstep(.8,1.,fract(d*sign(d)*(1.6+s*2.)-t*(1.6+s*2.4)+s*7.))*exp(-pow(fract(u.x*14.)*2.-1.,2.)*4.);
        gl_FragColor=vec4((c*(e*.42+r*.75*e)+mix(c,vec3(dot(c,vec3(.4))),.5)*core*.8)*v*q*q*head*(1.-smoothstep(.75,1.,abs(x))),1.);}`));
    o.position.set(x, y0, z); o.visible = false; o.renderOrder = 4; g.add(o); return { o, u };
  });
  return { o: g, list };
}
/* ---------- 剑光 ---------- */
export function makeSlash() {
  const u = { k: { value: 1 } }, o = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 1.1), glowMat(u, 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    'varying vec2 u;uniform float k;void main(){float head=mix(-1.1,1.3,1.-pow(1.-min(1.,k*2.2),3.)),y=u.y+.25*(1.-u.x*u.x)-.12,w=.025+.11*(1.-u.x*u.x);float b=smoothstep(head-1.6,head,u.x)*step(u.x,head);float e=y/w;gl_FragColor=vec4((vec3(.25,1.,.85)*exp(-e*e*.35)*.7+vec3(1.4,2.,1.9)*exp(-e*e*7.))*b*pow(1.-k,1.5)*(1.-smoothstep(.8,1.,abs(u.x))),1.);}'));
  o.visible = false; o.renderOrder = 6; return { o, u };
}
/* ---------- 金箔彩纸 ---------- */
export function makeFoil(N) {
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(.15, .085), new THREE.MeshStandardMaterial({ metalness: 1, roughness: .22, side: THREE.DoubleSide, emissive: 0x3a1a04, emissiveIntensity: .8 }), N), P = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), cs = [0xffc648, 0xffe9a8, 0xff5a4a, 0x35d0a8, 0xffb030].map(c => new THREE.Color(c));
  for (let i = 0; i < N; i++) { P.push({ l: 0 }); m.setMatrixAt(i, M.makeScale(0, 0, 0)); m.setColorAt(i, cs[i % 5]); } m.frustumCulled = false; m.count = 1; m.visible = false; let I = 0;
  return { o: m,
    pop(n, x, y, z, v) { for (let i = 0; i < n; i++) { const p = P[I = (I + 1) % N], a = rnd(-.9, .9); Object.assign(p, { x: x + rnd(-.3, .3), y, z: z + rnd(-.2, .4), vx: Math.sin(a) * v * rnd(.4, 1), vy: Math.cos(a) * v * rnd(.55, 1.15), vz: rnd(-.5, 2.4), a: rnd(0, 6), b: rnd(0, 6), w: rnd(5, 13), s: rnd(.7, 1.5), l: rnd(2.6, 4.4) }); } },
    update(dt, T) { let n = 0; for (let i = 0; i < N; i++) { const p = P[i]; if (p.l <= 0) continue; p.l -= dt; const d = Math.exp(-1.9 * dt); p.vx *= d; p.vz *= d; p.vy = Math.max(p.vy * d - 8 * dt, -1.7); p.a += p.w * dt; p.b += p.w * .6 * dt; p.x += (p.vx + Math.sin(T * 3 + i) * .5) * dt; p.y += p.vy * dt; p.z += p.vz * dt; m.setMatrixAt(n++, M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.a, p.b, p.a * .3)), S.setScalar(p.s * Math.min(1, Math.max(0, p.l) * 2.5)))); } m.visible = n > 0; m.count = Math.max(1, n); if (n) m.instanceMatrix.needsUpdate = true; } };
}
