// 规则与概率。画面只负责演出，结果全部在这里决定。
export const SYM = {
  bird:   { name: '金雀',  pay: 200, note: '百搭，可代替除金蛋外的任何符号' },
  seven:  { name: '红七',  pay: 100 },
  gem:    { name: '钻石',  pay: 60 },
  bell:   { name: '金铃',  pay: 30 },
  bar:    { name: 'BAR',   pay: 20 },
  melon:  { name: '西瓜',  pay: 12 },
  grape:  { name: '葡萄',  pay: 8 },
  lemon:  { name: '柠檬',  pay: 6 },
  cherry: { name: '樱桃',  pay: 5 },
  egg:    { name: '金蛋',  pay: 0, note: '三个滚轮各出一颗，进入免费旋转' },
};
const S = { b: 'bird', 7: 'seven', d: 'gem', l: 'bell', r: 'bar', w: 'melon', g: 'grape', y: 'lemon', c: 'cherry', e: 'egg' };
export const STRIPS = [
  'dwcrygyegcyglwbcgyrcec7wycywlbcg',
  'cgegrw7ycwcwbclgywylygdcerycbycg',
  'ywcwcyecrgycg7cedwlrgywbyglcgcyb',
].map(s => [...s].map(k => S[k]));
// 每条线记录三个滚轮各自取哪一行：0 上，1 中，2 下
export const LINES = [[1, 1, 1], [0, 0, 0], [2, 2, 2], [0, 1, 2], [2, 1, 0]];
export const HEAT = [1, 1, 2, 3, 5];
export const BETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];
export const maxBet = skin => 6 + skin; // 每升一级外观，多开放一档押注
export const FREE_SPINS = 8, FREE_RETRIGGER = 4;
export const JACKPOT_BASE = 300, JACKPOT_STEP = 0.03; // 以“总押注的倍数”计

export const rand = n => {
  const a = new Uint32Array(1), lim = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
};
export const at = (r, i) => { const s = STRIPS[r]; return s[((i % s.length) + s.length) % s.length]; };
export const spinStops = () => STRIPS.map(s => rand(s.length));
// 停位 stop 指中间一行，上一行是 stop+1
export const windowOf = stops => stops.map((s, r) => [at(r, s + 1), at(r, s), at(r, s - 1)]);

// 返回以“单线押注”为单位的赢分
export function evaluate(win) {
  const lines = []; let jackpot = false;
  LINES.forEach((ln, id) => {
    const t = ln.map((row, r) => win[r][row]);
    if (t.includes('egg')) return;
    const solid = t.filter(s => s !== 'bird');
    if (!solid.length) { if (id === 0) jackpot = true; // 只有天然停出的才算头奖，见 resolve
      lines.push({ id, sym: 'bird', pay: SYM.bird.pay, cells: ln }); return; }
    if (solid.every(s => s === solid[0])) lines.push({ id, sym: solid[0], pay: SYM[solid[0]].pay, cells: ln });
  });
  const eggs = win.map(col => col.indexOf('egg'));
  return { lines, jackpot, eggs, free: eggs.every(e => e >= 0), pay: lines.reduce((a, l) => a + l.pay, 0) };
}
// 前两轮已停，第三轮还有没有大奖机会
export function suspense(win) {
  if (win[0].includes('egg') && win[1].includes('egg')) return 'egg';
  for (const ln of LINES) {
    const a = win[0][ln[0]], b = win[1][ln[1]];
    if (a === 'egg' || b === 'egg') continue;
    const s = a === 'bird' ? b : a;
    if ((a === b || a === 'bird' || b === 'bird') && SYM[s].pay >= 60) return s;
  }
  return null;
}

/* ---------- 升级 ---------- */
export const SKINS = [
  { name: '翡翠', cost: 0, note: '出厂外观' },
  { name: '蓝宝石', cost: 10000, note: '蓝宝石烤漆配铂金包边，前角立起宝石柱' },
  { name: '玫瑰金', cost: 40000, note: '珍珠白机身，两侧展开金羽翼' },
  { name: '黑曜石', cost: 150000, note: '黑曜石镜面，机顶放射光冠，金雀戴上王冠' },
  { name: '极光', cost: 500000, note: '会变色的极光漆，一圈宝石绕着金雀飞' },
];
export const LEVERS = [
  { name: '经典红球', cost: 0, note: '老派手感，清脆一声铃' },
  { name: '雷霆战锤', cost: 0, note: '拉到底劈下闪电，雷声滚滚' },
  { name: '王者之剑', cost: 3000, note: '出鞘声，青光四溅' },
  { name: '霓虹骷髅', cost: 10000, note: '镀铬骷髅，拉一下轰一脚油门' },
  { name: '赤金龙首', cost: 30000, note: '龙吼，喷出一口火星' },
];
export const skinBonus = skin => (skin - 1) * .05;
export const SKILLS = {
  feather: { name: '幸运羽毛', cost: [1500, 5000, 15000, 45000, 130000], val: [.03, .05, .07, .1, .13], note: v => `停轮后有 ${pc(v)} 机会，金雀丢下羽毛，把随机一格变成百搭` },
  respin:  { name: '好运再转', cost: [2500, 8000, 24000, 70000, 200000], val: [.08, .13, .18, .23, .28], note: v => `前两轮对上、第三轮落空时，有 ${pc(v)} 机会让第三轮免费再转一次` },
  power:   { name: '金雀发威', cost: [4000, 12000, 36000, 100000, 280000], val: [36, 32, 28, 24, 20], note: v => `每转 ${v} 把充满一次，发动后中间整轮变成百搭` },
  pity:    { name: '保底', cost: [5000, 15000, 45000, 130000, 350000], val: [10, 9, 8, 7, 6], note: v => `连续 ${v} 把没中，下一把必中` },
  warm:    { name: '保温', cost: [3000, 9000, 27000, 80000, 220000], val: [.25, .4, .55, .7, .85], note: v => `没中奖时有 ${pc(v)} 机会只降一级热度，不会直接归零` },
  nest:    { name: '金蛋窝', cost: [3500, 10000, 30000, 90000, 250000], val: [2, 4, 6, 8, 10], note: v => `每次进入免费旋转，多送 ${v} 次` },
};
const pc = v => Math.round(v * 100) + '%';
export const skill = (lv, k) => lv[k] ? SKILLS[k].val[lv[k] - 1] : 0;

// 前两轮在某条线上已经对上（不含金蛋）
const paired = win => LINES.some(ln => { const a = win[0][ln[0]], b = win[1][ln[1]]; return a !== 'egg' && b !== 'egg' && (a === b || a === 'bird' || b === 'bird'); });
/* 一把的完整结果。所有技能都在这里一次算清，画面照着演。
   o: { lv, losses, armed, stops(测试用), chance, pick } */
export function resolve(o) {
  const chance = o.chance || (() => rand(1e6) / 1e6), pick = o.pick || rand, draw = () => STRIPS.map(s => pick(s.length)), lv = o.lv;
  const show = st => { const w = windowOf(st); if (o.armed) w[1] = ['bird', 'bird', 'bird']; return w; };
  let stops = o.stops || draw(), win = show(stops), ev = evaluate(win); const need = skill(lv, 'pity'), pity = !!need && o.losses >= need && !o.stops;
  if (pity) while (!ev.pay) { stops = draw(); win = show(stops); ev = evaluate(win); }
  const first = stops, firstWin = win; let respin = false, feather = null;
  if (!ev.pay && !ev.free && paired(win) && chance() < (o.sure?.respin ? 1 : skill(lv, 'respin'))) { respin = true; stops = [stops[0], stops[1], pick(STRIPS[2].length)]; win = show(stops); ev = evaluate(win); }
  const natural = evaluate(windowOf(stops)).jackpot;
  if (!o.armed && !ev.jackpot && chance() < (o.sure?.feather ? 1 : skill(lv, 'feather'))) {
    const cells = []; win.forEach((c, r) => c.forEach((s, row) => { if (s !== 'egg' && s !== 'bird') cells.push([r, row]); }));
    if (cells.length) { feather = cells[pick(cells.length)]; win = win.map(c => [...c]); win[feather[0]][feather[1]] = 'bird'; ev = evaluate(win); }
  }
  ev.jackpot = natural && ev.jackpot;
  return { first, firstWin, stops, win, ev, pity, respin, feather, armed: !!o.armed };
}
export function nextHeat(heat, pay, free, lv, chance = () => rand(1e6) / 1e6) { return pay ? Math.min(4, heat + 1) : free ? heat : heat > 1 && chance() < skill(lv, 'warm') ? heat - 1 : 0; }
// 估算长期返还率；头奖单独按解析值加上，免得少量样本抖动
export function estimate(lv, skin, n, st = { bet: 0, win: 0, heat: 0, losses: 0, energy: 0 }) {
  const chance = Math.random, pick = k => Math.random() * k | 0, need = skill(lv, 'power');
  const one = free => { const armed = !free && need && st.energy >= need; if (armed) st.energy = 0; const r = resolve({ lv, losses: free ? 0 : st.losses, armed, chance, pick }), p = r.ev.pay; st.heat = nextHeat(st.heat, p, free, lv, chance); st.win += p / 5 * HEAT[st.heat] * (1 + skinBonus(skin)); if (!free) { st.energy++; st.losses = p ? 0 : st.losses + 1; } return r.ev.free; };
  while (n-- > 0) { st.bet++; if (one(false)) { let k = FREE_SPINS + skill(lv, 'nest'); while (k-- > 0) if (one(true)) k += FREE_RETRIGGER; st.heat = 0; } }
  st.rtp = st.win / st.bet + .107; return st;
}
