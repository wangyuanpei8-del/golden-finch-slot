// 显卡层面的省料改动，画面不变或更干净。必须在任何材质编译之前载入。
import * as THREE from 'three';
const C = THREE.ShaderChunk;

/* 1. 照不到这个像素的灯直接跳过。后侧两盏轮廓灯只扫到边缘，正面的大片像素原来也在白算它们的高光 */
C.lights_fragment_begin = C.lights_fragment_begin.replace(/(get(?:Point|Spot)LightInfo\( \w+, geometryPosition, directLight \);)/g, '$1\n\t\tdirectLight.visible = directLight.visible && dot( geometryNormal, directLight.direction ) > 0.;')
  .replaceAll('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,');

/* 2. 影子改用显卡自带的深度比较：一次取样就是四个点的平滑结果。
      原来每个像素要取 17 次，现在 4 次，边缘也从锯齿点变成平滑过渡。整个场景只有主灯投影，所以只要一张 */
const shadowTex = { value: null };
export const hookShadow = s => { s.uniforms.hwShadow = shadowTex; };
THREE.MeshStandardMaterial.prototype.onBeforeCompile = hookShadow;
const i0 = C.shadowmap_pars_fragment.indexOf('float getShadow('), i1 = C.shadowmap_pars_fragment.indexOf('vec2 cubeToUV(');
C.shadowmap_pars_fragment = `${C.shadowmap_pars_fragment.slice(0, i0)}
  uniform highp sampler2DShadow hwShadow;
  float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
    vec3 p = shadowCoord.xyz / shadowCoord.w; p.z += shadowBias;
    if ( p.x < 0. || p.x > 1. || p.y < 0. || p.y > 1. || p.z > 1. ) return 1.;
    vec2 e = shadowRadius * 1.1 / shadowMapSize;
    float s = texture( hwShadow, vec3( p.xy + e * vec2( -1., -.4 ), p.z ) ) + texture( hwShadow, vec3( p.xy + e * vec2( .4, -1. ), p.z ) )
      + texture( hwShadow, vec3( p.xy + e * vec2( 1., .4 ), p.z ) ) + texture( hwShadow, vec3( p.xy + e * vec2( -.4, 1. ), p.z ) );
    return mix( 1., s * .25, shadowIntensity );
  }
#endif
`;
export function shadowSize(light, n) {
  const s = light.shadow; if (s.map?.width === n) return;
  s.map?.depthTexture.dispose(); s.map?.dispose(); s.mapSize.setScalar(n);
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedIntType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  s.map = new THREE.WebGLRenderTarget(n, n, { depthTexture: d }); shadowTex.value = d; s.needsUpdate = true;
}

/* 3. 金属反光最亮处封顶。以前一个点能亮到几十倍，抗锯齿对它无效，金边会出现锯齿和闪烁 */
C.opaque_fragment = C.opaque_fragment.replace('gl_FragColor =', `#ifdef STANDARD
  float peak = max( outgoingLight.r, max( outgoingLight.g, outgoingLight.b ) );
  if ( peak > 3. ) outgoingLight *= ( 3. + ( peak - 3. ) / ( 1. + ( peak - 3. ) * .2 ) ) / peak;
#endif
gl_FragColor =`);

/* 4. 高动态底图用紧凑格式，每个像素 4 字节，原来 8 字节。手机最怕的就是反复搬这张大图 */
export function hdrFormat(renderer, samples) {
  const gl = renderer.getContext(); if (!gl.getExtension('EXT_color_buffer_float')) return { type: THREE.HalfFloatType };
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
  gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.R11F_G11F_B10F, 8, 8); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, rb);
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && !gl.getError(); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); renderer.resetState();
  return ok ? { type: THREE.UnsignedInt101111Type, format: THREE.RGBFormat } : { type: THREE.HalfFloatType };
}

/* 5. 相同的顶点只留一份。拉伸出来的模型每个三角形都自带三个顶点，显卡要重复算好几遍 */
export function weld(g) {
  if (g.index) return g;
  const A = Object.entries(g.attributes), n = g.attributes.position.count, W = A.map(([, a]) => new Uint32Array(a.array.buffer.slice(a.array.byteOffset, a.array.byteOffset + a.array.byteLength))), S = W.map(w => w.length / n);
  let cap = 1; while (cap < n * 2) cap <<= 1; const table = new Int32Array(cap).fill(-1), first = new Uint32Array(n), index = new Uint32Array(n); let m = 0;
  const same = (a, b) => { for (let k = 0; k < W.length; k++) { const w = W[k], s = S[k]; for (let c = 0; c < s; c++) if (w[a * s + c] !== w[b * s + c]) return false; } return true; };
  for (let i = 0; i < n; i++) {
    let h = 0x811c9dc5; for (let k = 0; k < W.length; k++) { const w = W[k], s = S[k]; for (let c = 0; c < s; c++) { h = Math.imul(h ^ w[i * s + c], 0x01000193); h ^= h >>> 15; } }
    h &= cap - 1; while (table[h] >= 0 && !same(first[table[h]], i)) h = (h + 1) & (cap - 1);
    if (table[h] < 0) { table[h] = m; first[m++] = i; } index[i] = table[h];
  }
  if (m === n) return g.setIndex(new THREE.BufferAttribute(n > 65535 ? index : new Uint16Array(index), 1));
  for (const [k, a] of A) { const s = a.itemSize, out = new a.array.constructor(m * s); for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) out[i * s + c] = a.array[first[i] * s + c]; g.setAttribute(k, new THREE.BufferAttribute(out, s, a.normalized)); }
  return g.setIndex(new THREE.BufferAttribute(m > 65535 ? index : new Uint16Array(index), 1));
}
