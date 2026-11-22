// 결 — 채점
// scoreAnswers(answers) → SPEC 3-2 형식
//   answers = { q01: 1~5, q02: 1~5, ... } (미응답 문항은 빠져 있어도 됨)
// 규칙
//   - sign -1 문항은 6 - 응답값으로 뒤집는다.
//   - 키별 평균 → (평균 - 1) / 4 * 100 → 반올림 정수 (0~100).
//   - 응답이 하나도 없는 키는 50.
//   - 1~5 정수가 아닌 값, 모르는 문항 id는 무시한다.
//   - clarity = |axis - 50| * 2 (반올림한 axis 기준이라 늘 정수)
import { ITEMS } from './questions.js';

export const BIG5_KEYS = ['E', 'A', 'C', 'N', 'O'];
export const AXIS_KEYS = ['EI', 'SN', 'TF', 'JP'];
export const ATTACH_KEYS = ['ANX', 'AVO'];
export const KEYS = [...BIG5_KEYS, ...AXIS_KEYS, ...ATTACH_KEYS];

/** 키별 한국어 이름 (원자료 화면 등에서 쓰기 좋게) */
export const KEY_LABELS = {
  E: '사교성',
  A: '우호성',
  C: '성실성',
  N: '정서 반응성',
  O: '개방성',
  EI: '에너지 방향',
  SN: '정보를 보는 눈',
  TF: '결정의 기준',
  JP: '생활 리듬',
  ANX: '관계 불안',
  AVO: '관계 회피',
};

/** 키가 어느 갈래인지: 'big5' | 'axes' | 'attach' */
export const KEY_GROUP = Object.fromEntries([
  ...BIG5_KEYS.map((k) => [k, 'big5']),
  ...AXIS_KEYS.map((k) => [k, 'axes']),
  ...ATTACH_KEYS.map((k) => [k, 'attach']),
]);

/** 응답값을 1~5 정수로 (아니면 null) */
function toValue(v) {
  if (v == null || typeof v === 'boolean' || v === '') return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 1 && n <= 5 ? n : null;
}

/** 평균(1~5) → 0~100 정수 */
const toScore = (mean) => (mean == null ? 50 : Math.round(((mean - 1) / 4) * 100));

/**
 * 키별 채점 세부 (원자료 화면용)
 * @returns {{ [key]: { label, group, answered, total, mean:number|null, score:number,
 *                      items:[{ id, text, sign, value:number|null, scored:number|null }] } }}
 */
export function scoreDetails(answers, items = ITEMS) {
  const src = answers && typeof answers === 'object' ? answers : {};
  const out = {};
  for (const k of KEYS) {
    out[k] = { label: KEY_LABELS[k], group: KEY_GROUP[k], answered: 0, total: 0, mean: null, score: 50, items: [] };
  }
  const sums = {};
  for (const it of items) {
    const d = out[it.key];
    if (!d) continue;
    d.total += 1;
    const value = Object.prototype.hasOwnProperty.call(src, it.id) ? toValue(src[it.id]) : null;
    const scored = value == null ? null : it.sign === -1 ? 6 - value : value;
    d.items.push({ id: it.id, text: it.text, sign: it.sign, value, scored });
    if (scored != null) {
      d.answered += 1;
      sums[it.key] = (sums[it.key] || 0) + scored;
    }
  }
  for (const k of KEYS) {
    const d = out[k];
    if (d.answered > 0) {
      d.mean = sums[k] / d.answered;
      d.score = toScore(d.mean);
    }
  }
  return out;
}

/**
 * 응답 → 채점 결과 (SPEC 3-2)
 * @returns {{ big5:{E,A,C,N,O}, axes:{EI,SN,TF,JP}, attach:{ANX,AVO},
 *             clarity:{EI,SN,TF,JP}, meta:{answered,total} }}
 */
export function scoreAnswers(answers, items = ITEMS) {
  const det = scoreDetails(answers, items);
  const pickScores = (keys) => Object.fromEntries(keys.map((k) => [k, det[k].score]));
  const axes = pickScores(AXIS_KEYS);
  const clarity = Object.fromEntries(AXIS_KEYS.map((k) => [k, Math.round(Math.abs(axes[k] - 50) * 2)]));
  let answered = 0;
  for (const k of KEYS) answered += det[k].answered;
  return {
    big5: pickScores(BIG5_KEYS),
    axes,
    attach: pickScores(ATTACH_KEYS),
    clarity,
    meta: { answered, total: items.length },
  };
}
