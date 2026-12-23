// 결 점의 나무판: 실제 나무 위에 손가락으로 파는 선, 그 선이 여섯 줄로 모이는 움직임 (결 3.13)
// 나무 바닥은 CSS가 깔고, 여기서는 파인 자국만 그린다. 디자인 기준: 디자인팀 시안(2026-12-23)
import { h } from './render.js';

/** 판 좌표. 그림 기록도 이 좌표로 남긴다 */
export const JB = { w: 1024, h: 1400 };
const X0 = 150, X1 = 874, GAP = [438, 586], HALF = 20;
const rowY = (i) => JB.h / 2 + (2.5 - i) * 190; // i=0 맨 아래 줄
const PIECES = 36, MAX = 60, J = 12; // MAX = 한 판에 그릴 수 있는 획

const wood = new Image();
const woodReady = new Promise((ok) => { wood.onload = () => ok(true); wood.onerror = () => ok(false); });
wood.src = 'img/wood-olive.jpg';

const layer = (w, ht) => { const c = document.createElement('canvas'); c.width = w; c.height = ht; return c; };
// 밑그림 판은 한 벌만 만들어 돌려 쓴다
let L = null;
function layersFor(w, ht) {
  if (!L || L.w !== w || L.h !== ht) {
    if (L) for (const c of [L.mask, L.fill, L.under]) c.width = c.height = 0;
    L = { w, h: ht, mask: layer(w, ht), fill: layer(w, ht), under: layer(w, ht), woody: false, base: false, owner: null };
  }
  if (!L.base || (!L.woody && wood.naturalWidth)) {
    L.base = true;
    const u = L.under.getContext('2d');
    u.globalCompositeOperation = 'source-over';
    u.fillStyle = '#F2E2CC';
    u.fillRect(0, 0, w, ht);
    if (wood.complete && wood.naturalWidth) { u.drawImage(wood, 0, 0, w, ht); L.woody = true; }
    u.globalCompositeOperation = 'multiply';
    u.fillStyle = '#7E5637';
    u.fillRect(0, 0, w, ht);
  }
  return L;
}

const wave = (x, s) => Math.sin(x * 0.021 + s * 1.7) * 0.55 + Math.sin(x * 0.057 + s * 3.1) * 0.3 + Math.sin(x * 0.13 + s * 5.3) * 0.15;

function strokePath(c, s, from = 1) {
  c.lineCap = c.lineJoin = 'round';
  c.strokeStyle = '#000';
  for (let i = Math.max(1, from); i < s.length; i++) {
    c.lineWidth = ((s[i][2] || 24) + (s[i - 1][2] || 24)) / 2;
    c.beginPath();
    c.moveTo(s[i - 1][0], s[i - 1][1]);
    c.lineTo(s[i][0], s[i][1]);
    c.stroke();
  }
}
/** 괘 한 줄의 홈: 양 끝이 둥글고 가장자리가 살짝 흔들린다 */
function groove(c, x0, x1, row) {
  const up = [], dn = [], n = Math.round((x1 - x0) / 4);
  for (let k = 0; k <= n; k++) {
    const x = x0 + (x1 - x0) * k / n;
    const e = Math.min(1, Math.max(0, Math.min(x - x0, x1 - x)) / 30);
    const t = Math.sqrt(1 - (1 - e) * (1 - e));
    const y = rowY(row) + wave(x * 0.5, row) * 5;
    up.push([x, y - HALF * t * (1 + 0.05 * wave(x * 0.6, row))]);
    dn.push([x, y + HALF * t * (1 + 0.05 * wave(x * 0.6, row + 9))]);
  }
  c.beginPath();
  for (const p of up.concat(dn.reverse())) c.lineTo(p[0], p[1]);
  c.closePath();
  c.fillStyle = '#000';
  c.fill();
}
const drawHex = (c, key) => [...key].forEach((v, i) => (v === '1' ? [[X0, X1]] : [[X0, GAP[0]], [GAP[1], X1]]).forEach(([a, b]) => groove(c, a, b, i)));

/** mask에 그린 모양대로 파인 자국을 얹는다. r = 다시 그릴 자리(화소) */
function carve(cv, r, lite = false) {
  const { mask, fill, under, w, h: ht } = layersFor(cv.width, cv.height);
  const [x, y, rw, rh] = r || [0, 0, w, ht];
  if (rw <= 0 || rh <= 0) return;
  const S = w / JB.w;
  const c = cv.getContext('2d'), f = fill.getContext('2d');
  const clip = (q) => { q.save(); q.setTransform(1, 0, 0, 1, 0, 0); q.beginPath(); q.rect(x, y, rw, rh); q.clip(); };
  const paint = (make, alpha = 1) => { clip(f); f.clearRect(x, y, rw, rh); make(f); f.restore(); c.globalAlpha = alpha; c.drawImage(fill, 0, 0); c.globalAlpha = 1; };
  clip(c);
  c.clearRect(x, y, rw, rh);
  // 아래 모서리에 걸린 빛
  paint((q) => { q.drawImage(mask, 0, 2.4 * S); q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(255, 243, 220, 0.75)'; q.fillRect(x, y, rw, rh); });
  // 같은 나무의 짙은 속
  paint((q) => { q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(under, 0, 0); });
  // 위 모서리 안쪽 그림자 세 겹
  for (const [ox, oy, a] of lite ? [[2, 5, 0.6]] : [[1, 2.5, 0.42], [2, 5, 0.3], [2.5, 8, 0.2]]) {
    paint((q) => { q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(mask, ox * S, oy * S); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#2A1404'; q.fillRect(x, y, rw, rh); }, a);
  }
  c.restore();
}
/** 모양을 새로 그려 판에 파낸다 */
function engrave(cv, draw, lite = false) {
  const l = layersFor(cv.width, cv.height);
  l.owner = cv; // 밑그림 판은 함께 쓰므로 누구 그림이 올라 있는지 적어 둔다
  const m = l.mask.getContext('2d');
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.clearRect(0, 0, cv.width, cv.height);
  m.setTransform(cv.width / JB.w, 0, 0, cv.height / JB.h, 0, 0);
  draw(m);
  carve(cv, null, lite);
}

/** 나무판. key: 여섯 줄(아래에서 위로), strokes: 내가 그린 그림, grain: 그 사람의 결 무늬(svg 글) */
export function makeBoard({ grain = '', key = '', strokes = null } = {}) {
  const small = window.innerWidth < 700;
  const scale = small ? 0.75 : 1;
  const face = (cls) => h('canvas', { class: cls, width: JB.w * scale, height: JB.h * scale });
  const mine = face('jl-mine'), hex = face('jl');
  const el = h('div', { class: 'jboard' },
    h('div', { class: 'jboard-art', svg: grain }), mine, hex);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', key ? '여섯 줄 괘가 새겨진 나무판' : '그림을 그리는 나무판');
  const draw = () => {
    if (strokes) engrave(mine, (m) => strokes.forEach((s) => strokePath(m, s)));
    if (key) engrave(hex, (m) => drawHex(m, key));
  };
  draw();
  const board = { el, mine, hex, redraw: draw };
  if (!wood.naturalWidth) woodReady.then((ok) => { if (ok && el.isConnected) board.redraw(); });
  return board;
}

/** 손가락으로 판다. onChange(획 목록)는 획이 늘거나 끝날 때 불린다 */
export function drawable(board, onChange) {
  const { el, mine } = board;
  const strokes = [];
  let cur = null, off = false;
  const maxW = () => (el.clientWidth > 420 ? 27 : 36);
  const S = mine.width / JB.w;
  const all = () => engrave(mine, (m) => strokes.forEach((s) => strokePath(m, s)));
  const pos = (e, b) => [Math.max(6, Math.min(JB.w - 6, (e.clientX - b.left) / b.width * JB.w)), Math.max(6, Math.min(JB.h - 6, (e.clientY - b.top) / b.height * JB.h))];
  const patch = (from) => { // 방금 그은 자리만 다시 판다
    const l = layersFor(mine.width, mine.height);
    if (l.owner !== mine) { all(); return; } // 다른 판의 그림이 남아 있으면 처음부터 다시
    const m = l.mask.getContext('2d');
    m.setTransform(S, 0, 0, S, 0, 0);
    strokePath(m, cur, from);
    let a = Infinity, b = Infinity, c = 0, d = 0;
    for (const [x, y] of cur.slice(Math.max(0, from - 1))) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
    const x = Math.max(0, Math.floor((a - 34) * S)), y = Math.max(0, Math.floor((b - 34) * S));
    carve(mine, [x, y, Math.min(mine.width, Math.ceil((c + 34) * S)) - x, Math.min(mine.height, Math.ceil((d + 34) * S)) - y]);
  };
  const end = (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    if (cur.length < 2) strokes.splice(strokes.indexOf(cur), 1);
    cur = null;
    onChange(strokes, false);
  };
  el.addEventListener('pointerdown', (e) => {
    if (cur && e.isPrimary) end({ pointerId: cur.id }); // 끝났다는 소식을 놓친 획
    if (off || cur || strokes.length >= MAX) return;
    e.preventDefault();
    const b = el.getBoundingClientRect();
    cur = [[...pos(e, b), maxW() * 0.8]];
    cur.id = e.pointerId; cur.t = e.timeStamp; cur.box = `${b.width}|${b.left}`;
    strokes.push(cur);
    try { el.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    onChange(strokes, true);
  });
  el.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const from = cur.length, b = el.getBoundingClientRect(), W = maxW();
    if (cur.box !== `${b.width}|${b.left}`) { end(e); return; } // 그리다 화면을 돌리면 거기서 획을 끝낸다
    const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const v of evs.length ? evs : [e]) {
      const [x, y] = pos(v, b), q = cur[cur.length - 1];
      const d = Math.hypot(x - q[0], y - q[1]);
      if (d < 4) continue;
      const speed = d / Math.max(4, v.timeStamp - cur.t);
      cur.t = v.timeStamp;
      const w = q[2] + (W * (1 - 0.42 * Math.min(1, speed / 3.2)) - q[2]) * 0.22; // 천천히 굵게, 빠르면 가늘게
      const n = Math.ceil(d / 9);
      for (let k = 1; k <= n; k++) cur.push([q[0] + (x - q[0]) * k / n, q[1] + (y - q[1]) * k / n, q[2] + (w - q[2]) * k / n]);
    }
    if (cur.length > from) patch(from);
  });
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  board.redraw = all;
  return {
    strokes,
    clear() { strokes.length = 0; cur = null; all(); onChange(strokes, false); },
    add(s) { strokes.push(s); all(); },
    stop() { off = true; cur = null; },
  };
}
/** 그리기 어려운 분께 대신 그려 주는 소용돌이 */
export function spiral() {
  const r0 = Math.random() * 6.3, turns = 2.2 + Math.random() * 1.6, out = [];
  for (let i = 0; i <= 260; i++) { const u = i / 260, a = r0 + u * turns * 6.283; out.push([JB.w / 2 + Math.cos(a) * u * 330, JB.h / 2 + Math.sin(a) * u * 400, 24]); }
  return out;
}

/** 그림을 서른여섯 조각으로 나눈다(획이 더 많으면 열두 개씩 늘린다). 따로 그은 획끼리는 잇지 않는다. 아래쪽 조각부터 */
export function piecesOf(strokes) {
  const S = strokes.filter((s) => s.length > 1).map((s) => {
    const at = [0];
    for (let i = 1; i < s.length; i++) at.push(at[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1]));
    return { s, at, len: at[at.length - 1], n: 1 };
  }).filter((o) => o.len > 0).sort((a, b) => b.len - a.len).slice(0, MAX);
  if (!S.length) return [];
  const total = Math.max(PIECES, Math.ceil(S.length / 12) * 12);
  for (let k = S.length; k < total; k++) S.reduce((a, b) => (b.len / b.n > a.len / a.n ? b : a)).n++;
  const out = [];
  for (const { s, at, len, n } of S) {
    let c = 0;
    const pick = (d) => { while (c < at.length - 2 && at[c + 1] < d) c++; const t = Math.min(1, (d - at[c]) / ((at[c + 1] - at[c]) || 1)); return [0, 1, 2].map((q) => (s[c][q] || 24) + ((s[c + 1][q] || 24) - (s[c][q] || 24)) * t); };
    for (let i = 0; i < n; i++) {
      c = 0;
      const p = [];
      for (let k = 0; k < J; k++) p.push(pick(len * (i + k / (J - 1)) / n));
      if (p[0][0] > p[J - 1][0]) p.reverse();
      out.push({ p, x: p.reduce((a, v) => a + v[0], 0), y: p.reduce((a, v) => a + v[1], 0) });
    }
  }
  return out.sort((a, b) => b.y - a.y);
}

/** 조각이 굵기를 지킨 채 제 줄로 간다. 0.3초 머문 뒤 아래 줄부터, 모두 1.72초. 두드리면 바로 끝난다 */
export function settle(board, strokes, key) {
  const { el, mine } = board;
  const P = piecesOf(strokes);
  const row = P.length / 6, half = row / 2;
  board.redraw = () => {}; // 움직이는 동안에는 다음 장면이 그린다
  for (let i = 0; i < 6; i++) {
    const solid = key[i] === '1';
    P.slice(i * row, (i + 1) * row).sort((a, b) => a.x - b.x).forEach((o, k) => {
      const [a, z] = solid ? [X0 + 18, X1 - 18] : k < half ? [X0 + 18, GAP[0] - 18] : [GAP[1] + 18, X1 - 18];
      const n = solid ? row : half, q = solid ? k : k % half, step = (z - a) / n;
      o.row = i;
      o.to = o.p.map((_, j) => { const x = a + step * (q + j / (J - 1)); return [x, rowY(i) + wave(x * 0.5, i) * 5, HALF * 1.95]; });
    });
  }
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
  let skip = false;
  const onTap = () => { skip = true; };
  el.addEventListener('pointerdown', onTap);
  return new Promise((done) => {
    const t0 = performance.now();
    let frames = 0, first = 0, lite = false; // 느린 기기에서는 그림자를 한 겹만
    const step = (now) => {
      const t = (now - t0) / 1000;
      if (t >= 1.72 || skip || !el.isConnected) {
        el.removeEventListener('pointerdown', onTap);
        engrave(mine, (m) => drawHex(m, key));
        done();
        return;
      }
      if (t > 0.3) {
        if (!frames++) first = now;
        if (frames === 7 && (now - first) / 6 > 26) lite = true;
        engrave(mine, (m) => P.forEach((o) => {
          const k = ease(Math.max(0, Math.min(1, (t - 0.3 - o.row * 0.1) / 0.78)));
          strokePath(m, o.p.map((p, j) => [0, 1, 2].map((q) => p[q] + (o.to[j][q] - p[q]) * k)));
        }), lite);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** 지난 기록에 붙는 작은 그림 */
export const thumbSvg = (ink) => `<svg viewBox="0 0 ${JB.w} ${JB.h}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="44" d="${ink.map((k) => k.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')).join('')}"/></svg>`;
