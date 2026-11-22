// 원자료(응답·생년월일)로 공개 카드를 다시 계산한다.
// 한 번 한 검사는 다시 하지 않게: 계산 방식이 바뀌어도(integrate.CARD_V) 저장된 응답으로 새 카드를 만든다.
import { scoreAnswers } from './scoring.js';
import { computeSaju, toPublicSaju, seoulYear } from './saju.js';
import { buildCard, CARD_V } from './integrate.js';

/**
 * @param {object} raw  { answers, birth, ... } (본인 원자료)
 * @param {string} nickname
 * @param {string} [createdAt]  예전 카드의 만든 시각. 넘기면 그대로 둬서 같은 사람에게 같은 문장이 나오게 한다.
 * @returns {{ card, raw } | null}
 */
export function cardFromRaw(raw, nickname, createdAt) {
  if (!raw || !raw.answers || !Object.keys(raw.answers).length || !raw.birth) return null;
  const scores = scoreAnswers(raw.answers);
  const sajuFull = computeSaju(raw.birth);
  const sajuPublic = sajuFull ? toPublicSaju(sajuFull) : null;
  if (!sajuPublic) return null;
  const card = buildCard({ nickname, scores, sajuPublic });
  if (createdAt) card.createdAt = createdAt;
  const next = {
    ...raw,
    answers: { ...raw.answers },
    sajuFull: JSON.parse(JSON.stringify(sajuFull)),
    scores,
    savedAt: raw.savedAt || new Date().toISOString(),
    rebuiltAt: new Date().toISOString(),
  };
  return { card, raw: next };
}

/** 이 카드를 지금 계산 방식으로 다시 만들어야 하나
 *  - 계산 판 번호가 낮을 때
 *  - 저장된 '지금의 대운'이 이미 지난 10년일 때(해가 바뀌어 다음 대운으로 넘어감) */
export const needsRebuild = (card) => {
  if (!card || !(Number(card.v) >= CARD_V)) return true;
  const dw = card.saju && card.saju.daewoon;
  try { if (dw && Number(dw.to) < seoulYear()) return true; } catch (e) { /* 연도 계산 실패는 무시 */ }
  return false;
};
