import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

// 场景先画进一张带抗锯齿的高动态底图，再算泛光，最后一步合成到屏幕。
// 泛光不叠回底图，省掉一次整屏的抗锯齿解析，手机上差别最大。
class Bloom extends UnrealBloomPass {
  run(renderer, src) {
    const q = this._fsQuad, go = (m, rt) => { q.material = m; renderer.setRenderTarget(rt); q.render(renderer); };
    this.highPassUniforms.tDiffuse.value = src; this.highPassUniforms.luminosityThreshold.value = this.threshold; go(this.materialHighPassFilter, this.renderTargetBright);
    let from = this.renderTargetBright;
    for (let i = 0; i < this.nMips; i++) {
      const m = this.separableBlurMaterials[i], u = m.uniforms, h = this.renderTargetsHorizontal[i], v = this.renderTargetsVertical[i];
      u.colorTexture.value = from.texture; u.direction.value = UnrealBloomPass.BlurDirectionX; go(m, h);
      u.colorTexture.value = h.texture; u.direction.value = UnrealBloomPass.BlurDirectionY; go(m, v); from = v;
    }
    const c = this.compositeMaterial.uniforms; c.bloomStrength.value = this.strength; c.bloomRadius.value = this.radius; go(this.compositeMaterial, this.renderTargetsHorizontal[0]);
    return this.renderTargetsHorizontal[0].texture;
  }
}
// 合成：滚轮的竖向运动模糊、锐化、泛光、色调映射、色散、暗角、闪白
const finish = taps => new THREE.RawShaderMaterial({
  depthTest: false, depthWrite: false,
  uniforms: { tDiffuse: { value: null }, tBloom: { value: null }, toneMappingExposure: { value: 1 }, time: { value: 0 }, ca: { value: 0 }, flash: { value: 0 }, vig: { value: 1 }, px: { value: new THREE.Vector2() },
    rect: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, len: { value: new THREE.Vector3() } },
  vertexShader: 'precision highp float;attribute vec3 position;attribute vec2 uv;varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}',
  fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D tDiffuse,tBloom;uniform float time,ca,flash,vig;uniform vec2 px;uniform vec4 rect[3];uniform vec3 len;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    vec3 tx(vec2 p){return texture2D(tDiffuse,p).rgb;}
    void main(){vec2 d=vUv-.5;vec3 c=tx(vUv);float L=0.;vec4 r=vec4(0.);
      for(int k=0;k<3;k++){vec4 q=rect[k];if(vUv.x>q.x&&vUv.x<q.z&&vUv.y>q.y&&vUv.y<q.w){r=q;L=k==0?len.x:k==1?len.y:len.z;}}
      if(L>.0005){vec3 s=vec3(0.);float j=n(gl_FragCoord.xy)-.5;
        for(int i=0;i<${taps};i++){float y=vUv.y+((float(i)+j)/${(taps - 1).toFixed(1)}-.5)*L;s+=min(tx(vec2(vUv.x,clamp(y,r.y+.002,r.w-.002))),vec3(4.));}c=s/${taps.toFixed(1)};}
      else{ // 和上下左右比一比，把细节的反差提起来，限幅防止描白边
        vec3 a=tx(vUv+vec2(px.x,0.)),b=tx(vUv-vec2(px.x,0.)),e=tx(vUv+vec2(0.,px.y)),f=tx(vUv-vec2(0.,px.y)),o=c;
        vec3 lo=min(c,min(min(a,b),min(e,f))),hi=max(c,max(max(a,b),max(e,f)));c=clamp(c+(c*4.-a-b-e-f)*.2,lo*.86,hi*1.07);
        if(ca>.01){vec2 k=d*dot(d,d)*ca*.05;c.r+=tx(vUv+k).r-o.r;c.b+=tx(vUv-k).b-o.b;c=max(c,0.);}}
      c+=texture2D(tBloom,vUv).rgb;
      c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.)).rgb;
      c=mix(c,c*c*(3.-2.*c),.24);c*=1.-vig*smoothstep(.32,.95,length(d))*.6;
      c+=(n(gl_FragCoord.xy+fract(time)*97.)-.5)*.007;c=mix(c,vec3(1.,.93,.8),flash);gl_FragColor=vec4(c,1.);}`,
});
export function buildPost(renderer, scene, camera, lite) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4, resolveDepthBuffer: false });
  const bloom = new Bloom(new THREE.Vector2(4, 4), .34, .5, 1.25), fin = finish(lite ? 9 : 16), quad = new FullScreenQuad(fin), k = lite ? .34 : .5;
  // 缩小时取四处平均，越亮的点权重越低：单个反光点不会在泛光里变成一块方斑
  // 挡住个别 NaN 像素和金属边缘的过亮碎点，免得泛光把它放大成白块
  const hp = bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = vec4(0.); float ws = 0.; for(int i=0;i<4;i++){vec2 o = vec2(i<2?-1.:1., (i==0||i==2)?-1.:1.) * tap; vec4 s = texture2D( tDiffuse, vUv + o ); if(s.r>=0.&&s.g>=0.&&s.b>=0.&&s.r+s.g+s.b<900.){float w = 1./(1.+max(s.r,max(s.g,s.b))); texel += s*w; ws += w;}} texel /= max(ws,1e-4); if(!(texel.r>=0.&&texel.g>=0.&&texel.b>=0.&&texel.r+texel.g+texel.b<200.)) texel = vec4(0.); texel.rgb = min(texel.rgb, vec3(12.));');
  hp.fragmentShader = 'uniform vec2 tap;\n' + hp.fragmentShader; hp.uniforms.tap = { value: new THREE.Vector2() };
  return { rt, bloom, fin: fin.uniforms,
    setSize(w, h, ss, aa) { // w、h 是屏幕真实像素，ss 是底图放大倍数
      if (rt.samples !== aa) { rt.dispose(); rt.samples = aa; } rt.setSize(Math.round(w * ss), Math.round(h * ss)); const b = Math.min(k, Math.sqrt((lite ? 3.4e5 : 1.4e6) / (w * h))); bloom.setSize(w * b, h * b); hp.uniforms.tap.value.set(.25 / (w * b), .25 / (h * b)); fin.uniforms.px.value.set(1 / w, 1 / h); },
    render() {
      renderer.setRenderTarget(rt); renderer.render(scene, camera);
      fin.uniforms.tDiffuse.value = rt.texture; fin.uniforms.tBloom.value = bloom.run(renderer, rt.texture);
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
