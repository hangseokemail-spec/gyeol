// 관계 보고서 [R2]
// 내보내기: MODES, pairSummary(cardA, cardB), pairReport(cardA, cardB, modeId)
//
// 보고서는 공개 카드(card.dims, card.attach, card.code, card.clarity, card.saju)만으로 만든다.
// 숫자 궁합(퍼센트·점수)은 화면에 내보내지 않는다. pairSummary의 0~1 값은 모임 화면의 순위·하이라이트용.
import { fill, josa, hashStr } from './util/text.js';
import { DIMS } from './integrate.js';
import { sajuPairSnippets, sajuPairSections } from './sajuPair.js';
import { pairNameBlocks } from './nameMatch.js';
import { CHEM, COMBO_GAP, COMBO_AMP, COMBO_MID, COMBO_CHASE, MODE_TAG } from './copy/pairChem.js';
import * as T from './copy/pairText.js';
import { pairCopy, personOrder } from './pairCopy.js';
// 문구는 pairCopy(mode, seed)로 찾는다: 관계 유형 전용 파일(copy/pairModes/<mode>.js) → pairText.MODE_LINES[mode]
// → 공통 원본 순서. 배열이면 쌍마다 시드로 하나를 고른다(같은 쌍·같은 유형은 늘 같은 문장).
export { __setModeCopy } from './pairCopy.js';

export const MODES = [
  { id: 'lover', label: '연인·부부', emoji: '💞', desc: '매일의 연락, 데이트, 함께 사는 하루에서 둘이 맞물리는 방식' },
  { id: 'family', label: '가족', emoji: '🏡', desc: '명절, 집안일, 가족 채팅방 속 둘의 모습' },
  { id: 'friend', label: '친구', emoji: '🤝', desc: '약속, 여행, 고민 상담에서 드러나는 우정의 결' },
  { id: 'work', label: '직장 동료', emoji: '💼', desc: '회의, 마감, 업무 분담에서 만나는 둘의 호흡' },
  { id: 'mentor', label: '선후배·사제', emoji: '🌱', desc: '묻고 답하고 피드백을 주고받는 사이의 결' },
];
const MODE_BY_ID = Object.fromEntries(MODES.map((m) => [m.id, m]));

// ───────────── 기준값 ─────────────
const IDS = DIMS.map((d) => d.id); // energy, emotion, warmth, order, openness, distance
const DIM_BY_ID = Object.fromEntries(DIMS.map((d) => [d.id, d]));
const HI = 58;        // 둘 다 이 값 초과 → '둘 다 높음' (text.js level()의 high 구간과 같음)
const LO = 42;        // 둘 다 이 값 미만 → '둘 다 낮음'
const GAP_BIG = 30;   // 차이 30 이상 → 마찰 패턴
const GAP_MILD = 20;  // 차이 20~29 → 큰 패턴이 모자랄 때만 쓰는 약한 차이 패턴
const GAP_MID = 15;   // 결 지도 한 줄에서 '조금 다름'의 시작
const COMP_MIN = 25;  // 보완(잘 맞는 점) 후보가 되는 최소 차이
const ATTACH_CUT = 50; // 관계 스타일 4분면: 반올림한 ANX/AVO가 이 값 초과면 높음 (개인 보고서 reportSelf와 같은 기준)

// 관계 유형별 가중치: 어떤 차원의 차이가 그 관계에서 더 크게 느껴지는지
const MODE_W = {
  lover: { energy: 1.0, emotion: 1.2, warmth: 1.15, order: 0.9, openness: 0.8, distance: 1.3, chase: 1.6 },
  family: { energy: 0.9, emotion: 1.1, warmth: 1.2, order: 1.15, openness: 0.8, distance: 1.1, chase: 1.3 },
  friend: { energy: 1.3, emotion: 0.9, warmth: 0.9, order: 1.0, openness: 1.2, distance: 1.0, chase: 1.1 },
  work: { energy: 0.85, emotion: 0.9, warmth: 1.1, order: 1.4, openness: 1.2, distance: 0.75, chase: 0.75 },
  mentor: { energy: 0.8, emotion: 1.0, warmth: 1.2, order: 1.2, openness: 1.2, distance: 0.9, chase: 0.8 },
};

// 같은 쪽(증폭) 패턴이 위험(조심할 점)과 재미(잘 맞는 점) 중 어느 쪽으로 더 기우는지
const AMP_FACTOR = {
  energy: { hi: { risk: 0.7, good: 0.9 }, lo: { risk: 0.7, good: 0.8 } },
  emotion: { hi: { risk: 1.0, good: 0.6 }, lo: { risk: 0.5, good: 0.9 } },
  warmth: { hi: { risk: 0.6, good: 1.0 }, lo: { risk: 1.0, good: 0.5 } },
  order: { hi: { risk: 0.6, good: 0.9 }, lo: { risk: 0.9, good: 0.7 } },
  openness: { hi: { risk: 0.7, good: 1.0 }, lo: { risk: 0.5, good: 0.8 } },
  distance: { hi: { risk: 0.8, good: 0.7 }, lo: { risk: 0.6, good: 0.9 } },
};

const c01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 50);
const r3 = (v) => Math.round(v * 1000) / 1000;
const other = (x) => (x === 'A' ? 'B' : 'A');

function dimsOf(card) {
  const d = (card && card.dims) || {};
  return {
    energy: num(d.energy), emotion: num(d.emotion), warmth: num(d.warmth),
    order: num(d.order), openness: num(d.openness), distance: num(d.distance),
  };
}
function attachOf(card) {
  const a = (card && card.attach) || {};
  return { ANX: num(a.ANX), AVO: num(a.AVO) };
}

/**
 * 추격-회피('다가가면 물러나는') 패턴
 *  찾는 쪽: 관계 불안(ANX) 60 이상 + 관계 회피(AVO) 50 미만
 *  숨는 쪽: 관계 회피(AVO) 55 이상 + 관계 불안(ANX) 55 미만
 *  세기 = 0.55 + (찾는 쪽 ANX-60 + 숨는 쪽 AVO-55) / 80  (0~1)
 */
function chaseOf(atA, atB) {
  const ok = (s, h) => s.ANX >= 60 && s.AVO < 50 && h.AVO >= 55 && h.ANX < 55;
  const st = (s, h) => c01(0.55 + ((s.ANX - 60) + (h.AVO - 55)) / 80);
  if (ok(atA, atB)) return { seeker: 'A', strength: st(atA, atB) };
  if (ok(atB, atA)) return { seeker: 'B', strength: st(atB, atA) };
  return null;
}

/**
 * 두 사람의 기본 계산 (pairSummary와 pairReport가 같이 씀, 문구 생성 없음)
 *
 *  diff[d]   = |A-B| (0~100), meanDiff = 6개 차원 평균 차이
 *  cross     = 호기심↔일하는 리듬 교차: 한 사람은 호기심이 더 높고(아이디어) 다른 사람은 리듬이 더 높을 때,
 *              두 차이 중 작은 쪽 (0~100). idea = 아이디어 쪽 사람
 *
 *  similarity = 1 - meanDiff/45                                   (평균 차이 0 → 1, 45 이상 → 0)
 *  complement = 0.40·교차 + 0.25·마음날씨 차이 + 0.20·에너지 차이 + 0.15·관계온도 차이
 *               (각 항 = (차이-10)/40, 교차 = cross/40, 0~1로 자름)
 *  friction   = 0.75·차이마찰 + 0.15·추격회피 세기 + 0.10·증폭위험
 *               차이마찰 = Σ (차이-15)/35 [에너지·리듬·온도·거리·호기심] / 2.5
 *               증폭위험 = 둘 다 관계 온도 낮음 0.5 + 둘 다 마음 날씨 높음 0.5
 *  spark      = (0.35·평균 에너지 + 0.20·평균 호기심 + 0.15·평균 마음 날씨 + 0.30·(meanDiff/40) - 0.2) / 0.55
 *               (모두 0~1로 바꾼 값. 둘이 합쳐 얼마나 들썩이는지 + 차이에서 나오는 긴장)
 */
function core(cardA, cardB) {
  const a = dimsOf(cardA);
  const b = dimsOf(cardB);
  const diff = {};
  let sum = 0;
  for (const k of IDS) { diff[k] = Math.abs(a[k] - b[k]); sum += diff[k]; }
  const meanDiff = sum / IDS.length;

  const oAB = a.openness - b.openness;
  const cBA = b.order - a.order;
  let cross = 0;
  let idea = null;
  if (oAB > 0 && cBA > 0) { cross = Math.min(oAB, cBA); idea = 'A'; }
  else if (oAB < 0 && cBA < 0) { cross = Math.min(-oAB, -cBA); idea = 'B'; }

  const chase = chaseOf(attachOf(cardA), attachOf(cardB));

  const dn = (k) => c01((diff[k] - 10) / 40);
  const fr = (k) => c01((diff[k] - 15) / 35);
  const avg = (k) => (a[k] + b[k]) / 200;

  const similarity = c01(1 - meanDiff / 45);
  const complement = c01(0.4 * c01(cross / 40) + 0.25 * dn('emotion') + 0.2 * dn('energy') + 0.15 * dn('warmth'));
  const fricBase = c01((fr('energy') + fr('order') + fr('warmth') + fr('distance') + fr('openness')) / 2.5);
  const ampRisk = (a.warmth < LO && b.warmth < LO ? 0.5 : 0) + (a.emotion > HI && b.emotion > HI ? 0.5 : 0);
  const friction = c01(0.75 * fricBase + 0.15 * (chase ? chase.strength : 0) + 0.1 * ampRisk);
  const spark = c01((0.35 * avg('energy') + 0.2 * avg('openness') + 0.15 * avg('emotion') + 0.3 * c01(meanDiff / 40) - 0.2) / 0.55);

  const m = { a, b, diff, meanDiff, cross, idea, chase, similarity, complement, friction, spark };
  m.chemId = chemOf(m);
  return m;
}

/**
 * 케미 유형 판정 (위에서부터 먼저 맞는 것). 평균 에너지 E = (A.energy + B.energy) / 2
 *  1. 숨바꼭질형   추격-회피 패턴이 있다
 *  2. 롤러코스터형 둘 다 마음 날씨 60 이상
 *  3. 크게 다름 (평균 차이 22 이상):
 *       교차 18 이상 또는 complement 0.45 이상 → 톱니바퀴형
 *       E 55 이상 또는 spark 0.62 이상          → 불꽃형
 *       그 밖                                    → 시소형
 *  4. 많이 닮음 (평균 차이 13 이하):
 *       둘 다 관계 거리 55 이상, 또는 둘 다 에너지 45 이하 → 고양이 두 마리형
 *       둘 다 마음 날씨 45 이하                            → 나란히 걷기형
 *       그 밖                                              → 거울형
 *  5. 그 사이 (13~22):
 *       교차 15 이상 또는 complement 0.35 이상 → 톱니바퀴형
 *       둘 다 관계 거리 58 초과                → 고양이 두 마리형
 *       둘 다 마음 날씨 42 미만                → 나란히 걷기형
 *       friction 0.3 이상: E 55 이상이면 불꽃형, 아니면 시소형
 *       그 밖                                  → 거울형
 */
function chemOf(m) {
  const { a, b, meanDiff, cross, complement, friction, spark } = m;
  const both = (k, f) => f(a[k]) && f(b[k]);
  const E = (a.energy + b.energy) / 2;
  if (m.chase) return 'hideseek';
  if (both('emotion', (v) => v >= 60)) return 'coaster';
  if (meanDiff >= 22) {
    if (cross >= 18 || complement >= 0.45) return 'gear';
    if (E >= 55 || spark >= 0.62) return 'spark';
    return 'seesaw';
  }
  if (meanDiff <= 13) {
    if (both('distance', (v) => v >= 55) || both('energy', (v) => v <= 45)) return 'cats';
    if (both('emotion', (v) => v <= 45)) return 'stroll';
    return 'mirror';
  }
  if (cross >= 15 || complement >= 0.35) return 'gear';
  if (both('distance', (v) => v > HI)) return 'cats';
  if (both('emotion', (v) => v < LO)) return 'stroll';
  if (friction >= 0.3) return E >= 55 ? 'spark' : 'seesaw';
  return 'mirror';
}

/** 모임 화면용 가벼운 요약 (문구 생성 없음) */
export function pairSummary(cardA, cardB) {
  const m = core(cardA, cardB);
  const c = CHEM[m.chemId];
  return {
    chem: { id: c.id, name: c.name, emoji: c.emoji, short: c.short },
    similarity: r3(m.similarity),
    complement: r3(m.complement),
    friction: r3(m.friction),
    spark: r3(m.spark),
  };
}

// ───────────── 패턴 찾기 ─────────────
/**
 * 패턴 = { id, kind:'gap'|'amp'|'chase', dim, hi?:'A'|'B', side?:'hi'|'lo', mild?, strength(0~1) }
 *  gap   (마찰) 차이 30 이상: 세기 0.4 + (차이-30)/50,  차이 20~29(mild): 0.15 + (차이-20)/50
 *  amp   (증폭) 둘 다 58 초과: 0.3 + (작은 값-58)/40,  둘 다 42 미만: 0.3 + (42-큰 값)/40
 *  chase (추격-회피) chaseOf() 세기. 있으면 관계 거리 차이(distance_gap)는 같은 이야기라 뺀다.
 */
function patternsOf(m) {
  const out = [];
  for (const k of IDS) {
    const d = m.diff[k];
    const hi = m.a[k] >= m.b[k] ? 'A' : 'B';
    if (d >= GAP_BIG) out.push({ id: `${k}_gap`, kind: 'gap', dim: k, hi, strength: c01(0.4 + (d - GAP_BIG) / 50) });
    else if (d >= GAP_MILD) out.push({ id: `${k}_gap`, kind: 'gap', dim: k, hi, mild: true, strength: c01(0.15 + (d - GAP_MILD) / 50) });
    const mn = Math.min(m.a[k], m.b[k]);
    const mx = Math.max(m.a[k], m.b[k]);
    if (mn > HI) out.push({ id: `both_${k}_high`, kind: 'amp', dim: k, side: 'hi', strength: c01(0.3 + (mn - HI) / 40) });
    if (mx < LO) out.push({ id: `both_${k}_low`, kind: 'amp', dim: k, side: 'lo', strength: c01(0.3 + (LO - mx) / 40) });
  }
  if (m.chase) {
    const i = out.findIndex((p) => p.id === 'distance_gap');
    if (i >= 0) out.splice(i, 1);
    out.push({ id: 'chase', kind: 'chase', dim: 'distance', hi: m.chase.seeker, strength: m.chase.strength });
  }
  return out;
}

// 케미 유형을 만든 패턴은 조심할 점·장면에서 한 단계 앞에 오도록 (머리 문구와 본문이 같은 이야기를 하게)
const CHEM_BOOST = {
  hideseek: ['chase'], coaster: ['both_emotion_high'], stroll: ['both_emotion_low'],
  cats: ['both_distance_high', 'both_energy_low'],
};

/** 조심할 점·장면·약속 순위: 세기 × 관계 유형 가중치 (× 증폭이면 위험 계수, 약한 차이면 0.6, 케미 유형 패턴이면 1.3) */
function riskScore(p, mode, chemId) {
  const w = MODE_W[mode];
  const boost = CHEM_BOOST[chemId] && CHEM_BOOST[chemId].includes(p.id) ? 1.3 : 1;
  if (p.kind === 'chase') return p.strength * w.chase * 1.2 * boost;
  if (p.kind === 'gap') return p.strength * w[p.dim] * (p.mild ? 0.6 : 1) * boost;
  return p.strength * w[p.dim] * AMP_FACTOR[p.dim][p.side].risk * boost;
}

/** 위험 쪽 패턴 상위 n개. 큰 패턴이 2개 미만이면 약한 차이로 채우고, 그래도 없으면 'unset' */
function topRisks(pats, mode, chemId, n = 3) {
  const by = (x, y) => riskScore(y, mode, chemId) - riskScore(x, mode, chemId);
  const strong = pats.filter((p) => !p.mild).sort(by);
  let list = strong.slice(0, n);
  if (list.length < 2) {
    const mild = pats.filter((p) => p.mild).sort(by);
    list = list.concat(mild).slice(0, Math.max(2, list.length));
  }
  if (list.length === 0) list = [{ id: 'unset', kind: 'unset', strength: 0 }];
  return list;
}

/** 잘 맞는 점 후보: 보완 패턴 + 증폭의 좋은 면 + 둘 다 안정형 + 비슷한 차원 */
function goodItems(m, pats, mode, cardA, cardB) {
  const w = MODE_W[mode];
  const hiOf = (k) => (m.a[k] >= m.b[k] ? 'A' : 'B');
  const gapScore = (k) => c01((m.diff[k] - 15) / 40);
  const c = [];
  if (m.cross >= 15) {
    c.push({ key: 'cross', hi: m.idea, score: c01(m.cross / 40) * ((w.order + w.openness) / 2) * 1.1 });
  } else {
    if (m.diff.openness >= COMP_MIN) c.push({ key: 'explore', hi: hiOf('openness'), score: gapScore('openness') * w.openness * 0.9 });
    if (m.diff.order >= COMP_MIN) c.push({ key: 'rhythm', hi: hiOf('order'), score: gapScore('order') * w.order * 0.9 });
  }
  if (m.diff.emotion >= COMP_MIN) c.push({ key: 'anchor', hi: hiOf('emotion'), score: gapScore('emotion') * w.emotion });
  if (m.diff.energy >= COMP_MIN) c.push({ key: 'roles', hi: hiOf('energy'), score: gapScore('energy') * w.energy });
  if (m.diff.warmth >= COMP_MIN) c.push({ key: 'soft', hi: hiOf('warmth'), score: gapScore('warmth') * w.warmth });
  if (m.diff.distance >= COMP_MIN && !m.chase) c.push({ key: 'space', hi: hiOf('distance'), score: gapScore('distance') * w.distance * 0.7 });
  for (const p of pats) {
    if (p.kind !== 'amp') continue;
    c.push({ key: p.id, amp: true, score: p.strength * w[p.dim] * AMP_FACTOR[p.dim][p.side].good });
  }
  const atA = attachOf(cardA);
  const atB = attachOf(cardB);
  if (atA.ANX < 45 && atA.AVO < 45 && atB.ANX < 45 && atB.AVO < 45) c.push({ key: 'secure', score: 0.75 });
  for (const k of IDS) {
    const amp = (m.a[k] > HI && m.b[k] > HI) || (m.a[k] < LO && m.b[k] < LO);
    if (!amp && m.diff[k] < 12) c.push({ key: `close_${k}`, dim: k, score: ((12 - m.diff[k]) / 12) * 0.35 * w[k] });
  }
  return c.sort((x, y) => y.score - x.score);
}

// ───────────── 문구 도우미 ─────────────
/** {H}/{L} 토큰을 {A}/{B}로 바꾼다. hi = 'A'|'B' (H에 해당하는 사람) */
function orient(text, hi) {
  if (!text) return text;
  const lo = other(hi || 'A');
  return text.replace(/\{([HL])/g, (_, x) => `{${x === 'H' ? (hi || 'A') : lo}`);
}

function pairSeed(cardA, cardB) {
  const k = [cardA, cardB].map((c) => `${(c && c.nickname) || ''}|${(c && c.createdAt) || ''}`).sort();
  return hashStr(k.join('#'));
}

function joinWa(x, y) { return `${josa(x, '과')} ${y}`; }

/** 콤비 이름 (A/B 순서가 바뀌어도 같은 이름). R = 문구 찾기 도구(한 줄 설명용) */
function comboOf(m, seed, R) {
  // 콤비 첫 문장 틀: 관계 유형별 틀(MODE_LINES.COMBO_FRAME, {ch}/{cl} = 높은 쪽/낮은 쪽 사물)이 있으면 그걸 쓴다
  const frame = R.str(['COMBO_FRAME']);
  const said = (hi, lo, firstHi) => (frame
    ? fill(frame, { ch: hi, cl: lo })
    : firstHi ? `{H은} ${hi}, {L은} ${josa(lo, '이에요')}.` : `{L은} ${lo}, {H은} ${josa(hi, '이에요')}.`);
  if (m.chase) {
    const v = COMBO_CHASE[seed % COMBO_CHASE.length];
    return { name: joinWa(v.hi, v.lo), line: orient(`${said(v.hi, v.lo, true)} ${R.str(['COMBO_CHASE_WHY'])}`, m.chase.seeker), tag: v.hi + v.lo };
  }
  let best = null;
  for (const k of IDS) {
    const d = m.diff[k];
    const mn = Math.min(m.a[k], m.b[k]);
    const mx = Math.max(m.a[k], m.b[k]);
    const cands = [];
    if (d >= 25) cands.push({ type: 'gap', dim: k, score: d / 100 });
    if (mn > HI) cands.push({ type: 'amp', dim: k, side: 'hi', score: ((mn - 50) / 50) * 1.3 });
    if (mx < LO) cands.push({ type: 'amp', dim: k, side: 'lo', score: ((50 - mx) / 50) * 1.3 });
    for (const c of cands) if (!best || c.score > best.score) best = c;
  }
  if (!best) {
    const name = COMBO_MID[seed % COMBO_MID.length];
    return { name, line: R.str(['COMBO_MID_LINE']), tag: name.replace(/\s/g, '') };
  }
  if (best.type === 'gap') {
    const list = COMBO_GAP[best.dim];
    const v = list[seed % list.length];
    const name = v.first === 'hi' ? joinWa(v.hi, v.lo) : joinWa(v.lo, v.hi);
    const hi = m.a[best.dim] >= m.b[best.dim] ? 'A' : 'B';
    const line = `${said(v.hi, v.lo, v.first === 'hi')} ${R.str(['COMBO_GAP_WHY', best.dim])}`;
    return { name, line: orient(line, hi), tag: name.replace(/\s/g, '') };
  }
  const list = COMBO_AMP[best.dim][best.side];
  const name = list[seed % list.length];
  return { name, line: R.str(['COMBO_AMP_LINE', best.dim, best.side]), tag: name.replace(/\s/g, '') };
}

function dimSituation(a, b) {
  const d = Math.abs(a - b);
  if (a > HI && b > HI) return 'bothHi';
  if (a < LO && b < LO) return 'bothLo';
  if (d >= GAP_BIG) return 'gapBig';
  if (d >= GAP_MID) return 'gapMid';
  return 'close';
}

function posPhrase(v, dim) {
  if (v >= 72) return `${dim.right} ${T.POS_WORD.farRight}`;
  if (v > HI) return `${dim.right} ${T.POS_WORD.right}`;
  if (v >= LO) return T.POS_WORD.mid;
  if (v > 28) return `${dim.left} ${T.POS_WORD.left}`;
  return `${dim.left} ${T.POS_WORD.farLeft}`;
}

function attachStyle(at) {
  const ax = Math.round(at.ANX) > ATTACH_CUT;
  const av = Math.round(at.AVO) > ATTACH_CUT;
  return ax && av ? 'W' : ax ? 'C' : av ? 'I' : 'S';
}

function safeCall(fn) {
  try { return fn(); } catch (e) { return null; }
}

function bold(name, kind) {
  // '**톱니바퀴형**이에요' 처럼 이름만 굵게, 조사는 바깥에
  const full = josa(name, kind);
  return `**${name}**${full.slice(name.length)}`;
}

// ───────────── 관계 보고서 ─────────────
/**
 * @param cardA  보는 사람(나) 카드 → 결 지도 표식 kind 'self'
 * @param cardB  상대 카드 → kind 'other'
 * @param modeId 'lover'|'family'|'friend'|'work'|'mentor' (모르는 값이면 'lover')
 */
export function pairReport(cardA, cardB, modeId) {
  const mode = MODE_BY_ID[modeId] ? modeId : 'lover';
  const modeInfo = MODE_BY_ID[mode];
  const nameA = `${String((cardA && cardA.nickname) || '나')} 님`;
  const nameB = `${String((cardB && cardB.nickname) || '상대')} 님`;
  const names = { A: nameA, B: nameB };
  const F = (text, extra) => fill(text, extra ? { ...names, ...extra } : names);
  const FO = (text, hi) => F(orient(text, hi));

  const m = core(cardA, cardB);
  const chem = CHEM[m.chemId];
  const seed = pairSeed(cardA, cardB);
  const R = pairCopy(mode, seed);
  const ord = personOrder(cardA, cardB); // 같은 문구를 두 사람에게 나눠 줄 때 A/B 순서와 무관하게
  const combo = comboOf(m, seed, R);
  const pats = patternsOf(m);
  const risks = topRisks(pats, mode, m.chemId, 3);
  const goods = goodItems(m, pats, mode, cardA, cardB);

  const sA = cardA && cardA.saju;
  const sB = cardB && cardB.saju;
  // 사주 렌즈 탭을 먼저 만들고, 요약 탭의 사주 문장은 렌즈와 다른 변형(offset 1)으로 고른 뒤
  // 그래도 렌즈 탭과 글자까지 같은 문장(변형이 하나뿐인 자리)은 요약 탭에서 뺀다.
  const sajuSecs = sajuLens(sA, sB, names, mode, seed, R, cardA, cardB);
  const lensSaid = new Set(sajuSecs.flatMap((sec) => blockTexts(sec.blocks)).flatMap(sentencesOf));
  const fresh = (t) => !sentencesOf(t).some((x) => lensSaid.has(x));
  const snip = sA && sB ? safeCall(() => sajuPairSnippets(sA, sB, names, { mode, seed, offset: 1 })) : null;
  const strs = (arr) => (Array.isArray(arr) ? arr : [])
    .map((x) => (typeof x === 'string' ? x : x && typeof x.text === 'string' ? x.text : ''))
    .filter(Boolean);
  const sajuGood = snip ? strs(snip.good).filter(fresh) : [];
  const sajuCare = snip ? strs(snip.care).filter(fresh) : [];

  // ③ 잘 맞는 점 항목
  const goodList = goods.slice(0, 3).map((g) => {
    if (g.key === 'secure') { const t = R.obj(['GOOD_SECURE']); return { title: t.title, text: F(t.text) }; }
    if (g.key.startsWith('close_')) { const t = R.obj(['GOOD_CLOSE', g.dim]); return { title: t.title, text: F(t.text) }; }
    if (g.amp) { const t = R.obj(['GOOD_AMP', g.key]); return { title: t.title, text: F(t.text) }; }
    const t = R.obj(['GOOD_COMP', g.key]);
    return { title: FO(t.title, g.hi), text: FO(t.text, g.hi) };
  });
  if (goodList.length === 0) { const t = R.obj(['GOOD_CLOSE', 'order']); goodList.push({ title: t.title, text: F(t.text) }); }

  // ④ 조심할 점 항목
  const careList = risks.map((p) => {
    const t = R.obj(['CARE', p.id]);
    let text = FO(t.text, p.hi);
    if (p.kind === 'chase') text += ` ${FO(R.str(['CHASE_MODE_LINE']), p.hi)}`;
    return { title: FO(t.title, p.hi), text };
  });

  const tagSet = [];
  const addTag = (t) => { if (t && !tagSet.includes(t) && tagSet.length < 5) tagSet.push(t); };
  addTag(chem.name.replace(/\s/g, ''));
  addTag(combo.tag);
  addTag(T.PATTERN_TAGS[risks[0].id]);
  addTag(T.PATTERN_TAGS[goods[0] ? (goods[0].key.startsWith('close_') ? null : goods[0].key) : null]);
  addTag(MODE_TAG[mode]);

  const tagline = R.str(['TAGLINE', chem.id]);
  const sections = [];

  // ① 케미 한눈에 (콤비 이름·케미 설명·한 줄·태그는 화면 위쪽 히어로에 나오므로 여기서는 반복하지 않는다)
  const byDiff = IDS.slice().sort((x, y) => m.diff[x] - m.diff[y] || IDS.indexOf(x) - IDS.indexOf(y));
  const sameLabel = DIM_BY_ID[byDiff[0]].label;
  const diffLabel = DIM_BY_ID[byDiff[byDiff.length - 1]].label;
  const allClose = m.diff[byDiff[byDiff.length - 1]] < GAP_MID;
  const stA = attachStyle(attachOf(cardA));
  const stB = attachStyle(attachOf(cardB));
  const glance = [
    { k: '가장 닮은 곳', v: sameLabel },
    { k: '가장 다른 곳', v: allClose ? '크게 다른 곳 없음' : diffLabel },
    { k: '관계 스타일', v: `${T.ATTACH_NAME[stA]} × ${T.ATTACH_NAME[stB]}` },
  ];
  const cA = validCode(cardA && cardA.code);
  const cB = validCode(cardB && cardB.code);
  if (cA && cB) glance.push({ k: '성향 코드', v: `${cA} × ${cB}` });
  sections.push({
    id: 'pair-chem', title: T.SECTION.chem.title, emoji: T.SECTION.chem.emoji, subtitle: `${modeInfo.label} 사이로 볼 때`,
    blocks: [
      { type: 'lead', text: F(combo.line) },
      { type: 'kv', items: glance },
      { type: 'callout', tone: 'fun', text: F(R.str(['SUMMARY_LINE']), { G: goodList[0].title, C: careList[0].title }) },
    ],
  });

  // ② 둘의 결 지도
  const meterItems = DIMS.map((d) => {
    const a = m.a[d.id];
    const b = m.b[d.id];
    const sit = dimSituation(a, b);
    const hi = a >= b ? 'A' : 'B';
    return {
      label: d.label, left: d.left, right: d.right,
      marks: [{ name: nameA, value: a, kind: 'self' }, { name: nameB, value: b, kind: 'other' }],
      note: FO(R.obj(['NOTES', d.id, sit]).note, hi),
    };
  });
  const mapLine = allClose
    ? fill(R.str(['MAP_SUMMARY', 'allClose']), { S: sameLabel })
    : fill(R.str(['MAP_SUMMARY', 'both']), { S: sameLabel, D: diffLabel });
  sections.push({
    id: 'pair-map', title: T.SECTION.map.title, emoji: T.SECTION.map.emoji, subtitle: R.str(['MAP_SUBTITLE']),
    blocks: [{ type: 'meter', items: meterItems }, { type: 'p', text: mapLine }],
  });

  // ③ 잘 맞는 점 (+ 사주 한 문장)
  const goodBlockItems = goodList.slice();
  if (sajuGood[0]) goodBlockItems.push({ title: R.str(['SAJU_GOOD_TITLE']), text: sajuGood[0] });
  sections.push({
    id: 'pair-good', title: T.SECTION.good.title, emoji: T.SECTION.good.emoji,
    blocks: [{ type: 'list', style: 'good', items: goodBlockItems }],
  });

  // ④ 조심할 점 (+ 사주 한 문장)
  const careBlockItems = careList.slice();
  if (sajuCare[0]) careBlockItems.push({ title: R.str(['SAJU_CARE_TITLE']), text: sajuCare[0] });
  sections.push({
    id: 'pair-care', title: T.SECTION.care.title, emoji: T.SECTION.care.emoji,
    blocks: [{ type: 'list', style: 'warn', items: careBlockItems }],
  });

  // ⑤ 이런 장면에서 부딪혀요 (관계 유형별 장면)
  const sceneBlocks = [{ type: 'p', text: R.str(['SCENE_INTRO']) }];
  for (const p of risks) {
    // 장면은 객체 하나 또는 [장면, 장면] 변형 목록. 칸 값이 배열이어도 같은 번호끼리 고른다.
    const s = R.raw(['SCENES', p.id]) ? R.obj(['SCENES', p.id]) : null;
    if (!s || !s.title) continue;
    if (s.hi) {
      // 점수가 높은 쪽 문장이 그 사람에게 가도록
      const aIsHi = p.hi === 'A';
      sceneBlocks.push({
        type: 'scene', title: FO(s.title, p.hi),
        a: FO(aIsHi ? s.hi : s.lo, p.hi),
        b: FO(aIsHi ? s.lo : s.hi, p.hi),
        tip: FO(s.tip, p.hi),
      });
    } else {
      sceneBlocks.push({ type: 'scene', title: F(s.title), a: F(s.a), b: F(s.b), tip: F(s.tip) });
    }
  }
  sections.push({
    id: 'pair-scenes', title: T.SECTION.scene.title, emoji: T.SECTION.scene.emoji, subtitle: modeInfo.label,
    blocks: sceneBlocks,
  });

  // ⑥ 서로에게 주는 선물
  // 잘 맞는 점에서 이미 이야기한 차원은 되도록 피해서 고른다
  const COMP_DIMS = { cross: ['order', 'openness'], explore: ['openness'], rhythm: ['order'], anchor: ['emotion'], roles: ['energy'], soft: ['warmth'], space: ['distance'] };
  const usedDims = new Set(goods.slice(0, 3).flatMap((g) => COMP_DIMS[g.key] || []));
  const giftOf = (me) => {
    const mine = me === 'A' ? m.a : m.b;
    const yours = me === 'A' ? m.b : m.a;
    const w = MODE_W[mode];
    // 차이 12 이상 + 주는 사람이 그쪽에 서 있을 때만 (높은 쪽 선물은 45 이상, 낮은 쪽 선물은 55 이하)
    const all = IDS
      .map((k) => ({ k, lean: mine[k] - yours[k] }))
      .filter((x) => Math.abs(x.lean) >= 12 && (x.lean > 0 ? mine[x.k] >= 45 : mine[x.k] <= 55))
      .sort((x, y) => Math.abs(y.lean) * w[y.k] - Math.abs(x.lean) * w[x.k]);
    const fresh = all.filter((x) => !usedDims.has(x.k));
    const leans = fresh.concat(all.filter((x) => usedDims.has(x.k))).slice(0, 2);
    // 둘 다 같은 문장을 받으면 어색하니 변형이 있으면 사람마다 다른 번호로
    if (leans.length === 0) return F(R.nth(['GIFT_SAME'], ord[me]));
    return leans.map((x) => F(R.str(['GIFTS', x.k, x.lean > 0 ? 'hi' : 'lo']))).join(' ');
  };
  sections.push({
    id: 'pair-gift', title: T.SECTION.gift.title, emoji: T.SECTION.gift.emoji,
    blocks: [
      { type: 'p', text: R.str(['GIFT_INTRO']) },
      {
        type: 'list', style: 'good', items: [
          { title: F('{A이} {B}에게'), text: giftOf('A') },
          { title: F('{B이} {A}에게'), text: giftOf('B') },
        ],
      },
    ],
  });

  // ⑦ 사주 한 스푼
  const sajuBlocks = [];
  if (snip) {
    if (typeof snip.oneLiner === 'string' && snip.oneLiner && fresh(snip.oneLiner)) sajuBlocks.push({ type: 'lead', text: snip.oneLiner });
    const restGood = sajuGood.slice(1);
    const restCare = sajuCare.slice(1);
    if (restGood.length) sajuBlocks.push({ type: 'list', style: 'good', items: restGood.map((t) => ({ text: t })) });
    if (restCare.length) sajuBlocks.push({ type: 'list', style: 'warn', items: restCare.map((t) => ({ text: t })) });
    sajuBlocks.push({ type: 'p', text: R.str(['SAJU_NOTE']) });
  } else {
    // 렌즈 탭(ps-none)과 다른 변형으로
    sajuBlocks.push({ type: 'callout', tone: 'info', text: sajuNoneText(R, sA, sB, names, 1) });
  }
  sections.push({ id: 'pair-saju', title: T.SECTION.saju.title, emoji: T.SECTION.saju.emoji, blocks: sajuBlocks });

  // ⑧ 둘을 위한 약속 3가지 (가장 큰 마찰·증폭 패턴에서)
  // 후보 = 공통 원본(PROMISES[패턴][유형]) + 관계 유형 파일의 PROMISES[패턴] 변형. 쌍마다 하나.
  const promises = [];
  for (const p of risks) {
    const t = R.pick(R.union(['PROMISES', p.id]), `PROMISES.${p.id}`);
    if (t && promises.length < 3) promises.push({ title: T.PROMISE_LABEL[p.id], text: FO(t, p.hi) });
  }
  // 모자라면 관계 유형별 약속 묶음(원본 3개 + MODE_LINES 추가분)에서 쌍마다 다른 순서로
  for (const t of R.shuffle(R.union(['MODE_PROMISES']), 'MODE_PROMISES')) {
    if (promises.length >= 3) break;
    const ft = F(t);
    if (!promises.some((x) => x.text === ft)) promises.push({ text: ft });
  }
  sections.push({
    id: 'pair-promise', title: T.SECTION.promise.title, emoji: T.SECTION.promise.emoji,
    blocks: [{ type: 'p', text: R.str(['PROMISE_INTRO']) }, { type: 'list', style: 'tip', items: promises }],
  });

  return {
    comboName: combo.name,
    chem: { id: chem.id, name: chem.name, emoji: chem.emoji, desc: R.str(['CHEM_DESC', chem.id]) || chem.desc },
    tagline,
    tags: tagSet,
    sections,
    lenses: [
      { id: 'personality', title: '성격 궁합', emoji: '🧩', sections: personalityLens(cardA, cardB, m, names, R, ord) },
      { id: 'saju', title: '사주 궁합', emoji: '🔮', sections: sajuSecs },
    ],
  };
}

// ───────────── 렌즈: 성격 궁합 ─────────────
function personalityLens(cardA, cardB, m, names, R, ord) {
  const F = (text, extra) => fill(text, extra ? { ...names, ...extra } : names);
  const out = [];

  // 1) 차원별로 나란히
  let midN = 0; // 둘 다 가운데쯤인 칸 차례
  const items = DIMS.map((d) => {
    const a = m.a[d.id];
    const b = m.b[d.id];
    const pa = posPhrase(a, d);
    const pb = posPhrase(b, d);
    const sit = dimSituation(a, b);
    // 요약 탭 결 지도 한 줄과 다른 변형(한 칸 옆)을 써서 탭끼리 같은 문장이 나오지 않게
    const n = R.obj(['NOTES', d.id, sit], undefined, 1);
    const hi = a >= b ? 'A' : 'B';
    // 둘 다 같은 쪽이면 한 줄(note)이 이미 "둘 다 … 쪽이에요"로 시작하므로 위치 문장은 생략
    let pos;
    if (sit === 'bothHi' || sit === 'bothLo') pos = '';
    else if (pa === pb) pos = pa === T.POS_WORD.mid ? `${T.POS_BOTH_MID[midN++ % T.POS_BOTH_MID.length]} ` : `둘 다 ${josa(pa, '이에요')}. `;
    else pos = `${F(`{A은} ${pa}, {B은} ${josa(pb, '이에요')}`)}. `;
    const more = n.more ? ` ${F(orient(n.more, hi))}` : '';
    return { title: d.label, text: `${pos}${F(orient(n.note, hi))}${more}` };
  });
  out.push({
    id: 'pl-dims', title: T.SECTION.lensDims.title, emoji: T.SECTION.lensDims.emoji,
    blocks: [
      {
        type: 'meter', items: DIMS.map((d) => ({
          label: d.label, left: d.left, right: d.right,
          marks: [{ name: names.A, value: m.a[d.id], kind: 'self' }, { name: names.B, value: m.b[d.id], kind: 'other' }],
        })),
      },
      { type: 'list', style: 'plain', items },
    ],
  });

  // 2) 성향 코드 조합
  const codeA = validCode(cardA && cardA.code);
  const codeB = validCode(cardB && cardB.code);
  if (codeA && codeB) {
    const AX = [['EI', 'E', 'I'], ['SN', 'N', 'S'], ['TF', 'F', 'T'], ['JP', 'P', 'J']];
    let same = 0;
    const fuzzy = { A: [], B: [] }; // 선호가 뚜렷하지 않은 글자 (clarity 15 미만)
    const axisItems = AX.map(([axis, hiL, loL], i) => {
      const la = codeA[i];
      const lb = codeB[i];
      let entry;
      let vars = {};
      if (la === lb) { same++; entry = R.obj(['CODE_AXIS', axis, la === hiL ? 'sameHi' : 'sameLo']); }
      else {
        entry = R.obj(['CODE_AXIS', axis, 'diff']);
        vars = la === hiL ? { [hiL]: names.A, [loL]: names.B } : { [hiL]: names.B, [loL]: names.A };
      }
      const clA = cardA && cardA.clarity ? cardA.clarity[axis] : null;
      const clB = cardB && cardB.clarity ? cardB.clarity[axis] : null;
      if (typeof clA === 'number' && clA < 15) fuzzy.A.push(la);
      if (typeof clB === 'number' && clB < 15) fuzzy.B.push(lb);
      return { title: F(entry.title, vars), text: F(entry.text, vars) };
    });
    const fuzzyLines = ['A', 'B'].filter((x) => fuzzy[x].length)
      .map((x) => fill(R.nth(['CODE_FUZZY'], ord[x]), { X: names[x], L: fuzzy[x].join(', ') }));
    out.push({
      id: 'pl-code', title: T.SECTION.lensCode.title, emoji: T.SECTION.lensCode.emoji,
      blocks: [
        { type: 'kv', items: [{ k: names.A, v: codeA }, { k: names.B, v: codeB }] },
        { type: 'lead', text: F(R.str(['CODE_OVERLAP', same])) },
        { type: 'list', style: 'plain', items: axisItems },
        ...(fuzzyLines.length ? [{ type: 'p', text: fuzzyLines.join(' ') }] : []),
      ],
    });
  }

  // 3) 관계 스타일 조합
  const stA = attachStyle(attachOf(cardA));
  const stB = attachStyle(attachOf(cardB));
  const order = 'SCIW';
  const key = [stA, stB].sort((x, y) => order.indexOf(x) - order.indexOf(y)).join('');
  const vars = stA === stB ? {} : { [stA]: names.A, [stB]: names.B };
  const attachBlocks = [
    { type: 'kv', items: [{ k: names.A, v: T.ATTACH_NAME[stA] }, { k: names.B, v: T.ATTACH_NAME[stB] }] },
    {
      type: 'list', style: 'plain', items: [
        // 같은 스타일이면 두 사람에게 서로 다른 변형이 가도록
        { title: F(`{A} · ${T.ATTACH_NAME[stA]}`), text: shortLine(R.nth(['ATTACH_SHORT', stA], stA === stB ? ord.A : 0)) },
        { title: F(`{B} · ${T.ATTACH_NAME[stB]}`), text: shortLine(R.nth(['ATTACH_SHORT', stB], stA === stB ? ord.B : 0)) },
      ],
    },
    { type: 'p', text: F(R.str(['ATTACH_COMBO', key]), vars) },
    { type: 'callout', tone: m.chase ? 'warn' : 'info', text: F(R.str(['ATTACH_MODE_LINE'])) },
  ];
  out.push({ id: 'pl-attach', title: T.SECTION.lensAttach.title, emoji: T.SECTION.lensAttach.emoji, blocks: attachBlocks });
  return out;
}

// ATTACH_SHORT는 '…편' 같은 명사 끝 말(→ '…편이에요.')이거나, 이미 끝난 문장일 수 있다
function shortLine(t) {
  const s = String(t || '').trim();
  if (!s) return '';
  return /[.!?]$/.test(s) ? s : `${josa(s, '이에요')}.`;
}

/** 사주가 없을 때 안내 (둘 중 한 명만 넣었으면 누구 것만 남았는지까지). k: 변형 번호 밀기(요약 탭 1, 렌즈 탭 0) */
function sajuNoneText(R, sA, sB, names, k = 0) {
  let text = R.nth(['SAJU_NONE'], k);
  if (sA && !sB) text += ` ${fill(R.nth(['SAJU_ONE_MISSING'], k), { X: names.A, Y: names.B })}`;
  if (sB && !sA) text += ` ${fill(R.nth(['SAJU_ONE_MISSING'], k), { X: names.B, Y: names.A })}`;
  return text;
}

function validCode(c) {
  return typeof c === 'string' && /^[EI][NS][FT][JP]$/.test(c) ? c : null;
}

// ───────────── 렌즈: 사주 궁합 ─────────────
function sajuLens(sA, sB, names, mode, seed, R, cardA, cardB) {
  const secs = sA && sB ? safeCall(() => sajuPairSections(sA, sB, names, { mode, seed })) : null;
  let out;
  if (Array.isArray(secs) && secs.length) {
    // 마지막 '사주가 건네는 한마디'에 안내 callout이 이미 있다
    const hasNote = secs.some((x) => x.id === 'sp-tips' && x.blocks.some((b) => b.type === 'callout')) || JSON.stringify(secs).includes('재미');
    out = hasNote ? secs : secs.concat([{
      id: 'ps-note', title: '읽기 전에', emoji: '🔖',
      blocks: [{ type: 'callout', tone: 'info', text: R.str(['SAJU_LENS_NOTE']) }],
    }]);
  } else {
    out = [{
      id: 'ps-none', title: T.SAJU_LENS_NONE_TITLE, emoji: '🔒',
      blocks: [{ type: 'callout', tone: 'info', text: sajuNoneText(R, sA, sB, names) }],
    }];
  }
  // 두 이름의 소리: 생년월일이 없어도 이름은 있으니 사주 유무와 상관없이 붙인다 (한글 이름이 아니면 빈 배열 → 생략)
  const nameSec = nameSection(cardA, cardB, mode, seed, names, R);
  return nameSec ? out.concat([nameSec]) : out;
}

/** '두 이름의 소리' 섹션 (nameMatch.pairNameBlocks). kv의 k·v까지 이름 토큰을 채운다. */
function nameSection(cardA, cardB, mode, seed, names, R) {
  const nA = String((cardA && cardA.nickname) || '').trim();
  const nB = String((cardB && cardB.nickname) || '').trim();
  if (!nA || !nB) return null;
  const blocks = safeCall(() => pairNameBlocks(nA, nB, mode, String(seed)));
  if (!Array.isArray(blocks) || !blocks.length) return null;
  const filled = fillBlocks(blocks, names);
  if (!filled.some((b) => b.type === 'callout')) filled.push({ type: 'callout', tone: 'info', text: R.str(['NAME_NOTE']) });
  return { id: 'ps-name', title: '두 이름의 소리', emoji: '🎵', subtitle: R.str(['NAME_SUBTITLE']), blocks: filled };
}

// 블록 안 글자 칸(text, title, k, v, a, b, tip, note)에 이름 토큰 채우기
const FILL_KEYS = new Set(['text', 'title', 'k', 'v', 'a', 'b', 'tip', 'note', 'label']);
function fillBlocks(x, names) {
  if (Array.isArray(x)) return x.map((y) => fillBlocks(y, names));
  if (x && typeof x === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(x)) o[k] = typeof v === 'string' ? (FILL_KEYS.has(k) ? fill(v, names) : v) : fillBlocks(v, names);
    return o;
  }
  return x;
}

/** 블록에서 보이는 글(kv 사실 표기·결 지도 막대는 빼고) */
function blockTexts(blocks) {
  const out = [];
  for (const b of blocks || []) {
    if (!b || b.type === 'kv' || b.type === 'meter') continue;
    if (typeof b.text === 'string') out.push(b.text);
    if (Array.isArray(b.items)) for (const it of b.items) if (it && typeof it.text === 'string') out.push(it.text);
    for (const k of ['a', 'b', 'tip']) if (typeof b[k] === 'string') out.push(b[k]);
  }
  return out;
}
/** 문장 단위로 쪼개기 (12자 미만 조각은 빼고) */
function sentencesOf(t) {
  return String(t || '').replace(/\*\*/g, '').split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter((x) => x.length >= 12);
}
