// 오늘의 결 [결 3.6] — 그날의 일진 × 내 사주(공개 카드)
// dailyReading(card, { id, date, name }) → { date, gz, ko, tone, toneLabel, theme, lines[], good, care, act, color, next:[...] } | null
// 공개 카드만 쓴다(일간·일지·용신 오행). 생년월일은 쓰지 않는다. 모둠결에는 넣지 않는다.
import { GAN, ZHI, tenGodOf } from './saju.js';
import { elementGroup, zhiLinks } from './sajuDeep.js';
import { fill, hashStr } from './util/text.js';
import * as D from './copy/dailyText.js';

const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' };
const MOTHER = Object.fromEntries(Object.entries(GEN).map(([a, b]) => [b, a]));

/** 한국 날짜(YYYY-MM-DD) — 기기 시간대와 관계없이 서울 기준 */
export function seoulDate(ms = Date.now(), plusDays = 0) {
  const d = new Date(ms + 9 * 3600000 + plusDays * 86400000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), key: d.toISOString().slice(0, 10) };
}
/** 그날의 일진(간지 한자 두 글자) */
export function dayGanZhi({ y, m, d }) {
  const S = globalThis.Solar;
  if (!S) return null;
  const lu = S.fromYmd(y, m, d).getLunar();
  return lu.getDayGan() + lu.getDayZhi();
}

function toneOf(gz, s) {
  const ys = s.yongsin;
  if (!ys || !ys.element) {
    // 예전 카드(용신 없음): 나를 돕는 기운(인성·비겁)이면 순풍, 누르는 기운이면 쉬어 가기로만
    const g = elementGroup(s.dayElement, ZHI[gz[1]].element);
    return g === '인성' || g === '비겁' ? 'rise' : g === '관성' ? 'save' : 'build';
  }
  const score = (el) => (el === ys.element ? 1 : el === ys.helper || el === MOTHER[ys.element] ? 0.6 : el === ys.burden ? -1 : 0);
  const v = 0.4 * score(GAN[gz[0]].element) + 0.6 * score(ZHI[gz[1]].element);
  return v >= 0.45 ? 'rise' : v <= -0.35 ? 'save' : 'build';
}

export function dailyReading(card, opt = {}) {
  const s = card && card.saju;
  if (!s || !s.dayGan || !s.dayZhi) return null;
  const now = opt.now || Date.now();
  const N = opt.name || '나';
  const pid = opt.id || card.nickname || '';
  const make = (plus) => {
    const date = seoulDate(now, plus);
    const gz = dayGanZhi(date);
    if (!gz) return null;
    const seed = (k) => hashStr(`${pid}|${date.key}|${k}`);
    const one = (arr, k) => (Array.isArray(arr) && arr.length ? arr[seed(k) % arr.length] : '');
    const god = tenGodOf(s.dayGan, gz[0]);
    const G = D.DAY_GOD[god];
    const tone = toneOf(gz, s);
    const link = zhiLinks(gz[1], s.dayZhi).find((l) => D.DAY_LINK[l.type]);
    const yEl = (s.yongsin && s.yongsin.element) || MOTHER[s.dayElement];
    return {
      date: date.key, m: date.m, d: date.d, gz, ko: `${GAN[gz[0]].ko}${ZHI[gz[1]].ko}일`, god,
      tone, toneLabel: D.DAY_TONE[tone].label,
      theme: one(G.theme, 'theme'),
      lines: [one(D.DAY_TONE[tone].lines, 'tone'), link ? one(D.DAY_LINK[link.type], 'link') : ''].filter(Boolean).map((t) => fill(t, { N })),
      good: fill(one(G.good, 'good'), { N }),
      care: fill(one(G.care, 'care'), { N }),
      act: one(D.DAY_ACT[yEl], 'act'),
      color: D.DAY_COLOR[yEl],
    };
  };
  const today = make(0);
  if (!today) return null;
  today.next = [make(1), make(2)].filter(Boolean).map((x) => ({ date: x.date, m: x.m, d: x.d, ko: x.ko, toneLabel: x.toneLabel, tone: x.tone, theme: x.theme }));
  today.note = D.DAY_NOTE;
  return today;
}
