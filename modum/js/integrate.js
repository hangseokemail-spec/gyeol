// 통합 엔진: 성격검사 점수 + 사주 특징 → 공개용 결 카드
// 숫자(dims)는 측정 렌즈(문항 응답)로만 계산하고, 사주는 비교용 표식(sajuMarks)으로만 쓴다.
import { clamp, level } from './util/text.js';

export const DIMS = [
  { id: 'energy',   label: '에너지 방향', left: '혼자 충전',   right: '함께 충전',   emoji: '🔋', saju: 'E', hint: '사람들과 있을 때 힘이 나는지, 혼자 있을 때 힘이 나는지' },
  { id: 'emotion',  label: '마음 날씨',   left: '잔잔한 호수', right: '출렁이는 바다', emoji: '🌦️', saju: 'N', hint: '일이 생겼을 때 마음이 얼마나 크게 움직이는지' },
  { id: 'warmth',   label: '배려심',     left: '쿨한 직진',   right: '다정한 배려', emoji: '🫶', saju: 'A', hint: '사람을 대할 때 솔직함과 다정함 중 어느 쪽이 먼저 나오는지' },
  { id: 'order',    label: '일하는 리듬', left: '즉흥 재즈',   right: '계획 오케스트라', emoji: '🎼', saju: 'C', hint: '일을 미리 계획해서 하는지, 그때그때 하는지' },
  { id: 'openness', label: '호기심',     left: '검증된 길',   right: '새로운 길',   emoji: '🧭', saju: 'O', hint: '익숙한 방법과 새로운 방법 중 어느 쪽에 끌리는지' },
  { id: 'distance', label: '거리 두기',   left: '바짝 가까이', right: '적당한 거리', emoji: '📏', saju: 'D', hint: '가까운 사이에서도 내 시간과 공간이 얼마나 필요한지' },
];

const r = (v) => Math.round(clamp(v));

/** 측정 점수로 6개 통합 차원을 만든다 */
export function measuredDims(big5, axes, attach) {
  return {
    energy: r(0.6 * big5.E + 0.4 * axes.EI),
    emotion: r(0.7 * big5.N + 0.3 * attach.ANX),
    warmth: r(0.6 * big5.A + 0.4 * axes.TF),
    order: r(0.6 * big5.C + 0.4 * (100 - axes.JP)),
    openness: r(0.6 * big5.O + 0.4 * axes.SN),
    distance: r(0.75 * attach.AVO + 0.25 * (100 - big5.A)),
  };
}

/** 사주 성향(traits)을 6개 차원 표식으로 옮긴다 (해석용, 점수에는 반영하지 않음) */
export function sajuMarks(saju) {
  if (!saju || !saju.traits) return null;
  const t = saju.traits;
  return {
    energy: r(t.E), emotion: r(t.N), warmth: r(t.A),
    order: r(t.C), openness: r(t.O), distance: r(t.D),
  };
}

/** 16유형 코드: 성향 문항(axes) 기준, 정확히 50이면 5요인 점수로 결정 */
export function typeCode(axes, big5) {
  const pickL = (v, tie, hi, lo) => (v > 50 ? hi : v < 50 ? lo : (tie >= 50 ? hi : lo));
  return (
    pickL(axes.EI, big5.E, 'E', 'I') +
    pickL(axes.SN, big5.O, 'N', 'S') +
    pickL(axes.TF, big5.A, 'F', 'T') +
    pickL(axes.JP, 100 - big5.C, 'P', 'J')
  );
}

/** 세 거울 비교: 차원별로 성격검사·16유형·사주가 같은 쪽을 가리키는지 */
export function mirrors(card) {
  const { big5, axes, saju } = card;
  const marks = sajuMarks(saju);
  const pairs = {
    energy: [big5.E, axes.EI],
    warmth: [big5.A, axes.TF],
    order: [big5.C, 100 - axes.JP],
    openness: [big5.O, axes.SN],
    emotion: [big5.N, null],
  };
  const side = (v) => (v == null ? null : level(v, 45, 55));
  const out = [];
  for (const d of DIMS) {
    if (!(d.id in pairs)) continue;
    const [test, type] = pairs[d.id];
    const saj = marks ? marks[d.id] : null;
    const sides = [side(test), side(type), side(saj)].filter((s) => s && s !== 'mid');
    const vals = [test, type, saj].filter((v) => v != null);
    let verdict;
    if (sides.length === 0) verdict = '비슷';
    else if (sides.every((s) => s === sides[0])) verdict = vals.length >= 2 && sides.length >= 2 ? '일치' : '비슷';
    else verdict = '어긋남';
    out.push({ id: d.id, label: d.label, left: d.left, right: d.right, test: r(test), type: type == null ? null : r(type), saju: saj, verdict });
  }
  return out;
}

/**
 * 카드 계산 방식의 판 번호. 채점·통합 계산을 바꾸면 올린다.
 * 각자 자기 결을 열 때 카드의 v가 이보다 낮으면 원자료(응답·생년월일)로 다시 계산해 저장한다 → 검사를 다시 할 필요가 없다.
 */
export const CARD_V = 3; // 2: 사주 계산 바로잡음(절입 경계·한국 음력·대운 해·일주 표기, 2026-11-22) · 3: 공개 사주에 용신 오행(결 3.6)

/**
 * 공개 카드 만들기
 * @param {{nickname:string, scores:object, sajuPublic:object|null}} p
 *   scores = scoring.scoreAnswers() 결과, sajuPublic = saju.toPublicSaju() 결과
 */
export function buildCard({ nickname, scores, sajuPublic }) {
  const { big5, axes, attach } = scores;
  const card = {
    v: CARD_V,
    nickname: String(nickname || '').trim().slice(0, 12) || '익명',
    createdAt: new Date().toISOString(),
    big5: { ...big5 },
    axes: { ...axes },
    clarity: scores.clarity ? { ...scores.clarity } : undefined,
    code: typeCode(axes, big5),
    attach: { ...attach },
    dims: measuredDims(big5, axes, attach),
    saju: sajuPublic || null,
  };
  return card;
}
