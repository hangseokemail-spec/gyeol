// 결 점 — 여섯 줄을 그어 주역 64괘로 지금 고민을 돌아보기 [결 3.13]
// 뽑는 일은 누구에게나 똑같이 반반이고, 내 성향은 풀이할 때만 쓴다.
import { HEX, ASKS, SAY, ACT, ACT_WHY, ME, ME_ORDER, JOIN } from './copy/jeomText.js';
import { hashStr } from './util/text.js';

export const askOf = (id) => ASKS.find((a) => a.id === id) || null;

/** 한 줄 뽑기: 1 이어진 결, 0 열린 결 */
export function drawLine() {
  const c = globalThis.crypto;
  return c && c.getRandomValues ? c.getRandomValues(new Uint8Array(1))[0] & 1 : (Math.random() < 0.5 ? 1 : 0);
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
  const pair = SAY[ask.id] && SAY[ask.id][q.why];
  // 물러서거나 기다리라는 답 옆에 바로 보낼 말을 두지 않는다
  const hold = stance === 'wait' || (stance === 'close' && ask.id === 'c');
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
    join: ask.id === 'o' ? null : JOIN[`${me.tone}_${stance}`] || null,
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
