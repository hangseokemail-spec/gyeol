// 결 무늬 — 사람마다 다른, 늘 같은(결정적인) 나뭇결·물결 무늬
// drawGyeol(card, opts) → SVG 문자열, drawPair(a, b, opts) → 두 결이 엮인 SVG 문자열
// gyeolGeometry(...) → 캔버스(공유 이미지)에서도 똑같이 그릴 수 있는 선 정보
// SVG 안에는 숫자와 색만 들어간다(닉네임 같은 사용자 글자는 절대 넣지 않음).
import { hashStr } from './util/text.js';

export const ELEMENT_COLORS = { 목: '#3F8F5E', 화: '#E0583F', 토: '#C69447', 금: '#9AA3B2', 수: '#2E5A8C' };
const ELEMENT_ORDER = ['목', '화', '토', '금', '수'];
const PAPER = '#F2ECDF';
const PAPER_DARK = '#1D1B18';
const INK = '#2A251F';
const INK_DARK = '#E9E2D2';

// ---------- 색 도구 ----------
function hexToRgb(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
/** 두 색 섞기 (t=0 → a, t=1 → b) */
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
}
const lighten = (c, t) => mix(c, '#FFFFFF', t);
const darken = (c, t) => mix(c, '#000000', t);

// ---------- 난수 ----------
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DEFAULT_DIMS = { energy: 50, emotion: 50, warmth: 50, order: 50, openness: 50, distance: 50 };
function normDims(d) {
  const o = { ...DEFAULT_DIMS };
  if (d) for (const k of Object.keys(o)) if (Number.isFinite(+d[k])) o[k] = Math.max(0, Math.min(100, +d[k]));
  return o;
}

/** 사주가 없을 때 성향으로 고르는 오행 */
function personaElement(d) {
  const s = {
    목: d.openness * 0.6 + d.warmth * 0.4,
    화: d.energy * 0.6 + d.emotion * 0.4,
    토: d.warmth * 0.45 + d.order * 0.3 + (100 - d.emotion) * 0.25,
    금: d.order * 0.6 + (100 - d.warmth) * 0.4,
    수: (100 - d.energy) * 0.5 + d.openness * 0.25 + d.distance * 0.25,
  };
  let best = '토', bv = -1;
  for (const k of ELEMENT_ORDER) if (s[k] > bv) { bv = s[k]; best = k; }
  return best;
}

/** 카드의 대표 오행 (사주 일간 → 없으면 성향) */
export function elementOf(card, override) {
  if (override && ELEMENT_COLORS[override]) return override;
  const e = card && card.saju && card.saju.dayElement;
  if (e && ELEMENT_COLORS[e]) return e;
  return personaElement(normDims(card && card.dims));
}

/** 카드의 무늬 색 묶음 (화면 포인트 색으로도 씀) */
export function paletteOf(card, opts = {}) {
  const d = normDims(card && card.dims);
  const el = elementOf(card, opts.element);
  const base0 = ELEMENT_COLORS[el];
  const warm = (d.warmth - 50) / 50; // -1(쿨) ~ 1(다정)
  const base = mix(base0, warm >= 0 ? '#D9824E' : '#5C7FA8', Math.abs(warm) * 0.3);
  const next = ELEMENT_COLORS[ELEMENT_ORDER[(ELEMENT_ORDER.indexOf(el) + 1) % 5]];
  const dark = !!opts.dark;
  return {
    element: el,
    base,
    deep: el === '금' ? mix(base, '#2F3540', 0.55) : darken(base, 0.24),
    light: el === '금' ? mix(base, '#7D8798', 0.3) : lighten(base, 0.16),
    accent: mix(base, next, 0.45),
    ink: dark ? INK_DARK : INK,
    bg: dark ? mix(PAPER_DARK, base, 0.1) : mix(PAPER, base, 0.075),
  };
}

// ---------- 곡선 ----------
const f1 = (v) => Math.round(v * 10) / 10;
function smoothPath(pts) {
  if (pts.length < 2) return '';
  let d = `M${f1(pts[0][0])} ${f1(pts[0][1])}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${f1(c1x)} ${f1(c1y)} ${f1(c2x)} ${f1(c2y)} ${f1(p2[0])} ${f1(p2[1])}`;
  }
  return d;
}
function ellipsePath(cx, cy, rx, ry) {
  return `M${f1(cx - rx)} ${f1(cy)}a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(rx * 2)} 0a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(-rx * 2)} 0`;
}

/**
 * 결 무늬의 선 정보
 * @param {object} card  공개 카드 (dims, saju, nickname, createdAt)
 * @param {object} opts  { width, height, seed, element, dark, detail(0.4~1), warp(x,y0)→dy, countScale, palette }
 * @returns {{ width, height, bg, paths:[{d, stroke, width, opacity}] }}
 */
export function gyeolGeometry(card, opts = {}) {
  const W = opts.width || 800;
  const H = opts.height || 500;
  const detail = opts.detail ?? 1;
  const d = normDims(card && card.dims);
  const seed = opts.seed ?? hashStr(((card && card.nickname) || '') + ((card && card.createdAt) || ''));
  const R = mulberry32(seed);
  const pal = opts.palette || paletteOf(card, opts);
  const scale = (W / 800) * (opts.strokeScale || 1);

  const e = d.energy / 100, em = d.emotion / 100, o = d.order / 100, op = d.openness / 100, dist = d.distance / 100;
  const chaos = 1 - o;

  // 에너지 → 선 개수, 관계 거리 → 선 간격(가까울수록 다발로 뭉침)
  const n = Math.max(5, Math.round((11 + e * 20) * (opts.countScale ?? 1) * (0.55 + 0.45 * detail)));
  const huddle = (1 - dist) * 0.78;
  const bundle = 3 + Math.floor(R() * 2);
  const top = -0.12 * H, span = 1.24 * H;
  const baseY = [];
  for (let i = 0; i < n; i++) {
    const t = n === 1 ? 0.5 : i / (n - 1);
    const b0 = Math.floor(i / bundle) * bundle;
    const b1 = Math.min(n - 1, b0 + bundle - 1);
    const center = n === 1 ? 0.5 : ((b0 + b1) / 2) / (n - 1);
    const jitter = (R() - 0.5) * chaos * 0.6 / n;
    baseY.push(top + span * (t + (center - t) * huddle + jitter));
  }

  // 마음 날씨 → 물결 진폭, 호기심 → 주파수 변화, 일하는 리듬 → 위상 정돈
  const amp = H * (0.018 + 0.1 * em);
  const f0 = 0.7 + R() * 0.9;
  const phi0 = R() * Math.PI * 2;
  const dphi = (R() - 0.5) * 0.5;
  const chirpA = op * 1.6, chirpF = 0.5 + R() * 1.2, chirpP = R() * Math.PI * 2;

  // 옹이(나뭇결의 눈): 1~3개, 호기심이 많을수록 늘어남
  const knots = [];
  const nk = 1 + (R() < op ? 1 : 0) + (R() < op * 0.35 ? 1 : 0);
  for (let k = 0; k < nk; k++) {
    knots.push({ x: W * (0.18 + R() * 0.64), y: H * (0.22 + R() * 0.56), r: Math.min(H, W * 0.8) * (0.05 + R() * 0.05) * (0.85 + em * 0.3) });
  }

  const step = W / Math.round(18 + 30 * detail);
  const colorBag = [pal.base, pal.base, pal.base, pal.deep, pal.deep, pal.light, pal.light, pal.accent, pal.ink];
  const branchP = Math.max(0, (d.openness - 42) / 58) * 0.45;
  const paths = [];

  const lineY = (x, y0, L) => {
    const u = x / W;
    const phase = 2 * Math.PI * L.f * u + L.phi + chirpA * Math.sin(2 * Math.PI * chirpF * u + chirpP);
    let y = y0 + L.a * Math.sin(phase) + L.a * 0.32 * op * Math.sin(2.3 * phase + L.phi2);
    y += L.na * (Math.sin(2 * Math.PI * L.nf * u + L.np) + 0.5 * Math.sin(2 * Math.PI * L.nf * 2.7 * u + L.np * 1.7));
    for (const K of knots) {
      const dy0 = y0 - K.y;
      const s = dy0 === 0 ? 1 : Math.sign(dy0);
      const fx = Math.exp(-((x - K.x) ** 2) / (2 * (K.r * 2.3) ** 2));
      const fy = Math.exp(-(dy0 ** 2) / (2 * (K.r * 2.6) ** 2));
      y += s * K.r * 1.9 * fx * fy;
    }
    if (opts.warp) y += opts.warp(x, y0);
    return y;
  };

  for (let i = 0; i < n; i++) {
    const L = {
      a: amp * (1 - chaos * 0.45 + chaos * 0.9 * R()),
      f: f0 * (1 + (R() - 0.5) * op * 0.7),
      phi: phi0 + i * dphi + chaos * (R() - 0.5) * Math.PI * 1.3,
      phi2: R() * Math.PI * 2,
      na: H * 0.014 * chaos * (0.5 + R()),
      nf: 2.5 + R() * 3,
      np: R() * Math.PI * 2,
    };
    const pts = [];
    for (let x = -0.06 * W; x <= W * 1.06 + 0.1; x += step) pts.push([x, lineY(x, baseY[i], L)]);
    const color = colorBag[Math.floor(R() * colorBag.length)];
    const isInk = color === pal.ink;
    const ring = i % 5 === 2;
    const w = scale * (isInk ? 0.7 + R() * 0.5 : (0.9 + R() * 1.5) * (ring ? 1.9 : 1));
    paths.push({ d: smoothPath(pts), stroke: color, width: f1(w * 10) / 10, opacity: isInk ? 0.4 : f1((0.62 + R() * 0.36) * 100) / 100 });

    // 갈래: 호기심이 많을수록 선이 갈라져 나감
    if (R() < branchP) {
      const xs = W * (0.15 + R() * 0.55);
      const dir = R() < 0.5 ? -1 : 1;
      const spread = (span / n) * (0.6 + R() * 0.8);
      const bp = [];
      for (let x = xs; x <= W * 1.06 + 0.1; x += step) {
        const t = Math.min(1, (x - xs) / (W * 0.45));
        bp.push([x, lineY(x, baseY[i], L) + dir * spread * (t * t * (3 - 2 * t))]);
      }
      if (bp.length > 2) paths.push({ d: smoothPath(bp), stroke: pal.light, width: f1(w * 0.7 * 10) / 10, opacity: 0.7 });
    }
  }

  // 옹이 테두리
  for (const K of knots) {
    const rings = 3 + Math.floor(R() * 2);
    const flat = 0.38 + R() * 0.1;
    for (let j = 0; j < rings; j++) {
      const rx = K.r * (0.28 + j * 0.34), ry = rx * (flat + j * 0.03);
      paths.push({ d: ellipsePath(K.x, K.y, rx, ry), stroke: j === 0 ? pal.deep : pal.base, width: f1(scale * (1 + R()) * 10) / 10, opacity: 0.6 });
    }
  }

  return { width: W, height: H, bg: pal.bg, paths, palette: pal };
}

function toSvg(geos, { width, height, bg, animate, label, cls }) {
  let body = '';
  let idx = 0;
  for (const g of geos) {
    for (const p of g.paths) {
      const anim = animate ? ` pathLength="1" style="--i:${idx}"` : '';
      body += `<path d="${p.d}" stroke="${p.stroke}" stroke-width="${p.width}" stroke-opacity="${p.opacity}"${anim}/>`;
      idx++;
    }
  }
  const bgRect = bg && bg !== 'none' ? `<rect width="${width}" height="${height}" fill="${bg}"/>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid slice" class="${cls || 'gyeol-svg'}${animate ? ' draw' : ''}" role="img" aria-label="${label || '결 무늬'}" focusable="false">${bgRect}<g fill="none" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`;
}

const cache = new Map();
function cached(key, fn) {
  if (cache.has(key)) return cache.get(key);
  const v = fn();
  if (cache.size > 400) cache.clear();
  cache.set(key, v);
  return v;
}

/**
 * 한 사람의 결 무늬 SVG
 * @param {object} card
 * @param {{width?:number, height?:number, seed?:number, element?:string, dark?:boolean, detail?:number, animate?:boolean, bg?:string}} opts
 */
export function drawGyeol(card, opts = {}) {
  const width = Math.round(opts.width || 800), height = Math.round(opts.height || 500);
  const key = ['g', card && card.nickname, card && card.createdAt, JSON.stringify(card && card.dims), card && card.saju && card.saju.dayElement, width, height, opts.seed, opts.element, opts.dark, opts.detail, opts.animate, opts.bg, opts.strokeScale].join('|');
  return cached(key, () => {
    const g = gyeolGeometry(card, { ...opts, width, height });
    return toSvg([g], { width, height, bg: opts.bg ?? g.bg, animate: opts.animate, label: '결 무늬' });
  });
}

/** 썸네일용(선 수·점 수를 줄여 빠르게) */
export function drawThumb(card, opts = {}) {
  return drawGyeol(card, { width: 320, height: 220, detail: 0.45, strokeScale: 2.1, ...opts });
}

/** 두 사람의 결이 엮이는 선 정보 (SVG·캔버스 공용) */
export function pairGeometry(cardA, cardB, opts = {}) {
  const width = Math.round(opts.width || 800), height = Math.round(opts.height || 500);
  const lift = height * 0.2;
  const warpA = (x) => lift * Math.cos(Math.PI * Math.min(1, Math.max(0, x / width))) * -1;
  const warpB = (x) => lift * Math.cos(Math.PI * Math.min(1, Math.max(0, x / width)));
  const gA = gyeolGeometry(cardA, { width, height, detail: opts.detail, dark: opts.dark, element: opts.elementA, warp: warpA, countScale: 0.62, strokeScale: opts.strokeScale });
  const gB = gyeolGeometry(cardB, { width, height, detail: opts.detail, dark: opts.dark, element: opts.elementB, warp: warpB, countScale: 0.62, strokeScale: opts.strokeScale });
  // 서로 번갈아 그려서 엮인 느낌을 낸다
  const paths = [];
  const len = Math.max(gA.paths.length, gB.paths.length);
  for (let i = 0; i < len; i++) {
    if (gA.paths[i]) paths.push(gA.paths[i]);
    if (gB.paths[i]) paths.push(gB.paths[i]);
  }
  return { width, height, bg: mix(gA.bg, gB.bg, 0.5), paths, paletteA: gA.palette, paletteB: gB.palette };
}

/**
 * 두 사람의 결이 엮이는 무늬: 왼쪽에서 위에 있던 A의 결과 아래에 있던 B의 결이 가운데서 서로 건너간다.
 */
export function drawPair(cardA, cardB, opts = {}) {
  const width = Math.round(opts.width || 800), height = Math.round(opts.height || 500);
  const key = ['p', cardA && cardA.nickname, cardA && cardA.createdAt, cardB && cardB.nickname, cardB && cardB.createdAt, width, height, opts.dark, opts.detail, opts.animate, opts.elementA, opts.elementB, opts.strokeScale, opts.bg].join('|');
  return cached(key, () => {
    const g = pairGeometry(cardA, cardB, { ...opts, width, height });
    return toSvg([g], { width, height, bg: opts.bg ?? g.bg, animate: opts.animate, label: '두 사람의 결이 엮인 무늬' });
  });
}

function paintPaths(ctx, g, x, y, width, height) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = g.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const p of g.paths) {
    ctx.globalAlpha = p.opacity;
    ctx.strokeStyle = p.stroke;
    ctx.lineWidth = p.width;
    ctx.stroke(new Path2D(p.d));
  }
  ctx.restore();
}

/** 캔버스에 두 사람의 엮인 결 그리기 (관계 공유 이미지용) */
export function paintPair(ctx, cardA, cardB, { x = 0, y = 0, width, height, elementA, elementB } = {}) {
  const g = pairGeometry(cardA, cardB, { width, height, elementA, elementB });
  paintPaths(ctx, g, x, y, width, height);
  return { a: g.paletteA, b: g.paletteB };
}

/** 캔버스에 결 무늬 그리기 (공유 이미지용) */
export function paintGyeol(ctx, card, { x = 0, y = 0, width, height, element } = {}) {
  const g = gyeolGeometry(card, { width, height, element });
  paintPaths(ctx, g, x, y, width, height);
  return g.palette;
}
