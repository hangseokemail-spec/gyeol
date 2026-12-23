// 결 점 — 마음대로 그린 선으로 주역 64괘로 지금 고민을 돌아보기 [결 3.13]
// 어느 괘든 나올 기회는 누구에게나 같고, 내 성향은 풀이할 때만 쓴다.
import { HEX, ASKS, SAY, ACT, ACT_WHY, ME, ME_ORDER, JOIN, JOIN_ONLY } from './copy/jeomText.js';
import { SAY_TURN } from './copy/jeomMore.js';
import { hashStr } from './util/text.js';

export const askOf = (id) => ASKS.find((a) => a.id === id) || null;

/** 그린 선 → 여섯 줄. 그린 자리와 때를 섞어 정하므로 같은 그림을 두 번 그려도 다르고, 어느 괘든 나올 기회가 같다 */
export function linesFrom(strokes, now = Date.now()) {
  let s = `${now}|${typeof performance === 'object' ? performance.now() : 0}|`;
  for (const k of strokes) for (const [x, y] of k) s += `${Math.round(x * 10)},${Math.round(y * 10)};`;
  let out = '';
  for (let i = 0; i < 6; i++) out += String((hashStr(`${i}|${s}`) >>> 9) & 1);
  return out;
}

/** 기록에 남길 만큼만 솎은 그림 */
export function thinStrokes(strokes, max = 220) {
  const n = strokes.reduce((a, k) => a + k.length, 0);
  const step = Math.max(1, Math.ceil(n / max));
  return strokes.map((k) => k.filter((_, i) => i % step === 0 || i === k.length - 1).map(([x, y, w = 24]) => [Math.round(x), Math.round(y), Math.round(w)])).filter((k) => k.length > 1);
}

/** 이 물음에서 가장 눈에 띄는 내 성향 하나 */
function meLine(dims, ask) {
  const order = ME_ORDER[ask];
  if (!order || !dims) return null;
  let best = null;
  order.forEach((id, i) => {
    const v = Number(dims[id]);
    if (!Number.isFinite(v)) return;
    const w = Math.abs(v - 50) - i * 3;
    if (Math.abs(v - 50) >= 8 && (!best || w > best.w)) best = { w, id, high: v > 50 };
  });
  return best ? ME[best.id][ask][best.high ? 1 : 0] : null;
}

/**
 * 풀이
 * @param {string} key  아래에서 위로 여섯 줄 ('111010')
 * @param {{ask:string, who?:string, why?:string, a?:string, b?:string}} q
 * @param {{dims?:object, tone?:string}} me
 */
export function readJeom(key, q, me = {}) {
  const x = HEX[key];
  const ask = askOf(q.ask);
  if (!x || !ask) return null;
  const stance = x.turn[ask.id] || x.stance;
  const acts = ACT[ask.id][stance];
  const pair = SAY_TURN[ask.id] ? (SAY_TURN[`${ask.id}_${q.why}`] || SAY_TURN[ask.id])[stance] : SAY[ask.id] && SAY[ask.id][q.why];
  // 물러서거나 기다리라는 답 옆에 바로 보낼 말을 두지 않는다
  const hold = !SAY_TURN[ask.id] && (stance === 'wait' || (stance === 'close' && /^[cp]$/.test(ask.id)));
  return {
    hex: x,
    ask,
    stance,
    answer: x.says[ask.id],
    img: x.img,
    mean: x.mean,
    me: meLine(me.dims, ask.id),
    act: (/^(go|soft)$/.test(stance) && ACT_WHY[ask.id] && ACT_WHY[ask.id][q.why]) || acts[hashStr(key + ask.id) % acts.length],
    say: pair ? pair[q.who === 'out' ? 1 : 0] : null,
    sayHead: hold ? '나중에 꺼낼 때 쓸 말' : '이렇게 말해 봐요',
    over: x.over,
    join: JOIN_ONLY[ask.id] && !JOIN_ONLY[ask.id].includes(stance) ? null : JOIN[`${me.tone}_${stance}`] || null,
  };
}

// ---------- 기록: 이 기기에만, 사람마다 따로 ----------
const KEY = (id) => `gyeol.jeom.${id}`;
const MAX = 60;
export function loadJeom(id) {
  try { const v = JSON.parse(localStorage.getItem(KEY(id))); return Array.isArray(v) ? v : []; } catch { return []; }
}
function save(id, list) { try { localStorage.setItem(KEY(id), JSON.stringify(list.slice(0, MAX))); } catch { /* 저장 불가 환경 */ } }
export function putJeom(id, rec) {
  save(id, [rec, ...loadJeom(id).filter((r) => r.at !== rec.at)].sort((a, b) => b.at - a.at));
}
export function dropJeom(id, at) { save(id, loadJeom(id).filter((r) => r.at !== at)); }
/** 같은 날 같은 고민인지 */
export const sameAsk = (r, q, day) => r.day === day && ['ask', 'who', 'why', 'a', 'b'].every((k) => (r.q[k] || '') === (q[k] || ''));
