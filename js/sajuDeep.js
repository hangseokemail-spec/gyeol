// 깊은 사주 재료 [S] — 결 3.6
// 원자료(sajuFull, 본인만)에서 해석의 방향을 잡는 재료를 계산한다. 문장은 만들지 않는다(reportDeep.js가 씀).
//  - 용신: 억부(신강·신약)와 조후(추위·더위)를 함께 보고, 다르면 둘 다 남긴다.
//  - 궁위: 년주(뿌리)·월주(사회·일터)·일지(가까운 관계)·시주(꿈·뒤에 오는 것) 자리마다 십성
//  - 겉과 속: 천간에 드러난 십성(겉) / 지지 속에만 있는 십성(속), 뿌리(통근) 여부
//  - 원국 안의 합·충·형·파·해·원진, 천간합·천간충
//  - 격국(월지 기준), 일간의 12운성
//  - 대운 흐름 전체와 앞으로 몇 해(세운)를 용신 기준으로
// 공개 카드에는 용신 오행(yongsinPublic)만 넣는다. 자리별 십성은 생년월일을 거꾸로 짐작할 수 있어 본인 화면에만 쓴다.
import { GAN, ZHI, ELEMENTS, tenGodOf, GOD_GROUP_OF, seoulYear } from './saju.js';

const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };   // 앞이 뒤를 낳음
const CTRL = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };  // 앞이 뒤를 누름
const MOTHER = Object.fromEntries(Object.entries(GEN).map(([a, b]) => [b, a]));   // 나를 낳는 것
const CONTROLLER = Object.fromEntries(Object.entries(CTRL).map(([a, b]) => [b, a])); // 나를 누르는 것

/** 일간 오행 기준 십성 묶음 → 오행 */
export function groupElement(dayEl, group) {
  return { 비겁: dayEl, 식상: GEN[dayEl], 재성: GEN[GEN[dayEl]], 관성: CONTROLLER[dayEl], 인성: MOTHER[dayEl] }[group];
}
/** 일간 오행 기준 오행 → 십성 묶음 */
export function elementGroup(dayEl, el) {
  return ['비겁', '식상', '재성', '관성', '인성'].find((g) => groupElement(dayEl, g) === el);
}

export const POSITIONS = [
  { key: 'year', label: '년주', place: '뿌리' },
  { key: 'month', label: '월주', place: '사회' },
  { key: 'day', label: '일지', place: '가까운 관계' },
  { key: 'time', label: '시주', place: '꿈' },
];

/* ───────── 12운성 ───────── */
const ZHI_ORDER = '子丑寅卯辰巳午未申酉戌亥';
const STAGES = ['장생', '목욕', '관대', '건록', '제왕', '쇠', '병', '사', '묘', '절', '태', '양'];
const BIRTH_AT = { 甲: '亥', 丙: '寅', 戊: '寅', 庚: '巳', 壬: '申', 乙: '午', 丁: '酉', 己: '酉', 辛: '子', 癸: '卯' };
export function stageOf(gan, zhi) {
  const g = GAN[gan];
  if (!g || ZHI_ORDER.indexOf(zhi) < 0) return null;
  const start = ZHI_ORDER.indexOf(BIRTH_AT[gan]);
  const at = ZHI_ORDER.indexOf(zhi);
  const step = g.yin ? (start - at + 12) % 12 : (at - start + 12) % 12;
  return STAGES[step];
}

/* ───────── 원국 안의 관계 ───────── */
const P = (list) => new Set(list);
const YUKHAP = { 子丑: '토', 寅亥: '목', 卯戌: '화', 辰酉: '금', 巳申: '수', 午未: '화' };
const CHUNG = P(['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥']);
const HYUNG = P(['寅巳', '巳申', '丑戌', '戌未', '子卯']); // 寅申·丑未는 충으로 먼저 잡힌다
const PA = P(['子酉', '午卯', '申巳', '寅亥', '辰丑', '戌未']);
const HAE = P(['子未', '丑午', '寅巳', '卯辰', '申亥', '酉戌']);
const WONJIN = P(['子未', '丑午', '寅酉', '卯申', '辰亥', '巳戌']);
const SELF_HYUNG = P(['辰', '午', '酉', '亥']);
const SAMHAP = [{ set: '申子辰', el: '수', king: '子' }, { set: '寅午戌', el: '화', king: '午' }, { set: '巳酉丑', el: '금', king: '酉' }, { set: '亥卯未', el: '목', king: '卯' }];
const BANGHAP = [{ set: '寅卯辰', el: '목' }, { set: '巳午未', el: '화' }, { set: '申酉戌', el: '금' }, { set: '亥子丑', el: '수' }];
const GAN_HAP = { 甲己: '토', 乙庚: '금', 丙辛: '수', 丁壬: '목', 戊癸: '화' };
const GAN_CHUNG = P(['甲庚', '乙辛', '丙壬', '丁癸']);
const has = (setOrObj, a, b) => (setOrObj instanceof Set ? setOrObj.has(a + b) || setOrObj.has(b + a) : (setOrObj[a + b] ?? setOrObj[b + a]));

/** 두 지지 사이의 관계들(겹칠 수 있음: 예 寅巳는 형이자 해) */
export function zhiLinks(a, b) {
  const out = [];
  if (!a || !b) return out;
  if (a === b) { if (SELF_HYUNG.has(a)) out.push({ type: '자형' }); return out; }
  const hap = has(YUKHAP, a, b);
  if (hap) out.push({ type: '육합', el: hap });
  if (has(CHUNG, a, b)) out.push({ type: '충' });
  if (has(HYUNG, a, b) || ((a + b === '寅申' || b + a === '寅申') ) || ((a + b === '丑未' || b + a === '丑未'))) out.push({ type: '형' });
  if (has(PA, a, b)) out.push({ type: '파' });
  if (has(HAE, a, b)) out.push({ type: '해' });
  if (has(WONJIN, a, b)) out.push({ type: '원진' });
  const sh = SAMHAP.find((x) => x.set.includes(a) && x.set.includes(b) && (a === x.king || b === x.king));
  if (sh) out.push({ type: '반합', el: sh.el });
  return out;
}
export function ganLinks(a, b) {
  const out = [];
  if (!a || !b || a === b) return out;
  const hap = has(GAN_HAP, a, b);
  if (hap) out.push({ type: '천간합', el: hap });
  if (has(GAN_CHUNG, a, b)) out.push({ type: '천간충' });
  return out;
}

function natalLinks(pillars) {
  const keys = POSITIONS.map((p) => p.key).filter((k) => pillars[k]);
  const links = [];
  for (let i = 0; i < keys.length; i++) {
    for (let j = i + 1; j < keys.length; j++) {
      const A = pillars[keys[i]], B = pillars[keys[j]];
      for (const l of zhiLinks(A.zhi, B.zhi)) links.push({ ...l, on: 'zhi', a: keys[i], b: keys[j], chars: A.zhi + B.zhi });
      for (const l of ganLinks(A.gan, B.gan)) links.push({ ...l, on: 'gan', a: keys[i], b: keys[j], chars: A.gan + B.gan });
    }
  }
  const zhis = keys.map((k) => pillars[k].zhi);
  for (const s of SAMHAP) if ([...s.set].every((z) => zhis.includes(z))) links.push({ type: '삼합', el: s.el, on: 'zhi', chars: s.set });
  for (const s of BANGHAP) if ([...s.set].every((z) => zhis.includes(z))) links.push({ type: '방합', el: s.el, on: 'zhi', chars: s.set });
  return links;
}

/* ───────── 겉과 속 ───────── */
function outerInner(pillars, dayGan) {
  const dayEl = GAN[dayGan].element;
  const zhiKeys = POSITIONS.map((p) => p.key).filter((k) => pillars[k]);
  const rootW = (el) => zhiKeys.reduce((s, k) => s + ZHI[pillars[k].zhi].hide.reduce((t, [g, w]) => t + (GAN[g].element === el ? w : 0), 0), 0);
  const outer = [];
  for (const k of ['year', 'month', 'time']) {
    const p = pillars[k];
    if (!p) continue;
    const god = tenGodOf(dayGan, p.gan);
    outer.push({ pos: k, god, group: GOD_GROUP_OF[god], rooted: rootW(GAN[p.gan].element) >= 0.3 });
  }
  const outerGroups = new Set(outer.map((x) => x.group));
  const hiddenW = {};
  for (const k of zhiKeys) for (const [g, w] of ZHI[pillars[k].zhi].hide) {
    const grp = GOD_GROUP_OF[tenGodOf(dayGan, g)];
    hiddenW[grp] = (hiddenW[grp] || 0) + w * (k === 'month' ? 1.5 : 1);
  }
  const inner = Object.entries(hiddenW).filter(([g, w]) => !outerGroups.has(g) && w >= 0.6).sort((a, b) => b[1] - a[1]).map(([g, w]) => ({ group: g, weight: Math.round(w * 10) / 10 }));
  const root = rootW(dayEl);
  return { outer, inner, dayRoot: root >= 1.2 ? 'deep' : root >= 0.3 ? 'some' : 'none', dayRootW: Math.round(root * 10) / 10 };
}

/* ───────── 격국 ───────── */
const ROK = { 甲: '寅', 乙: '卯', 丙: '巳', 丁: '午', 戊: '巳', 己: '午', 庚: '申', 辛: '酉', 壬: '亥', 癸: '子' };
const YANGIN = { 甲: '卯', 丙: '午', 戊: '午', 庚: '酉', 壬: '子' };
function gyeokOf(pillars, dayGan) {
  const mz = pillars.month.zhi;
  const stems = ['year', 'month', 'time'].map((k) => pillars[k] && pillars[k].gan).filter(Boolean);
  if (ROK[dayGan] === mz) return { name: '건록격', group: '비겁', by: 'rok' };
  if (YANGIN[dayGan] === mz) return { name: '양인격', group: '비겁', by: 'yangin' };
  const hides = ZHI[mz].hide.map(([g]) => g);
  const shown = hides.find((g) => stems.includes(g) && GOD_GROUP_OF[tenGodOf(dayGan, g)] !== '비겁');
  const pick = shown || hides[0];
  const god = tenGodOf(dayGan, pick);
  if (GOD_GROUP_OF[god] === '비겁') return { name: '월겁격', group: '비겁', by: 'main' };
  return { name: `${god === '편관' ? '편관' : god}격`, god, group: GOD_GROUP_OF[god], by: shown ? 'shown' : 'main' };
}

/* ───────── 용신 ───────── */
function eokbu(full) {
  const g = full.tenGods || {};
  const score = (full.strengthDetail && full.strengthDetail.score) ?? 44;
  const lean = full.strength === '신강' ? 'strong' : full.strength === '신약' ? 'weak' : score >= 44 ? 'strong' : 'weak';
  const light = full.strength === '중화';
  let group, why;
  if (lean === 'strong') {
    if ((g.인성 || 0) > (g.비겁 || 0)) { group = '재성'; why = 'heavyMother'; }
    else if ((g.관성 || 0) >= 10) { group = '관성'; why = 'heavySelf'; }
    else { group = '식상'; why = 'heavySelfFlow'; }
  } else {
    const drains = [['관성', g.관성 || 0], ['식상', g.식상 || 0], ['재성', g.재성 || 0]].sort((a, b) => b[1] - a[1]);
    if (drains[0][0] === '재성') { group = '비겁'; why = 'heavyWealth'; } else { group = '인성'; why = drains[0][0] === '관성' ? 'heavyPress' : 'heavyFlow'; }
  }
  return { group, element: groupElement(full.dayElement, group), lean, light, why };
}

const COLD = P(['亥', '子', '丑']), COOLISH = P(['寅']), HOT = P(['巳', '午', '未']), DRY = P(['戌']);
function johu(full) {
  const mz = full.monthZhi || (full.pillars && full.pillars.month && full.pillars.month.zhi);
  const e = full.elements || {};
  const fire = e.화 || 0, water = e.수 || 0;
  if (COLD.has(mz)) {
    if (fire < 8) return { need: '화', level: 'strong', why: 'cold' };
    if (fire < 15) return { need: '화', level: 'mild', why: 'cold' };
  }
  if (HOT.has(mz)) {
    if (water < 8) return { need: '수', level: 'strong', why: 'hot' };
    if (water < 15) return { need: '수', level: 'mild', why: 'hot' };
  }
  if (COOLISH.has(mz) && fire < 8) return { need: '화', level: 'mild', why: 'cold' };
  if (DRY.has(mz) && water < 8) return { need: '수', level: 'mild', why: 'dry' };
  return { need: null, level: null, why: null };
}

function yongsinOf(full) {
  const eb = eokbu(full);
  const jh = johu(full);
  let main = eb.element, by = 'eokbu';
  if (jh.need && jh.level === 'strong' && jh.need !== eb.element) { main = jh.need; by = 'johu'; }
  if (jh.need && jh.need === eb.element) by = 'both';
  const second = by === 'johu' ? eb.element : (jh.need && jh.need !== main ? jh.need : null);
  const e = full.elements || {};
  const amt = e[main] || 0;
  return {
    element: main, by, second,
    group: elementGroup(full.dayElement, main),
    helper: MOTHER[main],              // 용신을 돕는 기운(희신)
    burden: CONTROLLER[main],          // 용신을 누르는 기운(기신)
    presence: amt >= 12 ? 'present' : amt > 0 ? 'thin' : 'absent',
    eokbu: eb, johu: jh,
  };
}

/** 공개 카드에 넣는 용신(오행 하나와 잡은 방법만) */
export function yongsinPublic(full) {
  try {
    if (!full || !full.pillars || !full.dayElement) return null;
    const y = yongsinOf(full);
    return { element: y.element, helper: y.helper, burden: y.burden, by: y.by };
  } catch (e) { return null; }
}

/* ───────── 흐름(대운·세운) ───────── */
const YEAR_GAN = '甲乙丙丁戊己庚辛壬癸', YEAR_ZHI = '子丑寅卯辰巳午未申酉戌亥';
export const yearGanZhi = (y) => YEAR_GAN[((y - 4) % 10 + 10) % 10] + YEAR_ZHI[((y - 4) % 12 + 12) % 12];

/** 오행 하나가 이 사주에 얼마나 반가운지(-1~1)
 *  용신 +1 · 억부로 돕는 묶음 +0.6 / 덜어 내는 묶음 -0.6(신약이면 인성·비겁이 돕고, 신강이면 식상·재성·관성이 도움)
 *  조후: 필요한 기운 +0.6, 그 반대 기운 -0.5 · 중화는 용신 외 점수를 반으로 */
export function elScore(el, y, dayEl) {
  if (el === y.element) return 1;
  const grp = elementGroup(dayEl, el);
  const weak = y.eokbu.lean === 'weak';
  let s = 0;
  if (weak) s = (grp === '인성' || grp === '비겁') ? 0.6 : grp === '관성' ? -0.5 : -0.4;
  else s = (grp === '식상' || grp === '재성' || grp === '관성') ? 0.4 : -0.6;
  if (y.eokbu.light) s /= 2;
  const need = y.johu && y.johu.need;
  if (need) {
    if (el === need) s = Math.max(s, 0.6);
    else if ((need === '화' && el === '수') || (need === '수' && el === '화')) s = Math.min(s, -0.5);
  }
  if (el === y.burden) s = Math.min(s, -0.6);
  return s;
}
export function flowTone(gan, zhi, y, dayEl) {
  const s = 0.4 * elScore(GAN[gan].element, y, dayEl) + 0.6 * elScore(ZHI[zhi].element, y, dayEl);
  return { score: Math.round(s * 100) / 100, tone: s >= 0.45 ? 'rise' : s <= -0.35 ? 'save' : 'build' };
}
function linksToNatal(zhi, pillars) {
  const out = [];
  for (const k of ['day', 'month']) {
    if (!pillars[k]) continue;
    for (const l of zhiLinks(zhi, pillars[k].zhi)) if (['육합', '반합', '충', '형', '원진'].includes(l.type)) out.push({ ...l, with: k });
  }
  return out;
}

/* ───────── 한데 모으기 ───────── */
/**
 * @param {object} full computeSaju() 결과(원자료 sajuFull)
 * @param {{year?:number, years?:number}} opt
 */
export function deepSaju(full, opt = {}) {
  if (!full || !full.pillars || !full.dayGan) return null;
  const pillars = full.pillars;
  const dayGan = full.dayGan;
  const year = opt.year || seoulYear();
  const yong = yongsinOf(full);
  const birthYear = Number(full.input && full.input.year) || null; // 만 나이 어림(음력 입력도 ±1년)

  const positions = POSITIONS.filter((p) => pillars[p.key]).map((p) => {
    const pl = pillars[p.key];
    const ganGod = p.key === 'day' ? null : tenGodOf(dayGan, pl.gan);
    const zhiGod = tenGodOf(dayGan, ZHI[pl.zhi].hide[0][0]);
    return {
      key: p.key, label: p.label, place: p.place,
      ganGod, ganGroup: ganGod ? GOD_GROUP_OF[ganGod] : null,
      zhiGod, zhiGroup: GOD_GROUP_OF[zhiGod],
      zhiEl: ZHI[pl.zhi].element, stage: stageOf(dayGan, pl.zhi),
    };
  });

  const daewoons = (full.daewoonList || []).map((d) => ({
    ko: d.ko, gan: d.gan, zhi: d.zhi, from: d.from, to: d.to, startAge: d.startAge,
    god: d.god || tenGodOf(dayGan, d.gan), zhiGod: tenGodOf(dayGan, ZHI[d.zhi].hide[0][0]),
    now: d.from <= year && year <= d.to,
    ...flowTone(d.gan, d.zhi, yong, full.dayElement), age: birthYear ? d.from - birthYear : null,
    links: linksToNatal(d.zhi, pillars),
  }));

  const years = [];
  for (let y = year; y < year + (opt.years || 4); y++) {
    const gz = yearGanZhi(y);
    years.push({ year: y, gz, ko: GAN[gz[0]].ko + ZHI[gz[1]].ko, god: tenGodOf(dayGan, gz[0]), zhiGod: tenGodOf(dayGan, ZHI[gz[1]].hide[0][0]), ...flowTone(gz[0], gz[1], yong, full.dayElement), links: linksToNatal(gz[1], pillars) });
  }

  return {
    v: 1,
    dayGan, dayElement: full.dayElement, dayYin: full.dayYin, strength: full.strength, hasTime: !!full.hasTime,
    yongsin: yong,
    positions,
    outerInner: outerInner(pillars, dayGan),
    links: natalLinks(pillars),
    gyeok: gyeokOf(pillars, dayGan),
    dayStage: stageOf(dayGan, pillars.day.zhi),
    daewoons, years,
  };
}
