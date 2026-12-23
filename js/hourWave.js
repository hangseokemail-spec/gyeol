// 하루의 물결: 시간마다의 기운을 선 하나로. 제목이 곧 답이다 (결 3.13, 디자인팀 기준 2026-12-23)
import { h } from './render.js';

const T0 = 5.5, T1 = 23.5, SPAN = 0.7; // 위아래 폭은 날마다 같게
const num = (s) => { const [a, b] = s.split(':'); return +a + b / 60; };
const part = (t) => (t < 6 ? '새벽' : t < 9 ? '아침' : t < 12 ? '오전' : t < 18 ? '오후' : t < 21 ? '저녁' : '밤');
const clock = (t) => { const a = Math.floor(t); return `${a > 12 ? a - 12 : a}시${t % 1 ? '\u00a0반' : ''}`; };
const say = (t) => `${part(t)} ${clock(t)}`;
export const range = (a, b) => `${say(a)}부터 ${part(a) === part(b) ? clock(b) : say(b)}까지`;
/** 지금 서울 시각(시) */
const seoulHour = (ms) => { const d = new Date(ms + 9 * 3600000); return d.getUTCHours() + d.getUTCMinutes() / 60; };

/** 남은 시간 중 볼 때를 고른다. now가 null이면 오늘이 아닌 날 */
export function readWave(hours, { now = null, save = false } = {}) {
  const H = hours.map((x) => ({ ...x, a: num(x.from), z: num(x.to) }));
  const from = now === null ? T0 : now;
  const all = H.filter((x) => x.best);
  // 붙어 있는 좋은 때는 시간 차례로 이어 한 덩어리로 보고, 점수가 높은 덩어리부터
  const groups = [];
  for (const x of all.filter((y) => y.z > from).sort((p, q) => p.a - q.a)) {
    const g = groups[groups.length - 1];
    if (g && g.z === x.a) { g.z = x.z; if (x.score > g.score) { g.score = x.score; g.label = x.label; } } else groups.push({ a: x.a, z: x.z, score: x.score, label: x.label });
  }
  groups.sort((p, q) => q.score - p.score || p.a - q.a);
  // 하루에서 가장 좋은 때가 이미 지났으면 '가장'은 남은 시간에만 붙인다
  const past = groups.length > 0 && Math.max(...all.map((x) => x.score)) - groups[0].score > 0.05;
  const low = H.find((x) => x.worst && x.z > from) || null;
  const top = groups[0];
  const day = now === null ? '이날은' : '오늘은';
  let title, sub = '';
  if (top && top.a <= from && now !== null) title = save ? `움직일 일은 ${say(top.z)}까지가 나아요` : `지금부터 ${say(top.z)}까지가 ${past ? '남은 시간 중 ' : ''}가장 좋아요`;
  else if (top) title = save ? `움직일 일은 ${range(top.a, top.z)}가 나아요` : `${past ? '남은 시간 중에는' : day} ${range(top.a, top.z)}가 가장 좋아요`;
  else if (all.length) title = '오늘 좋은 때는 지났어요';
  else title = `${day} 눈에 띄게 좋은 때가 없어요`;
  if (low) sub = low.a <= from && now !== null ? `${say(low.z)}까지는 쉬어 가세요.` : `${range(low.a, low.z)}는 쉬어 가세요.`;
  else if (!top && all.length) sub = from >= 18 ? '남은 시간은 편히 쉬세요.' : '남은 시간은 평소대로 지내요.';
  return { H, groups, low, title, sub, save, past };
}

/** tall을 주면 「오늘」 화면의 물결: 그 높이에 맞추고 선 아래에 나뭇결을 깐다 */
export function drawWave(R, w, now, tall) {
  const fit = tall !== undefined;
  const small = w < 600, ht = fit ? (small ? 200 : Math.max(200, tall)) : small ? 236 : 260;
  const top = fit ? (small ? 40 : 72) : small ? 48 : 66, bot = ht - (fit ? 36 : 44);
  const x = (t) => (t - T0) / (T1 - T0) * w;
  const y = (v) => (top + bot) / 2 - Math.max(-1, Math.min(1, v / SPAN)) * (bot - top) / 2 * 0.92;
  const pts = R.H.map((o) => [(o.a + o.z) / 2, Math.max(-SPAN, Math.min(SPAN, o.score))]);
  const P = [[T0, pts[0][1] * 0.8], ...pts, [T1, pts[pts.length - 1][1]]];
  // 봉우리가 넘치지 않는 단조 곡선
  const n = P.length, dx = [], s = [], m = [];
  for (let i = 0; i < n - 1; i++) { dx[i] = P[i + 1][0] - P[i][0]; s[i] = (P[i + 1][1] - P[i][1]) / dx[i]; }
  m[0] = s[0]; m[n - 1] = s[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = s[i - 1] * s[i] <= 0 ? 0 : 2 * s[i - 1] * s[i] / (s[i - 1] + s[i]);
  const val = (t) => { let i = 0; while (i < n - 2 && t > P[i + 1][0]) i++; const u = (t - P[i][0]) / dx[i], a = u * u * u, b = u * u; return (2 * a - 3 * b + 1) * P[i][1] + (a - 2 * b + u) * dx[i] * m[i] + (3 * b - 2 * a) * P[i + 1][1] + (a - b) * dx[i] * m[i + 1]; };
  const seg = (a, b) => { let d = ''; for (let i = 0, N = Math.max(1, Math.ceil((b - a) * 12)); i <= N; i++) { const t = a + (b - a) * i / N; d += `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${y(val(t)).toFixed(1)}`; } return d; };
  const area = (a, b) => `${seg(a, b)}L${x(b)} ${bot}L${x(a)} ${bot}Z`;
  const at = now === null ? T0 : Math.max(T0, Math.min(T1, now));
  const big = small ? 14.5 : 18, fine = small ? 13 : 15.5;
  let o = '';
  if (at < T1) o += `<path d="${area(at, T1)}" class="fw-area"/>`;
  if (at > T0) o += `<path d="${area(T0, at)}" class="fw-area fw-past"/><path d="${seg(T0, at)}" class="fw-line fw-gone"/>`;
  if (at < T1) o += `<path d="${seg(at, T1)}" class="fw-line"/>`;
  if (fit) {
    const gap = small ? 9 : 13;
    let grain = '';
    for (let k = 1; k * gap < bot - top; k++) {
      let d = '';
      for (let i = 0; i <= 96; i++) {
        const t = T0 + (T1 - T0) * i / 96, v = val(t), calm = Math.max(0.25, 1 - k * 0.05);
        const Y = y(v) + k * gap + (1 - calm) * (y(0) - y(v)) * 0.4 + Math.sin(i / 7 + k * 1.7) * 1.6;
        d += `${i ? 'L' : 'M'}${x(t).toFixed(1)} ${Y.toFixed(1)}`;
      }
      grain += `<path d="${d}" stroke-width="${[1, 1.4, 1, 2.2, 1.2][k % 5]}"/>`;
    }
    o += `<clipPath id="fw-under"><path d="${area(T0, T1)}"/></clipPath><g class="fw-grain" clip-path="url(#fw-under)">${grain}</g>`;
  }
  o += `<path d="M0 ${y(0)}H${w}" class="fw-mid"/>`;
  const zones = [...R.groups.map((g, i) => ({ ...g, cls: 'fw-good', name: R.save ? '나은 때' : i || R.past ? '좋은 때' : '가장 좋은 때' })), ...(R.low ? [{ a: R.low.a, z: R.low.z, label: R.low.label, cls: 'fw-rest', name: '쉬어 갈 때' }] : [])];
  for (const q of zones) { const a = Math.max(q.a, at); o += `<path d="${area(a, q.z)}" class="${q.cls} fw-zone"/><path d="${seg(a, q.z)}" class="${q.cls} fw-thick" stroke-width="${small ? 6 : 9}"/>`; }
  const boxes = [];
  const text = (mid, yy, str, size, cls) => {
    const half = str.length * size * 0.46;
    const cx = Math.max(half, Math.min(w - half, mid));
    boxes.push([cx - half, yy - size, cx + half, yy + 3]);
    o += `<text x="${cx.toFixed(1)}" y="${yy.toFixed(1)}" text-anchor="middle" font-size="${size}" class="${cls}">${str}</text>`;
  };
  const hits = (mid, yy, str, size) => { const half = str.length * size * 0.46, cx = Math.max(half, Math.min(w - half, mid)); return boxes.some((b) => cx - half < b[2] + 6 && cx + half > b[0] - 6 && yy - size < b[3] + 2 && yy + 3 > b[1] - 2); };
  for (const q of zones) {
    let mid = x((Math.max(q.a, at) + q.z) / 2);
    const half = q.name.length * big * 0.46;
    // 글자 너비 안에서 선이 가장 높은 곳 바로 위에
    let line = Infinity;
    for (let k = -4; k <= 4; k++) { const t = T0 + (mid + half * k / 4) / w * (T1 - T0); if (t >= T0 && t <= T1) line = Math.min(line, y(val(t))); }
    const lift = small ? 12 : 14;
    let yy = line - lift - (small ? 0 : fine + 6);
    if (!small && q.cls === 'fw-rest') yy = Math.min(yy, y(0) - 46); // '보통' 선과 파란 선에 닿지 않게
    const sub = fine + (q.cls === 'fw-rest' ? 8.5 : 6);
    if (fit) {
      // 이름과 아래 설명이 모두 비는 자리: 먼저 위로, 천장에 닿으면 옆으로 조금씩 비켜서
      const busy = (cx, v) => hits(cx, v, q.name, big) || (!small && hits(cx, v + sub, q.label, fine));
      const roof = big + 2, tries = [];
      yy = Math.max(roof, yy);
      for (const dx of [0, 16, -16, 32, -32, 48, -48, 64, -64, 80, -80, 96, -96]) for (let v = yy; v >= roof; v -= 6) tries.push([mid + dx, v]);
      [mid, yy] = tries.find(([cx, v]) => !busy(cx, v)) || [mid, yy];
    } else while (yy > big + 2 && hits(mid, yy, q.name, big)) yy -= 6;
    text(mid, yy, q.name, big, `fw-name ${q.cls}`);
    if (!small) text(mid, yy + sub, q.label, fine, 'fw-do');
  }
  if (now !== null && now >= T0 && now <= T1) {
    const nx = x(now), ny = y(val(now)), r = small ? 7 : 9;
    o += `<path d="M${nx} ${ny}V${bot}" class="fw-pin"/><circle cx="${nx}" cy="${ny}" r="${r}" class="fw-now"/>`;
    if (fit) {
      // 점 둘레에서 다른 글자, 물결 선, '보통' 선에 닿지 않는 첫 자리에. 없으면 점만 남긴다
      const half = big * 0.95, thick = small ? 6 : 9;
      const onLine = (cx, yy) => {
        for (let k = -6; k <= 6; k++) {
          const t = T0 + (cx + (half + 6) * k / 6) / w * (T1 - T0);
          if (t < T0 || t > T1) continue;
          const Y = y(val(t));
          if (Y > yy - big - thick && Y < yy + 4 + thick) return true;
        }
        return Math.abs(y(0) - (yy - big / 2)) < big / 2 + 3;
      };
      const spots = [];
      for (const far of [0, 10, 22, 36]) spots.push([nx, ny - r - 10 - far], [nx - half - r - 6 - far, ny - 6], [nx - half - r - 6, ny - r - far], [nx + half + r + 6 + far, ny + big + 2], [nx - half - r - 6, ny + big + far], [nx + half + r + 6, ny + big + r + far], [nx + half + r + 6, ny - r - far]);
      const free = spots.find(([cx, yy]) => cx - half > 0 && cx + half < w && yy < bot - 4 && yy > big && !hits(cx, yy, '지금', big) && !onLine(cx, yy));
      if (free) text(free[0], free[1], '지금', big, 'fw-name');
    } else {
      const above = ny - r - 8;
      const below = Math.min(bot - 6, ny + r + big + 4);
      const yy = [above, below].find((v) => !hits(nx, v, '지금', big));
      if (yy !== undefined) text(nx, yy, '지금', big, 'fw-name'); // 둘 다 막히면 점만 남긴다
    }
  }
  // '보통'은 다른 글자와 겹치지 않는 첫 자리에
  const spot = [0.03, 0.2, 0.35, 0.5, 0.65, 0.8, 0.96].flatMap((u) => [[u, fine + 3], [u, -7]]).find(([u, dy]) => {
    const t = T0 + u * (T1 - T0), Y = y(val(t));
    return !hits(u * w, y(0) + dy, '보통', fine) && (dy > 0 ? Y < y(0) - 4 || Y > y(0) + fine + 12 : Y > y(0) + 4 || Y < y(0) - fine - 12);
  });
  if (spot) text(spot[0] * w, y(0) + spot[1], '보통', fine - 1, 'fw-usual');
  o += `<path d="M0 ${bot}H${w}" class="fw-base"/>`;
  const mark = new Set(zones.flatMap((q) => [q.a < at ? null : q.a, q.z]));
  for (const t of small ? (fit ? [5.5, 9.5, 13.5, 17.5, 23.5] : [5.5, 11.5, 15.5, 19.5, 23.5]) : [5.5, 7.5, 9.5, 11.5, 13.5, 15.5, 17.5, 19.5, 21.5, 23.5]) {
    const X = x(t), str = `${String(Math.floor(t)).padStart(2, '0')}:${t % 1 ? '30' : '00'}`;
    o += `<path d="M${X} ${bot}v6" class="fw-base"/><text x="${X}" y="${bot + 26}" text-anchor="${t === T0 ? 'start' : t === T1 ? 'end' : 'middle'}" font-size="${small ? 13 : 15}" class="fw-t${mark.has(t) ? ' on' : ''}">${str}</text>`;
  }
  return `<svg viewBox="0 0 ${w} ${ht}" width="${w}" height="${ht}" fill="none">${o}</svg>`;
}

/** 하루 풀이 D의 물결 칸. isToday면 지금 시각을 함께 그리고 제목도 따라간다 */
function liveWave(D, isToday, ms, title, sub, fit) {
  const box = h('div', { class: 'fw-box', 'aria-hidden': 'true' });
  let R, now, last = '';
  const read = (at) => {
    now = isToday ? seoulHour(at) : null;
    R = readWave(D.hours, { now, save: D.tone === 'save' });
    title.textContent = fit ? keepWords(R.title) : R.title;
    sub.textContent = R.sub;
    sub.hidden = !R.sub;
    last = '';
  };
  const paint = () => {
    const w = Math.round(box.clientWidth), t = fit ? Math.round(box.clientHeight) : undefined, key = `${w}x${t}`;
    if (w && key !== last) { last = key; box.innerHTML = drawWave(R, w, now, t); }
  };
  read(ms);
  if (window.ResizeObserver) new ResizeObserver(paint).observe(box); else setTimeout(paint);
  // 열어 둔 채 시간이 흐르면 '지금'과 제목도 따라간다. 화면을 떠나거나 날이 바뀌면 멈춘다
  if (isToday) {
    const day = Math.floor((ms + 9 * 3600000) / 86400000);
    const timer = setInterval(() => {
      const t = Date.now();
      if (!box.isConnected || Math.floor((t + 9 * 3600000) / 86400000) !== day) { clearInterval(timer); return; }
      read(t);
      paint();
    }, 60000);
  }
  return box;
}

const markOf = (x) => (x.best ? '좋은 때' : x.worst ? '쉬어 갈 때' : x.mine ? '머리 맑은 때' : x.tired ? '덜 깬 때' : x.clash ? '부딪힘' : '');

export function hourWave(D, isToday, ms = Date.now()) {
  const title = h('h3', { class: 'fw-title' });
  const sub = h('p', { class: 'fw-sub' });
  const box = liveWave(D, isToday, ms, title, sub, false);
  return h('section', { class: 'fwave' },
    title, sub, box,
    h('details', { class: 'b-fold' }, h('summary', { text: '모든 시간 보기' }),
      h('div', { class: 'fhours', role: 'list' }, D.hours.map((x) => h('div', { role: 'listitem', class: `fhour fh-${x.tone}${x.best ? ' fh-best' : ''}${x.worst ? ' fh-worst' : ''}${x.now ? ' fh-now' : ''}` },
        h('span', { class: 'fh-time', text: `${x.from}~${x.to}` }),
        h('span', { class: 'fh-name', text: x.ko }),
        h('span', { class: 'fh-label', text: x.label }),
        h('span', { class: 'fh-mark', text: markOf(x) || (x.now ? '지금' : '') }))))));
}

// ── 「오늘」 화면(3.14): 제목, 덧붙임, 물결을 따로 돌려줘 열두 칸 틀에 놓는다
/** 시각과 한 글자 낱말이 줄 끝에서 떨어지지 않게 묶는다 */
const keepWords = (t) => t.replace(/ (것|게|수) /g, '\u00a0$1 ').replace(/(새벽|아침|오전|오후|저녁|밤) (?=\d)/g, '$1\u00a0').replace(/시 반/g, '시\u00a0반').replace(/남은 시간 중/g, '남은\u00a0시간\u00a0중').replace(/(^| )(\S) /g, '$1$2\u00a0');

export function todayWave(D, ms = Date.now()) {
  const title = h('h1', { class: 'g-title' });
  const sub = h('p', { class: 'g-sub' });
  return { title, sub, box: liveWave(D, true, ms, title, sub, true) };
}

export function hourList(D) {
  return h('ul', { class: 'g-hours' }, D.hours.map((x) => h('li', { class: `${x.best ? 'is-best' : ''}${x.worst ? ' is-worst' : ''}` },
    h('span', { class: 'g-num', text: `${x.from}~${x.to}` }),
    h('span', { text: x.label }),
    h('span', { class: 'g-hmark', text: [x.now ? '지금' : '', markOf(x)].filter(Boolean).join(' · ') }))));
}
