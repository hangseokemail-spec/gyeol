// 서로 채워 주는 기운: 모임에서 나에게 모자란 기운을 누가 넉넉히 가졌는지 [결 3.16]
// 공개 카드의 용신(나를 살리는 기운)·희신(그 기운을 키우는 기운)·기신과 오행 비율만 쓴다. 새로 저장하는 값은 없다.
import { fill, hashStr } from './util/text.js';
import { FILL_ME, FILL_OTHER, FILL_NONE } from './copy/fillText.js';

export const EL_WORD = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
export const EL_GIVES = { 목: '먼저 시작하고 북돋우는 힘', 화: '분위기를 데우고 표현하는 힘', 토: '한결같이 받쳐 주는 힘', 금: '정리하고 결정을 돕는 힘', 수: '들어 주고 쉬게 하는 힘' };
const RICH = 24; // 오행 비율(합 100)이 이만큼이면 넉넉하다고 본다

const has = (s, el) => s.dayElement === el || ((s.elements || {})[el] || 0) >= RICH;
const force = (s, el) => ((s.elements || {})[el] || 0) + (s.dayElement === el ? 28 : 0);

/**
 * @param {{id:string, nick:string, card:object}[]} list
 * @param {string|null} meId
 * @returns {{rows:object[], none:object[], hub:object|null, skipped:number}|null}
 */
export function groupFill(list, meId = null, nim = (x) => `${x} 님`) {
  const M = (list || []).filter((x) => x && x.card && x.card.saju && x.card.saju.yongsin && x.card.saju.yongsin.element);
  if (M.length < 2) return null;
  const seed = M.map((x) => x.id).sort().join('|');
  const said = new Set();
  const one = (arr, k) => { const h = hashStr(`${seed}|${k}`); for (let i = 0; i < arr.length; i++) { const t = arr[(h + i) % arr.length]; if (!said.has(t)) { said.add(t); return t; } } return arr[h % arr.length]; };
  const given = {};
  const find = (a, el) => {
    const burden = a.card.saju.yongsin.burden;
    let best = null, bv = -Infinity;
    for (const b of M) {
      if (b.id === a.id || !has(b.card.saju, el)) continue;
      // 한 사람에게 몰리지 않게, 그리고 나를 누르는 기운을 타고난 사람은 뒤로
      const v = force(b.card.saju, el) - (given[b.id] || 0) * 14 - (b.card.saju.dayElement === burden ? 22 : 0);
      if (v > bv) { bv = v; best = b; }
    }
    return best;
  };
  // 나부터, 그다음은 이름 차례
  const order = [...M].sort((p, q) => (q.id === meId) - (p.id === meId) || String(p.nick).localeCompare(String(q.nick), 'ko'));
  const rows = [], alone = {};
  for (const a of order) {
    const need = a.card.saju.yongsin.element, helper = a.card.saju.yongsin.helper;
    let b = find(a, need), el = need;
    if (!b && helper) { b = find(a, helper); el = helper; }
    if (!b) { (alone[need] ||= []).push(a); continue; }
    given[b.id] = (given[b.id] || 0) + 1;
    const me = a.id === meId;
    rows.push({ a, b, need, el, me, via: el !== need, text: fill(one((me ? FILL_ME : FILL_OTHER)[el], `${a.id}|${el}|${me}`), { A: nim(a.nick), B: nim(b.nick) }) });
  }
  const none = Object.entries(alone).map(([el, who]) => ({ el, who, text: one(FILL_NONE[el], `none|${el}`) }));
  const top = Object.entries(given).sort((p, q) => q[1] - p[1]);
  const hub = top.length && top[0][1] >= (M.length > 6 ? 3 : 2) && (!top[1] || top[1][1] < top[0][1]) ? { who: M.find((x) => x.id === top[0][0]), n: top[0][1] } : null;
  return { rows, none, hub, skipped: (list || []).length - M.length };
}
