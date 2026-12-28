// 存档：先写本机，再同步到云端（登录 claude.ai 打开时可用）。没有云端就只用本机，另有存档码可以手动搬家。
import * as M from './math.js';

const KEY = 'finch-slot-v1', DEV = 'finch-slot-device';
export const FRESH = { credit: 5000, bet: 3, jack: M.JACKPOT_BASE, heat: 0, free: 0, freeWon: 0, sound: true, music: true, turbo: false, skin: 1, look: 1, lv: {}, energy: 0, losses: 0, ch: [0, 0, 0, 0, 0, 0], pulled: false, armed: false, lever: 2, levers: [1, 2], scene: 1, scenes: [1], dex: {}, pages: [], t: 0, synced: 0 };
const int = (v, a, b, d) => Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d;
// 任何来源的存档都先过一遍，坏数据不会把游戏弄坏
export function clean(o) {
  const s = structuredClone(FRESH); if (!o || typeof o !== 'object') o = {};
  s.credit = int(o.credit, 0, 1e15, s.credit); s.skin = int(o.skin, 1, M.SKINS.length, 1); s.look = int(o.look, 1, s.skin, s.skin); s.bet = int(o.bet, 0, M.maxBet(s.skin), 3);
  s.jack = Number.isFinite(o.jack) ? Math.min(1e6, Math.max(M.JACKPOT_BASE, o.jack)) : s.jack; s.heat = int(o.heat, 0, 4, 0); s.free = int(o.free, 0, 999, 0); s.freeWon = int(o.freeWon, 0, 1e15, 0); s.energy = int(o.energy, 0, 99, 0); s.losses = int(o.losses, 0, 1e6, 0); s.ch = M.CHARGE.map((n, i) => n ? int(Array.isArray(o.ch) ? o.ch[i] : i === 2 ? o.zap : 0, 0, n - 1, 0) : 0);
  for (const k in M.SKILLS) s.lv[k] = int(o.lv?.[k], 0, 5, 0);
  for (const k of ['sound', 'music', 'turbo', 'armed', 'pulled']) if (typeof o[k] === 'boolean') s[k] = o[k];
  if (Array.isArray(o.levers)) s.levers = [...new Set([1, 2, ...o.levers.filter(n => Number.isInteger(n) && n > 0 && n <= M.LEVERS.length)])]; s.lever = s.levers.includes(o.lever) ? o.lever : 2;
  if (Array.isArray(o.scenes)) s.scenes = [...new Set([1, ...o.scenes.filter(n => Number.isInteger(n) && n > 0 && n <= M.SCENES.length)])]; s.scene = s.scenes.includes(o.scene) ? o.scene : 1;
  for (const p of M.DEX) for (const [k] of p.list) if (o.dex?.[k]) s.dex[k] = 1; if (Array.isArray(o.pages)) s.pages = M.DEX.map(p => p.id).filter(k => o.pages.includes(k));
  s.t = int(o.t, 0, 1e14, 0); s.synced = int(o.synced, 0, 1e14, 0); return s;
}
// 存档值多少：筹码加上已花在升级里的
const worth = s => s.credit + M.SKINS.slice(0, s.skin).reduce((a, q) => a + q.cost, 0) + Object.keys(M.SKILLS).reduce((a, k) => a + M.SKILLS[k].cost.slice(0, s.lv[k]).reduce((x, y) => x + y, 0), 0) + s.levers.reduce((a, n) => a + M.LEVERS[n - 1].cost, 0) + s.scenes.reduce((a, n) => a + M.SCENES[n - 1].cost, 0);

let S = null, doc = null, ready = false, dirty = false, writing = false, timer = 0, onAdopt = () => {}, onState = () => {}, state = 'local';
let dev = 'x'; try { dev = localStorage.getItem(DEV) || Math.random().toString(36).slice(2, 10); localStorage.setItem(DEV, dev); } catch { /* 忽略 */ }
const setState = v => { state = v; onState(v); }; export const saveState = () => state;

export function load() { let raw = null; try { raw = JSON.parse(localStorage.getItem(KEY)); } catch { /* 当作新档 */ } S = clean(raw); if (raw && !S.t) S.t = 1; return S; }
const local = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); if (state === 'full') setState('local'); } catch { if (state !== 'full' && state !== 'cloud') setState('full'); } };
export function save() { S.t = Date.now(); local(); dirty = true; if (ready) { clearTimeout(timer); timer = setTimeout(push, 2500); } }
const payload = () => { const { synced, sound, music, ...o } = S; return { ...o, dev }; }; // 声音跟着设备走，不同步
async function push() {
  if (!ready || !dirty) return; if (writing) { clearTimeout(timer); timer = setTimeout(push, 800); return; }
  writing = true; dirty = false; const t = S.t; setState('saving');
  try { await doc.set(payload()); S.synced = t; local(); setState('cloud'); } catch { dirty = true; setState('error'); clearTimeout(timer); timer = setTimeout(push, 15000); }
  writing = false;
}
export function adopt(o) { const keep = { sound: S.sound, music: S.music }; Object.assign(S, clean(o), keep); local(); onAdopt(); }
// 决定用哪份：这台设备同步过就比谁更新；从没同步过就留更值钱的那份，免得旧进度被盖掉
export function choose(mine, cloud) { if (!cloud) return 'mine'; if (!mine.t) return 'cloud'; if (!mine.synced) return worth(cloud) >= worth(mine) ? 'cloud' : 'mine'; return cloud.t > mine.synced && cloud.t > mine.t ? 'cloud' : 'mine'; }
async function pull(mine) {
  const snap = await doc.get(); if (snap.metadata?.fromCache) throw new Error('cache');
  const raw = snap.exists ? snap.data() : null, cloud = raw && clean(raw); return { cloud, pick: raw?.dev === dev && mine.synced ? 'mine' : choose(mine, cloud) };
}
export async function connect({ adopted, state: st, idle }) {
  onAdopt = adopted; onState = st; const mine = structuredClone(S);
  try {
    const use = n => window.claude?.use?.(n) ?? null, [db, user] = await Promise.all([use('db'), use('user')]); if (!db || !user) return; const id = await user.id(); if (!id) return;
    doc = db.doc(`data/users/${id}/save`);
    const sync = async m => { const { cloud, pick } = await pull(m); if (pick === 'cloud') { const t0 = S.t; await idle(); if (S.t !== t0 && choose(S, cloud) !== 'cloud') { ready = dirty = true; await push(); return; } adopt(cloud); S.synced = S.t; dirty = false; local(); setState('cloud'); } else { ready = true; if (!cloud || S.t > cloud.t || !S.synced) { dirty = true; await push(); } else setState('cloud'); } ready = true; };
    for (let i = 0; i < 4 && !ready; i++) { try { await sync(i ? S : mine); } catch { setState('error'); await new Promise(r => setTimeout(r, 3000 * (i + 1))); } }
    document.addEventListener('visibilitychange', async () => { if (!ready) return; if (document.hidden) { clearTimeout(timer); push(); } else if (!dirty) { try { await sync(structuredClone(S)); } catch { /* 下次再说 */ } } });
  } catch { /* 没登录或不支持：留在本机 */ }
}
export const code = () => btoa(JSON.stringify({ v: 1, ...payload() }));
export function readCode(txt) { let o; try { o = JSON.parse(atob(txt.trim())); } catch { return false; } if (!o || o.v !== 1 || !Number.isFinite(o.credit)) return false; adopt(o); save(); return true; }
export function reset() { adopt({}); save(); }
