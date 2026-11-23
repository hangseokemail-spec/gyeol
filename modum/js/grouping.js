// 모둠결 — 결 카드로 조 짜기
// 사주는 점수에 넣지 않는다(결 원칙 5). 쓰는 것: 여섯 축(dims), 조별 활동 장면 문항으로 본 역할 점수(card.team, 2.0),
// 두 사람 사이의 부딪힘(pairSummary.friction), 선생님 조건.
//
// 벌점(작을수록 좋은 안)
//  1. 조 사이 균형  — 조마다 여섯 축 평균이 서로 비슷하게
//  2. 조 안 다양성  — 조마다 말문 여는 사람·계획 챙기는 사람이 한 명 이상, 역할 3가지 이상
//  3. 조용한 친구 배려 — 혼자 충전형 친구가 있는 조에 다정한 친구 한 명 이상
//  4. 부딪힘 줄이기 — friction이 큰 짝은 되도록 떼기
//  5. 선생님 조건 — 고정·금지 짝·같이 짝은 반드시(큰 벌점)
//  6. 검사 안 한 친구는 여러 조에 고르게
//  7. (2.0, 되도록) 지난 조 편성과 같은 조였던 짝 줄이기, 여러 반이 섞인 모임에서 반 섞기, 조마다 한 명씩 나눌 학생,
//     조금만 바꾸기(지금 배치에서 옮긴 학생마다 벌점)
// 계산: 에너지 순 지그재그로 시작(조금만 바꾸기면 지금 배치에서) → 두 명 맞바꾸기를 여러 번 시도(담금질, 바뀐 두 조만 다시 셈)
//       → 씨앗 값을 바꿔 안 여러 개 → 등급 먼저, 그다음 벌점 순.

import { pairSummary } from './reportPair.js';

export const DIM_IDS = ['energy', 'emotion', 'warmth', 'order', 'openness', 'distance'];

export const ROLE_DEF = [
  { id: 'starter', label: '말문 여는', dim: 'energy', test: (d) => d.energy >= 60, word: '말문을 열어 줄' },
  { id: 'planner', label: '계획 챙기는', dim: 'order', test: (d) => d.order >= 60, word: '순서와 기한을 챙길' },
  { id: 'idea', label: '아이디어 내는', dim: 'openness', test: (d) => d.openness >= 60, word: '새 아이디어를 꺼낼' },
  { id: 'warm', label: '다정하게 잇는', dim: 'warmth', test: (d) => d.warmth >= 60, word: '친구들을 챙길' },
  { id: 'calm', label: '차분한 중심', dim: 'emotion', test: (d) => d.emotion <= 40, word: '흔들릴 때 중심을 잡아 줄' },
];

// 힘이 센 결과, 그 곁에서 받쳐 줄 결(선생님 화면에서만 쓰는 말. 낙인처럼 들리지 않게 장점 쪽 말로)
export const STRONG = [
  { id: 'lead', label: '앞장서는 힘이 센', test: (d) => d.energy >= 70 && d.warmth <= 38, how: (d) => (d.energy - 70) + (38 - d.warmth), cover: (d) => d.warmth >= 58 && d.emotion <= 55, coverWord: '부드럽게 받쳐 줄' },
  { id: 'storm', label: '감정이 풍부하고 크게 움직이는', test: (d) => d.emotion >= 76, how: (d) => d.emotion - 76, cover: (d) => d.emotion <= 42 && d.warmth >= 45, coverWord: '차분하게 중심을 잡아 줄' },
  { id: 'sharp', label: '할 말을 바로 하는', test: (d) => d.warmth <= 24, how: (d) => 24 - d.warmth, cover: (d) => d.warmth >= 62, coverWord: '말을 부드럽게 이어 줄' },
  { id: 'free', label: '아주 자유로운 리듬의', test: (d) => d.order <= 26, how: (d) => 26 - d.order, cover: (d) => d.order >= 66, coverWord: '순서를 챙겨 줄' },
  { id: 'firm', label: '자기 기준이 뚜렷한', test: (d) => d.order >= 86 && d.openness <= 38, how: (d) => (d.order - 86) + (38 - d.openness), cover: (d) => d.openness >= 58 && d.warmth >= 50, coverWord: '새 방법을 함께 열어 줄' },
];
/** 힘이 센 결(뚜렷한 순서대로) */
export function strongOf(card) {
  if (!card || !card.dims) return [];
  const d = card.dims;
  return STRONG.filter((x) => x.test(d)).sort((a, b) => b.how(d) - a.how(d)).map((x) => x.id);
}

// 활동 종류: 조 안의 구성 조건이 실제로 달라진다(역할 이름도 함께 바뀜)
export const ACTIVITY = {
  general: { label: '일반', desc: '조마다 말문 여는 친구와 계획 챙기는 친구를 넣고, 역할이 고루 섞이게 해요.' },
  lab: { label: '실험', desc: '조마다 순서·기록을 챙길 친구와 꼼꼼히 확인할 친구를 꼭 넣고, 아주 자유로운 리듬의 친구가 한 조에 몰리지 않게 해요.' },
  debate: { label: '토의', desc: '말이 많은 친구가 한 조에 몰리지 않게 해서 조용한 목소리도 들리게 하고, 생각이 다른 친구들을 섞어요.' },
  project: { label: '프로젝트', desc: '조마다 아이디어, 일정 관리, 발표를 맡을 친구가 고루 들어가게 해요.' },
};

// 활동 종류를 고르면 역할 이름도 바뀐다
export const ACTIVITY_ROLES = {
  general: { starter: '말문 여는', planner: '계획 챙기는', idea: '아이디어 내는', warm: '다정하게 잇는', calm: '차분한 중심' },
  lab: { starter: '실험 진행', planner: '기록·시간 지킴', idea: '가설 세우기', warm: '조원 챙기기', calm: '측정·확인' },
  debate: { starter: '발언 열기', planner: '논점 정리', idea: '새 근거 찾기', warm: '의견 이어 주기', calm: '반론 다듬기' },
  project: { starter: '발표·소통', planner: '일정 관리', idea: '기획·아이디어', warm: '조원 챙기기', calm: '마무리 점검' },
};

function mulberry32(a) {
  return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const STRONG_BY_ID = Object.fromEntries(STRONG.map((x) => [x.id, x]));

// 역할 점수: 성격 축(dims)에 조별 활동 장면 문항(card.team, 2.0)을 더해 본다. 장면 문항이 없으면 축만.
const ROLE_DIM = { starter: (d) => d.energy, planner: (d) => d.order, idea: (d) => d.openness, warm: (d) => d.warmth, calm: (d) => 100 - d.emotion };
export function roleScores(card) {
  if (!card || !card.dims) return null;
  const t = card.team || null;
  const out = {};
  for (const [r, f] of Object.entries(ROLE_DIM)) {
    const a = f(card.dims); const b = t && Number.isFinite(t[r]) ? t[r] : null;
    out[r] = b == null ? a : Math.round(0.4 * a + 0.6 * b);
  }
  return out;
}
export function rolesOf(card) {
  const rs = roleScores(card);
  if (!rs) return [];
  const hit = ROLE_DEF.map((r) => r.id).filter((id) => rs[id] >= 60);
  if (hit.length) return hit;
  // 뚜렷한 역할이 없으면 가장 기운 역할 하나
  const best = Object.entries(rs).sort((a, b) => b[1] - a[1])[0];
  return best ? [best[0]] : [];
}

/**
 * 준비: 사람 목록 → 계산용 자료
 * people: [{ pid, name, label?, home?('2-3'), card|null }]
 * prefs(되도록): { avoid:[{groups:[[pid]], weight, title?}], home:'off'|'mix'|'same', spread:[[pid]], keep:{groups:[[pid]]} }
 */
export function prepare(people, activity = 'general', prefs = {}) {
  prefs = prefs || {};
  const P = people.map((p, i) => ({ ...p, i, has: !!(p.card && p.card.dims), dims: p.card && p.card.dims ? p.card.dims : null, rs: roleScores(p.card), roles: rolesOf(p.card), strong: strongOf(p.card) }));
  const n = P.length;
  const fric = Array.from({ length: n }, () => new Float32Array(n));
  const comp = Array.from({ length: n }, () => new Float32Array(n));
  for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
    if (!P[a].has || !P[b].has) continue;
    let f = 0, c = 0;
    try { const s = pairSummary(P[a].card, P[b].card); f = s.friction || 0; c = s.complement || 0; } catch { f = 0; c = 0; }
    fric[a][b] = fric[b][a] = f;
    comp[a][b] = comp[b][a] = c;
  }
  const idx = new Map(P.map((p) => [p.pid, p.i]));
  // 지난 조 편성에서 같은 조였던 짝(가중치: 최근일수록 크게)
  const rep = Array.from({ length: n }, () => new Float32Array(n));
  const repTitle = new Map();
  for (const h of prefs.avoid || []) for (const g of h.groups || []) {
    const ids = g.map((pid) => idx.get(pid)).filter((i) => i != null);
    for (let x = 0; x < ids.length; x++) for (let y = x + 1; y < ids.length; y++) {
      const a = ids[x], b = ids[y];
      rep[a][b] += h.weight || 1; rep[b][a] += h.weight || 1;
      const k = a < b ? `${a}_${b}` : `${b}_${a}`;
      if (!repTitle.has(k)) repTitle.set(k, h.title || '');
    }
  }
  const homeOf = P.map((p) => p.home || '');
  const homeMode = new Set(homeOf.filter(Boolean)).size >= 2 ? (prefs.home || 'off') : 'off';
  const spread = (prefs.spread || []).map((set) => new Set(set.map((pid) => idx.get(pid)).filter((i) => i != null))).filter((x) => x.size >= 2);
  let keepOf = null;
  if (prefs.keep && prefs.keep.groups) { keepOf = new Map(); prefs.keep.groups.forEach((g, gi) => g.forEach((pid) => { if (idx.has(pid)) keepOf.set(idx.get(pid), gi); })); }
  return { P, fric, comp, rep, repTitle, homeOf, homeMode, spread, keepOf, G: 0, activity: ACTIVITY[activity] ? activity : 'general' };
}

function groupCost(members, ctx) {
  const { P, fric, comp } = ctx;
  const act = ctx.activity || 'general';
  let cost = 0;
  const w = members.filter((i) => P[i].has);
  const D = (i) => P[i].dims;
  const count = (f) => w.filter((i) => f(D(i))).length;
  const roleCount = (r, min) => w.filter((i) => P[i].rs[r] >= min).length;
  const roles = new Set();
  for (const i of w) for (const r of P[i].roles) roles.add(r);
  if (w.length >= 2) {
    const starters = roleCount('starter', 58), planners = roleCount('planner', 58), ideas = roleCount('idea', 58);
    if (act === 'lab') {
      if (!planners) cost += 4;
      if (!w.some((i) => P[i].rs.calm >= 55 || P[i].rs.planner >= 70)) cost += 2;
      const free = count((d) => d.order <= 35); if (free >= 2) cost += (free - 1) * 4;
      if (!starters) cost += 1.5;
    } else if (act === 'debate') {
      if (!ideas) cost += 3;
      if (!starters) cost += 2;
      const loud = count((d) => d.energy >= 62); if (loud > 2) cost += (loud - 2) * 3;
      if (!roleCount('warm', 58)) cost += 1.5;
      const op = w.map((i) => D(i).openness), wa = w.map((i) => D(i).warmth);
      if (Math.max(...op) - Math.min(...op) < 15 && Math.max(...wa) - Math.min(...wa) < 15) cost += 2;
    } else if (act === 'project') {
      if (!ideas) cost += 3;
      if (!planners) cost += 3;
      if (!starters) cost += 2;
      if (roles.size < 4) cost += (4 - roles.size);
    } else {
      if (!starters) cost += 3;
      if (!planners) cost += 3;
      if (roles.size < 3) cost += (3 - roles.size) * 1.5;
    }
    const quiet = w.some((i) => D(i).energy <= 40);
    if (quiet && !roleCount('warm', 58)) cost += 2;
    // 힘이 센 결: 받쳐 줄 친구가 없으면 벌점, 같은 결이 둘 이상 모이면 부딪힘이 커져서 벌점
    const strongCount = {};
    let strongPeople = 0;
    for (const i of w) {
      if (!P[i].strong.length) continue;
      strongPeople++;
      for (const sid of P[i].strong) {
        strongCount[sid] = (strongCount[sid] || 0) + 1;
        const S = STRONG_BY_ID[sid];
        if (!w.some((j) => j !== i && S.cover(D(j)))) cost += 4;
      }
    }
    for (const n of Object.values(strongCount)) if (n >= 2) cost += (n - 1) * 5;
    if (strongPeople >= 3) cost += (strongPeople - 2) * 3;
  }
  // 둘 사이: 부딪힘이 큰 짝은 벌점, 서로 채워 주는 짝(상생)은 조금 덜어 준다
  let bonus = 0;
  for (let x = 0; x < members.length; x++) for (let y = x + 1; y < members.length; y++) {
    const a = members[x], b = members[y];
    const f = fric[a][b];
    if (f > 0.45) cost += (f - 0.45) * 10;
    const c = comp[a][b];
    if (c >= 0.3 && f < 0.5) bonus += (c - 0.25) * 3;
  }
  cost -= Math.min(1.5, bonus);
  const noCard = members.length - w.length;
  if (noCard > 1) cost += (noCard - 1) * 2;
  // 지난 조와 겹치는 짝
  if (ctx.rep) for (let x = 0; x < members.length; x++) for (let y = x + 1; y < members.length; y++) cost += ctx.rep[members[x]][members[y]];
  // 반 섞기 / 같은 반끼리(여러 반이 섞인 모임에서만)
  if (ctx.homeMode === 'mix' || ctx.homeMode === 'same') {
    const cnt = new Map();
    for (const i of members) { const h = ctx.homeOf[i]; if (h) cnt.set(h, (cnt.get(h) || 0) + 1); }
    if (ctx.homeMode === 'mix') { for (const k of cnt.values()) if (k >= 2) cost += 0.8 * (k * (k - 1) / 2); }
    else cost += 2 * Math.max(0, cnt.size - 1);
  }
  // 조마다 한 명씩 나눌 학생
  for (const S of ctx.spread || []) {
    let k = 0; for (const i of members) if (S.has(i)) k++;
    if (k >= 2) cost += 3 * (k - 1);
    if (!k && S.size >= (ctx.G || 0)) cost += 3;
  }
  return cost;
}

function meansOf(members, P) {
  const out = {};
  const w = members.filter((i) => P[i].has);
  for (const k of DIM_IDS) out[k] = w.length ? w.reduce((s, i) => s + P[i].dims[k], 0) / w.length : null;
  return out;
}

function balanceCost(groups, P) {
  let cost = 0;
  for (const k of DIM_IDS) {
    const ms = groups.map((g) => meansOf(g, P)[k]).filter((v) => v != null);
    if (ms.length < 2) continue;
    const mean = ms.reduce((s, v) => s + v, 0) / ms.length;
    const varc = ms.reduce((s, v) => s + (v - mean) ** 2, 0) / ms.length;
    cost += varc / 40;   // 조 평균이 표준편차 6점쯤 벌어지면 약 1점
  }
  return cost;
}

function ruleCost(groups, ctx, rules) {
  let cost = 0;
  const where = new Map();
  groups.forEach((g, gi) => g.forEach((i) => where.set(ctx.P[i].pid, gi)));
  for (const [a, b] of rules.apart || []) if (where.has(a) && where.get(a) === where.get(b)) cost += 100;
  for (const [a, b] of rules.together || []) if (where.has(a) && where.has(b) && where.get(a) !== where.get(b)) cost += 100;
  for (const [pid, gi] of Object.entries(rules.locked || {})) if (where.has(pid) && where.get(pid) !== gi) cost += 100;
  return cost;
}

function keepCost(groups, ctx) {
  if (!ctx.keepOf) return 0;
  let c = 0;
  groups.forEach((g, gi) => { for (const i of g) if (ctx.keepOf.has(i) && ctx.keepOf.get(i) !== gi) c += 1; });
  return c;
}

export function totalCost(groups, ctx, rules = {}) {
  ctx.G = groups.length;
  return groups.reduce((s, g) => s + groupCost(g, ctx), 0) + balanceCost(groups, ctx.P) + ruleCost(groups, ctx, rules) + keepCost(groups, ctx);
}

/**
 * 한 가지 안 만들기
 * sizes: [4,4,3,3,3], rules: { locked:{pid:groupIndex}, apart:[[pid,pid]], together:[[pid,pid]] }
 */
export function makePlan(ctx, sizes, rules = {}, seed = 1, iters = 0) {
  const { P } = ctx;
  const rnd = mulberry32(seed * 2654435761 >>> 0);
  const n = P.length;
  const G = sizes.length;
  ctx.G = G;
  if (!iters) iters = Math.max(6000, 200 * n);
  const cap = sizes.slice();
  // 인원과 조 칸 수가 다르면 마지막 조에서 맞춘다
  const total = cap.reduce((s, x) => s + x, 0);
  if (total < n) cap[G - 1] += n - total;
  const groups = Array.from({ length: G }, () => []);
  const locked = rules.locked || {};
  const free = [];
  for (const p of P) {
    const gi = locked[p.pid];
    if (Number.isInteger(gi) && gi >= 0 && gi < G && groups[gi].length < cap[gi]) groups[gi].push(p.i);
    else free.push(p.i);
  }
  let rest = free;
  // 조금만 바꾸기: 지금 배치에서 시작(자리가 남는 만큼)
  if (ctx.keepOf) {
    rest = [];
    for (const i of free) {
      const gi = ctx.keepOf.get(i);
      if (gi != null && gi < G && groups[gi].length < cap[gi]) groups[gi].push(i); else rest.push(i);
    }
  }
  // 에너지 순으로 줄 세운 뒤 지그재그(검사 안 한 친구는 뒤에 섞어서)
  const order = rest.slice().sort((a, b) => {
    const ea = P[a].has ? P[a].dims.energy : -1 - rnd();
    const eb = P[b].has ? P[b].dims.energy : -1 - rnd();
    return eb - ea + (rnd() - 0.5) * 6;
  });
  let gi = 0, dir = 1;
  for (const i of order) {
    let guard = 0;
    while (groups[gi].length >= cap[gi] && guard++ < G * 2) { gi += dir; if (gi >= G || gi < 0) { dir = -dir; gi += dir; } }
    groups[gi].push(i);
    gi += dir;
    if (gi >= G || gi < 0) { dir = -dir; gi += dir; }
  }
  const isLocked = (i) => Number.isInteger(locked[P[i].pid]);
  // 바뀐 두 조만 다시 계산
  const gc = groups.map((g) => groupCost(g, ctx));
  const sumOf = (g) => { const s = Object.fromEntries(DIM_IDS.map((k) => [k, 0])); let c = 0; for (const i of g) if (P[i].has) { c++; for (const k of DIM_IDS) s[k] += P[i].dims[k]; } return { s, c }; };
  const sums = groups.map(sumOf);
  const bal = () => {
    let c = 0;
    for (const k of DIM_IDS) {
      const ms = []; for (const x of sums) if (x.c) ms.push(x.s[k] / x.c);
      if (ms.length < 2) continue;
      const m = ms.reduce((a, v) => a + v, 0) / ms.length;
      c += ms.reduce((a, v) => a + (v - m) ** 2, 0) / ms.length / 40;
    }
    return c;
  };
  const where = new Map(); groups.forEach((g, k) => g.forEach((i) => where.set(P[i].pid, k)));
  const rc = () => {
    let c = 0;
    for (const [a, b] of rules.apart || []) if (where.has(a) && where.get(a) === where.get(b)) c += 100;
    for (const [a, b] of rules.together || []) if (where.has(a) && where.has(b) && where.get(a) !== where.get(b)) c += 100;
    for (const [pid, k] of Object.entries(locked)) if (where.has(pid) && where.get(pid) !== k) c += 100;
    return c;
  };
  let kc = keepCost(groups, ctx);
  const moved = (i, k) => (ctx.keepOf && ctx.keepOf.has(i) && ctx.keepOf.get(i) !== k ? 1 : 0);
  let cur = gc.reduce((a, b) => a + b, 0) + bal() + rc() + kc;
  let best = groups.map((g) => g.slice()), bestCost = cur;
  let T = 2.0;
  const decay = Math.pow(0.02 / 2.0, 1 / iters);
  for (let t = 0; t < iters; t++) {
    const g1 = Math.floor(rnd() * G), g2 = Math.floor(rnd() * G);
    if (g1 === g2 || !groups[g1].length || !groups[g2].length) { T = Math.max(0.02, T * decay); continue; }
    const x = Math.floor(rnd() * groups[g1].length), y = Math.floor(rnd() * groups[g2].length);
    const a = groups[g1][x], b = groups[g2][y];
    if (isLocked(a) || isLocked(b)) { T = Math.max(0.02, T * decay); continue; }
    const dk = moved(a, g2) + moved(b, g1) - moved(a, g1) - moved(b, g2);
    groups[g1][x] = b; groups[g2][y] = a; where.set(P[a].pid, g2); where.set(P[b].pid, g1);
    const o1 = gc[g1], o2 = gc[g2], s1 = sums[g1], s2 = sums[g2];
    gc[g1] = groupCost(groups[g1], ctx); gc[g2] = groupCost(groups[g2], ctx); sums[g1] = sumOf(groups[g1]); sums[g2] = sumOf(groups[g2]);
    const next = gc.reduce((p, q) => p + q, 0) + bal() + rc() + kc + dk;
    if (next <= cur || rnd() < Math.exp((cur - next) / T)) {
      cur = next; kc += dk;
      if (cur < bestCost - 1e-9) { bestCost = cur; best = groups.map((g) => g.slice()); }
    } else {
      groups[g1][x] = a; groups[g2][y] = b; where.set(P[a].pid, g1); where.set(P[b].pid, g2);
      gc[g1] = o1; gc[g2] = o2; sums[g1] = s1; sums[g2] = s2;
    }
    T = Math.max(0.02, T * decay);
  }
  return { groups: best.map((g) => g.map((i) => P[i].pid)), cost: bestCost };
}

const GRADE_RANK = { good: 0, ok: 1, check: 2 };
/** 안 여러 개(서로 다른 것만). 등급 먼저, 그다음 벌점 순 */
export function makePlans(people, sizes, rules = {}, { count = 3, seed = 1, activity = 'general', prefs = null, iters = 0 } = {}) {
  const ctx = prepare(people, activity, prefs || {});
  const out = [];
  const seen = new Set();
  for (let s = 0; out.length < count && s < count * 4; s++) {
    const plan = makePlan(ctx, sizes, rules, seed + s * 7919, iters);
    const key = plan.groups.map((g) => g.slice().sort().join(',')).sort().join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ ...plan, seed: seed + s * 7919 });
  }
  const idx = new Map(ctx.P.map((p) => [p.pid, p.i]));
  const graded = out.map((p) => {
    const groups = p.groups.map((g) => g.map((pid) => idx.get(pid)));
    return { ...p, grade: gradeOf(issuesOf(groups, ctx, rules), sizes.length), repeats: repeatsOf(groups, ctx) };
  });
  graded.sort((a, b) => (GRADE_RANK[a.grade.id] - GRADE_RANK[b.grade.id]) || (a.cost - b.cost));
  return graded;
}

/** 지난 조와 다시 같은 조가 된 짝 수 */
function repeatsOf(groups, ctx) {
  let c = 0;
  for (const g of groups) for (let x = 0; x < g.length; x++) for (let y = x + 1; y < g.length; y++) if (ctx.rep[g[x]][g[y]] > 0) c++;
  return c;
}

/** 조에 안 든 학생을 한 명씩 벌점이 가장 적게 느는 조에 넣기(다른 학생은 옮기지 않음) */
export function placeInto(people, groupsPid, pids, rules = {}, activity = 'general', prefs = null) {
  const ctx = prepare(people, activity, prefs || {});
  const idx = new Map(ctx.P.map((p) => [p.pid, p.i]));
  const groups = groupsPid.map((g) => g.map((pid) => idx.get(pid)).filter((i) => i != null));
  ctx.G = groups.length;
  for (const pid of pids) {
    const i = idx.get(pid);
    if (i == null || groups.some((g) => g.includes(i))) continue;
    const minSize = Math.min(...groups.map((g) => g.length));
    let best = 0, bestCost = Infinity;
    groups.forEach((g, k) => {
      g.push(i);
      // 인원이 가장 적은 조를 먼저(크기 차이는 벌점 1.5씩)
      const c = totalCost(groups, ctx, rules) + (g.length - 1 - minSize) * 1.5;
      g.pop();
      if (c < bestCost) { bestCost = c; best = k; }
    });
    groups[best].push(i);
  }
  return groups.map((g) => g.map((i) => ctx.P[i].pid));
}

// 활동마다 조에 꼭 있어야 하는 결
const NEED = {
  general: [['starter', (rs) => rs.starter >= 58], ['planner', (rs) => rs.planner >= 58]],
  lab: [['planner', (rs) => rs.planner >= 58]],
  debate: [['idea', (rs) => rs.idea >= 58]],
  project: [['idea', (rs) => rs.idea >= 58], ['planner', (rs) => rs.planner >= 58]],
};
/** 살펴볼 곳: 받쳐 줄 친구 없는 힘이 센 결, 크게 부딪힐 짝, 활동에 꼭 필요한 결이 빠진 조, 선생님 조건 어김 */
export function issuesOf(groups, ctx, rules = {}) {
  const { P, fric } = ctx;
  const need = NEED[ctx.activity] || NEED.general;
  let uncovered = 0, hot = 0, missing = 0;
  for (const g of groups) {
    const w = g.filter((i) => P[i].has);
    if (w.length < 2) continue;
    for (const i of w) if (P[i].strong.some((sid) => !w.some((k) => k !== i && STRONG_BY_ID[sid].cover(P[k].dims)))) uncovered++;
    for (let x = 0; x < w.length; x++) for (let y = x + 1; y < w.length; y++) if (fric[w[x]][w[y]] > 0.7) hot++;
    for (const [, f] of need) if (!w.some((i) => f(P[i].rs))) missing++;
  }
  const broken = ruleCost(groups, ctx, rules) > 0;
  return { uncovered, hot, missing, broken, total: uncovered + hot + missing };
}
/** 숫자 대신 말로: 좋음 / 괜찮음 / 살펴보기 */
export function gradeOf(iss, groupCount) {
  if (iss.broken) return { id: 'check', label: '살펴보기', note: '선생님이 정한 조건을 다 지키지 못했어요. 조건이나 조 인원을 확인해 주세요.' };
  if (!iss.total) return { id: 'good', label: '좋음', note: '조마다 필요한 역할이 들어갔고, 힘이 센 친구 곁엔 받쳐 줄 친구가 있어요. 크게 부딪힐 짝도 없어요.' };
  const parts = [];
  if (iss.uncovered) parts.push(`받쳐 줄 친구가 없는 경우 ${iss.uncovered}`);
  if (iss.hot) parts.push(`크게 부딪힐 수 있는 짝 ${iss.hot}`);
  if (iss.missing) parts.push(`꼭 필요한 역할이 빠진 조 ${iss.missing}`);
  const detail = `살펴볼 곳: ${parts.join(', ')}.`;
  if (iss.total <= Math.max(1, Math.round(groupCount / 3))) return { id: 'ok', label: '괜찮음', note: `${detail} 조 카드의 조심할 점을 봐 주세요.` };
  return { id: 'check', label: '살펴보기', note: `${detail} 학생을 맞바꾸거나 다시 섞어 보세요.` };
}

/** 계획 하나를 다시 평가(선생님이 맞바꾼 뒤) */
export function evaluate(people, groupsPid, rules = {}, activity = 'general', prefs = null) {
  const ctx = prepare(people, activity, prefs || {});
  const idx = new Map(ctx.P.map((p) => [p.pid, p.i]));
  const groups = groupsPid.map((g) => g.map((pid) => idx.get(pid)).filter((i) => i != null));
  const cost = totalCost(groups, ctx, rules);
  return { cost, grade: gradeOf(issuesOf(groups, ctx, rules), groups.length), repeats: repeatsOf(groups, ctx), groups: groups.map((g) => describeGroup(g, ctx, activity)) };
}

const pickName = (P, list) => list.map((i) => P[i].name).filter(Boolean);
const NIM = (n) => `${n} 님`;

/** 조 하나의 설명: 역할, 평균, 한 줄 이유, 조심할 점 */
export function describeGroup(members, ctx, activity = 'general') {
  const { P, fric } = ctx;
  const names = ACTIVITY_ROLES[activity] || ACTIVITY_ROLES.general;
  const w = members.filter((i) => P[i].has);
  const means = meansOf(members, P);
  const roleOf = {};
  for (const i of members) roleOf[P[i].pid] = P[i].roles.map((r) => names[r]);
  const byRole = (id) => w.filter((i) => P[i].roles.includes(id));
  const reasons = [];
  const uncovered = [];
  const named = new Set();
  for (const r of ['starter', 'planner', 'idea', 'warm', 'calm']) {
    const who = byRole(r).filter((i) => !named.has(i));
    if (!who.length) continue;
    named.add(who[0]);
    reasons.push(`${ROLE_DEF.find((x) => x.id === r).word} ${NIM(P[who[0]].name)}`);
  }
  const covers = [];
  for (const i of w) {
    if (!P[i].strong.length) continue;
    const found = P[i].strong.map((sid) => ({ S: STRONG_BY_ID[sid], j: w.find((k) => k !== i && STRONG_BY_ID[sid].cover(P[k].dims)) }));
    const miss = found.find((x) => x.j == null);
    const hit = found.find((x) => x.j != null);
    if (hit) covers.push(`${hit.S.label} ${NIM(P[i].name)} 곁에 ${hit.S.coverWord} ${NIM(P[hit.j].name)}을 함께 넣었어요.`);
    if (miss) uncovered.push(`${miss.S.label} ${NIM(P[i].name)}을 ${miss.S.coverWord.replace(/ 줄$/, ' 줄')} 친구가 이 조엔 뚜렷하지 않아요. 맡을 역할을 미리 정해 주면 좋아요.`);
  }
  const why = reasons.length >= 2 ? `${reasons.slice(0, 3).join(', ')}이 한 조예요.` : (reasons[0] ? `${reasons[0]}이 있어요.` : '검사 결과가 모이면 묶은 이유를 보여 드려요.');
  const cautions = [];
  if (w.length >= 2) {
    if (!w.some((i) => P[i].rs.planner >= 58)) cautions.push('계획을 챙기는 친구가 뚜렷하지 않아요. 기한 챙길 사람을 먼저 정해 두세요.');
    if (!w.some((i) => P[i].rs.starter >= 58)) cautions.push('먼저 말을 꺼내는 친구가 적어요. 첫 시간엔 돌아가며 한마디씩 하는 규칙이 도움이 돼요.');
    const quiet = w.filter((i) => P[i].dims.energy <= 40);
    if (quiet.length && !w.some((i) => P[i].rs.warm >= 58)) cautions.push('조용한 친구가 있는데 먼저 챙겨 줄 친구가 적어요. 의견을 쪽지로 모으는 방법을 권해 주세요.');
    let worst = null;
    for (let x = 0; x < w.length; x++) for (let y = x + 1; y < w.length; y++) { const f = fric[w[x]][w[y]]; if (f > 0.62 && (!worst || f > worst.f)) worst = { f, a: w[x], b: w[y] }; }
    if (worst) cautions.push(`${NIM(P[worst.a].name)}과 ${NIM(P[worst.b].name)}은 일하는 방식이 꽤 달라요. 역할을 미리 나눠 주면 부딪힘이 줄어요.`);
  }
  cautions.unshift(...uncovered);
  // 지난 조에서도 같은 조였던 짝
  if (ctx.rep) {
    const byTitle = new Map();
    for (let x = 0; x < members.length; x++) for (let y = x + 1; y < members.length; y++) {
      const a = members[x], b = members[y];
      if (!(ctx.rep[a][b] > 0)) continue;
      const t = ctx.repTitle.get(a < b ? `${a}_${b}` : `${b}_${a}`) || '';
      if (!byTitle.has(t)) byTitle.set(t, new Set());
      byTitle.get(t).add(a); byTitle.get(t).add(b);
    }
    for (const [t, set] of byTitle) cautions.push(`${t ? `지난 '${t}'` : '지난 조'}에서도 같은 조였어요: ${[...set].map((i) => NIM(P[i].name)).join(', ')}.`);
  }
  if (ctx.homeMode === 'mix') {
    const cnt = new Map(); for (const i of members) { const h = ctx.homeOf[i]; if (h) cnt.set(h, (cnt.get(h) || 0) + 1); }
    for (const [h, k] of cnt) if (k >= 3) cautions.push(`${h.replace('-', '학년 ')}반 친구가 ${k}명 모였어요. 반 구성상 피하기 어려웠어요.`);
  }
  const noCard = members.filter((i) => !P[i].has);
  if (noCard.length) cautions.push(`아직 결이 없는 학생이 ${noCard.length}명 있어요.`);
  return { pids: members.map((i) => P[i].pid), means, roleOf, why, covers: covers.filter(Boolean), cautions };
}

export function describePlan(people, groupsPid, activity = 'general', prefs = null) {
  const ctx = prepare(people, activity, prefs || {});
  const idx = new Map(ctx.P.map((p) => [p.pid, p.i]));
  return groupsPid.map((g) => describeGroup(g.map((pid) => idx.get(pid)).filter((i) => i != null), ctx, activity));
}
