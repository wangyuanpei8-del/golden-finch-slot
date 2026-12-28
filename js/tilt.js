// 体感：读手机姿态，换算成“相对刚才握姿”歪了多少。不管坐着躺着拿都一样用。
import * as THREE from 'three';

const E = new THREE.Euler(), Q = new THREE.Quaternion(), SCR = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1);
const FIX = new THREE.Quaternion(-Math.SQRT1_2, 0, 0, Math.SQRT1_2), base = new THREE.Quaternion(), rel = new THREE.Quaternion(), v = new THREE.Vector3();
export const tilt = { on: false, live: false, yaw: 0, pitch: 0, roll: 0, shake: 0 };
let have = false, last = 0, perms = null, state = null;

function onOrient(e) {
  if (e.beta === null || e.gamma === null) return;
  const r = Math.PI / 180; E.set(e.beta * r, (e.alpha || 0) * r, -e.gamma * r, 'YXZ');
  Q.setFromEuler(E).multiply(FIX).multiply(SCR.setFromAxisAngle(Z, -(screen.orientation?.angle ?? window.orientation ?? 0) * r));
  const now = performance.now(); if (!have || now - last > 1500) base.copy(Q);
  // 中心点慢慢跟上当前握姿，换个姿势不用手动校准
  else base.slerp(Q, 1 - Math.exp(-(now - last) / 14000));
  have = tilt.live = true; last = now;
  rel.copy(base).invert().multiply(Q);
  v.set(0, 0, -1).applyQuaternion(rel); tilt.yaw = Math.atan2(-v.x, -v.z); tilt.pitch = Math.asin(Math.max(-1, Math.min(1, v.y)));
  v.set(0, 1, 0).applyQuaternion(rel); tilt.roll = Math.atan2(-v.x, v.y);
}
function onMotion(e) { const a = e.acceleration; if (a && a.x !== null) tilt.shake = Math.max(tilt.shake, Math.hypot(a.x, a.y, a.z)); }

export const recenter = () => { have = false; };
export function tiltOff() { tilt.on = tilt.live = have = false; tilt.yaw = tilt.pitch = tilt.roll = tilt.shake = 0; removeEventListener('deviceorientation', onOrient); removeEventListener('devicemotion', onMotion); }

// 提前取好授权状态，这样点击时能在同一次手势里向 iOS 申请
export const ready = (async () => {
  try { perms = await window.claude?.use?.('permissions') ?? null; state = perms ? await perms.state('motion') : null; } catch { state = null; }
  return state;
})();
async function sensor() { // 返回 ok / again / no
  const asks = [window.DeviceOrientationEvent, window.DeviceMotionEvent].filter(c => typeof c?.requestPermission === 'function').map(c => c.requestPermission());
  try { const r = await Promise.all(asks); if (r.some(x => x !== 'granted')) return 'no'; } catch (e) { return e?.name === 'NotAllowedError' && state !== 'unavailable' ? 'again' : 'no'; }
  tiltOff(); tilt.on = true; addEventListener('deviceorientation', onOrient); addEventListener('devicemotion', onMotion);
  await new Promise(r => { const t0 = performance.now(), f = () => tilt.live || performance.now() - t0 > 1500 ? r() : setTimeout(f, 60); f(); });
  if (!tilt.live) { tiltOff(); return 'no'; } return 'ok';
}
export async function tiltStart() {
  if (perms && state === 'unavailable') return 'no';
  if (perms && state !== 'granted') {
    try { await perms.request(['motion']); state = await perms.state('motion'); } catch { return 'no'; }
    if (state !== 'granted') return 'no';
  }
  return sensor();
}
export const tiltGranted = () => !perms || state === 'granted';
