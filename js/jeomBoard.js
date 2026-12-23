// 결 점의 나무판: 실제 나무 위에 손가락으로 파는 선, 그 선이 여섯 줄로 모이는 움직임 (결 3.13.3)
// 손이 닿는 순간부터 가벼운 선만 바로 긋는다. 무거운 파인 자국(carve)은 여섯 줄이 다 모인 뒤 한 번만 입힌다(석스님: "즉각 바로바로").
// 디자인 기준: 디자인팀 시안(2026-12-23)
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
    L = { w, h: ht, mask: layer(w, ht), fill: layer(w, ht), under: layer(w, ht), woody: false, base: false };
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

/** mask에 그린 모양대로 파인 자국을 얹는다. 무거우니 움직이는 동안에는 부르지 않는다 */
function carve(cv) {
  const { mask, fill, under, w, h: ht } = layersFor(cv.width, cv.height);
  const S = w / JB.w;
  const c = cv.getContext('2d'), f = fill.getContext('2d');
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, ht);
  const paint = (make, alpha = 1) => { f.globalCompositeOperation = 'source-over'; f.clearRect(0, 0, w, ht); make(f); c.globalAlpha = alpha; c.drawImage(fill, 0, 0); c.globalAlpha = 1; };
  // 아래 모서리에 걸린 빛
  paint((q) => { q.drawImage(mask, 0, 2.4 * S); q.globalCompositeOperation = 'source-in'; q.fillStyle = 'rgba(255, 243, 220, 0.75)'; q.fillRect(0, 0, w, ht); });
  // 같은 나무의 짙은 속
  paint((q) => { q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'source-in'; q.drawImage(under, 0, 0); });
  // 위 모서리 안쪽 그림자 세 겹
  for (const [ox, oy, a] of [[1, 2.5, 0.42], [2, 5, 0.3], [2.5, 8, 0.2]]) {
    paint((q) => { q.drawImage(mask, 0, 0); q.globalCompositeOperation = 'destination-out'; q.drawImage(mask, ox * S, oy * S); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#2A1404'; q.fillRect(0, 0, w, ht); }, a);
  }
}
/** 모양을 새로 그려 판에 파낸다 */
function engrave(cv, draw) {
  const l = layersFor(cv.width, cv.height);
  const m = l.mask.getContext('2d');
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.clearRect(0, 0, cv.width, cv.height);
  m.setTransform(cv.width / JB.w, 0, 0, cv.height / JB.h, 0, 0);
  draw(m);
  carve(cv);
}

// 가벼운 파인 선: 밝은 아래 모서리, 어두운 위 모서리, 속을 차례로 긋는다 [색, 옆으로, 아래로, 가늘게]
const LIGHT = [['rgba(255, 243, 220, 0.75)', 0, 2.4, 0], ['#3A2010', 0, 0, 0], ['#6B4226', 0.8, 2.6, 5]];
function lightPath(c, pts, w, [color, ox, oy, thin]) {
  c.strokeStyle = color;
  c.lineWidth = Math.max(4, w - thin);
  c.beginPath();
  c.moveTo(pts[0][0] + ox - 0.1, pts[0][1] + oy); // 점 하나만 있어도 둥근 자국이 남게
  for (const q of pts) c.lineTo(q[0] + ox, q[1] + oy);
  c.stroke();
}
function lightPen(cv) {
  const c = cv.getContext('2d');
  c.setTransform(cv.width / JB.w, 0, 0, cv.height / JB.h, 0, 0);
  c.lineCap = c.lineJoin = 'round';
  return c;
}
/** 방금 늘어난 토막만 긋는다. 속은 앞 토막을 조금 되짚어 이음매를 덮는다 */
function lightTail(c, s, from) {
  LIGHT.forEach((look, n) => lightPath(c, s.slice(Math.max(0, from - 1 - n * 3)), s[s.length - 1][2], look));
}
/** 그림 한 장. 획마다 굵기가 바뀌므로 짧게 나눠 긋는다 */
function lightInk(cv, strokes) {
  const c = lightPen(cv);
  c.clearRect(0, 0, JB.w, JB.h);
  for (const look of LIGHT) for (const s of strokes) for (let i = 0; i === 0 || i < s.length - 1; i += 4) { const t = s.slice(i, i + 5); lightPath(c, t, t[t.length - 1][2] || 24, look); }
}
/** 조각 여럿을 한 번에. list = [점들, 굵기] */
function lightAll(cv, list) {
  const c = lightPen(cv);
  c.clearRect(0, 0, JB.w, JB.h);
  for (const look of LIGHT) for (const [pts, w] of list) lightPath(c, pts, w, look);
}

// 나무 바닥(사진 + 결 무늬 + 빛)은 한 장으로 구워 둔다. 섞기 효과를 화면에 남기면 선을 그을 때마다 바닥까지 다시 섞는다
let baked = null, baking = null;
/** 고민을 고르는 화면에서 이미 굽기 시작하므로 그리는 동안에는 대개 끝나 있다 */
function prepareBase(grain, w, ht) {
  if (!baking || baking.grain !== grain || baking.w !== w) baking = { grain, w, job: bakeBase(grain, w, ht) };
  return baking.job;
}
async function bakeBase(grain, w, ht) {
  const art = new Image();
  const ok = await Promise.all([woodReady, new Promise((done) => {
    art.onload = () => done(true);
    art.onerror = () => done(false);
    const box = document.createElement('div');
    box.innerHTML = grain;
    const svg = box.querySelector('svg');
    if (!svg) { done(false); return; }
    svg.setAttribute('width', w);
    svg.setAttribute('height', ht);
    svg.querySelectorAll('*').forEach((n) => { n.style.stroke = '#703E18'; });
    art.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
  })]);
  if (!ok[0] || !ok[1]) return null;
  const cv = layer(w, ht), c = cv.getContext('2d');
  c.drawImage(wood, 0, 0, w, ht);
  c.globalCompositeOperation = 'multiply';
  c.fillStyle = '#F2E2CC';
  c.fillRect(0, 0, w, ht);
  c.globalCompositeOperation = 'source-over';
  const g = c.createLinearGradient(0, 0, w, ht);
  g.addColorStop(0, 'rgba(255, 240, 214, 0.16)');
  g.addColorStop(0.5, 'rgba(255, 240, 214, 0)');
  g.addColorStop(1, 'rgba(40, 18, 0, 0.13)');
  c.fillStyle = g;
  c.fillRect(0, 0, w, ht);
  c.globalCompositeOperation = 'multiply';
  c.globalAlpha = 0.2;
  c.drawImage(art, 0, 0, w, ht);
  baked = { grain, cv };
  return cv;
}

/** 나무판. key: 여섯 줄(아래에서 위로), strokes: 내가 그린 그림, grain: 그 사람의 결 무늬(svg 글) */
export function makeBoard({ grain = '', key = '', strokes = null } = {}) {
  const small = window.innerWidth < 700;
  const scale = small ? 0.75 : 1;
  const face = (cls) => h('canvas', { class: cls, width: JB.w * scale, height: JB.h * scale });
  const base = face('jboard-base'), mine = face('jl-mine'), hex = face('jl');
  const art = h('div', { class: 'jboard-art', svg: grain });
  const el = h('div', { class: 'jboard' },
    base, art, mine, hex);
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', key ? '여섯 줄 괘가 새겨진 나무판' : '그림을 그리는 나무판');
  const draw = () => {
    if (strokes) lightInk(mine, strokes);
    if (key) engrave(hex, (m) => drawHex(m, key));
  };
  draw();
  const board = { el, mine, hex, redraw: draw };
  // 굽기 전이나 굽지 못한 때는 CSS가 깐 바닥이 보인다
  const lay = (cv) => { if (cv) { base.getContext('2d').drawImage(cv, 0, 0); el.classList.add('is-baked'); art.remove(); } };
  if (baked && baked.grain === grain && baked.cv.width === base.width) lay(baked.cv);
  else if (grain) prepareBase(grain, base.width, base.height).then(lay);
  if (key && !wood.naturalWidth) woodReady.then((ok) => { if (ok && el.isConnected) board.redraw(); });
  return board;
}

/** 손가락으로 판다. onChange(획 목록)는 획이 늘거나 끝날 때 불린다 */
export function drawable(board, onChange) {
  const { el, mine } = board;
  const tip = h('canvas', { class: 'jl-mine', width: mine.width / 2, height: mine.height / 2 }); // 손끝을 조금 앞서 긋는 자리(잠깐 보이니 작게)
  el.append(tip);
  const strokes = [];
  let cur = null, off = false;
  const maxW = () => (el.clientWidth > 420 ? 27 : 36);
  const all = () => lightInk(mine, strokes);
  const pos = (e, b) => [Math.max(6, Math.min(JB.w - 6, (e.clientX - b.left) / b.width * JB.w)), Math.max(6, Math.min(JB.h - 6, (e.clientY - b.top) / b.height * JB.h))];
  const pen = lightPen(mine), ahead = lightPen(tip);
  let box = null, still = 0;
  const wipe = () => { clearTimeout(still); if (box) { ahead.clearRect(...box); box = null; } };
  /** 화면은 늘 손보다 한 장면 늦게 나온다. 곧게 움직일 때만 8~12ms 앞을 미리 긋고, 다음 소식이 오면 지운다. 더 길게 잡으면 모서리에서 삐져나온다 */
  const lead = (e, b) => {
    const last = cur[cur.length - 1], [vx, vy] = cur.v, speed = Math.hypot(vx, vy), css = b.width / JB.w;
    if (speed * css < 0.12 || e.timeStamp - cur.t > 8) return;
    let x = last[0] + vx * 8, y = last[1] + vy * 8;
    for (const v of e.getPredictedEvents ? e.getPredictedEvents() : []) {
      const dt = v.timeStamp - e.timeStamp;
      if (dt > 0 && dt <= 12) [x, y] = pos(v, b);
    }
    const dx = x - last[0], dy = y - last[1], d = Math.hypot(dx, dy);
    if (d * css < 1 || d * css > 12 || dx * vx + dy * vy < 0.94 * d * speed) return;
    lightPath(ahead, [last, [x, y]], last[2], LIGHT[2]);
    box = [Math.min(last[0], x) - 30, Math.min(last[1], y) - 30, Math.abs(dx) + 60, Math.abs(dy) + 60];
    still = setTimeout(wipe, 40); // 손이 멈추면 앞선 끝을 거둔다
  };
  const end = (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    wipe();
    if (cur.length < 2) cur.push([cur[0][0] + 1, cur[0][1], cur[0][2]]); // 콕 찍은 점도 그림이다
    cur = null;
    onChange(strokes, false);
  };
  // 사파리가 누르고 있는 손가락을 글자 고르기나 화면 밀기로 여겨 기다리지 않게
  el.addEventListener('touchstart', (e) => { if (!off && e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener('pointerdown', (e) => {
    // 끝났다는 소식을 놓친 획만 끝낸다. 펜으로 긋는 중에 손바닥이 닿은 것은 종류가 달라 그냥 넘긴다
    if (cur && e.isPrimary && e.pointerType === cur.kind) end({ pointerId: cur.id });
    if (off || cur || strokes.length >= MAX) return;
    e.preventDefault();
    const b = el.getBoundingClientRect(), W = maxW();
    cur = [[...pos(e, b), W * 0.8]];
    cur.id = e.pointerId; cur.t = e.timeStamp; cur.kind = e.pointerType; cur.wide = b.width; cur.max = W;
    strokes.push(cur);
    lightTail(pen, cur, 1); // 닿는 순간 점부터
    try { el.setPointerCapture(e.pointerId); } catch { /* 무시 */ }
    onChange(strokes, true);
  });
  const move = (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    const b = el.getBoundingClientRect();
    if (Math.abs(b.width - cur.wide) > cur.wide * 0.1) { end(e); return; } // 그리다 화면을 돌리면 거기서 획을 끝낸다
    wipe();
    const from = cur.length;
    const evs = e.type === 'pointermove' && e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    for (const v of evs.length ? evs : [e]) {
      const [x, y] = pos(v, b), q = cur[cur.length - 1];
      const d = Math.hypot(x - q[0], y - q[1]);
      if (d < 1) continue;
      const dt = Math.max(4, v.timeStamp - cur.t), speed = d / dt;
      cur.t = v.timeStamp;
      const was = cur.v || [0, 0], v0 = Math.hypot(...was);
      cur.v = [(x - q[0]) / dt, (y - q[1]) / dt];
      cur.steady = dt <= 40 && speed > v0 * 0.65 && speed < v0 * 1.5 && cur.v[0] * was[0] + cur.v[1] * was[1] > 0.94 * speed * v0;
      const w = q[2] + (cur.max * (1 - 0.42 * Math.min(1, speed / 3.2)) - q[2]) * 0.22; // 천천히 굵게, 빠르면 가늘게
      const n = Math.ceil(d / 9);
      for (let k = 1; k <= n; k++) cur.push([q[0] + (x - q[0]) * k / n, q[1] + (y - q[1]) * k / n, q[2] + (w - q[2]) * k / n]);
    }
    if (cur.length === from) return;
    lightTail(pen, cur, from);
    if (cur.steady && e.type === 'pointermove') lead(e, b);
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', (e) => { move(e); end(e); }); // 손을 뗀 자리까지 긋는다
  el.addEventListener('pointercancel', end);
  el.addEventListener('lostpointercapture', end);
  board.redraw = all;
  return {
    strokes,
    clear() { wipe(); strokes.length = 0; cur = null; all(); onChange(strokes, false); },
    add(s) { strokes.push(s); all(); },
    stop() { off = true; if (cur) end({ pointerId: cur.id }); wipe(); tip.remove(); },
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

/** 조각이 굵기를 지킨 채 제 줄로 간다. 아래 줄부터, 모두 0.9초. 답은 이 움직임을 기다리지 않는다. 두드리면 바로 끝난다 */
export function settle(board, strokes, key) {
  const { el, hex } = board;
  el.setAttribute('aria-label', '여섯 줄 괘가 새겨진 나무판');
  const P = piecesOf(strokes);
  const row = P.length / 6, half = row / 2;
  board.redraw = () => {}; // 움직이는 동안에는 다음 장면이 그린다
  for (let i = 0; i < 6; i++) {
    const solid = key[i] === '1';
    P.slice(i * row, (i + 1) * row).sort((a, b) => a.x - b.x).forEach((o, k) => {
      const [a, z] = solid ? [X0 + 18, X1 - 18] : k < half ? [X0 + 18, GAP[0] - 18] : [GAP[1] + 18, X1 - 18];
      const n = solid ? row : half, q = solid ? k : k % half, step = (z - a) / n;
      o.row = i;
      o.w = o.p.reduce((v, q) => v + q[2], 0) / J;
      o.to = o.p.map((_, j) => { const x = a + step * (q + j / (J - 1)); return [x, rowY(i) + wave(x * 0.5, i) * 5, HALF * 1.95]; });
    });
  }
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
  let skip = false;
  const onTap = () => { skip = true; };
  el.addEventListener('pointerdown', onTap);
  return new Promise((done) => {
    const t0 = performance.now();
    const step = (now) => {
      const t = (now - t0) / 1000;
      if (t >= 0.9 || skip || !el.isConnected) {
        el.removeEventListener('pointerdown', onTap);
        if (el.isConnected) engrave(hex, (m) => drawHex(m, key));
        done();
        return;
      }
      lightAll(hex, P.map((o) => {
        const k = ease(Math.max(0, Math.min(1, (t - o.row * 0.05) / 0.6)));
        return [o.p.map((p, j) => [p[0] + (o.to[j][0] - p[0]) * k, p[1] + (o.to[j][1] - p[1]) * k]), o.w + (HALF * 1.95 - o.w) * k];
      }));
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

/** 지난 기록에 붙는 작은 그림 */
export const thumbSvg = (ink) => `<svg viewBox="0 0 ${JB.w} ${JB.h}" fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke-width="44" d="${ink.map((k) => k.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('')).join('')}"/></svg>`;
