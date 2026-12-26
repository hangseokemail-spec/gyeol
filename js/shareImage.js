// 공유 이미지: 캔버스로 1080×1350 결 카드를 그려 저장한다.
// 카카오톡 같은 인앱 브라우저는 다운로드가 막히는 경우가 많아서, 그때는 이미지를 화면에 띄워 길게 눌러 저장하게 안내한다.
import { DIMS } from './integrate.js';
import { paintGyeol, paintPair, mix } from './pattern.js';

const W = 1080, H = 1350;
const PAPER = '#FAF7F0';
const INK = '#1A1714';
const INK2 = '#6B6255';
const SERIF = `'Gowun Batang', 'Nanum Myeongjo', 'Noto Serif KR', 'Noto Serif CJK KR', 'AppleMyungjo', 'Batang', serif`;
const SANS = `'Pretendard Variable', Pretendard, -apple-system, 'Apple SD Gothic Neo', 'Noto Sans KR', 'Noto Sans CJK KR', 'Malgun Gothic', sans-serif`;

export const isInApp = () => /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|Line\/|DaumApps|everytimeApp|SamsungBrowser\/[0-9.]+ \(inapp/i.test(navigator.userAgent || '');

async function fontsReady() {
  try {
    if (!document.fonts) return;
    await Promise.race([
      Promise.all([
        document.fonts.load(`700 80px 'Gowun Batang'`),
        document.fonts.load(`600 30px 'Pretendard Variable'`),
      ]),
      new Promise((r) => setTimeout(r, 1500)),
    ]);
  } catch { /* 글꼴이 막혀도 기본 글꼴로 그린다 */ }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** 글자가 넓이를 넘으면 글자 크기를 줄여서 맞춘다 */
function fitText(ctx, text, maxW, size, weight, family, min = 24) {
  let s = size;
  ctx.font = `${weight} ${s}px ${family}`;
  while (ctx.measureText(text).width > maxW && s > min) {
    s -= 2;
    ctx.font = `${weight} ${s}px ${family}`;
  }
  return s;
}

/**
 * 결 카드 캔버스 만들기
 * @param {object} card 공개 카드
 * @param {{ name:{full:string}, tags?:string[], element?:string|null, siteUrl?:string }} info
 */
export async function drawShareCanvas(card, info = {}) {
  await fontsReady();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');

  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  // 결 무늬
  const artH = 540;
  const pal = paintGyeol(ctx, card, { x: 0, y: 0, width: W, height: artH, element: info.element || undefined });
  const fade = ctx.createLinearGradient(0, artH - 220, 0, artH);
  fade.addColorStop(0, 'rgba(242,236,223,0)');
  fade.addColorStop(1, PAPER);
  ctx.fillStyle = fade;
  ctx.fillRect(0, artH - 220, W, 220);

  const accent = pal.deep || INK;
  const L = 84, R = W - 84, CW = R - L;
  let y = artH - 60;

  // 닉네임의 결
  ctx.fillStyle = INK2;
  ctx.textBaseline = 'alphabetic';
  fitText(ctx, `${card.nickname || ''} 님의 결`, CW, 36, 500, SANS);
  ctx.fillText(`${card.nickname || ''} 님의 결`, L, y);
  y += 104;

  // 결 이름
  const full = (info.name && info.name.full) || '';
  ctx.fillStyle = INK;
  fitText(ctx, full, CW, 96, 700, SERIF, 48);
  ctx.fillText(full, L, y);
  y += 46;

  // 태그
  const tags = (info.tags || []).slice(0, 4).map((t) => (String(t).startsWith('#') ? String(t) : `#${t}`));
  ctx.font = `500 28px ${SANS}`;
  let tx = L;
  const ty = y + 8;
  for (const t of tags) {
    const tw = ctx.measureText(t).width + 36;
    if (tx + tw > R) break;
    ctx.fillStyle = mix(PAPER, accent, 0.12);
    roundRect(ctx, tx, ty, tw, 52, 26);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.fillText(t, tx + 18, ty + 36);
    tx += tw + 12;
  }
  y = ty + 52 + 70;

  // 6차원 막대
  const dims = card.dims || {};
  const rowH = 82;
  ctx.textBaseline = 'alphabetic';
  for (const d of DIMS) {
    const v = Math.max(0, Math.min(100, Number(dims[d.id]) || 50));
    ctx.fillStyle = INK;
    ctx.font = `600 27px ${SANS}`;
    ctx.fillText(d.label, L, y);
    ctx.fillStyle = INK2;
    ctx.font = `400 23px ${SANS}`;
    ctx.textAlign = 'right';
    ctx.fillText(`${d.left} ↔ ${d.right}`, R, y);
    ctx.textAlign = 'left';
    const by = y + 20;
    ctx.fillStyle = mix(PAPER, INK, 0.12);
    roundRect(ctx, L, by, CW, 8, 4);
    ctx.fill();
    ctx.fillStyle = mix(PAPER, INK, 0.3);
    ctx.fillRect(L + CW / 2 - 1, by - 4, 2, 16);
    const px = L + (CW * v) / 100;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(px, by + 4, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PAPER;
    ctx.lineWidth = 4;
    ctx.stroke();
    y += rowH;
  }

  // 사이트 이름
  ctx.fillStyle = INK;
  ctx.font = `700 44px ${SERIF}`;
  ctx.fillText('결', L, H - 64);
  ctx.fillStyle = INK2;
  ctx.font = `400 24px ${SANS}`;
  const sub = info.siteUrl ? info.siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : '나의 결, 우리의 결';
  ctx.fillText(sub.length > 44 ? '나의 결, 우리의 결' : sub, L + 64, H - 70);
  return cv;
}

function toBlob(cv) {
  return new Promise((resolve) => {
    if (cv.toBlob) cv.toBlob((b) => resolve(b), 'image/png');
    else resolve(null);
  });
}

/** 이미지를 화면에 띄우고 길게 눌러 저장하도록 안내 */
export function showImageOverlay(dataUrl, { title = '이미지를 길게 눌러 저장하세요', onClose } = {}) {
  const old = document.getElementById('img-overlay');
  if (old) old.remove();
  const box = document.createElement('div');
  box.id = 'img-overlay';
  box.className = 'overlay';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-modal', 'true');
  box.setAttribute('aria-label', title);
  const inner = document.createElement('div');
  inner.className = 'overlay-inner';
  const p = document.createElement('p');
  p.className = 'overlay-title';
  p.textContent = title;
  const img = document.createElement('img');
  img.src = dataUrl;
  img.alt = '저장할 이미지';
  img.className = 'overlay-img';
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn btn-line';
  btn.textContent = '닫기';
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); if (onClose) onClose(); };
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  btn.addEventListener('click', close);
  box.addEventListener('click', (e) => { if (e.target === box) close(); });
  document.addEventListener('keydown', onKey);
  inner.append(p, img, btn);
  box.append(inner);
  document.body.append(box);
  btn.focus();
  return box;
}

/** 캔버스를 파일로 저장(인앱 브라우저·아이폰은 화면에 띄워 길게 눌러 저장) */
export async function saveCanvas(cv, fileName) {
  const dataUrl = cv.toDataURL('image/png');
  if (isInApp()) {
    showImageOverlay(dataUrl);
    return 'overlay';
  }
  const blob = await toBlob(cv);
  try {
    const a = document.createElement('a');
    a.href = blob ? URL.createObjectURL(blob) : dataUrl;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.append(a);
    a.click();
    a.remove();
    if (blob) setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    // 아이폰은 다운로드가 조용히 무시될 수 있어 이미지도 함께 띄운다
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent || '')) {
      showImageOverlay(dataUrl, { title: '저장이 안 됐다면 이미지를 길게 눌러 저장하세요' });
      return 'overlay';
    }
    return 'download';
  } catch {
    showImageOverlay(dataUrl);
    return 'overlay';
  }
}
export const safeName = (s) => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 24) || '결';

/**
 * 결 카드 이미지 저장
 * @returns {Promise<'download'|'overlay'>}
 */
export async function saveCardImage(card, info = {}) {
  const cv = await drawShareCanvas(card, info);
  return saveCanvas(cv, `결-${safeName(card.nickname)}.png`);
}

/** 여러 줄로 나누기 (한국어는 글자 단위로 끊어도 자연스럽게, 가능하면 띄어쓰기에서) */
function wrapLines(ctx, text, maxW, maxLines) {
  const words = String(text || '').replace(/\*\*/g, '').split(/(\s+)/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur + w;
    if (ctx.measureText(t.trim()).width <= maxW || !cur.trim()) { cur = t; continue; }
    lines.push(cur.trim());
    cur = w.trimStart();
  }
  if (cur.trim()) lines.push(cur.trim());
  // 한 단어가 너무 길면 글자 단위로 자르기
  const out = [];
  for (const line of lines) {
    let l = line;
    while (ctx.measureText(l).width > maxW && l.length > 1) {
      let i = l.length - 1;
      while (i > 1 && ctx.measureText(l.slice(0, i)).width > maxW) i--;
      out.push(l.slice(0, i));
      l = l.slice(i);
    }
    out.push(l);
  }
  if (out.length > maxLines) {
    const cut = out.slice(0, maxLines);
    let last = cut[maxLines - 1];
    while (ctx.measureText(last + '…').width > maxW && last.length > 1) last = last.slice(0, -1);
    cut[maxLines - 1] = last + '…';
    return cut;
  }
  return out;
}

/**
 * 관계 카드 캔버스: 엮인 결 무늬, 두 사람 이름, 콤비 이름, 케미 유형, 관계 유형, 잘 맞는 점 한두 줄
 * @param {{names:[string,string], comboName:string, chem:{name,emoji}, mode:{label,emoji}, good:string[], elementA?, elementB?, siteUrl?}} info
 */
export async function drawPairShareCanvas(cardA, cardB, info = {}) {
  await fontsReady();
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, W, H);

  const artH = 600;
  const pals = paintPair(ctx, cardA, cardB, { x: 0, y: 0, width: W, height: artH, elementA: info.elementA || undefined, elementB: info.elementB || undefined });
  const fade = ctx.createLinearGradient(0, artH - 240, 0, artH);
  fade.addColorStop(0, 'rgba(242,236,223,0)');
  fade.addColorStop(1, PAPER);
  ctx.fillStyle = fade;
  ctx.fillRect(0, artH - 240, W, 240);

  const L = 84, R = W - 84, CW = R - L;
  const [nA, nB] = info.names || [cardA.nickname, cardB.nickname];
  let y = artH - 40;
  ctx.textBaseline = 'alphabetic';

  // 두 사람 이름 + 색 점
  ctx.font = `600 36px ${SANS}`;
  const dot = (x, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y - 12, 11, 0, Math.PI * 2); ctx.fill(); };
  let x = L;
  dot(x + 11, (pals.a && pals.a.deep) || INK); x += 32;
  ctx.fillStyle = INK; ctx.fillText(nA, x, y); x += ctx.measureText(nA).width + 26;
  ctx.fillStyle = INK2; ctx.font = `400 32px ${SANS}`; ctx.fillText('×', x, y); x += ctx.measureText('×').width + 26;
  ctx.font = `600 36px ${SANS}`;
  dot(x + 11, (pals.b && pals.b.deep) || INK2); x += 32;
  ctx.fillStyle = INK; ctx.fillText(nB, x, y);
  y += 112;

  // 콤비 이름
  const combo = info.comboName || '둘의 결';
  ctx.fillStyle = INK;
  fitText(ctx, combo, CW, 100, 700, SERIF, 52);
  ctx.fillText(combo, L, y);
  y += 72;

  // 케미 유형 · 관계 유형 칩
  const chips = [];
  if (info.chem && info.chem.name) chips.push(`${info.chem.emoji ? info.chem.emoji + ' ' : ''}${info.chem.name}`);
  if (info.mode && info.mode.label) chips.push(`${info.mode.emoji ? info.mode.emoji + ' ' : ''}${info.mode.label} 사이`);
  ctx.font = `600 30px ${SANS}`;
  let cx = L;
  const accent = (pals.a && pals.a.deep) || INK;
  for (const t of chips) {
    const tw = ctx.measureText(t).width + 40;
    ctx.fillStyle = mix(PAPER, accent, 0.13);
    roundRect(ctx, cx, y - 40, tw, 58, 29);
    ctx.fill();
    ctx.fillStyle = INK;
    ctx.fillText(t, cx + 20, y);
    cx += tw + 12;
  }
  y += 86;

  // 잘 맞는 점
  const good = (info.good || []).filter(Boolean).slice(0, 2);
  if (good.length) {
    ctx.fillStyle = INK2;
    ctx.font = `700 26px ${SANS}`;
    ctx.fillText('잘 맞는 점', L, y);
    y += 50;
    ctx.font = `400 32px ${SANS}`;
    for (const g of good) {
      const lines = wrapLines(ctx, g, CW - 34, 2);
      ctx.fillStyle = '#3F8F5E';
      ctx.beginPath(); ctx.arc(L + 8, y - 11, 7, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK;
      for (const line of lines) { ctx.fillText(line, L + 34, y); y += 48; }
      y += 14;
    }
  }

  // 사이트 이름
  ctx.fillStyle = INK;
  ctx.font = `700 44px ${SERIF}`;
  ctx.fillText('결', L, H - 64);
  ctx.fillStyle = INK2;
  ctx.font = `400 24px ${SANS}`;
  const sub = info.siteUrl ? info.siteUrl.replace(/^https?:\/\//, '').replace(/\/$/, '') : '나의 결, 우리의 결';
  ctx.fillText(sub.length > 44 ? '나의 결, 우리의 결' : sub, L + 64, H - 70);
  return cv;
}

/** 관계 카드 이미지 저장 */
export async function savePairImage(cardA, cardB, info = {}) {
  const cv = await drawPairShareCanvas(cardA, cardB, info);
  const [a, b] = info.names || [cardA.nickname, cardB.nickname];
  return saveCanvas(cv, `결-${safeName(a)}-${safeName(b)}.png`);
}
