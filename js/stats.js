// 匿名访客统计（Umami）。只报是什么设备、什么时候来、玩了多久，不报游戏里的操作。
// 游戏完全加载好、空闲下来才去取脚本；取不到或被拦截就当没有，游戏照常玩。
const ID = '49270333-ccf0-45e5-8df5-0d53f39e7c23', SRC = 'https://cloud.umami.is/script.js', HOST = 'wangyuanpei8-del.github.io', OFF = 'umami.disabled', DEV = 'finch-slot-visitor';
const muted = () => { try { return !!localStorage.getItem(OFF); } catch { return false; } };
function mute(v) { try { v ? localStorage.setItem(OFF, 1) : localStorage.removeItem(OFF); } catch { /* 隐私模式 */ } } // Umami 自己也认这个开关
// 每台设备一个随机编号，只用来认出“同一台又来了”，和任何身份信息都没有关系
function visitor() { try { let v = localStorage.getItem(DEV); if (!v) { const a = crypto.getRandomValues(new Uint8Array(6)); v = '访客-' + [...a].map(n => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[n % 32]).join(''); localStorage.setItem(DEV, v); } return v; } catch { return ''; } }
const call = f => { try { if (!muted() && window.umami) Promise.resolve(f(window.umami)).catch(() => {}); } catch { /* 忽略 */ } };

export function begin() {
  // 打开 ?nostat=1 就不统计这台设备，?nostat=0 恢复
  const p = new URLSearchParams(location.search).get('nostat'); if (p !== null) { mute(p !== '0'); history.replaceState(null, '', location.pathname); document.getElementById('hint').firstElementChild.textContent = p !== '0' ? '这台设备不计入访客统计' : '这台设备重新计入访客统计'; }
  if (location.hostname !== HOST || navigator.webdriver) return;
  const go = () => { if (muted()) return; const s = document.createElement('script'); s.async = true; s.src = SRC; s.dataset.websiteId = ID; s.dataset.domains = HOST; s.dataset.excludeSearch = 'true'; const v = visitor(); if (v) s.dataset.distinctId = v; document.head.append(s); };
  setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : go()), 2500);
  // 切走或关掉时报一次这回玩了几分钟，切走的时间不算
  let on = performance.now(), sum = 0, told = 0; document.addEventListener('visibilitychange', () => { if (!document.hidden) { on = performance.now(); return; } sum += performance.now() - on; on = performance.now(); const m = Math.round(sum / 6e4); if (m > told) { told = m; call(u => u.track('离开', { 玩了几分钟: m })); } });
}
