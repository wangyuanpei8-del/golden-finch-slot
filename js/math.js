// 规则与概率。画面只负责演出，结果全部在这里决定。
export const SYM = {
  bird:   { name: '金雀',  pay: 100, note: '百搭，可代替除金蛋外的任何符号' },
  seven:  { name: '红七',  pay: 60 },
  gem:    { name: '钻石',  pay: 20 },
  bell:   { name: '金铃',  pay: 12 },
  bar:    { name: 'BAR',   pay: 9 },
  melon:  { name: '西瓜',  pay: 7 },
  grape:  { name: '葡萄',  pay: 5 },
  lemon:  { name: '柠檬',  pay: 5 },
  cherry: { name: '樱桃',  pay: 5 },
  egg:    { name: '金蛋',  pay: 0, note: '三个滚轮各出一颗，进入免费旋转' },
};
const S = { b: 'bird', 7: 'seven', d: 'gem', l: 'bell', r: 'bar', w: 'melon', g: 'grape', y: 'lemon', c: 'cherry', e: 'egg' };
export const STRIPS = [
  'y7wrgyrgywrbycgwdyewgylegrygwygr',
  'lc7yceydeycdwylcdycwrdcylcbyglcy',
  'rlgcrwcgycrwcdgrecg7cgwecgwlbglc',
].map(s => [...s].map(k => S[k]));
// 每条线记录三个滚轮各自取哪一行：0 上，1 中，2 下。从左到右，相邻两格最多差一行，也就是“挨着就算”，共 17 条
export const LINES = [[1, 1, 1]];
for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) if (Math.abs(a - b) < 2 && Math.abs(b - c) < 2 && !(a === 1 && b === 1 && c === 1)) LINES.push([a, b, c]);
export const HEAT = [1, 1, 2, 3, 5];
export const BETS = [5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000];
export const maxBet = skin => 6 + skin; // 每升一级外观，多开放一档押注
export const FREE_RETRIGGER = 4;
// 三颗金蛋：进金库砸一颗。n 是免费次数，cash 是额外现金（总押注的倍数），w 是权重
export const GIFTS = [{ n: 5, cash: 0, w: 35 }, { n: 8, cash: 0, w: 40 }, { n: 12, cash: 0, w: 19 }, { n: 8, cash: 20, w: 6 }];
// 金雀捣乱：平均十几把来一次。cash 是下蛋和金币雨给的倍数
export const PRANK = { p: .06, egg: [[1, 80], [2, 13], [5, 6], [20, 1]], rain: [[1, 85], [2, 12], [3, 3]] };
const roll = (list, c) => { let t = c() * list.reduce((a, x) => a + x[1], 0); for (const x of list) if ((t -= x[1]) < 0) return x[0]; return list[0][0]; };

export const JACKPOT_BASE = 200, JACKPOT_STEP = 0.03; // 以“总押注的倍数”计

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
    if (!solid.length) { jackpot = true; // 只有天然停出的才算头奖，见 resolve
      lines.push({ id, sym: 'bird', pay: SYM.bird.pay, cells: ln }); return; }
    if (solid.every(s => s === solid[0])) lines.push({ id, sym: solid[0], pay: SYM[solid[0]].pay, cells: ln, wild: 3 - solid.length });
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
    if ((a === b || a === 'bird' || b === 'bird') && SYM[s].pay >= 20) return s;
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
  { name: '经典红球', cost: 0, note: '阻尼均匀，咔哒分明，到底一声清脆的铃', perk: '老主顾', does: '每空 7 把，退回最后那把的押注' },
  { name: '雷霆战锤', cost: 0, note: '沉，越拉越重，一锤到底，雷声滚滚', perk: '落雷', does: '每拉 15 把必来一道天雷，把一格劈成百搭' },
  { name: '王者之剑', cost: 3000, note: '轻快顺滑，剑出鞘的长音，青光四溅', perk: '斩击', does: '第三轮只差一格就成三连，攒到第 6 次必定一剑斩到位' },
  { name: '霓虹骷髅', cost: 10000, note: '一路抖着轰油门，松手弹得最凶', perk: '狂飙', does: '每中 6 次奖，热度多冲一级' },
  { name: '赤金龙首', cost: 30000, note: '厚重绵长，龙鳞一节节滑过，到底一声龙吼', perk: '龙焰', does: '每中 5 次奖，奖金翻倍' },
];
// 每款摇杆攒几次发动一次。攒的进度存在档里，满了必定发动
export const CHARGE = [0, 7, 15, 6, 6, 5];
/* 一把结束后摇杆的进度。c 是现在攒了几次，返回 { c, fire }。useful 为假时先攒着，留到用得上的那把 */
export function charge(lever, c, { free, pay, eggs, near, heat, armed }) {
  const on = lever === 1 ? !free && !pay && !eggs : lever === 2 ? !free : lever === 3 ? near : pay > 0, useful = lever === 2 ? !armed : lever === 4 ? heat < 3 : true;
  if (!on) return { c, fire: false }; const full = c + 1 >= CHARGE[lever]; return full && useful ? { c: 0, fire: true } : { c: Math.min(CHARGE[lever] - 1, c + 1), fire: false };
}
export const skinBonus = skin => (skin - 1) * .05;
export const SKILLS = {
  feather: { name: '幸运羽毛', cost: [1500, 5000, 15000, 45000, 130000], val: [.02, .03, .045, .06, .08], note: v => `停轮后有 ${pc(v)} 机会，金雀丢下羽毛，把随机一格变成百搭` },
  respin:  { name: '好运再转', cost: [2500, 8000, 24000, 70000, 200000], val: [.08, .13, .18, .23, .28], note: v => `前两轮对上、第三轮落空时，有 ${pc(v)} 机会让第三轮免费再转一次` },
  power:   { name: '金雀发威', cost: [4000, 12000, 36000, 100000, 280000], val: [48, 42, 36, 31, 26], note: v => `每转 ${v} 把充满一次，发动后中间整轮变成百搭` },
  pity:    { name: '保底', cost: [5000, 15000, 45000, 130000, 350000], val: [10, 9, 8, 7, 6], note: v => `连续 ${v} 把没中，下一把必中` },
  warm:    { name: '保温', cost: [3000, 9000, 27000, 80000, 220000], val: [.25, .4, .55, .7, .85], note: v => `没中奖时有 ${pc(v)} 机会只降一级热度，不会直接归零` },
  nest:    { name: '金蛋窝', cost: [3500, 10000, 30000, 90000, 250000], val: [2, 4, 6, 8, 10], note: v => `每次进入免费旋转，多送 ${v} 次` },
};
const pc = v => +(v * 100).toFixed(1) + '%';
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
  let slash = 0, zap = null, near = false; // 摇杆的本事
  if (o.lever === 3 && !o.armed && !ev.pay && !ev.free && paired(win)) for (const d of [1, -1]) { const st = [stops[0], stops[1], stops[2] + d], w = show(st), e2 = evaluate(w); if (e2.pay && !e2.jackpot) { near = true; if (o.full) { slash = d; stops = st; win = w; ev = e2; } break; } }
  if (o.zap && !o.armed) { const all = []; win.forEach((c, r) => c.forEach((s, row) => { if (s === 'egg' || s === 'bird') return; all.push([r, row]); })); zap = all[pick(all.length)]; win = win.map(c => [...c]); win[zap[0]][zap[1]] = 'bird'; ev = evaluate(win); }
  if (!zap && !ev.pay && !ev.free && paired(win) && chance() < (o.sure?.respin ? 1 : skill(lv, 'respin'))) { respin = true; stops = [stops[0], stops[1], pick(STRIPS[2].length)]; win = show(stops); ev = evaluate(win); }
  const natural = evaluate(windowOf(stops)).jackpot;
  if (!o.armed && !zap && !slash && !ev.jackpot && chance() < (o.sure?.feather ? 1 : skill(lv, 'feather'))) {
    const cells = []; win.forEach((c, r) => c.forEach((s, row) => { if (s !== 'egg' && s !== 'bird') cells.push([r, row]); }));
    if (cells.length) { feather = cells[pick(cells.length)]; win = win.map(c => [...c]); win[feather[0]][feather[1]] = 'bird'; ev = evaluate(win); }
  }
  ev.jackpot = natural && ev.jackpot;
  let prank = null, tip = 0; // 金雀捣乱：没有别的本事发动时才来
  if (o.prank && !o.armed && !zap && !slash && !respin && !feather && !ev.free && !ev.jackpot && (o.sure?.prank || chance() < PRANK.p)) {
    const want = o.sure?.prank, k = chance(), pecks = [];
    if (!ev.pay && want !== 'swap') for (let r = 0; r < 3; r++) for (const d of [1, -1]) { const st = [...stops]; st[r] += d; const w = show(st), e = evaluate(w); if (e.pay && !e.jackpot && !e.free) pecks.push({ r, d, st, w, e }); }
    if (!ev.pay && pecks.length && (want === 'peck' || (!want && k < .5))) { const c = pecks[pick(pecks.length)]; prank = { k: 'peck', r: c.r, d: c.d }; stops = c.st; win = c.w; ev = c.e; }
    else if (!ev.pay && (want === 'swap' || (!want && k < .62))) { // 把一整排叼成同一种
      const rows = [0, 1, 2].filter(y => win.every(c => c[y] !== 'egg' && c[y] !== 'bird')); if (rows.length) { const y = rows[pick(rows.length)], s = win.map(c => c[y]).reduce((a, b) => SYM[b].pay < SYM[a].pay ? b : a), w = win.map(c => [...c]); w.forEach(c => c[y] = s); const e = evaluate(w); if (!e.free) { prank = { k: 'swap', row: y, sym: s }; win = w; ev = e; } }
    }
    if (!prank) { const kind = want === 'rain' || (want !== 'egg' && chance() < .5) ? 'rain' : 'egg'; tip = roll(PRANK[kind], chance); prank = { k: kind, tip }; }
  }
  return { first, firstWin, stops, win, ev, prank, tip, pity, respin, feather, slash, near, zap, armed: !!o.armed };
}
export function nextHeat(heat, pay, free, lv, chance = () => rand(1e6) / 1e6, jump = 0) { return pay ? Math.min(4, heat + 1 + jump) : free ? heat : heat > 1 && chance() < skill(lv, 'warm') ? heat - 1 : 0; }
// 赢多少算大赢：0 普通，1 大赢，2 狂赢，3 暴赢，4 头奖
export const tierOf = (prize, B, jp) => { const k = prize / B; return jp ? 4 : k >= 80 ? 3 : k >= 25 ? 2 : k >= 8 ? 1 : 0; };
/* ---------- 图鉴 ---------- */
export const SCENES = [
  { name: '丝绒剧院', cost: 0, note: '红丝绒幕布、棋盘地面，慢悠悠的爵士' },
  { name: '雪夜小镇', cost: 8000, note: '雪松、木屋和极光，雪一直在下，八音盒的曲子' },
  { name: '深海遗迹', cost: 30000, note: '光从海面照下来，鱼群绕着石柱游，气泡往上冒' },
  { name: '霓虹雨街', cost: 80000, note: '下着雨的夜街，招牌一闪一闪，合成器低音' },
];
export const DEX = [
  { id: 'prank', name: '金雀捣乱', gift: { scene: 2 }, list: [['peck', '啄一口', '啄动一个滚轮，凑成三连'], ['swap', '叼一排', '把一整排变成同一种'], ['egg', '下金蛋', '蛋里有筹码'], ['rain', '金币雨', '从天上撒筹码']] },
  { id: 'sym', name: '九种三连', gift: { scene: 3 }, list: ['cherry', 'lemon', 'grape', 'melon', 'bar', 'bell', 'gem', 'seven', 'bird'].map(k => [k, SYM[k].name + '三连', `赔率 ×${SYM[k].pay}`]) },
  { id: 'lever', name: '摇杆大招', gift: { scene: 4 }, list: [['l1', '老主顾', '经典红球'], ['l2', '落雷', '雷霆战锤'], ['l3', '斩击', '王者之剑'], ['l4', '狂飙', '霓虹骷髅'], ['l5', '龙焰', '赤金龙首']] },
  { id: 'big', name: '大场面', gift: { chips: 1000000 }, list: [['heat', '热度全满', '连赢到 ×5'], ['free', '砸金蛋', '集齐三颗金蛋'], ['w1', '大赢', '赢到押注的 8 倍'], ['w2', '狂赢', '赢到押注的 25 倍'], ['w3', '暴赢', '赢到押注的 80 倍'], ['w4', '头奖', '三只金雀挨着']] },
];
function found(dex, { ev, out, l, q, heat, gift, tier }) {
  const got = ev.lines.map(x => x.sym); if (out.prank) got.push(out.prank.k); if (q.fire) got.push('l' + l); if (heat === 4 && ev.pay) got.push('heat'); if (gift) got.push('free'); if (tier) got.push('w' + tier);
  return [...new Set(got)].filter(k => !dex[k] && (dex[k] = 1));
}
export const dexDone = (dex, page) => page.list.every(([k]) => dex[k]);

/* 一把的全部结算：花掉押注以外的一切都在这里算完并写回 st，画面只负责演。
   st: { lv, skin, lever, ch, heat, losses, energy, armed, free, freeWon, jack }，B 是总押注 */
export function settle(st, B, o = {}) {
  const free = st.free > 0, l = st.lever, need = skill(st.lv, 'power'), armed = !free && st.armed && !!need && st.energy >= need, c0 = st.ch[l] || 0, full = c0 + 1 >= CHARGE[l] || !!o.full;
  if (free) st.free--; else { st.jack += JACKPOT_STEP; st.energy = armed ? 0 : Math.min(need || 0, st.energy + 1); st.armed = false; }
  const out = resolve({ chance: o.chance, pick: o.pick, stops: o.stops, sure: o.sure, prank: !free && (!o.stops || !!o.sure?.prank), lv: st.lv, losses: free ? 0 : st.losses, armed, lever: l, full, zap: l === 2 && !free && full }), { ev } = out, heat0 = st.heat;
  const q = charge(l, o.full ? CHARGE[l] - 1 : c0, { free, pay: ev.pay, eggs: ev.free, near: out.near, heat: heat0, armed }); st.ch[l] = q.c;
  const rev = q.fire && l === 4, fire = q.fire && l === 5; if (!free) st.losses = ev.pay ? 0 : st.losses + 1;
  const heat = nextHeat(heat0, ev.pay, free, st.lv, o.chance, rev ? 1 : 0), refund = q.fire && l === 1 ? B : 0;
  let prize = Math.round(ev.pay * B / 5 * HEAT[heat] * (1 + skinBonus(st.skin)) * (fire ? 2 : 1)), jp = 0; if (ev.jackpot) { jp = Math.floor(st.jack * B); prize += jp; st.jack = JACKPOT_BASE; }
  const chance = o.chance || (() => rand(1e6) / 1e6), gift = ev.free && !free ? GIFTS[o.sure?.gift ?? roll(GIFTS.map((g, i) => [i, g.w]), chance)] : null, bonus = Math.round(B * (out.tip + (gift?.cash || 0)));
  const more = ev.free ? free ? FREE_RETRIGGER : gift.n + skill(st.lv, 'nest') : 0; if (more && !free) st.freeWon = 0; if (free) st.freeWon += prize; st.free += more;
  const last = free && st.free <= 0, won = st.freeWon; st.heat = last ? 0 : heat; if (last) st.freeWon = 0; // 免费旋转转完，热度当场归零
  const fresh = st.dex ? found(st.dex, { ev, out, l, q, heat, gift, tier: tierOf(prize, B, jp) }) : [];
  return { ...out, free, armed, heat0, heat, rev, fire, refund, prize, jp, more, last, won, gift, bonus, fresh };
}
// 估算长期返还率。头奖按解析值另加，免得少量样本抖动
export function estimate(lv, skin, n, lever = 0) {
  const st = { lv, skin, lever, ch: [0, 0, 0, 0, 0, 0], heat: 0, losses: 0, energy: 0, armed: false, free: 0, freeWon: 0, jack: 0 }, o = { chance: Math.random, pick: k => Math.random() * k | 0 }, B = 1000, need = skill(lv, 'power'); let win = 0, bets = 0, hits = 0;
  while (n-- > 0) { bets++; do { st.armed = !!need && st.energy >= need; const r = settle(st, B, o); st.jack = 0; win += r.prize - r.jp + r.refund + r.bonus; if (r.ev.pay && !r.free) hits++; } while (st.free > 0); }
  return { rtp: win / bets / B + JACKPOT_BASE * 17 / 32768 + JACKPOT_STEP, hits: hits / bets };
}
