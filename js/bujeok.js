// 오늘의 부적: 그날 일진과 나를 살리는 기운으로 날마다 새로 그리는 부적 한 장 [결 3.16]
// 옛 부적의 글자나 그림을 옮기지 않고, 붓 획을 코드로 새로 짠다. 같은 날 같은 사람에게는 늘 같은 그림이 나온다.
import { seeder } from './fortune.js';
import { hashStr } from './util/text.js';
import { LINE, WHEN, FIT } from './copy/bujeokText.js';

const PW = 600, PH = 1160;            // 부적 종이 한 장(그림 좌표)
const RED = '#A3201A', INK = '#2B1710';
const SERIF = `'Gowun Batang', 'Nanum Myeongjo', 'Noto Serif KR', 'Noto Serif CJK KR', 'AppleMyungjo', 'Batang', serif`;
const GAN = '甲乙丙丁戊己庚辛壬癸', ZHI = '子丑寅卯辰巳午未申酉戌亥';

/** 하루 풀이 D → 부적에 새길 것 */
export function bujeokOf(ctx, D) {
  const { one } = seeder(ctx, `bujeok|${D.key}`);
  const name = String((ctx.card && ctx.card.nickname) || ctx.N || '').replace(/ 님$/, '').replace(/[^가-힣]/g, '');
  const list = LINE[D.god][D.tone], line = one(list, 'line');
  return {
    line, when: WHEN[D.god][FIT[D.god][D.tone][list.indexOf(line)]],
    el: D.yEl, gz: D.gz, tone: D.tone, seal: name.slice(-3), seed: hashStr(`${ctx.id}|${D.key}|bj`), date: `${D.y}. ${D.m}. ${D.d}.`,
  };
}

/* ───────── 붓 ───────── */
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** 점들을 부드럽게 잇는 촘촘한 길 */
function flow(pts, step = 3) {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const n = Math.max(2, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map((j) => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}
/** 붓 획 하나. 들어갈 때 눌리고 나올 때 가늘어진다 */
function stroke(c, R, pts, w, { from = 0.8, to = 0.35, straight = false } = {}) {
  const P = (straight ? pts.slice(1).flatMap((q, i) => flow([pts[i], q], 3)) : flow(pts, 3)).filter((q, i, a) => !i || Math.hypot(q[0] - a[i - 1][0], q[1] - a[i - 1][1]) > 0.4);
  const n = P.length, L = [], Rr = [], ph = R() * 9;
  for (let i = 0; i < n; i++) {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, t = i / (n - 1);
    const press = t < 0.12 ? from + (1 - from) * (t / 0.12) : t > 0.72 ? 1 - (1 - to) * ((t - 0.72) / 0.28) : 1;
    const ww = w / 2 * press * (0.93 + 0.07 * Math.sin(i / 9 + ph)) + (R() - 0.5) * 0.5;
    L.push([P[i][0] + nx * ww, P[i][1] + ny * ww]); Rr.push([P[i][0] - nx * ww, P[i][1] - ny * ww]);
  }
  c.beginPath();
  L.concat(Rr.reverse()).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath(); c.fill();
  // 획의 처음과 끝을 둥글게
  for (const [i, k] of [[0, from], [n - 1, to]]) { c.beginPath(); c.arc(P[i][0], P[i][1], w / 2 * k, 0, 7); c.fill(); }
}
const ring = (cx, cy, r, turn = 1, from = -1.5) => Array.from({ length: 29 }, (_, i) => { const a = from + i / 28 * Math.PI * 2 * turn; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; });
const flip = (pts) => pts.map(([x, y]) => [PW - x, y]);

/* ───────── 가운데 무늬: 나를 살리는 기운 ───────── */
const c1 = (s, y) => { s([[196, y + 192], [404, y + 192]], 17, 0, true); };
const EMBLEM = {
  목(s, y) { // 위로 뻗는 가지
    s([[300, y + 190], [300, y - 6]], 21);
    for (const [k, w] of [[0, 128], [58, 104], [112, 74]]) s([[300, y + 156 - k], [300 - w * 0.62, y + 128 - k], [300 - w, y + 62 - k]], 16, 1);
  },
  화(s, y) { // 세 갈래 불꽃
    s([[300, y + 186], [252, y + 140], [262, y + 84], [300, y - 8], [338, y + 84], [348, y + 140], [300, y + 186]], 17);
    s([[222, y + 182], [174, y + 138], [186, y + 90], [206, y + 40], [226, y + 96]], 15, 1);
    s([[300, y + 146], [286, y + 116], [300, y + 78], [314, y + 116], [300, y + 146]], 11);
  },
  토(s, y) { // 겹쳐 쌓은 터
    for (const [k, w] of [[0, 60], [62, 100], [124, 140]]) s([[300 - w, y + 52 + k], [300 - w, y + 6 + k], [300 + w, y + 6 + k], [300 + w, y + 52 + k]], 15, 0, true);
    s([[142, y + 188], [458, y + 188]], 19, 0, true);
  },
  금(s, y) { // 겹친 마름모와 단단한 가로획
    const dia = (w, k) => [[300, y + 88 - k], [300 + w, y + 88], [300, y + 88 + k], [300 - w, y + 88], [300, y + 88 - k]];
    s(dia(132, 92), 16, 0, true); s(dia(66, 46), 12, 0, true);
    c1(s, y);
  },
  수(s, y) { // 겹친 물결과 소용돌이
    for (const k of [0, 44, 88]) s(Array.from({ length: 41 }, (_, i) => [150 + i * 7.5, y + 98 + k - Math.sin(i / 40 * Math.PI * 4) * 17]), 15);
    s(Array.from({ length: 34 }, (_, i) => { const a = i / 33 * Math.PI * 3.4 - 1.2, r = 6 + i * 1.25; return [300 + Math.cos(a) * r, y + 22 + Math.sin(a) * r]; }), 11);
  },
};

/** 부적 종이 한 장을 (0,0)~(600,1160)에 그린다 */
export function paintBujeok(c, B) {
  const R = rng(B.seed), g = Math.max(0, GAN.indexOf(B.gz[0])), z = Math.max(0, ZHI.indexOf(B.gz[1]));
  // 종이: 회화나무 물을 들인 누런 한지
  const bg = c.createLinearGradient(0, 0, PW, PH);
  bg.addColorStop(0, '#EFCB72'); bg.addColorStop(0.5, '#F3D383'); bg.addColorStop(1, '#E6BC5E');
  c.fillStyle = bg; c.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 520; i++) {
    const x = R() * PW, y = R() * PH, a = R() * 6.3, l = 8 + R() * 34;
    c.strokeStyle = R() < 0.55 ? `rgba(255,246,214,${0.1 + R() * 0.2})` : `rgba(140,92,24,${0.05 + R() * 0.12})`;
    c.lineWidth = 0.6 + R() * 0.9; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + 0.6) * l * 0.6, y + Math.sin(a + 0.6) * l * 0.6, x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke();
  }
  const edge = c.createRadialGradient(PW / 2, PH / 2, PW * 0.5, PW / 2, PH / 2, PH * 0.62);
  edge.addColorStop(0, 'rgba(130,80,10,0)'); edge.addColorStop(1, 'rgba(130,80,10,0.2)');
  c.fillStyle = edge; c.fillRect(0, 0, PW, PH);

  c.save();
  c.fillStyle = RED;
  const s = (pts, w, mirror = 0, straight = false) => { stroke(c, R, pts, w, { straight, to: straight ? 0.75 : 0.35 }); if (mirror) stroke(c, R, flip(pts), w, { straight }); };

  // 테두리: 네 귀가 열린 두 줄
  s([[70, 34], [530, 34]], 6, 0, true); s([[70, PH - 34], [530, PH - 34]], 6, 0, true);
  s([[34, 74], [34, PH - 74]], 6, 1, true);
  s([[34, 74], [52, 52], [70, 34]], 5, 1); s([[34, PH - 74], [52, PH - 52], [70, PH - 34]], 5, 1);

  // 머리: 이어진 별 셋과 지붕 획
  s([[164, 112], [300, 84], [436, 112]], 6);
  for (const [x, y] of [[164, 112], [300, 84], [436, 112]]) { c.beginPath(); c.arc(x, y, 15, 0, 7); c.fill(); }
  s([[92, 238], [120, 176], [300, 148], [480, 176], [508, 238]], 22);

  // 몸: 가운데 기둥과, 그날 일진에 따라 모양과 수가 바뀌는 꼬임
  const n = 3 + (z % 3), top = 196, len = 356, gap = len / n;
  s([[300, 160], [300, top + len + 14]], 18, 0, true);
  const reach = 118 + (g % 5) * 13, curl = [0.5, 0.74, 0.94][Math.floor(z / 4)];
  for (let i = 0; i < n; i++) {
    const y = top + gap * i + gap * 0.24, w = reach - (i % 2 ? 26 : 0) + (i === n - 1 ? 18 : 0), rr = Math.min(gap * 0.3, 40) * (0.8 + curl * 0.3);
    if ((g + i) % 3 === 0) s([[300, y], [300 - w * 0.55, y - 4], [300 - w, y + 8], [300 - w - rr * 0.5, y + rr], [300 - w, y + rr * 1.75], [300 - w * 0.6, y + rr * 1.5], [300 - w * 0.55, y + rr * 0.85]], 14, 1);
    else if ((g + i) % 3 === 1) s([[300, y + rr * 1.2], [300 - w * 0.4, y + rr * 1.5], [300 - w * 0.8, y + rr * 0.9], [300 - w, y - 2], [300 - w * 0.78, y - rr * 0.35], [300 - w * 0.62, y + rr * 0.25]], 14, 1);
    else { s([[300, y], [300 - w, y]], 14, 1, true); s(ring(300 - w * 0.62, y + rr * 0.95, rr * 0.5, 1.02), 9, 1); }
  }
  if (g % 2) s([[118, 292], [96, 372], [126, 452], [98, 528]], 11, 1);
  else for (const y of [318, 404, 490]) { c.beginPath(); c.arc(104, y, 11, 0, 7); c.fill(); c.beginPath(); c.arc(PW - 104, y, 11, 0, 7); c.fill(); }

  EMBLEM[B.el](s, 604);
  c.restore();

  // 새기는 한 줄
  const words = B.line.split(' ');
  let two = [B.line];
  if (B.line.length > 8 && words.length > 1) {
    let best = 99;
    for (let i = 1; i < words.length; i++) { const a = words.slice(0, i).join(' '), b = words.slice(i).join(' '), d = Math.abs(a.length - b.length - 0.1); if (d < best) { best = d; two = [a, b]; } }
  }
  c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  let size = two.length > 1 ? 60 : 62;
  const fits = () => { c.font = `700 ${size}px ${SERIF}`; return two.every((t) => c.measureText(t).width <= 470); };
  while (!fits() && size > 30) size -= 2;
  const y0 = two.length > 1 ? 896 : 934;
  two.forEach((t, i) => c.fillText(t, PW / 2, y0 + i * (size * 1.3)));

  // 날짜와 이름 도장
  c.font = `400 27px ${SERIF}`; c.textAlign = 'left'; c.fillText(B.date, 78, 1078);
  if (B.seal) {
    const t = (B.seal.length === 3 || B.seal.length === 1 ? `${B.seal}인` : B.seal).split(''), q = 74, x = PW - 78 - q, y = 1084 - q;
    c.fillStyle = RED; c.beginPath();
    const r = 7; c.moveTo(x + r, y); c.arcTo(x + q, y, x + q, y + q, r); c.arcTo(x + q, y + q, x, y + q, r); c.arcTo(x, y + q, x, y, r); c.arcTo(x, y, x + q, y, r); c.closePath(); c.fill();
    c.fillStyle = '#F8E3A8'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (t.length === 4) { c.font = `700 30px ${SERIF}`; [[0.73, 0.29], [0.73, 0.73], [0.27, 0.29], [0.27, 0.73]].forEach(([u, v], i) => c.fillText(t[i], x + q * u, y + q * v)); } // 도장은 오른쪽 위에서 아래로 읽는다
    else { c.font = `700 32px ${SERIF}`; t.forEach((ch, i) => c.fillText(ch, x + q / 2, y + q * (i ? 0.73 : 0.29))); }
  }
}

async function fonts(text) {
  try { if (document.fonts) await Promise.race([document.fonts.load(`700 60px 'Gowun Batang'`, text), new Promise((r) => setTimeout(r, 1800))]); } catch { /* 글꼴이 막혀도 기본 글꼴로 */ }
}

/** 화면에 띄울 부적(폭 w) */
export function bujeokCanvas(B, w = 300) {
  const cv = document.createElement('canvas'), k = Math.min(3, window.devicePixelRatio || 1) * w / PW;
  cv.width = Math.round(PW * k); cv.height = Math.round(PH * k);
  cv.className = 'bj-art';
  cv.setAttribute('role', 'img');
  cv.setAttribute('aria-label', `오늘의 부적. ${B.line}`);
  const draw = () => { const c = cv.getContext('2d'); c.setTransform(k, 0, 0, k, 0, 0); paintBujeok(c, B); };
  draw();
  fonts(B.line + B.seal + B.date + '인').then(draw);
  return cv;
}

/** 휴대폰 배경 크기(1080×1920) 그림. 위쪽은 시계 자리로 비워 둔다 */
export async function bujeokWallpaper(B) {
  await fonts(B.line + B.seal + B.date + '인');
  const cv = document.createElement('canvas');
  cv.width = 1080; cv.height = 1920;
  const c = cv.getContext('2d');
  c.fillStyle = '#F4EEE1'; c.fillRect(0, 0, 1080, 1920);
  const R = rng(B.seed + 7);
  for (let i = 0; i < 700; i++) { const x = R() * 1080, y = R() * 1920, a = R() * 6.3, l = 10 + R() * 50; c.strokeStyle = `rgba(120,96,60,${0.03 + R() * 0.06})`; c.lineWidth = 0.7 + R(); c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); }
  c.save();
  c.translate(228, 470); c.scale(1.04, 1.04);
  c.shadowColor = 'rgba(70,45,10,0.35)'; c.shadowBlur = 44; c.shadowOffsetY = 18; c.fillStyle = '#EFCB72'; c.fillRect(0, 0, PW, PH); c.shadowColor = 'transparent';
  paintBujeok(c, B);
  c.restore();
  return cv;
}
