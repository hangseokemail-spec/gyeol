// 사주 궁합 [S]
// 내보내기: sajuCompat, sajuPairSnippets, sajuPairSections
// - 입력은 두 사람의 사주 공개값(card.saju). 둘 중 하나라도 null이면 null.
// - names: { A:'민수', B:'지훈' } (배열 ['민수','지훈']도 받음). 반환 문장은 이름이 채워진 상태.
// - opt: { mode, seed, offset } — 관계 유형(lover|family|friend|work|mentor)과 쌍 시드. 관계 유형 전용 문구와
//   변형 고르기에 쓴다(pairCopy.sajuCopy). 없으면 'lover'와 두 사주로 만든 시드(A/B 순서와 무관).
//   offset 1: 관계 보고서 요약 탭용. 같은 쌍의 렌즈 탭(offset 0)과 다른 변형을 고른다.
import { fill, hashStr } from './util/text.js';
import { buildPairSnippets, buildPairSections } from './copy/sajuPairText.js';
import { sajuCopy } from './pairCopy.js';

const ORDER = ['목', '화', '토', '금', '수'];
const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };   // 상생: 앞이 뒤를 낳음
const CTRL = { 목: '토', 토: '수', 수: '화', 화: '금', 금: '목' };  // 상극: 앞이 뒤를 누름

// 천간합 (합이 되면 생기는 오행)
const GAN_HAP = { 甲己: '토', 乙庚: '금', 丙辛: '수', 丁壬: '목', 戊癸: '화' };

const pairKey = (a, b, table) => (table[a + b] !== undefined ? a + b : table[b + a] !== undefined ? b + a : null);
const PAIRS = (list) => Object.fromEntries(list.map((p) => [p, true]));

const YUKHAP = PAIRS(['子丑', '寅亥', '卯戌', '辰酉', '巳申', '午未']);
const CHUNG = PAIRS(['子午', '丑未', '寅申', '卯酉', '辰戌', '巳亥']);
const WONJIN = PAIRS(['子未', '丑午', '寅酉', '卯申', '辰亥', '巳戌']);
const SAMHAP = [
  { set: '申子辰', element: '수' }, { set: '寅午戌', element: '화' },
  { set: '巳酉丑', element: '금' }, { set: '亥卯未', element: '목' },
];

/** 두 지지의 관계: '육합' | '충' | '원진' | '반합' | '같은 글자' | null (겹치는 경우는 없다) */
export function zhiRelation(a, b) {
  if (!a || !b) return null;
  if (a === b) return { type: '같은 글자' };
  if (pairKey(a, b, YUKHAP)) return { type: '육합' };
  if (pairKey(a, b, CHUNG)) return { type: '충' };
  if (pairKey(a, b, WONJIN)) return { type: '원진' };
  const sh = SAMHAP.find((x) => x.set.includes(a) && x.set.includes(b));
  if (sh) return { type: '반합', element: sh.element, set: sh.set };
  return { type: null };
}

function normNames(names) {
  if (Array.isArray(names)) return { A: String(names[0] ?? '').trim() || '첫째', B: String(names[1] ?? '').trim() || '둘째' };
  return { A: String(names?.A ?? '').trim() || '첫째', B: String(names?.B ?? '').trim() || '둘째' };
}

/**
 * 두 사람의 사주 관계
 * @returns {{ dayMaster:{type:'상생'|'상극'|'비화', dir:'A→B'|'B→A'|null, hap:boolean, hapElement:string|null},
 *   dayZhi:{type:string|null}, zodiac:{type:string|null}, complement:[{element, giver:'A'|'B'}],
 *   tone:'good'|'mixed'|'care', goodCount:number, careCount:number }}
 */
export function sajuCompat(sA, sB) {
  if (!sA || !sB) return null;
  const eA = sA.dayElement, eB = sB.dayElement;

  // 일간
  let dayMaster;
  if (eA === eB) dayMaster = { type: '비화', dir: null };
  else if (GEN[eA] === eB) dayMaster = { type: '상생', dir: 'A→B' };
  else if (GEN[eB] === eA) dayMaster = { type: '상생', dir: 'B→A' };
  else if (CTRL[eA] === eB) dayMaster = { type: '상극', dir: 'A→B' };
  else dayMaster = { type: '상극', dir: 'B→A' };
  const hk = pairKey(sA.dayGan, sB.dayGan, GAN_HAP);
  dayMaster.hap = !!hk;
  dayMaster.hapElement = hk ? GAN_HAP[hk] : null;
  dayMaster.hapKey = hk;

  // 일지
  const dz = zhiRelation(sA.dayZhi, sB.dayZhi) || { type: null };
  // 띠 (년지): 반합은 '삼합'으로, 같은 글자는 '같은 띠'로 부른다
  const yz = zhiRelation(sA.yearZhi, sB.yearZhi) || { type: null };
  const zodiac = { ...yz, type: yz.type === '반합' ? '삼합' : yz.type === '같은 글자' ? '같은 띠' : yz.type };

  // 오행 보완: 한 사람에게 넘치거나(excess) 넉넉한(25% 이상) 오행이 다른 사람의 모자란(lack) 오행을 채움
  const complement = [];
  const rich = (s, e) => (s.excess || []).includes(e) || (s.elements?.[e] || 0) >= 25;
  for (const e of ORDER) {
    if ((sB.lack || []).includes(e) && rich(sA, e)) complement.push({ element: e, giver: 'A' });
    if ((sA.lack || []).includes(e) && rich(sB, e)) complement.push({ element: e, giver: 'B' });
  }

  // 분위기: 좋은 관계 수 vs 조심할 관계 수
  let good = 0, care = 0;
  if (dayMaster.hap) good += 2;
  else if (dayMaster.type === '상생') good += 1;
  else if (dayMaster.type === '상극') care += 1;
  if (dz.type === '육합' || dz.type === '반합') good += 1;
  if (dz.type === '충' || dz.type === '원진') care += 1;
  if (zodiac.type === '육합' || zodiac.type === '삼합') good += 1;
  if (zodiac.type === '충' || zodiac.type === '원진') care += 1;
  good += Math.min(2, complement.length);
  let tone;
  if (good >= care + 2 || (care === 0 && good >= 1)) tone = 'good';
  else if (care >= good + 1 && care >= 2) tone = 'care';
  else tone = 'mixed';

  return { dayMaster, dayZhi: dz, zodiac, complement, tone, goodCount: good, careCount: care };
}

function fillDeep(x, vars) {
  if (typeof x === 'string') return fill(x, vars);
  if (Array.isArray(x)) return x.map((v) => fillDeep(v, vars));
  if (x && typeof x === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(x)) o[k] = k === 'type' || k === 'tone' || k === 'style' || k === 'id' || k === 'color' ? v : fillDeep(v, vars);
    return o;
  }
  return x;
}

function sajuSeed(sA, sB) {
  const k = (s) => [s.dayGan, s.dayZhi, s.yearZhi, s.strength, (s.lack || []).join(''), (s.excess || []).join('')].join('');
  return hashStr([k(sA), k(sB)].sort().join('#'));
}
function resolverOf(sA, sB, opt) {
  const o = opt || {};
  return sajuCopy(o.mode || 'lover', o.seed == null ? sajuSeed(sA, sB) : o.seed, o.offset || 0);
}

/** 관계 보고서 통합 탭용: { oneLiner, good:[string], care:[string] } (이름 채움) */
export function sajuPairSnippets(sA, sB, names, opt) {
  if (!sA || !sB) return null;
  const c = sajuCompat(sA, sB);
  return fillDeep(buildPairSnippets(sA, sB, c, resolverOf(sA, sB, opt)), normNames(names));
}

/** 렌즈별 탭 '사주 궁합' 섹션들 (이름 채움) */
export function sajuPairSections(sA, sB, names, opt) {
  if (!sA || !sB) return null;
  const c = sajuCompat(sA, sB);
  return fillDeep(buildPairSections(sA, sB, c, resolverOf(sA, sB, opt)), normNames(names));
}
