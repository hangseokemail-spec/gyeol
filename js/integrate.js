// 통합 엔진: 성격검사 점수 + 사주 특징 → 공개용 결 카드
// 숫자(dims)는 측정 렌즈(문항 응답)로만 계산하고, 사주는 비교용 표식(sajuMarks)으로만 쓴다.
import { clamp, level } from './util/text.js';

export const DIMS = [
  { id: 'energy',   label: '에너지 방향', left: '혼자 충전',   right: '함께 충전',   emoji: '🔋', saju: 'E' },
  { id: 'emotion',  label: '마음 날씨',   left: '잔잔한 호수', right: '출렁이는 바다', emoji: '🌦️', saju: 'N' },
  { id: 'warmth',   label: '관계 온도',   left: '쿨한 직진',   right: '다정한 배려', emoji: '🫶', saju: 'A' },
  { id: 'order',    label: '일하는 리듬', left: '즉흥 재즈',   right: '계획 오케스트라', emoji: '🎼', saju: 'C' },
  { id: 'openness', label: '호기심',     left: '검증된 길',   right: '새로운 길',   emoji: '🧭', saju: 'O' },
  { id: 'distance', label: '관계 거리',   left: '바짝 가까이', right: '적당한 거리', emoji: '📏', saju: 'D' },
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
 * 공개 카드 만들기
 * @param {{nickname:string, scores:object, sajuPublic:object|null}} p
 *   scores = scoring.scoreAnswers() 결과, sajuPublic = saju.toPublicSaju() 결과
 */
export function buildCard({ nickname, scores, sajuPublic }) {
  const { big5, axes, attach } = scores;
  const card = {
    v: 1,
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
