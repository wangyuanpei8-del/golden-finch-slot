import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const vsBody = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
// 只在滚轮窗口里做竖向运动模糊。高速时用预先糊好的滚筒，这里只管起步和慢停
const ReelBlur = {
  uniforms: { tDiffuse: { value: null }, rect: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, len: { value: new THREE.Vector3() } },
  vertexShader: vsBody,
  fragmentShader: `varying vec2 vUv;uniform sampler2D tDiffuse;uniform vec4 rect[3];uniform vec3 len;
    float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec4 c=texture2D(tDiffuse,vUv);
      for(int k=0;k<3;k++){vec4 r=rect[k];float L=k==0?len.x:k==1?len.y:len.z;
        if(L>.0005&&vUv.x>r.x&&vUv.x<r.z&&vUv.y>r.y&&vUv.y<r.w){vec4 s=vec4(0.);float j=n(gl_FragCoord.xy)-.5;
          for(int i=0;i<16;i++){float y=vUv.y+((float(i)+j)/15.-.5)*L;s+=min(texture2D(tDiffuse,vec2(vUv.x,clamp(y,r.y+.002,r.w-.002))),vec4(4.));}
          c=s/16.;}}
      gl_FragColor=c;}`,
};
// 色调映射、色散、暗角、颗粒、闪白合成一步
const finish = () => new THREE.RawShaderMaterial({
  uniforms: { tDiffuse: { value: null }, toneMappingExposure: { value: 1 }, time: { value: 0 }, ca: { value: 0 }, flash: { value: 0 }, vig: { value: 1 } },
  vertexShader: 'precision highp float;attribute vec3 position;attribute vec2 uv;' + vsBody,
  fragmentShader: `precision highp float;varying vec2 vUv;uniform sampler2D tDiffuse;uniform float time,ca,flash,vig;
    #include <tonemapping_pars_fragment>
    #include <colorspace_pars_fragment>
    float n(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){vec2 d=vUv-.5;vec3 c=texture2D(tDiffuse,vUv).rgb;
      if(ca>.01){vec2 o=d*ca*.03;c.r=texture2D(tDiffuse,vUv+o).r;c.b=texture2D(tDiffuse,vUv-o).b;}
      c=sRGBTransferOETF(vec4(ACESFilmicToneMapping(c),1.)).rgb;
      c=mix(c,c*c*(3.-2.*c),.18);c*=1.-vig*smoothstep(.32,.95,length(d))*.62;
      c+=(n(gl_FragCoord.xy+fract(time)*97.)-.5)*.022;c=mix(c,vec3(1.,.93,.8),flash);gl_FragColor=vec4(c,1.);}`,
});
export function buildPost(renderer, scene, camera, lite) {
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: lite ? 2 : 4 });
  const composer = new EffectComposer(renderer, rt);
  const blur = new ShaderPass(ReelBlur), bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), .34, .5, 1.25), fin = new ShaderPass(finish());
  const k = lite ? .4 : .75, size = bloom.setSize.bind(bloom); bloom.setSize = (w, h) => size(w * k, h * k);
  // 挡住个别 NaN 像素，免得泛光把它放大成白块
  const hp = bloom.materialHighPassFilter; hp.fragmentShader = hp.fragmentShader.replace('vec4 texel = texture2D( tDiffuse, vUv );', 'vec4 texel = texture2D( tDiffuse, vUv ); if(!(texel.r>=0.&&texel.g>=0.&&texel.b>=0.&&texel.r+texel.g+texel.b<200.)) texel = vec4(0.);');
  composer.addPass(new RenderPass(scene, camera)); composer.addPass(blur); composer.addPass(bloom); composer.addPass(fin); blur.enabled = false;
  return { composer, blurPass: blur, blur: blur.uniforms, bloom, fin: fin.uniforms };
}
// 摄影棚式环境光：一圈柔光箱，给黄铜和烤漆提供漂亮的长条高光
export function buildEnv(renderer) {
  const s = new THREE.Scene(), box = new THREE.BoxGeometry(1, 1, 1);
  const put = (r, g, b, p, sc) => { const m = new THREE.Mesh(box, new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), side: THREE.DoubleSide })); m.position.set(...p); m.scale.set(...sc); s.add(m); };
  put(.16, .045, .04, [0, 5, 0], [30, 20, 30]); put(.05, .04, .035, [0, -4.8, 0], [30, .2, 30]);
  put(5, 3.8, 2.7, [0, 13, -3], [9, .2, 3]); put(12, 9.5, 7, [-11, 5, 6], [.2, 10, 2.4]); put(9, 9.5, 10.5, [11, 5, 5], [.2, 10, 1.6]);
  put(5, 4, 3, [-4.5, 6, 14], [1.2, 8, .2]); put(4, 3.4, 2.8, [5.5, 7, 14], [2.6, 3, .2]); put(8, 1.4, .8, [-9, 3, -10], [4, 6, .2]); put(8, 2, 1, [9, 3, -10], [4, 6, .2]); put(1.6, 1.1, .7, [0, .2, 13], [14, .6, .2]);
  const g = new THREE.PMREMGenerator(renderer), t = g.fromScene(s, .02).texture; g.dispose(); return t;
}
