import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { hdrFormat } from './gpu.js';

// 场景先画进一张带抗锯齿的高动态底图，再算泛光，最后一步合成到屏幕。
// 泛光：先缩到四分之一，再一级级缩小、一级级放大叠回来。每一步都是平滑取样，不会出现方块，取样次数也只有原来的零头。
const VS = 'precision highp float;attribute vec3 position;attribute vec2 uv;varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, body, blend) => new THREE.RawShaderMaterial({ depthTest: false, depthWrite: false, uniforms, vertexShader: VS, fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D t;uniform vec2 px;void main(){${body}}`, ...(blend ? { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true } : {}) });
const U = () => ({ t: { value: null }, px: { value: new THREE.Vector2() } }), LEVELS = 6;
class Bloom {
  constructor(fmt) {
    this.strength = .34; this.rts = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(4, 4, { ...fmt, depthBuffer: false }));
    // 越亮的点权重越低，单个反光点不会闪；坏像素直接丢掉
    this.pick = pass(U(), 'vec3 c=vec3(0.);float w=0.;for(int i=0;i<4;i++){vec2 o=vec2(i<2?-1.:1.,(i==0||i==2)?-1.:1.)*px;vec3 s=texture2D(t,vUv+o).rgb;float m=max(s.r,max(s.g,s.b));if(m>=0.&&m<900.){float q=1./(1.+m);c+=s*q;w+=q;}}c/=max(w,1e-4);float l=dot(c,vec3(.2126,.7152,.0722));gl_FragColor=vec4(c*smoothstep(1.,1.5,l),1.);');
    this.down = pass(U(), 'vec3 c=texture2D(t,vUv).rgb*4.;c+=texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(c/8.,1.);');
    this.up = pass(U(), 'vec3 c=texture2D(t,vUv+vec2(px.x*2.,0.)).rgb+texture2D(t,vUv-vec2(px.x*2.,0.)).rgb+texture2D(t,vUv+vec2(0.,px.y*2.)).rgb+texture2D(t,vUv-vec2(0.,px.y*2.)).rgb;c+=2.*(texture2D(t,vUv+px).rgb+texture2D(t,vUv-px).rgb+texture2D(t,vUv+vec2(px.x,-px.y)).rgb+texture2D(t,vUv+vec2(-px.x,px.y)).rgb);gl_FragColor=vec4(c/12.,1.);', true);
    this.quad = new FullScreenQuad(this.pick);
  }
  setSize(w, h) { this.rts.forEach((r, i) => r.setSize(Math.max(2, Math.round(w / 2 ** i)), Math.max(2, Math.round(h / 2 ** i)))); this.pick.uniforms.px.value.set(.25 / w, .25 / h); }
  run(renderer, src) {
    const R = this.rts, go = (m, from, to, clear) => { m.uniforms.t.value = from; this.quad.material = m; renderer.autoClear = clear; renderer.setRenderTarget(to); this.quad.render(renderer); };
    go(this.pick, src, R[0], true);
    for (let i = 1; i < LEVELS; i++) { this.down.uniforms.px.value.set(.5 / R[i].width, .5 / R[i].height); go(this.down, R[i - 1].texture, R[i], true); }
    for (let i = LEVELS - 1; i > 0; i--) { this.up.uniforms.px.value.set(.5 / R[i].width, .5 / R[i].height); go(this.up, R[i].texture, R[i - 1], false); }
    renderer.autoClear = true; return R[0].texture;
  }
}
// 合成：滚轮的竖向运动模糊、锐化、泛光、色调映射、色散、暗角、闪白
const finish = taps => new THREE.RawShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, bloom: { value: 0 }, toneMappingExposure: { value: 1 }, time: { value: 0 }, ca: { value: 0 }, flash: { value: 0 }, vig: { value: 1 }, cut: { value: new THREE.Vector4(0, 1, 0, 0) }, px: { value: new THREE.Vector2() },
    rect: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, len: { value: new THREE.Vector3() } },
  vertexShader: VS,
  fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D tDiffuse,tBloom;uniform float time,ca,flash,vig,bloom;uniform vec2 px;uniform vec4 rect[3],cut;uniform vec3 len;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 tx(vec2 p){return texture2D(tDiffuse,p).rgb;}
    void main(){vec2 d=vUv-.5;float cs=dot(d,cut.xy)-cut.z;vec2 v=vUv+vec2(cut.y,-cut.x)*sign(cs)*cut.w;vec3 c=tx(v);float L=0.;vec4 r=vec4(0.);
      for(int k=0;k<3;k++){vec4 q=rect[k];if(v.x>q.x&&v.x<q.z&&v.y>q.y&&v.y<q.w){r=q;L=k==0?len.x:k==1?len.y:len.z;}}
      if(L>.0005){vec3 s=vec3(0.);float j=n(gl_FragCoord.xy)-.5;
        for(int i=0;i<${taps};i++){float y=v.y+((float(i)+j)/${(taps - 1).toFixed(1)}-.5)*L;s+=min(tx(vec2(v.x,clamp(y,r.y+.002,r.w-.002))),vec3(4.));}c=s/${taps.toFixed(1)};}
      else{ // 和上下左右比一比，把细节的反差提起来，限幅防止描白边
        vec3 a=tx(v+vec2(px.x,0.)),b=tx(v-vec2(px.x,0.)),e=tx(v+vec2(0.,px.y)),f=tx(v-vec2(0.,px.y)),o=c;
        vec3 lo=min(c,min(min(a,b),min(e,f))),hi=max(c,max(max(a,b),max(e,f)));c=clamp(c+(c*4.-a-b-e-f)*.2,lo*.86,hi*1.07);
        if(ca>.01){vec2 k=d*dot(d,d)*ca*.05;c.r+=tx(v+k).r-o.r;c.b+=tx(v-k).b-o.b;c=max(c,0.);}}
      c+=texture2D(tBloom,v).rgb*bloom;
      c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.)).rgb;
      c=mix(c,c*c*(3.-2.*c),.24);c*=1.-vig*smoothstep(.32,.95,length(d))*.6;
      c+=(n(gl_FragCoord.xy+fract(time)*97.)-.5)*.007;c=mix(c,vec3(1.,.93,.8),flash);gl_FragColor=vec4(c,1.);}`,
});
export function buildPost(renderer, scene, camera, lite) {
  const fmt = hdrFormat(renderer, lite ? 2 : 4), rt = new THREE.WebGLRenderTarget(4, 4, { ...fmt, samples: lite ? 2 : 4, resolveDepthBuffer: false });
  const bloom = new Bloom(fmt), fin = finish(lite ? 9 : 16), quad = new FullScreenQuad(fin);
  return { rt, bloom, fin: fin.uniforms,
    setSize(w, h, ss, aa) { // w、h 是屏幕真实像素，ss 是底图放大倍数
      if (rt.samples !== aa) { rt.dispose(); rt.samples = aa; } rt.setSize(Math.round(w * ss), Math.round(h * ss)); const b = Math.min(.5, Math.max(.25, 560 / Math.min(w, h))) * (lite ? .5 : 1); bloom.setSize(Math.round(w * b), Math.round(h * b)); fin.uniforms.px.value.set(1 / w, 1 / h); },
    render() {
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      fin.uniforms.tDiffuse.value = rt.texture; fin.uniforms.tBloom.value = bloom.run(renderer, rt.texture); fin.uniforms.bloom.value = bloom.strength * .75;
      renderer.setRenderTarget(null); quad.render(renderer);
    } };
}
// 摄影棚式环境光：一圈柔光箱，给黄铜和烤漆提供漂亮的长条高光
export function buildEnv(renderer) {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const put = (r, g, b, p, sc) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); m.position.set(...p); m.scale.set(...sc); s.add(m); };
  put(.16, .045, .04, [0, 5, 0], [30, 20, 30]); put(.05, .04, .035, [0, -4.8, 0], [30, .2, 30]);
  put(5, 3.8, 2.7, [0, 13, -3], [9, .2, 3]); put(12, 9.5, 7, [-11, 5, 6], [.2, 10, 2.4]); put(9, 9.5, 10.5, [11, 5, 5], [.2, 10, 1.6]);
  put(5, 4, 3, [-4.5, 6, 14], [1.2, 8, .2]); put(4, 3.4, 2.8, [5.5, 7, 14], [2.6, 3, .2]); put(8, 1.4, .8, [-9, 3, -10], [4, 6, .2]); put(8, 2, 1, [9, 3, -10], [4, 6, .2]); put(1.6, 1.1, .7, [0, .2, 13], [14, .6, .2]);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .02, .1, 100, { size: 512 }).texture; g.dispose(); return t;
}
