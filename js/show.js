// 大场面用的东西：全屏大招的光幕，砸金蛋的展台、锤子和碎壳
import * as THREE from 'three';
import { MAT, LITE, makeEgg, text3d, bake, group } from './models.js';

/* 全屏光幕：一张贴着镜头的方片，颜色叠上去，a 是把后面压暗多少。只在大招那不到一秒里画，平时不占显卡
   m：1 老主顾的金光，2 落雷的乌云电网，3 斩击的青光，4 狂飙的速度线，5 龙焰的火墙 */
export function makeCurtain() {
  const u = { k: { value: 1 }, t: { value: 0 }, m: { value: 1 }, a: { value: .5 }, s: { value: 0 } };
  const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: 'varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `varying vec2 u;uniform float k,t,m,a,s;
      float h(float x){return fract(sin(x*127.1)*43758.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
      float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1.,0.)),f.x),mix(h2(i+vec2(0.,1.)),h2(i+1.),f.x),f.y);}
      void main(){vec2 p=vec2(u.x*a,u.y);float q=smoothstep(0.,.12,k)*(1.-smoothstep(.6,1.,k));vec3 c=vec3(0.);float d=0.;
      if(m<1.5){float r=length(p-vec2(0.,.1)),g=atan(p.y-.1,p.x);float ray=pow(.5+.5*sin(g*12.+t*1.5),4.)+pow(.5+.5*sin(g*7.-t),6.);c=vec3(1.5,.85,.25)*ray*exp(-r*1.1)*.5*q;}
      else if(m<2.5){float cl=n(p*vec2(1.6,3.)+vec2(t*.5,0.))*.6+n(p*vec2(4.,7.)-vec2(t*.8,t*.2))*.4;d=q*(.35+.4*smoothstep(-.6,1.,u.y));c=vec3(.1,.16,.34)*cl*smoothstep(0.,1.,u.y)*q;
        float f=floor(t*10.);for(int i=0;i<3;i++){float j=h(f+float(i)*7.+s),x=(j*2.-1.)*a+(n(vec2(u.y*5.+j*30.,f))-.5)*.42+(n(vec2(u.y*22.,j*9.))-.5)*.09,e=abs(p.x-x);float on=step(.45,h(f*1.7+float(i)*3.+s));c+=(vec3(1.3,1.8,2.6)*smoothstep(.012,0.,e)+vec3(.12,.3,.95)*exp(-e*16.)*.6)*on*q;}}
      else if(m<3.5){float y=dot(p,vec2(-.5,.866)),x=dot(p,vec2(.866,.5));d=q*.4;float w=exp(-abs(y)*7.);c=vec3(.1,.7,.6)*w*q*.34;float z=pow(n(vec2(x*1.4-t*9.,y*42.)),7.);c+=vec3(.6,1.9,1.7)*z*exp(-abs(y)*2.6)*q*1.6;}
      else if(m<4.5){float r=length(p),g=atan(p.y,p.x),i=floor(g*22.),j=h(i+s);float z=fract(j*5.-t*(1.2+j)+.35/(r+.12));float l=smoothstep(.72,1.,z)*step(.45,j)*smoothstep(.22,.9,r)*exp(-pow(fract(g*22.)*2.-1.,2.)*3.);c=mix(vec3(2.1,.22,.75),vec3(.2,1.1,2.),step(.75,j))*l*q*1.3;d=q*.35*smoothstep(.2,1.,r);}
      else{float y=u.y*.5+.5,v=n(vec2(p.x*3.4,y*2.6-t*2.6))*.62+n(vec2(p.x*8.,y*6.-t*4.6))*.38;float top=q*(.72+.5*(1.-abs(u.x))*.4),f=smoothstep(top,top-.62,y+(1.-v)*.62-.22);d=q*.22+f*.6*q;c=mix(vec3(.95,.07,.01),vec3(1.5,.62,.08),smoothstep(.45,1.1,f*v*1.7))*f*f*.8;vec2 e=vec2(p.x*13.+sin(y*9.+t*3.)*.5,y*9.-t*5.),ei=floor(e);float r0=h2(ei);c+=vec3(1.8,.7,.15)*step(.86,r0)*smoothstep(.13,.02,length(fract(e)-.5-(vec2(r0,h(r0))-.5)*.6))*q*smoothstep(1.,.3,y);}
      gl_FragColor=vec4(c,d);}` }));
  o.frustumCulled = false; o.visible = false; o.renderOrder = 8; return { o, u };
}

/* 砸金蛋：三座展台、三颗大金蛋、一把锤子和一把碎壳 */
export function buildNest(VT, hammer) {
  const root = new THREE.Group(), eggs = [], proto = makeEgg(); root.visible = false; const labels = {};
  for (const s of ['5次', '8次', '12次', '20倍']) { const g = new THREE.Group(); for (let i = 0; i < 3; i++) { const t = text3d(s, .62, { front: MAT.shout, back: MAT.wine, depth: .2, outline: .06, gap: .04 }); t.visible = false; g.add(t); } labels[s] = g.children.slice(); root.add(...labels[s]); }
  for (let i = 0; i < 3; i++) { const g = new THREE.Group(), st = VT.proto.clone(), e = proto.clone(); st.scale.set(.74, .8, .74); st.position.y = -.12; e.scale.setScalar(2.15); e.position.y = 2.06; g.add(st, e); g.position.set((i - 1) * 1.72, 0, i === 1 ? .35 : 0); root.add(g); eggs.push({ g, e, x: g.position.x, z: g.position.z }); }
  const mallet = new THREE.Group(), ho = hammer.clone(); ho.visible = true; ho.position.y = -.1; ho.scale.setScalar(1.15); mallet.add(ho); mallet.visible = false; root.add(mallet);
  // 碎壳：几十片小弧面，自己带速度往外崩
  const N = LITE ? 42 : 70, geo = new THREE.SphereGeometry(.42, 3, 2, 0, .7, 1.1, .6); geo.center(); const sh = new THREE.InstancedMesh(geo, MAT.gold, N), P = Array.from({ length: N }, () => ({ l: 0 })), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(); sh.frustumCulled = false; sh.visible = false; root.add(sh); let I = 0;
  const show = (s, i, k) => { const t = labels[s][i]; t.visible = k > 0; return t; };
  return { root, eggs, mallet, labels, show,
    reset() { for (const q of eggs) { q.e.visible = true; q.e.rotation.set(0, 0, 0); q.e.position.y = 2.06; } for (const k in labels) labels[k].forEach(t => t.visible = false); mallet.visible = false; for (const p of P) p.l = 0; sh.visible = false; },
    crack(i, n, v) { const q = eggs[i]; q.e.visible = false; for (let k = 0; k < n; k++) { const p = P[I = (I + 1) % N], a = Math.random() * 6.283, r = v * (.4 + Math.random() * .6); Object.assign(p, { l: 1.5, x: q.x + Math.cos(a) * .3, y: 2.1 + Math.random() * .5, z: q.z + .3, vx: Math.cos(a) * r, vy: 2 + Math.random() * r, vz: Math.random() * r * .6, a, b: a * 2, w: 6 + Math.random() * 10, s: .6 + Math.random() * .9 }); } },
    update(dt, t, lit) { eggs.forEach((q, i) => { if (!q.e.visible) return; const w = Math.max(0, Math.sin(t * 1.6 - i * 1.1)) ** 12 * (lit ? 1 : 0); q.e.rotation.z = Math.sin(t * 26) * .07 * w; q.e.position.y = 2.06 + w * .06; q.e.rotation.y = Math.sin(t * .7 + i) * .5; });
      let n = 0; for (const p of P) { if (p.l <= 0) continue; p.l -= dt; p.vy -= 11 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.a += p.w * dt; if (p.y < -.6 && p.vy < 0) { p.vy *= -.35; p.vx *= .6; } sh.setMatrixAt(n++, M.compose(V.set(p.x, p.y, p.z), Q.setFromEuler(E.set(p.a, p.b, p.a * .6)), S.setScalar(p.s * Math.min(1, Math.max(0, p.l) * 3)))); } sh.visible = n > 0; sh.count = Math.max(1, n); if (n) sh.instanceMatrix.needsUpdate = true; } };
}
