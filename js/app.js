// 결 — 라우터와 화면
// 해시 라우팅(#/...)이라 깃허브 페이지의 하위 경로(/저장소이름/)에서도 그대로 동작한다.
import * as store from './store.js';
import { CONFIG } from './config.js';
import { SCALE, ITEMS, INTERLUDES } from './questions.js';
import * as Q from './questions.js';
import { scoreAnswers } from './scoring.js';
import { REGIONS, computeSaju, toPublicSaju, sajuPillarsBlock, edgeNotes } from './saju.js';
import { koreanLeapMonth, koreanLunarMonthDays } from './klunar.js';
import { buildCard, DIMS } from './integrate.js';
import { cardFromRaw, needsRebuild } from './rebuild.js';
import { gyeolName, selfReport } from './reportSelf.js';
import { MODES, pairSummary, pairReport } from './reportPair.js';
import { yearPreview } from './preview2027.js';
import { deepSaju } from './sajuDeep.js';
import { deepReport } from './reportDeep.js';
import { dailyReading } from './daily.js';
import { buildCtx, seoulYmd, addDays } from './fortune.js';
import { readDay, readWeek, readMonth, peekDay } from './futureDay.js';
import { year2027 } from './year2027.js';
import { ASK as T_ASK, ASK_INTRO as T_ASK_INTRO, HOUR_NOTE as T_HOUR_NOTE, ASK_RHYTHM as T_ASK_R, ASK_VS as T_ASK_VS, ASK_INTRO2 as T_ASK_INTRO2, VALUES as T_VALUES, STRENGTHS as T_STRS } from './copy/futureText.js';
import { rhythmOf } from './futureDay.js';
import { GAN as S_GAN, ZHI as S_ZHI } from './saju.js';
import { askOf, linesFrom, thinStrokes, readJeom, loadJeom, putJeom, dropJeom, sameAsk } from './jeom.js';
import { ASKS as J_ASKS, AFTER as J_AFTER, HEX as J_HEX } from './copy/jeomText.js';
import { makeBoard, drawable, settle, spiral, thumbSvg } from './jeomBoard.js';
import { hourWave, todayWave, hourList } from './hourWave.js';
import { groupReport } from './reportGroup.js';
import { groupFill, EL_WORD, EL_GIVES } from './reportFill.js';
import { bujeokOf, bujeokCanvas, bujeokWallpaper } from './bujeok.js';
import { h, rich, renderSections, renderBlock, renderCards, compactSection, autoSummary } from './render.js';
import { drawGyeol, drawThumb, drawPair, paletteOf, mix } from './pattern.js';
import { saveCardImage, savePairImage, saveCanvas, safeName } from './shareImage.js';
import { josa, hashStr } from './util/text.js';
import { createAI } from './ai.js';
import { selfRequest, pairRequest, askRequest } from './aiPrompts.js';

const $app = document.getElementById('app');
// AI 풀이: 결 3.7부터 운영자 키 하나로 모두에게(중계 서버). 설정은 운영자만 — 맨 위 '내 정보' 옆 ⚙️
const AI = createAI({ prefix: 'gyeol', openSheet: (...a) => openSheet(...a), mainBtn: 'btn-ink', toast: (t) => toast(t), server: CONFIG.aiServer ? { app: 'gyeol', url: CONFIG.aiServer, token: () => store.aiToken() } : null });
const $nav = document.getElementById('topnav');
const PROG_KEY = 'gyeol.progress';
const MODE_KEY = 'gyeol.pairMode';
const PRIVATE_NOTE = '나만 보는 결과예요. 내 화면에서 바로 계산하고 어디에도 저장하지 않아요. 상대에게 알림도 가지 않아요.';
const PREFILL_KEY = 'gyeol.loginPrefill';
const MADE_KEY = 'gyeol.madeRooms'; // 이 기기에서 만든 모임 [{id, name, at}] (아직 참여 전이어도 내 정보에서 찾게)
/** 사람 이름 + 님 */
const nim = (n) => `${String(n || '').trim()} 님`;
const GAN_KO = (gz) => (S_GAN[gz[0]] ? S_GAN[gz[0]].ko : '') + (S_ZHI[gz[1]] ? S_ZHI[gz[1]].ko : '');
const pad2 = (n) => String(n).padStart(2, '0');
/** 생년월일 → 불러오기용 열쇠 'YYYY-MM-DD' (양력·음력 구분 없이 입력한 그대로) */
const birthKeyOf = (b) => (b && b.year && b.month && b.day ? `${b.year}-${pad2(b.month)}-${pad2(b.day)}` : '');
function ssGet(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } }
function ssSet(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* 무시 */ } }

// ====================================================================== 공용 도구
/** 자식 갈아 끼우기 (null·false는 건너뜀, 배열은 펼침) */
function put(node, ...kids) {
  node.replaceChildren();
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) node.append(k);
  return node;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isDark = () => false; // 늘 밝은 화면(결 3.7 · 모둠결 2.4, 사용자 결정)
const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const siteBase = () => location.href.split('#')[0];
const linkTo = (path) => `${siteBase()}#${path}`;
const go = (path) => { if (location.hash === `#${path}`) route(); else location.hash = path; };
const scaleLabel = (s) => (typeof s === 'string' ? s : (s && (s.label || s.text)) || '');
const scaleValue = (s, i) => (s && typeof s === 'object' && Number.isFinite(s.v) ? s.v : i + 1);
const interText = (x) => (typeof x === 'string' ? x : (x && (x.text || x.title)) || '');

function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 저장 불가 환경 */ } }
function lsDel(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } }

let toastTimer;
function toast(msg) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
}

const nameCache = new Map();
/** 결 이름 (실패해도 화면은 계속) */
function nameOf(card) {
  const key = `${card && card.nickname}|${card && card.createdAt}`;
  if (nameCache.has(key)) return nameCache.get(key);
  let n;
  try { n = gyeolName(card); } catch (e) { console.warn('결 이름을 만들지 못했어요', e); }
  if (!n || !n.full) n = { adj: '', noun: '', full: `${nim((card && card.nickname) || '')}의 결`, element: null, emoji: '' };
  nameCache.set(key, n);
  return n;
}

/** 사람의 포인트 색을 화면 변수로 */
function accentStyle(card) {
  const dark = isDark();
  const pal = paletteOf(card, { element: nameOf(card).element || undefined, dark });
  return { '--el': pal.base, '--el-deep': pal.deep, '--el-light': pal.light, '--el-soft': mix(dark ? '#1B1916' : '#FAF7F0', pal.base, dark ? 0.34 : 0.2) };
}

function artFor(card, w, hgt, extra = {}) {
  return drawGyeol(card, { width: w, height: hgt, element: nameOf(card).element || undefined, dark: isDark(), ...extra });
}
function thumbFor(card) {
  return drawThumb(card, { element: nameOf(card).element || undefined, dark: isDark() });
}

// ---------- 링크 공유/복사 (카카오 인앱 브라우저까지 고려) ----------
async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch { /* 아래 대체 방법으로 */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
    document.body.append(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch { return false; }
}

function showManualCopy(url) {
  const old = document.getElementById('copy-overlay');
  if (old) old.remove();
  const input = h('input', { class: 'field', value: url, readonly: true, 'aria-label': '링크' });
  const close = () => box.remove();
  const box = h('div', { id: 'copy-overlay', class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-label': '링크 복사', onclick: (e) => { if (e.target === box) close(); } },
    h('div', { class: 'overlay-inner sheet-card' },
      h('p', { class: 'overlay-title', text: '아래 링크를 길게 눌러 복사해 주세요' }),
      input,
      h('button', { class: 'btn btn-line', type: 'button', onclick: close, text: '닫기' })));
  document.body.append(box);
  input.focus();
  input.select();
}

async function shareLink(url, { title = '결', text = '' } = {}) {
  const touch = window.matchMedia && matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (e) {
      if (e && e.name === 'AbortError') return 'cancel';
    }
  }
  if (await copyText(url)) {
    toast('링크를 복사했어요. 보내고 싶은 곳에 붙여 넣어 보세요.');
    return 'copied';
  }
  showManualCopy(url);
  return 'manual';
}

// ---------- 화면 틀 ----------
let navWho = undefined;
function setNav() {
  const m = store.me();
  const id = m ? m.id : null;
  if (id !== navWho) { navWho = id; if (typeof AI.refresh === 'function') AI.refresh(); } // 로그인한 사람이 바뀌면 AI 상태(운영자 여부)도 다시
  put($nav, 
    m ? h('a', { href: `#/p/${m.id}`, class: 'nav-link', text: '내 결' }) : h('a', { href: '#/start', class: 'nav-link', text: '검사하기' }),
    m ? h('a', { href: '#/jeom', class: 'nav-link', text: '결 점' }) : null,
    m ? h('a', { href: '#/future', class: 'nav-link', text: '미래 엿보기' }) : null,
    m ? h('a', { href: '#/me', class: 'nav-link', text: '내 정보' }) : h('a', { href: '#/login', class: 'nav-link', text: '불러오기' }),
    m && typeof AI.isOwner === 'function' && AI.isOwner() ? h('button', { type: 'button', class: 'nav-link nav-gear', 'aria-label': 'AI 풀이 설정(운영자)', title: 'AI 풀이 설정', text: '⚙️', onclick: () => AI.openSettings() }) : null);
}
if (typeof AI.onChange === 'function') AI.onChange(() => setNav());

function page(cls, ...kids) {
  const el = h('div', { class: `page ${cls || ''}` }, ...kids);
  put($app, el);
  return el;
}

/** 넓은 가로 화면에서 왼쪽 절반에 까는 결 무늬(첫 화면과 같은 그림). 휴대폰·세로에서는 CSS가 숨김 */
function sideArt() {
  return h('div', { class: 'side-art', 'aria-hidden': 'true', svg: drawGyeol(SAMPLES[1], { width: 900, height: 620, dark: isDark(), animate: false }) });
}

function loading(text = '불러오는 중') {
  page('page-loading', h('div', { class: 'loader', role: 'status' }, h('span', { class: 'loader-line', 'aria-hidden': 'true' }), h('span', { text })));
}

function emptyState(title, body, actions = []) {
  return page('page-empty wrap',
    h('div', { class: 'empty' },
      h('h1', { class: 'empty-title', text: title }),
      body ? h('p', { class: 'muted' }, rich(body)) : null,
      h('div', { class: 'btn-col' }, actions)));
}

function btn(label, onclick, cls = 'btn-ink', attrs = {}) {
  return h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs, text: label });
}
function linkBtn(label, href, cls = 'btn-ink', attrs = {}) {
  return h('a', { class: `btn ${cls}`, href, ...attrs, text: label });
}

/** 탭 */
function tabs(list, active, onPick, cls = 'tabs') {
  const bar = h('div', { class: cls, role: 'tablist' });
  const draw = (cur) => {
    put(bar, ...list.map((t) => h('button', {
      type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(t.id === cur), dataset: { id: t.id },
      onclick: () => { draw(t.id); onPick(t.id); },
    }, t.emoji ? h('span', { class: 'tab-emoji', 'aria-hidden': 'true', text: t.emoji }) : null, h('span', { text: t.label }))));
  };
  draw(active);
  return bar;
}

/** 아래에서 올라오는 시트 */
function openSheet(label, ...content) {
  const old = document.getElementById('sheet');
  if (old) old.remove();
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const panel = h('div', { class: 'sheet', tabindex: '-1' },
    h('div', { class: 'sheet-bar' },
      h('span', { class: 'sheet-label', text: label }),
      h('button', { type: 'button', class: 'btn-text small sheet-close', text: '닫기', onclick: close })),
    content);
  const box = h('div', { id: 'sheet', class: 'overlay overlay-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label, onclick: (e) => { if (e.target === box) close(); } }, panel);
  document.addEventListener('keydown', onKey);
  onLeave(() => document.removeEventListener('keydown', onKey));
  document.body.append(box);
  panel.focus({ preventScroll: true });
  return { close, box };
}

/** 관계 유형 고르기 (5개 카드) → [결과 보기] */
function modePicker({ initial, onGo, goLabel = '결과 보기' }) {
  const modes = (MODES || []).filter(Boolean);
  let cur = modes.some((x) => x.id === initial) ? initial : null;
  const goBtn = btn(goLabel, () => { if (cur) onGo(cur); }, 'btn-ink btn-go', { disabled: cur ? null : true });
  const list = h('div', { class: 'mode-pick', role: 'radiogroup', 'aria-label': '관계 유형' });
  const draw = () => put(list, modes.map((x) => h('button', {
    type: 'button', role: 'radio', class: 'mode-card', 'aria-checked': String(x.id === cur), dataset: { mode: x.id },
    onclick: () => { cur = x.id; draw(); goBtn.disabled = false; },
  },
  h('span', { class: 'mode-emoji', 'aria-hidden': 'true', text: x.emoji || '' }),
  h('span', { class: 'mode-text' }, h('strong', { text: x.label }), x.desc ? h('span', { text: x.desc }) : null))));
  draw();
  return h('div', { class: 'picker' }, h('p', { class: 'picker-q', text: '둘은 어떤 사이예요?' }), list, goBtn);
}

/** 카드를 눌렀을 때 세부 내용을 시트로 */
function openDetail(section, opts = {}) {
  const secs = Array.isArray(section) ? section : [section];
  const first = secs[0] || {};
  return openSheet(first.title || '자세히', h('div', { class: 'sheet-detail', style: opts.style || null }, renderSections(secs, opts)));
}

/** 섹션 묶음 → 요약 카드 격자 (누르면 세부) */
function cardsOf(sections, opts = {}) {
  return renderCards(sections, (s) => openDetail(s.__full || s, opts), opts);
}

/** 결 지도처럼 막대가 중심인 섹션은 짧게 펼쳐 두고, 한 줄 풀이는 시트로 */
function mapPanel(section, opts = {}) {
  if (!section) return null;
  return h('div', { class: 'panel', style: opts.style || null },
    h('h2', { class: 'block-title' },
      section.emoji ? h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: section.emoji }) : null,
      h('span', { text: section.title || '' })),
    section.subtitle ? h('p', { class: 'block-sub' }, rich(section.subtitle)) : null,
    renderSections([compactSection(section)], opts).querySelector('.b-meter') || null,
    h('div', { class: 'panel-foot' }, h('button', { type: 'button', class: 'link-more', text: opts.moreLabel || '한 줄 풀이 보기', onclick: () => openDetail(section, opts) })));
}

function privateNote(cls = '') {
  return h('p', { class: `private-note ${cls}` }, h('span', { class: 'lock', 'aria-hidden': 'true' }), h('span', { text: PRIVATE_NOTE }));
}

function replaceQuery(params) {
  const [path] = location.hash.replace(/^#/, '').split('?');
  const qs = new URLSearchParams(params);
  for (const [k, v] of [...qs.entries()]) if (v == null || v === '' || v === 'undefined') qs.delete(k);
  const s = qs.toString();
  history.replaceState(null, '', `#${path}${s ? `?${s}` : ''}`);
}

// ====================================================================== 라우터
let viewSeq = 0;
let cleanups = [];
function onLeave(fn) { cleanups.push(fn); }

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const qi = raw.indexOf('?');
  const path = qi >= 0 ? raw.slice(0, qi) : raw;
  const query = new URLSearchParams(qi >= 0 ? raw.slice(qi + 1) : '');
  const parts = path.split('/').filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch { return s; } });
  return { path, parts, query };
}

async function route() {
  const seq = ++viewSeq;
  cleanups.forEach((f) => { try { f(); } catch { /* 무시 */ } });
  cleanups = [];
  document.querySelectorAll('.overlay').forEach((o) => o.remove());
  const ctx = { ...parseHash(), alive: () => seq === viewSeq };
  const [a, b, c] = ctx.parts;
  setNav();
  window.scrollTo(0, 0);
  document.body.dataset.view = a || 'home';
  try {
    if (!a) await viewHome(ctx);
    else if (a === 'new-room') await viewNewRoom(ctx);
    else if (a === 'r' && b) await viewRoom(ctx, b);
    else if (a === 'start') await viewStart(ctx);
    else if (a === 'p' && b) await viewProfile(ctx, b);
    else if (a === 'pair' && b && c) await viewPair(ctx, b, c);
    else if (a === 'future') await viewFuture(ctx, b);
    else if (a === 'jeom') await viewJeom(ctx, b);
    else if (a === 'me' && b === 'raw') await viewRaw(ctx);
    else if (a === 'me' || a === 'key') await viewMe(ctx);
    else if (a === 'login') await viewLogin(ctx);
    else if (a === 'm' && b) await viewManualOnly(ctx, b);
    else if (a === 'move') await viewMove(ctx, b);
    else if (a === 'restore') viewRestore(b);
    else emptyState('길을 잃었어요', '주소가 조금 달라진 것 같아요. 처음 화면에서 다시 시작해 볼까요?', [linkBtn('처음으로', '#/')]);
  } catch (e) {
    if (!ctx.alive()) return;
    console.error(e);
    emptyState('잠깐 엉켰어요', (e && e.code && e.message) || '화면을 그리다가 실을 놓쳤어요. 새로고침하면 대개 풀려요.', [
      btn('새로고침', () => location.reload()), linkBtn('처음으로', '#/', 'btn-line')]);
  }
  if (ctx.alive()) {
    const h1 = $app.querySelector('h1');
    if (h1 && document.activeElement === document.body) { h1.setAttribute('tabindex', '-1'); h1.focus({ preventScroll: true }); }
  }
}

// ====================================================================== 첫 화면
const SAMPLES = [
  { nickname: '견본1', createdAt: 'a', dims: { energy: 30, emotion: 22, warmth: 45, order: 85, openness: 35, distance: 70 }, saju: { dayElement: '금' }, caption: '잔잔하고 계획적인 결' },
  { nickname: '견본2', createdAt: 'b', dims: { energy: 62, emotion: 82, warmth: 70, order: 40, openness: 80, distance: 30 }, saju: { dayElement: '수' }, caption: '출렁이고 호기심 많은 결' },
  { nickname: '견본3', createdAt: 'c', dims: { energy: 88, emotion: 45, warmth: 85, order: 30, openness: 60, distance: 12 }, saju: { dayElement: '화' }, caption: '다정하고 바짝 붙는 결' },
];

/** 오늘의 결(결 3.6): 그날 일진 × 내 사주. 내 결이 있고 생년월일을 넣은 사람만 */
function todayBox(prof, pid) {
  let R = null;
  try { R = dailyReading(prof.card, { id: pid, name: nim(prof.nickname) }); } catch (e) { console.warn('오늘의 결 실패', e); }
  if (!R) return null;
  const row = (label, text) => h('div', { class: 'today-row' }, h('span', { class: 'today-k', text: label }), h('span', { class: 'today-v' }, rich(text)));
  return h('section', { class: `today today-${R.tone}`, 'aria-label': '오늘의 결' },
    h('div', { class: 'today-head' },
      h('p', { class: 'today-date' }, h('strong', { text: '오늘의 결' }), ` · ${R.m}월 ${R.d}일`),
      h('span', { class: 'today-badge', text: R.toneLabel })),
    h('h2', { class: 'today-theme', text: R.theme }),
    ...R.lines.map((t) => h('p', { class: 'today-line' }, rich(t))),
    h('div', { class: 'today-rows' },
      row('잘 맞는 일', R.good),
      row('조심할 것', R.care),
      row('작은 실천', R.act),
      row('오늘의 색', `${R.color} — 소품 하나로 슬쩍 들여 보세요.`)),
    R.next.length ? h('div', { class: 'today-next' }, R.next.map((x, i) => h('div', { class: `today-nx today-${x.tone}` },
      h('span', { class: 'today-nx-d', text: i === 0 ? '내일' : '모레' }),
      h('span', { class: 'today-nx-t', text: `${x.toneLabel} · ${x.theme}` })))) : null,
    h('div', { class: 'btn-row' }, linkBtn('오늘 자세히 · 시간표', '#/future/today', 'btn-line btn-sm'), linkBtn('2027년 총평', '#/future/y2027', 'btn-text small')),
    h('p', { class: 'fine', text: R.note }));
}

/** 오늘의 결(결 3.8): 원자료가 있으면 미래 엿보기와 같은 엔진으로 — 첫 화면과 미래 엿보기의 오늘이 같게 */
function todayBoxFull(prof, pid, raw) {
  let full = null;
  try { full = raw && raw.birth ? computeSaju(raw.birth) : (raw && raw.sajuFull) || null; } catch { full = (raw && raw.sajuFull) || null; }
  if (!full) return null;
  const fx = buildCtx({ card: prof.card, full, name: nim(prof.nickname), id: pid });
  if (!fx) return null;
  fx.ans = resolvedAns(raw);
  const t = seoulYmd();
  const D = readDay(fx, t, { isToday: true });
  const nx = [1, 2].map((i) => peekDay(fx, addDays(t, i)));
  const row = (label, text) => h('div', { class: 'today-row' }, h('span', { class: 'today-k', text: label }), h('span', { class: 'today-v' }, rich(text)));
  const bestH = D.hours.filter((x) => x.best).map((x) => `${x.ko}(${x.from}~${x.to}) ${x.label}`).join(', ');
  return h('section', { class: `today today-${D.tone}`, 'aria-label': '오늘의 결' },
    h('div', { class: 'today-head' },
      h('p', { class: 'today-date' }, h('strong', { text: '오늘의 결' }), ` · ${D.m}월 ${D.d}일`),
      h('span', { class: 'today-badge', text: D.toneLabel })),
    h('h2', { class: 'today-theme', text: D.theme }),
    h('p', { class: 'today-line' }, rich(D.summary[0])),
    h('div', { class: 'today-rows' },
      row('좋은 점', D.good[0]),
      row('조심할 점', D.care[0]),
      bestH ? row('좋은 시간', bestH) : null,
      row('작은 실천', D.act)),
    h('div', { class: 'today-next' }, nx.map((x, i) => h('div', { class: `today-nx today-${x.tone}` },
      h('span', { class: 'today-nx-d', text: i === 0 ? '내일' : '모레' }),
      h('span', { class: 'today-nx-t', text: `${x.toneLabel} · ${x.theme}` })))),
    h('div', { class: 'btn-row' }, linkBtn('오늘 자세히 · 시간표', '#/future/today', 'btn-line btn-sm'), linkBtn('2027년 총평', '#/future/y2027', 'btn-line btn-sm')),
    h('p', { class: 'fine', text: '그날의 일진을 내 사주 네 기둥과 맞춰 본 재미로 읽는 풀이예요.' }));
}

async function viewHome(ctx) {
  document.title = '결 | 나의 결, 우리의 결';
  const m = store.me();
  let mine = null;
  if (m) {
    try { mine = await store.getProfile(m.id); } catch { mine = null; }
    if (!ctx.alive()) return;
  }
  const heroCard = mine ? mine.card : SAMPLES[1];
  const heroArt = h('div', { class: 'home-art', 'aria-hidden': 'true', svg: drawGyeol(heroCard, { width: 900, height: 620, dark: isDark(), animate: !reduceMotion(), element: mine ? nameOf(mine.card).element || undefined : undefined }) });

  const roomsBox = h('div', { class: 'home-rooms' });
  let todaySlot = null;
  const actions = mine
    ? [linkBtn('결 점 보기', '#/jeom'), linkBtn('내 결 보기', `#/p/${m.id}`, 'btn-line'), linkBtn('우리 모임 만들기', '#/new-room', 'btn-line')]
    : [linkBtn('내 결 알아보기', '#/start'), linkBtn('이미 해 봤어요 · 불러오기', '#/login', 'btn-line'), linkBtn('우리 모임 만들기', '#/new-room', 'btn-line')];

  page('page-home',
    h('section', { class: 'home-hero' },
      heroArt,
      h('div', { class: 'home-hero-text wrap' },
        h('h1', { class: 'home-title' }, h('span', { class: 'home-mark', text: '결' })),
        h('p', { class: 'home-lead', text: '나무에도 물에도 결이 있듯, 사람에게도 저마다의 결이 있어요.' }),
        mine ? h('p', { class: 'home-hello' }, `${josa(nim(mine.nickname), '은')} `, h('strong', { text: nameOf(mine.card).full }), `${josa(nameOf(mine.card).full, '이에요').slice(nameOf(mine.card).full.length)}.`) : null)),
    h('div', { class: 'wrap home-body' },
      legacyBanner(),
      mine ? (todaySlot = h('div', { class: 'today-slot' }, h('p', { class: 'today-wait', role: 'status', text: '오늘의 결을 읽는 중' }))) : null,
      h('div', { class: 'btn-col' }, actions),
      h('p', { class: 'home-desc', text: `성격검사, 16유형 성향, 사주를 한 번에 읽어서 나만의 결 무늬와 이름을 지어 드려요. ${ITEMS.length}문항, 7분쯤 걸려요. 아는 사람들끼리 모이면 서로의 결이 어떻게 엮이는지도 보여요.` }),
      roomsBox,
      h('div', { class: 'samples' },
        h('h2', { class: 'samples-title', text: '같은 결은 하나도 없어요' }),
        h('p', { class: 'muted small', text: '선의 수, 물결의 크기, 간격과 색이 모두 응답에서 나와요.' }),
        h('div', { class: 'sample-row' }, SAMPLES.map((s) => h('figure', { class: 'sample' },
          h('div', { class: 'sample-art', 'aria-hidden': 'true', svg: drawThumb(s, { dark: isDark() }) }),
          h('figcaption', { text: s.caption }))))),
      h('ul', { class: 'home-points' },
        h('li', null, h('strong', { text: '종합 결과' }), h('span', { text: '성격 5요인, 16유형 성향, 사주를 겹쳐 보고 많이 가리키는 쪽으로 풀어 드려요. 다른 쪽은 소수 의견으로 알려 드려요.' })),
        h('li', null, h('strong', { text: '2027년 미리보기' }), h('span', { text: '2027년의 기운과 내 성격을 엮어 해 볼 것, 조심할 것, 보강할 것을 짚어 드려요.' })),
        h('li', null, h('strong', { text: '관계 유형 분석' }), h('span', { text: '연인, 가족, 친구, 직장 동료, 선후배마다 부딪히는 장면이 달라요. 결과는 나만 봐요.' })),
        h('li', null, h('strong', { text: '원자료는 나만' }), h('span', { text: '응답과 생년월일은 비밀번호를 아는 나만 봐요. 남들에게는 이름과 결과만 보여요.' }))),
      h('p', { class: 'fine', text: '결은 재미로 읽는 자기 이해 놀이예요. 진단이나 상담을 대신하지 않아요.' })));

  if (m && mine && todaySlot) {
    // 원자료로 읽은 글만 보여 준다. 원자료가 없을 때만 공개 카드로 읽은 짧은 글
    store.getRaw().catch(() => null).then((raw) => {
      if (!ctx.alive()) return;
      let box = null;
      try { box = raw ? todayBoxFull(mine, m.id, raw) : null; } catch (e) { console.warn('오늘의 결 실패', e); }
      put(todaySlot, box || todayBox(mine, m.id));
    });
  }
  if (m) {
    store.myRooms().then((rooms) => {
      if (!ctx.alive() || !rooms.length) return;
      put(roomsBox, 
        h('h2', { class: 'mini-title', text: '내 모임' }),
        h('ul', { class: 'room-list' }, rooms.map((r) => h('li', null, h('a', { href: `#/r/${r.id}`, text: r.name })))));
    }).catch(() => {});
  }
}

// ====================================================================== 결 점 (결 3.13, 본인만) — 마음대로 그린 선이 여섯 줄 괘로 모인다
// 그 사람의 결 무늬는 나뭇결과 같은 세로로 눕혀 판을 덮는다
const jeomBoard = (card, key = '', strokes = null) => makeBoard({ grain: `<svg viewBox="0 0 400 547" preserveAspectRatio="xMidYMid slice"><g transform="translate(400 0) rotate(90)">${artFor(card, 547, 400, { animate: false }).replace('<svg', '<svg width="547" height="400"')}</g></svg>`, key, strokes });
const miniHex = (key) => h('span', { class: 'jmini', 'aria-hidden': 'true' }, [...key].reverse().map((c) => h('i', { class: c === '1' ? 'on' : '' })));

async function viewJeom(ctx, sub) {
  document.title = '결 점 | 결';
  const m = store.me();
  if (!m) { emptyState('내 결이 있어야 볼 수 있어요', '결 점은 뽑은 괘를 내 성향에 맞춰 풀어 드려요. 먼저 검사하거나 불러와 주세요.', [linkBtn('내 결 알아보기', '#/start'), linkBtn('불러오기', '#/login', 'btn-line')]); return; }
  loading('나무판을 고르는 중');
  let prof = null, raw = null;
  try { [prof, raw] = await Promise.all([store.getProfile(m.id), store.getRaw().catch(() => null)]); } catch (e) { console.warn(e); }
  if (!ctx.alive()) return;
  if (!prof) { emptyState('내 결을 찾지 못했어요', '로그인이 풀렸다면 불러오기로 다시 들어와 주세요.', [linkBtn('불러오기', '#/login')]); return; }
  const card = prof.card;
  const t = seoulYmd();
  let tone = null;
  try {
    const full = raw && raw.birth ? computeSaju(raw.birth) : (raw && raw.sajuFull) || null;
    if (full) { const fx = buildCtx({ card, full, name: nim(prof.nickname), id: m.id }); if (fx) tone = peekDay(fx, t).tone; }
  } catch (e) { console.warn('오늘 어조를 읽지 못했어요', e); }
  const me = { dims: card.dims, tone };
  const left = h('div', { class: 'jleft' });
  const right = h('div', { class: 'jright' });
  const root = page('page-jeom', h('h1', { class: 'sr-only', text: '결 점' }), left, right);
  for (const [k, v] of Object.entries(accentStyle(card))) root.style.setProperty(k, v);
  const q = { ask: null };
  const stage = (s) => { root.dataset.stage = s; window.scrollTo(0, 0); };
  const qText = (x) => { const a = askOf(x.ask); return a.two && x.a && x.b ? `${x.a}, ${x.b} 중 어느 쪽이 나을까요?` : a.q; };
  const qSub = (x) => askOf(x.ask).picks.map((p) => (p.opts.find(([v]) => v === x[p.id]) || [])[1]).filter(Boolean).join(' · ');

  // ── 1. 물음 고르기
  function drawAsk() {
    stage('ask');
    put(left, jeomBoard(card).el);
    const asks = h('div', { class: 'jasks' }, J_ASKS.map((x) => h('button', { type: 'button', class: 'jask', text: x.q, onclick: () => {
      for (const k of Object.keys(q)) delete q[k];
      q.ask = x.id;
      const old = loadJeom(m.id).find((r) => r.day === t.key && r.q.ask === x.id);
      if (old) drawRead(old, true); else drawCarve();
    } })));
    const past = loadJeom(m.id);
    put(right,
      h('h2', { class: 'jtitle', text: '지금 마음에 걸리는 것 하나를 골라 보세요' }),
      asks,
      past.length ? h('div', { class: 'jpast' }, h('h3', { class: 'mini-title', text: '지난 결 점' }), h('ul', null, past.slice(0, 6).map(pastRow)),
        past.length > 6 ? h('button', { type: 'button', class: 'btn-text small', text: `모두 보기 (${past.length})`, onclick: () => openPast() }) : null) : null,
      h('p', { class: 'fine', text: '재미로 돌아보는 점괘예요. 몸이나 마음이 오래 힘들 때, 큰돈이나 안전, 일자리처럼 되돌리기 어려운 일은 믿을 만한 사람과 먼저 이야기해 주세요.' }));
  }
  const pastRow = (r) => h('li', null, h('button', { type: 'button', class: 'jpast-b', onclick: () => { document.getElementById('sheet')?.remove(); drawRead(r, true); } },
    r.ink && r.ink.length ? h('span', { class: 'jthumb', 'aria-hidden': 'true', svg: thumbSvg(r.ink) }) : miniHex(r.key), h('span', { class: 'jpast-t' }, h('strong', { text: J_HEX[r.key] ? J_HEX[r.key].word : '' }), h('span', { text: qText(r.q) })),
    h('span', { class: 'jpast-d', text: r.day === t.key ? '오늘' : r.day.slice(5).replace('-', '/') })));
  function openPast() { openSheet('지난 결 점', h('ul', { class: 'jpast jpast-all' }, loadJeom(m.id).map(pastRow))); }

  /** 누구·어떤 마음 (접어 둠, 고르지 않아도 됨) */
  function morePicks(open) {
    const a = askOf(q.ask);
    if (!a.picks.length && !a.two) return null;
    const box = h('div', { class: 'jpicks' });
    const paint = () => put(box, a.picks.map((p) => h('div', { class: 'jpick' }, h('p', { class: 'jpick-q', text: p.q }),
      h('div', { class: 'jchips' }, p.opts.map(([v, l]) => h('button', { type: 'button', class: 'fq-opt', 'aria-pressed': String(q[p.id] === v), text: l, onclick: () => { q[p.id] = q[p.id] === v ? undefined : v; paint(); } }))))),
    a.two ? h('div', { class: 'jtwo' }, ['a', 'b'].map((k, i) => { const l = i ? '다른 하나' : '하나'; const el = h('input', { class: 'field', maxlength: '14', placeholder: l, 'aria-label': l, value: q[k] || '' }); el.addEventListener('input', () => { q[k] = el.value.trim(); }); return el; })) : null);
    paint();
    return h('details', { class: 'jmore', open: open ? true : null }, h('summary', { text: a.two ? '두 가지를 적어 둘래요' : '사정을 조금 더 담을래요' }), box);
  }

  // ── 2. 마음대로 그리기 (한 번)
  function drawCarve(open = false) {
    stage('carve');
    let busy = false, quick = false;
    const board = jeomBoard(card);
    // 첫 획의 감촉을 보여 주는 짧은 선. 손이 닿으면 사라진다
    const hint = h('div', { class: 'jhint', 'aria-hidden': 'true', svg: '<svg viewBox="0 0 1024 1400" fill="none" stroke-linecap="round"><path pathLength="1" d="M250 960C330 850 420 1020 520 900S690 830 760 900"/></svg>' });
    board.el.append(hint);
    // 그리는 동안에는 화면의 다른 곳을 건드리지 않는다
    const pen = drawable(board, (_, down) => { if (down) hint.hidden = true; else sync(); });
    const strokes = pen.strokes;
    const inkLen = () => strokes.reduce((a, k) => a + k.reduce((x, p, i) => (i ? x + Math.hypot(p[0] - k[i - 1][0], p[1] - k[i - 1][1]) : 0), 0), 0);
    let enough = false;
    const sync = () => { enough = !!strokes.length && (enough || inkLen() > 150); doneBtn.hidden = !strokes.length || busy; doneBtn.disabled = !enough || busy; againBtn.hidden = !strokes.length || busy; quickBtn.hidden = !!strokes.length || busy; hint.hidden = !!strokes.length; };
    const finish = () => {
      if (busy) return;
      busy = true; pen.stop(); sync();
      const same = loadJeom(m.id).find((r) => sameAsk(r, q, t.key));
      const key = same ? same.key : linesFrom(strokes); // 같은 날 같은 고민은 같은 괘
      const rec = { at: Date.now(), day: t.key, q: { ...q }, key, tone, ink: thinStrokes(strokes), quick: quick || undefined };
      if (same) dropJeom(m.id, same.at);
      putJeom(m.id, rec);
      hint.remove();
      drawRead(rec, false, { board, strokes }); // 답을 먼저 띄우고, 그림은 그 곁에서 모인다
    };
    const doneBtn = btn('다 그렸어요', finish, 'btn-ink btn-go');
    const againBtn = btn('지우고 다시', () => pen.clear(), 'btn-text');
    // 그리기 어려운 분: 소용돌이 하나를 대신 그려 준다
    const quickBtn = btn('그리지 않고 보기', () => {
      pen.add(spiral()); quick = true; finish();
    }, 'btn-text');
    const say = h('p', { class: 'jcarve-say', 'aria-live': 'polite' }, h('span', { text: '한 줄도 좋아요.' }), ' ', h('span', { text: '마음 가는 대로 그려 보세요.' }));
    const note = h('p', { class: 'jcarve-note', text: '그림은 괘를 뽑는 손짓이에요. 그림으로 성격을 읽지는 않아요.' });
    const more = morePicks(open);
    put(left, board.el);
    put(right, h('div', { class: 'jcarve' },
      h('p', { class: 'jq' }, h('strong', { text: qText(q) }), qSub(q) ? h('span', { text: qSub(q) }) : null),
      say, note,
      h('div', { class: 'jgo' }, doneBtn, againBtn, quickBtn),
      more));
    sync();
  }

  // ── 3. 읽기
  function drawRead(rec, again, drawn = null) {
    const R = readJeom(rec.key, rec.q, { ...me, tone: rec.tone });
    if (!R) { drawAsk(); return; }
    const moving = drawn && !reduceMotion();
    const was = moving ? drawn.board.el.getBoundingClientRect() : null;
    stage('read');
    const board = moving ? drawn.board.el : jeomBoard(card, rec.key, rec.ink).el;
    const mineBtn = rec.ink && rec.ink.length && !rec.quick ? h('button', { type: 'button', class: 'btn-text small', 'aria-pressed': 'false', text: '내 그림 보기', onclick: () => {
      const on = board.classList.toggle('show-mine');
      mineBtn.textContent = on ? '괘 보기' : '내 그림 보기';
      mineBtn.setAttribute('aria-pressed', String(on));
    } }) : null;
    put(left, board, h('div', { class: 'jname' }, h('strong', { text: R.hex.word }), h('span', { text: `${R.hex.name} ${R.hex.hanja}` }), mineBtn));
    const up = (patch) => { Object.assign(rec, patch); putJeom(m.id, rec); };
    const feel = h('div', { class: 'jfeel' });
    const drawFeel = () => {
      const note = h('textarea', { class: 'field jnote', rows: '2', maxlength: '120', placeholder: '내가 나에게 해 주고 싶은 말 한 줄', 'aria-label': '내가 나에게 해 주고 싶은 말' });
      note.value = rec.note || '';
      note.addEventListener('change', () => up({ note: note.value.trim() }));
      put(feel,
        h('h3', { class: 'jfeel-q', text: '그 뒤로 어떻게 됐어요?' }),
        h('div', { class: 'jchips jchips-3' }, J_AFTER.map(([v, l]) => h('button', { type: 'button', class: 'fq-opt', 'aria-pressed': String(rec.after === v), text: l, onclick: () => { up({ after: v }); drawFeel(); } }))),
        rec.note || rec.after ? note : null);
    };
    drawFeel();
    const item = (k, body, cls = '') => (body ? h('div', { class: `jrow ${cls}` }, h('h3', { class: 'jrow-k', text: k }), h('p', { class: 'jrow-v', text: body })) : null);
    put(right,
      h('p', { class: 'jq' }, h('strong', { text: qText(rec.q) }), qSub(rec.q) ? h('span', { text: qSub(rec.q) }) : null),
      again && rec.day === t.key ? h('p', { class: 'jagain', text: '오늘 이 고민으로 그려 둔 결이에요.' }) : null,
      h('p', { class: 'janswer', text: R.answer }),
      R.join ? h('p', { class: 'jjoin', text: R.join }) : null,
      h('div', { class: 'jrows' },
        item('오늘 해 볼 한 가지', R.act),
        item(R.sayHead, R.say, 'jsay'),
        item('내 성격에는 이렇게', R.me)),
      rec.day !== t.key ? feel : null, // 묻는 것은 다른 날 다시 열었을 때 이것 하나
      h('details', { class: 'b-fold jfold' }, h('summary', { text: '더 읽어 보기' }),
        h('div', { class: 'jrows' },
          item(`${R.hex.word}의 결`, `${R.img} ${R.mean}`),
          item('반대로 보면', R.over)),
        h('p', { class: 'fine', text: rec.quick ? '괘는 64개 가운데 하나를 고르게 뽑아요.' : '괘는 손이 지나간 자리와 그린 시각을 섞어 64개 가운데 하나를 뽑아요. 그림의 모양이나 글자의 뜻은 풀이하지 않아요.' })),
      h('div', { class: 'jend' },
        again && rec.day === t.key && (askOf(rec.q.ask).picks.length || askOf(rec.q.ask).two) ? btn('사정이 달라요 · 다시 그리기', () => { for (const k of Object.keys(q)) delete q[k]; q.ask = rec.q.ask; drawCarve(true); }, 'btn-line btn-sm') : null,
        btn('다른 고민으로', () => { for (const k of Object.keys(q)) delete q[k]; q.ask = null; drawAsk(); }, 'btn-line btn-sm'),
        h('button', { type: 'button', class: 'btn-text small', text: '이 기록 지우기', onclick: () => { dropJeom(m.id, rec.at); toast('지웠어요'); q.ask = null; drawAsk(); } })),
      rec.q.ask === 'm' ? h('p', { class: 'fine', text: '힘든 마음이 두 주 넘게 이어지면 혼자 두지 말고 믿는 사람이나 상담 전문가와 이야기해 주세요.' }) : null,
      h('p', { class: 'fine', text: '기록은 이 기기에만 남고 다른 사람에게 보이지 않아요.' }));
    if (moving) {
      const now = board.getBoundingClientRect();
      if (board.animate && now.width) board.animate([{ transformOrigin: '0 0', transform: `translate(${was.left - now.left}px, ${was.top - now.top}px) scale(${was.width / now.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 240, easing: 'ease-out' });
      settle(drawn.board, drawn.strokes, rec.key);
    }
  }
  if (sub && askOf(sub)) q.ask = sub;
  drawAsk();
}

// ====================================================================== 미래 엿보기 (결 3.8, 본인만)
const LINK_PLAIN = { 육합: '마음이 잘 맞음', 반합: '힘이 모임', 충: '흔들림', 형: '꼬임', 파: '틈', 해: '은근한 방해', 원진: '괜한 서운함', 자형: '스스로 몰아붙임', 같은: '같은 기운', 천간합: '끌림·약속', 천간충: '뜻이 부딪힘' };
const EL_KO = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
const plainHead = (s) => (s && (LINK_PLAIN[s.type] || String(s.head || '').replace(/\(.+\)/, '').trim())) || '';
/** 기타를 골랐는지 */
const etcChosen = (ans, q) => (q.type === 'multi' ? (ans[q.id] || []).includes('etc') : ans[q.id] === 'etc');
/** 기타 글 → 가까운 보기 + 메모 (AI 한 번). 실패하면 null */
async function tidyEtc(qs, ans) {
  try {
    if (typeof AI.refresh === 'function') await AI.refresh();
    if (!AI.ready()) return null;
    const items = qs.map((q) => ({ id: q.id, question: q.q, choose: q.type === 'multi' ? `최대 ${q.max}개` : '1개', options: q.opts.map(([v, l]) => `${v}=${l}`).join(', '), answer: ans[`${q.id}_etc`] }));
    const system = "너는 웹앱 '결'의 답 정리 도우미다. 사용자가 객관식 보기에 없어 직접 적은 답을 읽고, 풀이 계산에 쓸 가장 가까운 보기 id를 고르고, 풀이 문장에 넣을 짧은 메모를 쓴다. 메모는 해요체 한 문장(40자 안팎), 사용자가 적은 사실만, 진단·평가·추측 금지. 반드시 JSON만 출력한다.";
    const prompt = `아래 항목마다 {"id","pick":[보기 id들],"note"}를 만들어 {"items":[...]} 형태의 JSON 하나만 답해 줘. pick은 choose 개수 안에서 고르고, 정말 맞는 보기가 없으면 가장 가까운 것 하나.\n${JSON.stringify(items)}`;
    const r = await AI.call({ system, prompt, maxTokens: 600, cache: false });
    const m = /\{[\s\S]*\}/.exec(r.text || '');
    const j = m ? JSON.parse(m[0]) : null;
    if (!j || !Array.isArray(j.items)) return null;
    const out = {};
    for (const it of j.items) {
      const q = qs.find((x) => x.id === it.id);
      if (!q) continue;
      const ok = new Set(q.opts.map(([v]) => v));
      const pick = (Array.isArray(it.pick) ? it.pick : [it.pick]).map(String).filter((v) => ok.has(v)).slice(0, q.type === 'multi' ? q.max : 1);
      out[q.id] = { text: ans[`${q.id}_etc`], pick, note: String(it.note || '').slice(0, 80), at: new Date().toISOString() };
    }
    return Object.keys(out).length ? out : null;
  } catch (e) { console.warn('기타 답 정리 실패', e); return null; }
}
/** 저장된 답 → 풀이에 쓸 답(기타는 AI가 고른 보기로 바꿔 끼움) */
function resolvedAns(raw) {
  const a = raw && raw.future && raw.future.answers;
  if (!a) return null;
  const out = { ...a };
  const ai = a.etcAI || {};
  for (const [k, v] of Object.entries(a)) {
    if (v === 'etc') out[k] = ai[k] && ai[k].pick[0] ? ai[k].pick[0] : (/^r\d$/.test(k) ? '3' : null);
    else if (Array.isArray(v) && v.includes('etc')) out[k] = [...new Set([...v.filter((x) => x !== 'etc'), ...((ai[k] && ai[k].pick) || [])])];
  }
  out.notes = Object.values(ai).map((x) => x.note).filter(Boolean);
  return out;
}

const wideView = () => !!(window.matchMedia && matchMedia('(orientation: landscape) and (min-width: 1000px) and (min-height: 640px)').matches);
const F_TABS = [{ id: 'today', label: '오늘' }, { id: 'week', label: '이번 주' }, { id: 'month', label: '이번 달' }, { id: 'y2027', label: '2027년' }];
const ASK_LATER = 'gyeol.future.askLater';

function dayDetail(D, isToday = false) {
  const row = (label, text) => (text ? h('div', { class: 'today-row' }, h('span', { class: 'today-k', text: label }), h('span', { class: 'today-v' }, rich(text))) : null);
  const ul = (items, cls) => h('ul', { class: `b-list b-list-${cls}` }, items.filter(Boolean).map((t) => h('li', null, h('span', { class: 'li-text' }, rich(t)))));
  return h('div', { class: `fday today-${D.tone}` },
    h('div', { class: 'fday-top' },
      h('div', { class: 'today-head' },
        h('p', { class: 'today-date' }, h('strong', { text: D.label })),
        h('span', { class: 'today-badge', text: D.toneLabel })),
      h('h2', { class: 'today-theme', text: D.theme })),
    hourWave(D, isToday),
    h('div', { class: 'fday-a' },
    ...D.summary.map((t) => h('p', { class: 'today-line' }, rich(t))),
    D.life || D.focus.length || (D.me || []).length ? h('div', { class: 'fday-me' },
      D.life ? h('p', null, h('strong', { text: '내 생활에서는 ' }), rich(D.life)) : null,
      ...D.focus.map((t) => h('p', null, rich(t))),
      ...(D.me || []).map((t) => h('p', null, rich(t)))) : null,
    h('div', { class: 'today-rows' },
      row('작은 실천', D.act),
      row('도움 되는 것', `${D.color}, 숫자 ${D.number}, ${D.direction}`))),
    h('div', { class: 'fday-b' },
    h('div', { class: 'fday-two' },
      h('div', null, h('h3', { class: 'b-h3', text: '좋은 점' }), ul(D.good, 'good')),
      h('div', null, h('h3', { class: 'b-h3', text: '조심할 점' }), ul(D.care, 'warn'))),
    h('h3', { class: 'b-h3', text: '이런 일이 생길 수 있어요' }),
    h('ol', { class: 'fevents' }, D.events.map((e) => h('li', null,
      e.tag ? h('span', { class: 'fev-tag', text: e.tag.replace(/\(.+\)/, '').trim() }) : null,
      h('p', { class: 'fev-what' }, rich(e.what)),
      h('p', { class: 'fev-how' }, h('strong', { text: '그럴 땐 ' }), rich(e.how))))),
    D.stressTip ? h('aside', { class: 'b-callout b-callout-fun' }, h('p', null, rich(D.stressTip))) : null),
    renderBlock({ type: 'fold', title: '왜 이렇게 보나요 (사주 근거)', blocks: [
      { type: 'p', text: `오늘 일진은 ${D.gz}(${D.ko})예요. 일진의 천간은 나에게 ${D.god}, 지지 속 본기는 ${D.zhiGod}이라 '${D.theme}'으로 읽었어요.` },
      { type: 'p', text: `나를 살리는 기운은 ${D.yEl}(${EL_KO[D.yEl] || ''})이고, 오늘 기운을 거기에 견주면 '${D.toneLabel}'이에요. 이번 달 월건은 ${D.month.gz}예요.` },
      ...(D.links.length ? [{ type: 'p', text: `사주 기둥과의 관계: ${D.links.map((l) => `${({ day: '일지', month: '월지', year: '년지', time: '시지', self: '일간' })[l.pos] || ''} ${l.head}`).join(' · ')}` }] : []),
      { type: 'p', text: T_HOUR_NOTE },
      { type: 'p', text: `시간표의 시진 간지: ${D.hours.map((x) => `${x.ko} ${x.gan}${x.zhi}`).join(', ')}` },
    ] }));
}

// ── 「오늘」 화면(3.14, 디자인팀 시안): 왼쪽에 답, 오른쪽에 물결, 아래에 세 단. 나머지 글은 아래 단추로 연다
function todayRows(D, cap) {
  // 세 단은 줄 수가 늘 같다. 남는 줄은 '내 생활에서는'으로 간다
  const ev = D.events[0];
  const all = [D.good.slice(), D.care.slice(), [D.act, D.life, `도움 되는 색은 ${D.color}, 숫자는 ${D.number}, 방향은 ${D.direction}이에요.`].filter(Boolean)];
  if (all[1].length < 3) all[1].push(D.stressTip || `${ev.what} ${ev.how}`);
  const n = Math.min(cap, ...all.map((x) => x.length));
  return { rows: all.map((x) => x.slice(0, n)), rest: all.flatMap((x) => x.slice(n)) };
}

function todayMore(D, rest) {
  const ps = (list) => list.filter(Boolean).map((t) => h('p', null, rich(t)));
  const mine = [...new Set([...D.summary.slice(1), D.life, ...D.focus, ...(D.me || []), ...rest])];
  return [
    { label: '모든 시간', body: () => hourList(D) },
    { label: '생길 수 있는 일', body: () => [h('ol', { class: 'g-events' }, D.events.map((e) => h('li', null, h('h3', null, rich(e.what)), h('p', null, rich(e.how))))), ps([D.stressTip])] },
    { label: '내 생활에서는', body: () => ps(mine) },
    { label: '왜 이렇게 보나요', body: () => ps([
      `이날 일진은 ${D.gz}(${D.ko})예요. 일진의 천간은 나에게 ${D.god}, 지지 속 본기는 ${D.zhiGod}이라 '${D.theme}'로 읽었어요.`,
      `나를 살리는 기운은 ${D.yEl}(${EL_KO[D.yEl] || ''})이고, 이날 기운을 거기에 견주면 '${D.toneLabel}'이에요. 이번 달 월건은 ${D.month.gz}예요.`,
      D.links.length ? `사주 기둥과의 관계: ${D.links.map((l) => `${({ day: '일지', month: '월지', year: '년지', time: '시지', self: '일간' })[l.pos] || ''} ${l.head}`).join(' · ')}` : '',
      T_HOUR_NOTE,
      `시간표의 시진 간지: ${D.hours.map((x) => `${x.ko} ${x.gan}${x.zhi}`).join(', ')}`,
      '그날의 일진을 내 사주 네 기둥과 맞춰 본 재미로 읽는 풀이예요.',
    ]) },
  ];
}

// ── 오늘의 부적(3.16): 그날 일진과 나를 살리는 기운으로 날마다 새로 그린다
function bujeokBox(B, D, w = 300) {
  const save = btn('이미지로 저장', async () => {
    save.disabled = true;
    try { if (await saveCanvas(await bujeokWallpaper(B), `부적-${safeName(B.seal || '결')}-${D.m}월${D.d}일.png`) === 'download') toast('휴대폰 배경 크기로 저장했어요'); } catch (e) { console.warn(e); toast('저장하지 못했어요. 화면을 찍어 간직해 주세요'); }
    save.disabled = false;
  }, 'btn-ink btn-sm');
  return h('div', { class: 'bj' },
    bujeokCanvas(B, w),
    h('div', { class: 'bj-side' },
      h('p', { class: 'bj-line', text: B.line }),
      h('p', null, h('strong', { text: '꺼내 볼 때 ' }), B.when),
      h('p', { class: 'bj-note', text: '내일은 다른 그림과 말로 바뀌어요. 마음에 들면 저장해서 휴대폰 배경으로 써 보세요.' }),
      save,
      renderBlock({ type: 'fold', title: '왜 이 부적인가요', blocks: [
        { type: 'p', text: `가운데 꼬인 획은 오늘 일진 ${D.gz}(${D.ko})에 따라 모양과 수가 바뀌어요. 아래 큰 무늬는 나를 살리는 ${EL_WORD[B.el]} 기운이고, 새긴 말은 오늘 흐름인 '${D.toneLabel}'에 맞춰 골랐어요.` },
        { type: 'p', text: '옛 부적의 글자를 옮긴 것이 아니라 결이 새로 그린 그림이에요. 운을 바꿔 준다기보다 오늘 마음먹은 것을 잊지 않게 해 주는 쪽지로 봐 주세요.' },
      ] })));
}

function todayView(D, B) {
  const cap = innerWidth < 1000 || innerHeight >= 860 ? 2 : 1;
  const W = todayWave(D);
  const { rows, rest } = todayRows(D, cap);
  const more = todayMore(D, rest);
  const full = `${D.m}월 ${D.d}일`;
  const sheet = (label, body) => openSheet(label, h('div', { class: 'g-sheet' }, body));
  const key = (label, cls, onclick) => h('button', { type: 'button', class: `g-btn ${cls}`, 'aria-haspopup': 'dialog', text: label, onclick });
  const cols = h('div', { class: 'g-three', style: { '--n': rows[0].length } }, ['좋은 점', '조심할 점', '오늘 해 볼 것'].map((t, i) => h('section', { class: 'g-col' }, h('h2', { class: 'g-h', text: t }), rows[i].map((x) => h('p', null, rich(x))))));
  // 글 폭이 바뀔 때마다 줄 끝을 다시 맞춘다
  const tidy = () => cols.querySelectorAll('p').forEach(evenLines);
  if (window.ResizeObserver) new ResizeObserver(tidy).observe(cols);
  document.fonts?.ready.then(tidy);
  return h('div', { class: 'g-day' },
    h('section', { class: 'g-lead' },
      h('p', { class: 'g-kick', text: D.label }), W.title, W.sub,
      h('p', { class: 'g-body' }, h('strong', { text: `${D.theme}. ` }), rich(D.summary[0])),
      B ? h('button', { type: 'button', class: 'g-link g-tobj', text: '오늘의 부적 보기', onclick: () => document.querySelector('.g-bj')?.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }) }) : null),
    W.box, cols,
    B ? h('section', { class: 'g-bj' }, h('h2', { class: 'g-h', text: '오늘의 부적' }), bujeokBox(B, D, 250)) : null,
    h('div', { class: 'g-dock' }, h('div', { class: 'g-dock-in' },
      B ? key('오늘의 부적', 'g-wide', () => sheet(`${full} · 오늘의 부적`, bujeokBox(B, D, 270))) : null,
      more.map((x) => key(x.label, 'g-wide', () => sheet(`${full} · ${x.label}`, x.body()))),
      key('시간표와 풀이 더 보기', 'g-one', () => sheet(full, more.map((x) => [h('h2', { text: x.label }), x.body()]))))));
}

/** 가장 긴 줄에 폭을 맞추고 나서 양쪽을 맞춘다. 낱말 사이가 벌어지지 않는다 */
function evenLines(el) {
  if (!el.isConnected || !el.clientWidth) return;
  el.style.paddingRight = '';
  el.style.textAlign = 'left';
  const r = document.createRange();
  r.selectNodeContents(el);
  const left = el.getBoundingClientRect().left, ends = new Map();
  for (const q of r.getClientRects()) if (q.width) { const k = Math.round(q.bottom / 8); ends.set(k, Math.max(ends.get(k) || 0, q.right - left)); }
  if (ends.size > 1) el.style.paddingRight = `${Math.max(0, Math.floor(el.clientWidth - Math.max(...ends.values()) - 1))}px`;
  el.style.textAlign = '';
}

/** 아이패드 앱 맨 위 띠의 색을 이 화면의 종이색에 맞춘다(띠는 가판대 home.js가 그림) */
function edgeColor(color) {
  const s = document.querySelector('script[data-edge]');
  if (!s) return;
  s.dataset.edge0 ||= s.dataset.edge;
  s.dataset.edge = color || s.dataset.edge0;
  const bar = document.getElementById('seoks-edge');
  if (bar) bar.style.background = s.dataset.edge;
}

async function viewFuture(ctx, tab) {
  document.title = '미래 엿보기 | 결';
  const m = store.me();
  if (!m) { emptyState('내 결이 있어야 볼 수 있어요', '미래 엿보기는 내 사주와 성향으로 오늘과 2027년을 읽어요. 먼저 검사하거나 불러와 주세요.', [linkBtn('내 결 알아보기', '#/start'), linkBtn('불러오기', '#/login', 'btn-line')]); return; }
  loading('오늘부터 2027년까지 펼치는 중');
  let prof = null, raw = null;
  try { [prof, raw] = await Promise.all([store.getProfile(m.id), store.getRaw()]); } catch (e) { console.warn(e); }
  if (!ctx.alive()) return;
  if (!prof) { emptyState('내 결을 찾지 못했어요', '로그인이 풀렸다면 불러오기로 다시 들어와 주세요.', [linkBtn('불러오기', '#/login')]); return; }
  let full = null;
  try { full = raw && raw.birth ? computeSaju(raw.birth) : null; } catch { full = null; }
  if (!full && raw && raw.sajuFull) full = raw.sajuFull;
  if (!full) { emptyState('생년월일이 있어야 볼 수 있어요', '미래 엿보기는 태어난 날의 기운으로 하루와 한 해를 읽어요. 내 원자료에 생년월일이 없어요.', [linkBtn('내 결로', `#/p/${m.id}`)]); return; }
  const name = nim(prof.nickname);
  const fx = buildCtx({ card: prof.card, full, name, id: m.id });
  fx.ans = resolvedAns(raw);
  fx.rawAns = (raw && raw.future && raw.future.answers) || null;
  if (!fx.hasTime) fx.noTime = true;
  if (fx.rawAns && fx.rawAns.etcPending) {
    const qs = [...T_ASK, ...T_ASK_R, ...T_ASK_VS].filter((q) => fx.rawAns[`${q.id}_etc`] && !(fx.rawAns.etcAI || {})[q.id]);
    tidyEtc(qs, fx.rawAns).then((got) => {
      if (!got) return;
      const answers = { ...fx.rawAns, etcAI: { ...(fx.rawAns.etcAI || {}), ...got } };
      delete answers.etcPending;
      store.patchRaw({ future: { ...raw.future, answers } }).catch(() => {});
    });
  }
  const today = seoulYmd();
  const cur = F_TABS.some((t) => t.id === tab) ? tab : 'today';
  const content = h('div', { class: 'future-body' });

  // ── 맞춤 질문
  const askBox = h('div', { class: 'fask-wrap' });
  const ALL_Q = [...T_ASK, ...T_ASK_R, ...T_ASK_VS];
  const needOf = (ans) => ALL_Q.filter((q) => q.type !== 'text' && !(q.type === 'multi' ? (ans && ans[q.id] && ans[q.id].length) : (ans && ans[q.id])));
  const optName = (list, id) => (list.find(([k]) => k === id) || [])[1] || '';
  let nowTab = cur;
  const drawAskEntry = () => {
    const need = needOf(fx.rawAns);
    if (nowTab === 'today') {
      const label = !need.length ? '내 답 보기' : fx.rawAns && need.length < ALL_Q.length - 1 ? `새 질문 ${need.length}개` : '맞춤 질문';
      put(askBox, h('button', { type: 'button', class: 'g-link', 'aria-haspopup': 'dialog', text: label, onclick: openAsk }));
      return;
    }
    if (!need.length) {
      const rh = rhythmOf(fx.ans);
      const bits = [rh ? rh.label : null, (fx.ans.values || []).map((v) => optName(T_VALUES, v)).join('·') ? `중요한 것 ${(fx.ans.values || []).map((v) => optName(T_VALUES, v)).join('·')}` : null, (fx.ans.strengths || []).length ? `강점 ${(fx.ans.strengths || []).map((v) => optName(T_STRS, v)).join('·')}` : null].filter(Boolean);
      const etcs = [...T_ASK, ...T_ASK_R, ...T_ASK_VS].map((q) => fx.rawAns[`${q.id}_etc`]).filter(Boolean);
      if (etcs.length) bits.push(`직접 쓴 답 ${etcs.length}개${fx.rawAns.etcPending ? '(정리 대기)' : ''}`);
      put(askBox, h('p', { class: 'fask-done small muted' }, `기록된 나: ${bits.join(' · ')}. 이 답으로 읽고 있어요. `, h('button', { type: 'button', class: 'btn-text small', text: '내 답 보기·고치기', onclick: openAsk })));
      return;
    }
    const partial = fx.rawAns && need.length < ALL_Q.length - 1;
    let later = false;
    try { later = sessionStorage.getItem(ASK_LATER) === '1'; } catch { /* 무시 */ }
    if (later) { put(askBox, h('p', { class: 'small muted' }, h('button', { type: 'button', class: 'btn-text small', text: partial ? `새로 생긴 질문 ${need.length}개에 답하기` : '맞춤 질문에 답하기', onclick: openAsk }))); return; }
    put(askBox, h('section', { class: 'fask' },
      h('h2', { class: 'fask-title', text: partial ? '새로 생긴 질문이 있어요' : '처음 한 번만 물어볼게요' }),
      h('p', { text: partial ? `${T_ASK_INTRO2} 남은 질문은 ${need.length}개예요.` : `${T_ASK_INTRO} ${T_ASK_INTRO2}` }),
      h('div', { class: 'btn-row' },
        btn(partial ? '이어서 답하기' : '2분이면 돼요 · 답하기', openAsk, 'btn-ink btn-sm'),
        btn('나중에', () => { try { sessionStorage.setItem(ASK_LATER, '1'); } catch { /* 무시 */ } drawAskEntry(); }, 'btn-line btn-sm'))));
  };
  function openAsk() {
    const ans = { ...(fx.rawAns || {}) };
    const err = h('p', { class: 'err', role: 'alert' });
    let n = 0;
    const qBox = (q) => {
      n += 1;
      const box = h('fieldset', { class: 'fq' }, h('legend', { class: 'fq-q', text: `${n}. ${q.q}` }));
      if (q.type === 'text') {
        const inp = h('input', { class: 'field', maxlength: String(q.max), placeholder: q.ph, value: ans[q.id] || '' });
        inp.addEventListener('input', () => { ans[q.id] = inp.value.trim(); });
        box.append(inp);
        return box;
      }
      const opts = h('div', { class: 'fq-opts' });
      const etcIn = h('input', { class: 'field fq-etc', maxlength: '80', placeholder: '보기에 없으면 직접 적어 주세요', value: ans[`${q.id}_etc`] || '' });
      etcIn.addEventListener('input', () => { ans[`${q.id}_etc`] = etcIn.value.trim(); });
      const isOn = (v) => (q.type === 'multi' ? (ans[q.id] || []).includes(v) : ans[q.id] === v);
      const draw = () => {
        put(opts, ...[...q.opts, ['etc', '기타 · 직접 쓰기']].map(([v, label]) => h('button', { type: 'button', class: `fq-opt${isOn(v) ? ' on' : ''}${v === 'etc' ? ' fq-opt-etc' : ''}`, 'aria-pressed': String(isOn(v)), text: label, onclick: () => {
          if (q.type === 'multi') {
            const cur = (ans[q.id] || []).slice();
            const i = cur.indexOf(v);
            if (i >= 0) cur.splice(i, 1); else { cur.push(v); while (cur.length > q.max) cur.shift(); }
            ans[q.id] = cur;
          } else ans[q.id] = v;
          draw();
          if (v === 'etc' && isOn('etc')) etcIn.focus();
        } })));
        etcIn.hidden = !isOn('etc');
      };
      draw();
      box.append(opts, etcIn);
      return box;
    };
    const part = (title, list) => [h('h3', { class: 'b-h3', text: title }), ...list.map(qBox)];
    const save = btn('저장하고 다시 읽기', async () => {
      const need = needOf(ans);
      if (need.length) { err.textContent = `아직 고르지 않은 질문이 ${need.length}개 있어요. 목표(주관식)만 비워 둬도 돼요.`; return; }
      const emptyEtc = ALL_Q.filter((q) => q.type !== 'text' && etcChosen(ans, q) && !String(ans[`${q.id}_etc`] || '').trim());
      if (emptyEtc.length) { err.textContent = `'기타'를 고른 질문(${emptyEtc.map((q) => ALL_Q.indexOf(q) + 1).join('·')}번)에 내용을 적어 주세요.`; return; }
      save.disabled = true; err.textContent = '';
      const keep = {};
      for (const q of ALL_Q) {
        if (ans[q.id] != null) keep[q.id] = q.type === 'text' ? String(ans[q.id] || '').slice(0, 60) : ans[q.id];
        if (q.type !== 'text' && etcChosen(ans, q)) keep[`${q.id}_etc`] = String(ans[`${q.id}_etc`] || '').trim().slice(0, 80);
      }
      // 기타로 적은 글은 저장할 때 한 번만 AI로 읽어 가까운 보기와 짧은 메모로 정리(fx.ans 원래 정리 결과는 글이 같으면 그대로 씀)
      const prev = (fx.rawAns && fx.rawAns.etcAI) || {};
      const todo = ALL_Q.filter((q) => keep[`${q.id}_etc`] && !(prev[q.id] && prev[q.id].text === keep[`${q.id}_etc`]));
      keep.etcAI = Object.fromEntries(Object.entries(prev).filter(([id, v]) => keep[`${id}_etc`] && v.text === keep[`${id}_etc`]));
      if (todo.length) {
        save.textContent = '직접 적은 답을 정리하는 중…';
        const got = await tidyEtc(todo, keep);
        if (got) Object.assign(keep.etcAI, got); else keep.etcPending = true;
      }
      try {
        await store.patchRaw({ future: { v: 3, answers: keep, savedAt: new Date().toISOString() } });
        document.getElementById('sheet')?.remove();
        toast('답을 저장했어요. 다음부터는 묻지 않아요');
        route();
      } catch (e) { err.textContent = e.message || '저장하지 못했어요. 잠시 뒤 다시 해 주세요.'; save.disabled = false; }
    });
    openSheet('맞춤 질문', h('div', { class: 'fask-sheet' }, h('h2', { class: 'block-title', text: '나를 기록해 두기' }), h('p', { class: 'small muted', text: `${T_ASK_INTRO} ${T_ASK_INTRO2}` }),
      ...part('나의 요즘', T_ASK), ...part('나의 하루 리듬', T_ASK_R), ...part('나의 가치관과 강점', T_ASK_VS), err, h('div', { class: 'btn-col' }, save)));
  }

  // ── 오늘
  const drawToday = () => {
    const D = readDay(fx, today, { isToday: true });
    let B = null;
    try { B = bujeokOf(fx, D); } catch (e) { console.warn('부적을 그리지 못했어요', e); }
    put(content, todayView(D, B));
  };
  // ── 이번 주
  const drawWeek = () => {
    const W = readWeek(fx, today);
    const detail = h('div', { class: 'fsel' });
    const rows = h('div', { class: 'fweek' }, W.days.map((d) => h('button', { type: 'button', class: `fwk today-${d.tone}`, onclick: (e) => {
      rows.querySelectorAll('.fwk').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on');
      put(detail, dayDetail(readDay(fx, d, { isToday: d.key === today.key }), d.key === today.key));
      if (!wideView()) detail.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); else window.scrollTo({ top: 0 });
    } },
      h('span', { class: 'fwk-d', text: `${d.tag} ${d.m}/${d.d}` }),
      h('span', { class: 'today-badge', text: d.toneLabel }),
      h('span', { class: 'fwk-t', text: d.theme }),
      d.link ? h('span', { class: 'fwk-l', text: `${({ day: '가까운 관계', month: '일', year: '집안', time: '계획', self: '나' })[d.link.pos] || ''} · ${LINK_PLAIN[d.link.type] || ''}` }) : null)));
    if (wideView()) { put(detail, dayDetail(readDay(fx, W.days[0], { isToday: W.days[0].key === today.key }), W.days[0].key === today.key)); rows.firstChild.classList.add('on'); }
    put(content, h('div', { class: 'fsplit' }, h('div', { class: 'fsplit-a' },
      h('p', { class: 'group-lead' }, rich(W.lead)),
      h('ul', { class: 'b-list b-list-tip' }, W.plan.map((t) => h('li', null, h('span', { class: 'li-text' }, rich(t))))),
      rows, h('p', { class: 'fine', text: '날짜를 누르면 그날 이야기가 열려요.' })), detail));
  };
  // ── 이번 달(달 넘겨 보기)
  let my = { y: today.y, m: today.m };
  const drawMonth = () => {
    const M = readMonth(fx, my.y, my.m);
    const detail = h('div', { class: 'fsel' });
    const cells = [];
    for (let i = 0; i < M.first; i++) cells.push(h('span', { class: 'fcal-blank' }));
    const bestSet = new Set(M.best.map((d) => d.d)), careSet = new Set(M.care.map((d) => d.d));
    for (const d of M.days) {
      cells.push(h('button', { type: 'button', class: `fcal-d today-${d.tone}${d.key === today.key ? ' is-today' : ''}${bestSet.has(d.d) ? ' is-best' : ''}${careSet.has(d.d) ? ' is-care' : ''}`, 'aria-label': `${d.m}월 ${d.d}일 ${d.toneLabel}`, onclick: (e) => {
        content.querySelectorAll('.fcal-d').forEach((b) => b.classList.remove('on')); e.currentTarget.classList.add('on');
        put(detail, dayDetail(readDay(fx, d, { isToday: d.key === today.key }), d.key === today.key));
        if (!wideView()) detail.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'start' }); else window.scrollTo({ top: 0 });
      } }, h('span', { class: 'fcal-n', text: String(d.d) }), h('span', { class: 'fcal-t', text: d.toneLabel === '쉬어 가기' ? '쉼' : d.toneLabel })));
    }
    const nav = (n) => { let { y, m: mm } = my; mm += n; if (mm < 1) { mm = 12; y--; } if (mm > 12) { mm = 1; y++; } my = { y, m: mm }; drawMonth(); };
    const fmt = (arr) => arr.map((d) => `${d.d}일(${'일월화수목금토'[d.dow]})`).join(', ');
    put(content, h('div', { class: 'fsplit' }, h('div', { class: 'fsplit-a' },
      h('div', { class: 'fcal-head' },
        btn('‹', () => nav(-1), 'btn-line btn-sm', { 'aria-label': '이전 달' }),
        h('h2', { class: 'block-title', text: `${M.y}년 ${M.m}월` }),
        btn('›', () => nav(1), 'btn-line btn-sm', { 'aria-label': '다음 달' })),
      h('div', { class: 'fcal', role: 'grid' }, ...'일월화수목금토'.split('').map((w) => h('span', { class: 'fcal-w', text: w })), ...cells),
      h('div', { class: 'today-rows' },
        M.best.length ? h('div', { class: 'today-row' }, h('span', { class: 'today-k', text: '힘이 붙는 날' }), h('span', { class: 'today-v', text: fmt(M.best) })) : null,
        M.care.length ? h('div', { class: 'today-row' }, h('span', { class: 'today-k', text: '아껴 쓸 날' }), h('span', { class: 'today-v', text: fmt(M.care) })) : null),
      h('p', { class: 'fine', text: '색이 짙은 날이 순풍, 옅은 푸른 날이 쉬어 가기예요. ★는 이달 가장 좋은 날, !는 아껴 쓸 날. 날짜를 누르면 그날 풀이가 열려요.' })),
      h('div', { class: 'fsplit-b' }, detail,
      ...M.parts.map((p) => h('div', { class: 'fmonth-part' },
        h('p', { class: 'small muted', text: `${p.fromDay === 1 && M.parts.length > 1 ? `${M.m}월 ${p.toDay}일까지` : `${M.m}월 ${p.fromDay}일부터`} · ${p.toneLabel}` }),
        h('p', null, rich(p.text)),
        p.stories.length ? h('ul', { class: 'b-list b-list-plain' }, p.stories.filter((s) => s.type !== '같은').map((s) => h('li', null, h('strong', { class: 'li-title', text: `${s.area} · ${plainHead(s)}` }), h('span', { class: 'li-text' }, rich(`${s.ex} ${s.how}`))))) : null,
        p.personas[0] ? h('p', { class: 'small' }, rich(p.personas[0])) : null,
        renderBlock({ type: 'fold', title: '왜 이렇게 보나요', blocks: [{ type: 'p', text: `${p.jie}(${p.from.m}월 ${p.from.d}일)부터 ${GAN_KO(p.gz)}월(${p.gz})이에요. 월건의 천간이 나에게 ${p.r.god}이라 '${p.theme}'로 읽었어요.${p.stories.length ? ` 사주 기둥과의 관계: ${p.stories.map((s) => `${s.area} ${s.head}`).join(' · ')}` : ''}` }] }))))));
  };
  // ── 2027년
  let yCache = null;
  const drawYear = () => {
    if (!yCache) yCache = year2027(fx);
    const Y = yCache;
    const monthEl = (x) => h('details', { class: `fmon today-${x.tone}` },
      h('summary', null,
        h('span', { class: 'fmon-m', text: `${x.m}월` }),
        h('span', { class: 'today-badge', text: x.toneLabel }),
        h('span', { class: 'fmon-t', text: x.theme }),
        h('span', { class: 'fmon-tags' }, x.tags.map((t) => h('span', { class: `ftag ftag-${t.k}`, text: t.t })))),
      h('div', { class: 'fmon-body' },
        h('p', { class: 'small muted', text: `${x.from.m}월 ${x.from.d}일부터 ${x.next.m}월 ${x.next.d - 1}일까지 · ${x.toneLabel}` }),
        x.note ? h('p', { class: 'small' }, rich(x.note)) : null,
        h('p', null, rich(x.para)),
        x.life ? h('div', { class: 'fday-me' }, h('p', null, h('strong', { text: '내 생활에서는 ' }), rich(x.life)), ...x.focusLines.map((t) => h('p', null, rich(t)))) : (x.focusLines.length ? h('div', { class: 'fday-me' }, ...x.focusLines.map((t) => h('p', null, rich(t)))) : null),
        x.stories.filter((s) => s.type !== '같은').length ? h('ul', { class: 'b-list b-list-plain' }, x.stories.filter((s) => s.type !== '같은').map((s) => h('li', null, h('strong', { class: 'li-title', text: `${s.area} · ${plainHead(s)}` }), h('span', { class: 'li-text' }, rich(`${s.ex} ${s.how}`))))) : null,
        h('h3', { class: 'b-h3', text: '이달 좋은 점' }),
        h('ul', { class: 'b-list b-list-good' }, x.good.map((t) => h('li', null, h('span', { class: 'li-text', text: t })))),
        h('h3', { class: 'b-h3', text: '이달 조심할 점' }),
        h('ul', { class: 'b-list b-list-warn' }, x.care.map((t) => h('li', null, h('span', { class: 'li-text', text: t })))),
        h('p', null, h('strong', { text: '이달 해 볼 것 ' }), x.try),
        x.persona ? h('p', { class: 'small' }, rich(x.persona)) : null,
        renderBlock({ type: 'fold', title: '왜 이렇게 보나요', blocks: [
          { type: 'p', text: `${x.jie}(${x.from.m}월 ${x.from.d}일)부터 ${GAN_KO(x.gz)}월(${x.gz})이에요. 월건의 천간이 나에게 ${x.god}, 지지 속 본기가 ${x.zhiGod}이에요.` },
          ...x.yearMeet.map((t) => ({ type: 'p', text: t })),
          ...(x.stories.length ? [{ type: 'p', text: `사주 기둥과의 관계: ${x.stories.map((s) => `${s.area} ${s.head}`).join(' · ')}` }] : []),
        ] })));
    put(content,
      h('div', { class: 'year-head' },
        h('h2', { class: 'block-title', text: Y.title })),
      h('section', { class: 'fday ftop' }, h('h3', { class: 'b-h3', text: '먼저 꼭 알아 둘 것' }), renderBlock({ type: 'kv', items: Y.top })),
      h('div', { class: 'fyear' }, renderSections(Y.sections.slice(0, 2))),
      h('section', { class: 'sec' },
        h('header', { class: 'sec-head' }, h('h2', { class: 'sec-title' }, h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: '📅' }), h('span', { text: '달마다 흐름과 효과' })),
          h('p', { class: 'sec-sub', text: '달을 누르면 그달의 이야기, 내 사주와 부딪히거나 맞물리는 자리, 해 볼 것이 열려요.' })),
        h('div', { class: 'fmons' }, Y.months.map(monthEl))),
      h('div', { class: 'fyear' }, renderSections(Y.sections.slice(2))),
      h('section', { class: 'sec fend' },
        h('header', { class: 'sec-head' }, h('h2', { class: 'sec-title' }, h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: '🌅' }), h('span', { text: '2027년을 대하는 마음 — 한데 모은 결론' }))),
        ...Y.end.map((t) => h('p', { class: 'b-p' }, rich(t)))),
      h('details', { class: 'fbasis' }, h('summary', { text: '왜 이렇게 보나요 (계산 근거)' }), renderBlock({ type: 'kv', items: Y.basis })),
      fx.noTime ? h('p', { class: 'fine', text: '태어난 시각을 몰라 시주는 빼고 읽었어요.' }) : null,
      h('p', { class: 'fine', text: '2027년 풀이는 사주·성향·이름·내 답을 엮어 재미로 읽는 한 해 흐름이에요. 중요한 결정은 내 판단이 먼저예요.' }));
  };

  const draws = { today: drawToday, week: drawWeek, month: drawMonth, y2027: drawYear };
  const wrap = h('div', { class: 'wrap' });
  const root = page('page-future', wrap);
  onLeave(() => edgeColor());
  // 「오늘」만 새 틀이고 나머지 탭은 예전 틀이라, 둘 사이를 오갈 때 머리를 갈아 끼운다
  const frame = () => {
    const isToday = nowTab === 'today';
    root.classList.toggle('is-today', isToday);
    edgeColor(isToday ? '#FAF7F0' : '');
    const bar = tabs(F_TABS, nowTab, pick, isToday ? 'g-tablist' : 'tabs');
    put(wrap, isToday ? h('div', { class: 'g-tabs' }, bar, askBox) : [
      h('div', { class: 'fhead' },
        h('h1', { class: 'page-title', text: '미래 엿보기' }),
        h('p', { class: 'muted', text: `${josa(name, '의')} 오늘, 이번 주, 이번 달, 그리고 2027년. 나만 볼 수 있어요.` })),
      askBox, bar], content);
    drawAskEntry();
  };
  function pick(v) {
    const swap = (v === 'today') !== (nowTab === 'today');
    nowTab = v;
    history.replaceState(null, '', `#/future/${v}`);
    if (swap) { frame(); window.scrollTo({ top: 0 }); }
    draws[v]();
  }
  frame();
  draws[cur]();
}

// ====================================================================== 모임 만들기
async function viewNewRoom() {
  document.title = '모임 만들기 | 결';
  const input = h('input', { class: 'field', id: 'room-name', maxlength: '30', placeholder: '예: 동아리 13기, 우리 가족, 3팀', autocomplete: 'off', enterkeyhint: 'done' });
  const err = h('p', { class: 'err', role: 'alert' });
  const out = h('div', { class: 'room-made' });
  const make = btn('모임 만들기', async () => {
    const name = input.value.trim();
    if (!name) { err.textContent = '모임 이름을 한 글자 이상 적어 주세요.'; input.focus(); return; }
    make.disabled = true;
    err.textContent = '';
    try {
      const room = await store.createRoom(name);
      const made = (Array.isArray(lsGet(MADE_KEY)) ? lsGet(MADE_KEY) : []).filter((r) => r && r.id !== room.id);
      lsSet(MADE_KEY, [{ id: room.id, name: room.name, at: new Date().toISOString() }, ...made].slice(0, 50));
      const url = linkTo(`/r/${room.id}`);
      form.hidden = true;
      put(out, 
        h('h2', { class: 'big-serif', text: room.name }),
        h('p', { text: '모임이 생겼어요. 아래 링크를 함께할 사람들에게 보내면 검사하고 바로 모여요.' }),
        h('div', { class: 'link-box' }, h('span', { class: 'link-text', text: url })),
        h('div', { class: 'btn-col' },
          btn('링크 복사해서 보내기', () => shareLink(url, { title: `${room.name} | 결`, text: `${room.name} 사람들의 결을 모아 봐요` })),
          linkBtn('모임으로 가기', `#/r/${room.id}`, 'btn-line')),
        h('p', { class: 'fine', text: '링크를 가진 사람은 누구나 참여할 수 있어요. 아는 사람들 방에만 보내 주세요.' }));
    } catch (e) {
      err.textContent = e.message || '모임을 만들지 못했어요. 잠시 뒤 다시 해 주세요.';
      make.disabled = false;
    }
  });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') make.click(); });
  const form = h('div', { class: 'form' },
    h('label', { class: 'label', for: 'room-name', text: '모임 이름' }), input, err, make);
  page('page-newroom wrap',
    h('h1', { class: 'page-title', text: '우리 모임 만들기' }),
    h('p', { class: 'muted', text: '모임 이름은 편하게 지어 주세요. 모임에 들어온 사람들끼리 서로의 결을 보고, 궁금한 사람과는 관계 유형을 분석해 볼 수 있어요.' }),
    form, out);
  input.focus();
}

// ====================================================================== 모임
function bestBy(pairs, key, used) {
  let best = null;
  for (const p of pairs) {
    if (used && used.has(p.k)) continue;
    if (!best || p.s[key] > best.s[key]) best = p;
  }
  return best;
}

async function viewRoom(ctx, roomId) {
  loading('모임을 불러오는 중');
  const room = await store.getRoom(roomId, { fresh: true });
  if (!ctx.alive()) return;
  if (!room) {
    emptyState('모임을 찾을 수 없어요', '링크가 잘렸거나 지워진 모임이에요. 링크를 보낸 사람에게 다시 받아 보세요.', [linkBtn('처음으로', '#/')]);
    return;
  }
  document.title = `${room.name} | 결`;
  const m = store.me();
  const members = (room.members || []).filter((x) => x && x.card);
  const meIn = !!(m && members.some((x) => x.id === m.id));
  const url = linkTo(`/r/${room.id}`);

  // 참여 영역
  let joinBox;
  if (!m) {
    joinBox = h('div', { class: 'join' },
      linkBtn('검사하고 참여하기', `#/start?room=${encodeURIComponent(room.id)}`),
      linkBtn('이미 해 봤어요 · 불러와서 참여하기', `#/login?room=${encodeURIComponent(room.id)}`, 'btn-line'),
      h('p', { class: 'fine', text: '참여하면 이 모임 사람들에게 내 이름과 결과가 보여요. 생년월일과 응답은 나만 봐요. 혼자 해 둔 결과가 있으면 이름·생년월일·비밀번호로 불러와서 바로 올릴 수 있어요.' }));
  } else if (!meIn) {
    const joinBtn = btn('내 결 올리기', async () => {
      joinBtn.disabled = true;
      try {
        const ok = await store.joinRoom(room.id);
        if (!ok) throw new Error('참여하지 못했어요. 내 정보에서 다시 불러온 뒤 눌러 주세요.');
        toast('모임에 내 결을 올렸어요');
        route();
      } catch (e) { toast(e.message || '참여하지 못했어요'); joinBtn.disabled = false; }
    });
    joinBox = h('div', { class: 'join' }, joinBtn,
      h('p', { class: 'fine', text: '이 모임 사람들에게 내 이름과 결과가 보여요. 생년월일과 응답은 나만 봐요. 누가 봐도 알림은 가지 않아요.' }));
  } else {
    joinBox = h('div', { class: 'join join-in' },
      btn('초대 링크 보내기', () => shareLink(url, { title: `${room.name} | 결`, text: `${room.name} 사람들의 결을 모아 봐요` })),
      h('p', { class: 'fine', text: '내 결이 이 모임에 올라가 있어요.' }));
  }

  // 결 지도 하이라이트
  const cards = members.map((x) => ({ id: x.id, nick: x.nickname, card: x.card }));
  const pairs = [];
  for (let i = 0; i < cards.length; i++) {
    for (let j = i + 1; j < cards.length; j++) {
      try {
        const s = pairSummary(cards[i].card, cards[j].card);
        if (s) pairs.push({ a: cards[i], b: cards[j], s, k: `${cards[i].id}|${cards[j].id}` });
      } catch (e) { console.warn('pairSummary 실패', e); }
    }
  }
  const openPairSheet = (a, b, title) => {
    const [x, y] = m && b.id === m.id ? [b, a] : [a, b];
    openSheet(title || '관계 유형 분석해보기',
      h('div', { class: 'sheet-head' },
        h('span', { class: 'pchip-art', 'aria-hidden': 'true', style: accentStyle(x.card), svg: thumbFor(x.card) }),
        h('span', { class: 'pchip-art', 'aria-hidden': 'true', style: accentStyle(y.card), svg: thumbFor(y.card) }),
        h('strong', { class: 'sheet-name', text: `${josa(nim(x.nick), '과')} ${nim(y.nick)}` })),
      modePicker({ initial: lsGet(MODE_KEY), onGo: (mode) => { lsSet(MODE_KEY, mode); go(`/pair/${x.id}/${y.id}?mode=${mode}`); } }),
      privateNote('small'));
  };
  const openMember = (c) => {
    if (m && c.id === m.id) { go(`/p/${c.id}`); return; }
    openSheet(`${josa(nim(c.nick), '의')} 결`,
      h('div', { class: 'sheet-head', style: accentStyle(c.card) },
        h('span', { class: 'pchip-art', 'aria-hidden': 'true', svg: thumbFor(c.card) }),
        h('span', { class: 'sheet-who' }, h('strong', { class: 'sheet-name', text: nameOf(c.card).full }), h('span', { class: 'muted small', text: c.nick }))),
      m
        ? modePicker({ initial: lsGet(MODE_KEY), goLabel: '관계 결과 보기', onGo: (mode) => { lsSet(MODE_KEY, mode); go(`/pair/${m.id}/${c.id}?mode=${mode}`); } })
        : h('div', { class: 'btn-col' },
            linkBtn('나도 검사하고 관계 유형 분석해보기', `#/start?with=${encodeURIComponent(c.id)}`),
            linkBtn('이미 해 봤어요 · 불러오기', `#/login?with=${encodeURIComponent(c.id)}&room=${encodeURIComponent(room.id)}`, 'btn-line'),
            h('p', { class: 'fine', text: '내 결이 있어야 관계 유형을 골라 둘의 결을 볼 수 있어요.' })),
      m ? privateNote('small') : null,
      h('a', { class: 'btn btn-line sheet-more', href: `#/p/${c.id}`, text: `${josa(nim(c.nick), '의')} 결 전체 보기` }));
  };
  const HL_REASON = {
    '나와 가장 잘 통하는 사람': ['나와 결이 가장 잘 맞물리는 사람이에요', '이 모임에서 나와 손발이 가장 잘 맞을 사람이에요'],
    '닮은꼴 콤비': ['여섯 갈래 중 닮은 곳이 가장 많은 둘이에요', '말 안 해도 서로 아는 둘이에요'],
    '환상의 보완 콤비': ['서로의 빈칸을 가장 잘 채워 주는 둘이에요', '한쪽이 약한 곳을 다른 쪽이 딱 메워 주는 둘이에요'],
    '불꽃 콤비': ['차이가 커서 만나면 불꽃이 튀는 둘이에요', '정반대라서 서로에게 새 바람을 불어넣는 둘이에요'],
    '말이 잘 통하는 짝': ['닮은 구석이 많아 대화가 술술 풀리는 둘이에요', '취향과 속도가 비슷해서 함께 있으면 편한 둘이에요'],
    '서로 채워 주는 짝': ['한쪽의 빈칸을 다른 쪽이 메워 주는 둘이에요', '잘하는 게 서로 달라서 같이 하면 든든한 둘이에요'],
    '서로 배우는 짝': ['다른 점이 많아 서로에게 배울 게 많은 둘이에요', '보는 방향이 달라서 같이 있으면 시야가 넓어지는 둘이에요'],
    '우리 둘의 결': ['둘의 결이 어떻게 엮이는지 볼 수 있어요'],
  };
  const reasonOf = (kind, k) => { const r = HL_REASON[kind] || ['']; return r[Math.abs(hashStr(`${room.id}:${k}:${kind}`)) % r.length]; };
  const hlCard = (kind, p, names) => p && h('button', { type: 'button', class: 'hl', onclick: () => openPairSheet(p.a, p.b, kind) },
    h('div', { class: 'hl-art', 'aria-hidden': 'true', svg: drawPair(p.a.card, p.b.card, { width: 360, height: 260, detail: 0.45, strokeScale: 1.8, dark: isDark(), elementA: nameOf(p.a.card).element || undefined, elementB: nameOf(p.b.card).element || undefined }) }),
    h('div', { class: 'hl-body' },
      h('span', { class: 'hl-kind', text: kind }),
      h('strong', { class: 'hl-names', text: names || `${josa(nim(p.a.nick), '과')} ${nim(p.b.nick)}` }),
      h('p', { class: 'hl-note', text: reasonOf(kind, p.k || '') })));

  let mapBox = null;
  if (pairs.length >= 1) {
    const used = new Set();
    const shown = new Set();
    const hls = [];
    const add = (kind, p, names) => { if (!p) return; used.add(p.k); shown.add(p.a.id); shown.add(p.b.id); hls.push(hlCard(kind, p, names)); };
    if (m && meIn && cards.length >= 2) {
      const mine = pairs.filter((p) => p.a.id === m.id || p.b.id === m.id);
      let best = null, bv = -Infinity;
      for (const p of mine) {
        const v = 0.5 * p.s.similarity + 0.5 * p.s.complement - 0.3 * p.s.friction;
        if (v > bv) { bv = v; best = p; }
      }
      if (best) {
        const other = best.a.id === m.id ? best.b : best.a;
        const meCard = best.a.id === m.id ? best.a : best.b;
        add('나와 가장 잘 통하는 사람', { a: meCard, b: other, s: best.s, k: best.k }, nim(other.nick));
      }
    }
    if (pairs.length >= 2) {
      add('닮은꼴 콤비', bestBy(pairs, 'similarity', used));
      add('환상의 보완 콤비', bestBy(pairs, 'complement', used));
      add('불꽃 콤비', bestBy(pairs, 'spark', used));
      // 아직 한 번도 안 나온 사람마다 가장 잘 맞는 짝을 하나씩 (둘 다 안 나온 사람끼리 먼저 묶는다)
      for (const c of cards) {
        if (shown.has(c.id)) continue;
        let best = null, bv = -Infinity;
        for (const p of pairs) {
          if (used.has(p.k) || (p.a.id !== c.id && p.b.id !== c.id)) continue;
          const other = p.a.id === c.id ? p.b : p.a;
          const v = 0.5 * p.s.similarity + 0.5 * p.s.complement - 0.3 * p.s.friction + (shown.has(other.id) ? 0 : 0.6);
          if (v > bv) { bv = v; best = p; }
        }
        if (!best) continue;
        const { similarity: si, complement: co } = best.s;
        add(si >= co && si >= 0.55 ? '말이 잘 통하는 짝' : co > si ? '서로 채워 주는 짝' : '서로 배우는 짝', best);
      }
    } else if (!hls.length) {
      add('우리 둘의 결', pairs[0]);
    }
    mapBox = h('section', { class: 'room-map' },
      h('h2', { class: 'sec-title', text: '우리 모임 결 지도' }),
      h('p', { class: 'muted small', text: '모인 사람 모두가 한 번씩은 나오도록 짝을 골랐어요. 카드를 누르면 둘의 관계를 볼 수 있어요.' }),
      h('div', { class: 'hl-grid' }, hls.filter(Boolean)));
  }

  // 서로 채워 주는 기운(3.16)
  const nimT = (x) => nim(x).replace(' 님', '\u00a0님'); // 이름과 '님'이 줄에서 떨어지지 않게
  let fillBox = null;
  let F = null;
  try { F = groupFill(cards, meIn ? m.id : null, nimT); } catch (e) { console.warn('서로 채워 주는 기운을 만들지 못했어요', e); }
  if (F && (F.rows.length || F.none.length)) {
    const chip = (el, text) => h('span', { class: `fl-el fl-${{ 목: 'wood', 화: 'fire', 토: 'earth', 금: 'metal', 수: 'water' }[el]}`, text });
    const helps = m ? F.rows.filter((r) => r.b.id === m.id).map((r) => nimT(r.a.nick)) : [];
    const row = (r) => h('li', null, h('button', { type: 'button', class: `fl-row${r.me ? ' is-me' : ''}`, onclick: () => openPairSheet(r.a, r.b) },
      h('span', { class: 'fl-arts', 'aria-hidden': 'true' },
        h('span', { class: 'fl-art', style: accentStyle(r.b.card), svg: thumbFor(r.b.card) }),
        h('span', { class: 'fl-art', style: accentStyle(r.a.card), svg: thumbFor(r.a.card) })),
      h('span', { class: 'fl-body' },
        h('strong', { class: 'fl-names', text: r.me ? `나를 채워 주는 사람은 ${nimT(r.b.nick)}` : `${josa(nimT(r.b.nick), '이')} ${josa(nimT(r.a.nick), '을')} 채워 줘요` }),
        h('span', { class: 'fl-need' }, chip(r.el, `${EL_WORD[r.el]} 기운`), h('span', { text: EL_GIVES[r.el] }))),
      h('span', { class: 'fl-text' }, r.text, r.me && helps.length ? h('span', { class: 'fl-back', text: `나는 ${helps.join(', ')}에게 힘이 돼요.` }) : null)));
    const cut = F.rows.length <= 5 ? 5 : 4;
    const head = F.rows.slice(0, cut), tail = F.rows.slice(cut);
    fillBox = h('section', { class: 'room-fill' },
      h('h2', { class: 'sec-title', text: '서로 채워 주는 기운' }),
      h('p', { class: 'muted small', text: '사주에서 모자란 기운을 이 모임의 누가 넉넉히 가졌는지 이어 봤어요. 누르면 둘의 관계를 볼 수 있어요.' }),
      F.hub ? h('p', { class: 'fl-hub' }, `이 모임에서 가장 여럿을 채워 주는 사람은 `, h('strong', { text: nimT(F.hub.who.nick) }), `이에요. ${F.hub.n}명에게 힘이 돼요.`) : null,
      head.length ? h('ul', { class: 'fl-list' }, head.map(row)) : null,
      tail.length ? h('details', { class: 'b-fold' }, h('summary', { text: `나머지 ${tail.length}명도 보기` }), h('ul', { class: 'fl-list' }, tail.map(row))) : null,
      F.none.map((x) => h('div', { class: 'fl-none' }, chip(x.el, `${EL_WORD[x.el]} 기운`),
        h('p', null, h('strong', { text: `${josa(x.who.map((w) => nimT(w.nick)).join(', '), '을')} 채워 줄 사람은 아직 없어요. ` }), x.text))),
      renderBlock({ type: 'fold', title: '왜 이렇게 보나요', blocks: [
        { type: 'p', text: '사람마다 사주의 균형을 잡아 주는 기운(용신)이 하나씩 있어요. 그 기운을 일간으로 타고났거나 사주 안에 넉넉히 가진 사람을 짝으로 이었어요. 딱 맞는 사람이 없으면 그 기운을 키워 주는 기운(희신)을 가진 사람을 이었어요.' },
        { type: 'p', text: '한 사람에게 몰리지 않게 나누었기 때문에, 여기 이름이 없어도 서로 힘이 되는 사이일 수 있어요. 둘 사이를 자세히 보려면 관계 유형 분석을 열어 보세요. 재미로 읽는 풀이예요.' },
        ...(F.skipped ? [{ type: 'p', text: `${F.skipped}명은 예전에 만든 결이라 이 셈에서 빠졌어요. 그분이 결을 한 번 열면 다음부터 들어와요.` }] : []),
      ] }));
  }

  // 모임 총평
  let groupBox = null;
  if (cards.length >= 2) {
    let G = null;
    try { G = groupReport(cards.map((c) => ({ id: c.id, nickname: c.nick, card: c.card }))); } catch (e) { console.warn('모임 총평을 만들지 못했어요', e); }
    if (G && (G.sections || []).length) {
      const gs = G.summary || autoSummary(G.sections[0]);
      groupBox = h('section', { class: 'room-group' },
        h('h2', { class: 'sec-title', text: G.title || '우리 모임 총평' }),
        G.headline ? h('p', { class: 'group-headline' }, rich(G.headline)) : null,
        gs && gs.lead && gs.lead !== G.headline ? h('p', { class: 'group-lead' }, rich(gs.lead)) : null,
        G.tags && G.tags.length ? renderBlock({ type: 'tags', items: G.tags }) : null,
        cardsOf(G.sections, { cls: 'cards-3' }));
    }
  }

  // 모임 안 분포
  let spread = null;
  if (cards.length >= 2) {
    spread = h('section', { class: 'room-spread' },
      h('h2', { class: 'sec-title', text: '모임 안에서 우리는 어디쯤' }),
      h('p', { class: 'muted small', text: '동그라미 하나가 한 사람이에요. 가운데 선이 한가운데예요.' }),
      DIMS.map((d) => h('div', { class: 'spread' },
        h('div', { class: 'meter-label', text: d.label }),
        d.hint ? h('p', { class: 'spread-hint', text: d.hint }) : null,
        h('div', { class: 'spread-track', role: 'img', 'aria-label': `${d.label}: ${cards.map((c) => `${c.nick} ${c.card.dims ? c.card.dims[d.id] : ''}`).join(', ')}` },
          h('span', { class: 'meter-mid', 'aria-hidden': 'true' }),
          cards.map((c, i) => h('span', {
            class: `spread-dot${m && c.id === m.id ? ' is-me' : ''}`,
            style: { left: `${Math.max(0, Math.min(100, Number(c.card.dims && c.card.dims[d.id]) || 50))}%`, top: `${[50, 18, 82][i % 3]}%`, ...accentStyle(c.card) },
            title: nim(c.nick), text: [...String(c.nick)].slice(-2).join('') || '?',
          }))),
        h('div', { class: 'meter-ends' }, h('span', { text: d.left }), h('span', { text: d.right })))));
  }

  // 참여자 카드
  const grid = h('ul', { class: 'mgrid' }, cards.map((c) => {
    const isMe = m && c.id === m.id;
    return h('li', null, h('button', { type: 'button', class: 'mcard', onclick: () => openMember(c), style: accentStyle(c.card), 'aria-label': `${nim(c.nick)}, ${nameOf(c.card).full}` },
      h('div', { class: 'mcard-art', 'aria-hidden': 'true', svg: thumbFor(c.card) }),
      h('div', { class: 'mcard-body' },
        h('span', { class: 'mcard-name', text: nameOf(c.card).full }),
        h('span', { class: 'mcard-nick' }, c.nick, isMe ? h('span', { class: 'me-badge', text: '나' }) : null))));
  }));

  const leaveBtn = meIn ? h('button', { type: 'button', class: 'btn-text small', text: '이 모임에서 나가기', onclick: async () => {
    if (!confirm('이 모임에서 내 결을 내릴까요? 다른 사람들 화면에서 내 카드가 사라져요.')) return;
    try { await store.leaveRoom(room.id); toast('모임에서 나왔어요'); route(); } catch (e) { toast(e.message || '나가지 못했어요'); }
  } }) : null;

  page('page-room',
    h('header', { class: 'room-head wrap-wide' },
      h('h1', { class: 'page-title', text: room.name }),
      h('p', { class: 'muted', text: cards.length ? `${cards.length}명의 결이 모였어요` : '아직 아무도 결을 올리지 않았어요' }),
      joinBox),
    h('div', { class: 'wrap-wide' },
      cards.length === 1 ? h('p', { class: 'callout-lite', text: '아직 한 명뿐이에요. 링크를 보내 사람들이 모이면 모임 총평과 결 지도가 그려져요.' }) : null,
      groupBox,
      mapBox,
      fillBox,
      cards.length ? h('section', { class: 'room-members' }, h('h2', { class: 'sec-title', text: '모인 결' }), grid) : null,
      spread,
      h('div', { class: 'room-foot' },
        m ? h('a', { class: 'btn-text small', href: '#/me', text: '내가 참여한 모임 모두 보기' }) : null,
        meIn ? null : h('button', { type: 'button', class: 'btn-text small', text: '초대 링크 복사', onclick: () => shareLink(url, { title: `${room.name} | 결` }) }),
        leaveBtn)));
}

// ====================================================================== 검사
function loadProg() { const p = lsGet(PROG_KEY); return p && p.v === 1 ? p : null; }
function saveProg(p) { lsSet(PROG_KEY, p); }
function clearProg() { lsDel(PROG_KEY); }
const answeredCount = (p) => Object.keys(p.answers || {}).filter((k) => ITEMS.some((it) => it.id === k)).length;

async function viewStart(ctx) {
  document.title = '내 결 알아보기 | 결';
  const incomingRoom = ctx.query.get('room');
  const incomingWith = ctx.query.get('with');
  const fresh = () => ({ v: 1, step: 'name', nickname: '', birth: null, answers: {}, idx: 0, room: null, with: null, startedAt: new Date().toISOString() });
  let p = loadProg();
  const m = store.me();
  let myNick = '';
  if (m) {
    try { const mine = await store.getProfile(m.id); myNick = mine ? mine.nickname : ''; } catch { /* 무시 */ }
    if (!ctx.alive()) return;
  }
  if (p) {
    if (incomingRoom) p.room = incomingRoom;
    if (incomingWith) p.with = incomingWith;
    saveProg(p);
    if (answeredCount(p) > 0) {
      page('page-start wrap',
        h('h1', { class: 'page-title', text: '이어서 할까요?' }),
        h('p', { text: `${p.nickname ? josa(nim(p.nickname), '의') + ' ' : ''}결을 ${ITEMS.length}올 중 ${answeredCount(p)}올까지 짜 두었어요.` }),
        h('div', { class: 'btn-col' },
          btn('이어서 하기', () => runFlow(ctx, p, myNick)),
          btn('처음부터 다시', () => { const n = fresh(); n.room = p.room; n.with = p.with; n.nickname = p.nickname; clearProg(); runFlow(ctx, n, myNick); }, 'btn-line')));
      return;
    }
  } else {
    p = fresh();
    p.room = incomingRoom;
    p.with = incomingWith;
    p.nickname = myNick || '';
  }
  runFlow(ctx, p, myNick);
}

function runFlow(ctx, p, myNick) {
  let pw = '';   // 비밀번호는 저장하지 않고 이 화면 흐름 안에서만 들고 있는다
  const stage = h('div', { class: 'stage' });
  page('page-start', sideArt(), stage);
  const steps = { name: stepName, birth: stepBirth, q: stepQuestions };
  const next = (step) => {
    p.step = step;
    saveProg(p);
    window.scrollTo(0, 0);
    (steps[step] || stepName)();
  };

  function stepName() {
    const input = h('input', { class: 'field field-big', id: 'nick', maxlength: '12', value: p.nickname || '', placeholder: '예: 최항석', autocomplete: 'name', enterkeyhint: 'next' });
    const pwInput = h('input', { class: 'field', id: 'pw', type: 'password', minlength: '4', maxlength: '40', value: pw || '', placeholder: '4자 이상', autocomplete: 'new-password', enterkeyhint: 'next' });
    const pwToggle = h('button', { type: 'button', class: 'pw-toggle', text: '보기', onclick: () => { const on = pwInput.type === 'password'; pwInput.type = on ? 'text' : 'password'; pwToggle.textContent = on ? '숨기기' : '보기'; } });
    const err = h('p', { class: 'err', role: 'alert' });
    const go2 = btn('다음', () => {
      const v = input.value.trim();
      if (!v) { err.textContent = '이름을 적어 주세요.'; input.focus(); return; }
      if ([...v].length > 12) { err.textContent = '12자까지만 돼요.'; return; }
      if (!myNick) {
        const w = pwInput.value;
        if ([...w].length < 4) { err.textContent = '비밀번호는 4자 이상으로 정해 주세요.'; pwInput.focus(); return; }
        pw = w;
      }
      p.nickname = v;
      next('birth');
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') (myNick ? go2.click() : pwInput.focus()); });
    pwInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') go2.click(); });
    const q = new URLSearchParams();
    if (p.room) q.set('room', p.room);
    if (p.with) q.set('with', p.with);
    const loginHref = `#/login${q.toString() ? `?${q}` : ''}`;
    put(stage, h('div', { class: 'wrap step' }, h('div', { class: 'step-lead' },
      legacyBanner(),
      h('p', { class: 'step-count', text: '1 / 3' }),
      h('h1', { class: 'page-title', text: '이름을 알려 주세요' }),
      h('p', { class: 'muted', text: '사주 풀이에 이름도 함께 읽어요. 모임 사람들에게도 이 이름으로 보이고, 결과에서는 "OOO 님"으로 불러 드려요.' })), h('div', { class: 'step-main' },
      h('label', { class: 'label', for: 'nick', text: '이름' }),
      input,
      myNick ? null : h('div', { class: 'form' },
        h('label', { class: 'label', for: 'pw', text: '비밀번호' }),
        h('div', { class: 'pw-row' }, pwInput, pwToggle),
        h('p', { class: 'hint', text: '다른 기기나 카톡 안 브라우저, 새 모임에서 내 결을 불러올 때 써요. 이름·생년월일·비밀번호로 불러와요.' })),
      err,
      myNick ? h('p', { class: 'callout-lite small' }, `지금 이 기기는 ${josa(nim(myNick), '의')} 결을 들고 있어요. 다시 검사하면 새 결과로 바뀌고 링크와 모임은 그대로예요. 다른 사람이라면 `, h('a', { href: '#/me', text: '내 정보' }), '에서 바꿔 주세요.') : null,
      h('div', { class: 'btn-col' }, go2),
      myNick ? null : h('div', { class: 'or-line', text: '또는' }),
      myNick ? null : linkBtn('이미 해 봤어요 · 불러오기', loginHref, 'btn-line'))));
    input.focus();
  }

  function stepBirth() {
    const b = p.birth || {};
    const nowY = new Date().getFullYear();
    let cal = b.calendar === 'lunar' ? 'lunar' : 'solar';
    let gender = b.gender === 'M' || b.gender === 'F' ? b.gender : 'N';
    const opt = (v, label, sel) => h('option', { value: String(v), selected: sel ? true : null, text: label });
    const ySel = h('select', { class: 'field', id: 'b-year', 'aria-label': '태어난 해' }, opt('', '년도', !b.year),
      Array.from({ length: nowY - 1930 + 1 }, (_, i) => nowY - i).map((y) => opt(y, `${y}년`, b.year === y)));
    const mSel = h('select', { class: 'field', id: 'b-month', 'aria-label': '태어난 달' }, opt('', '월', !b.month),
      Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => opt(mm, `${mm}월`, b.month === mm)));
    const dSel = h('select', { class: 'field', id: 'b-day', 'aria-label': '태어난 날' });
    const fillDays = () => {
      const y = +ySel.value || 2000, mm = +mSel.value || 1;
      // 음력: 한국천문연구원 음력 표로 그해 그 달(윤달이면 윤달)의 실제 날 수, 윤달 칸은 그 달이 윤달인 해에만
      const leapM = cal === 'lunar' ? koreanLeapMonth(y) : 0;
      {
        const can = cal === 'lunar' && (!ySel.value || !mSel.value || leapM === mm || leapM < 0);
        leapRow.hidden = !can;
        if (!can) leapBox.checked = false;
        leapHint.textContent = cal === 'lunar' && ySel.value && leapM > 0 ? `${y}년 음력에는 윤${leapM}월이 있어요.` : '';
      }
      const lunarDays = cal === 'lunar' && ySel.value && mSel.value ? koreanLunarMonthDays(y, mm, leapBox.checked) : 0;
      const max = cal === 'lunar' ? (lunarDays || 30) : new Date(Date.UTC(y, mm, 0)).getUTCDate();
      const cur = +dSel.value || b.day || 0;
      put(dSel, opt('', '일', !cur), ...Array.from({ length: max }, (_, i) => i + 1).map((dd) => opt(dd, `${dd}일`, cur === dd)));
      if (cur > max) dSel.value = '';
    };
    ySel.addEventListener('change', fillDays);
    mSel.addEventListener('change', fillDays);
    const leapBox = h('input', { type: 'checkbox', id: 'b-leap', checked: b.leap ? true : null });
    const leapRow = h('label', { class: 'check', for: 'b-leap' }, leapBox, h('span', { text: '윤달이에요' }));
    const leapHint = h('p', { class: 'fine', id: 'b-leap-hint' });
    leapBox.addEventListener('change', () => fillDays());
    const hSel = h('select', { class: 'field', id: 'b-hour', 'aria-label': '태어난 시' }, opt('', '시', b.hour == null),
      Array.from({ length: 24 }, (_, i) => i).map((hh) => opt(hh, `${hh}시`, b.hour === hh && !b.timeUnknown)));
    const miSel = h('select', { class: 'field', id: 'b-min', 'aria-label': '태어난 분' }, opt('', '분', b.minute == null),
      Array.from({ length: 60 }, (_, i) => i).map((mi) => opt(mi, `${mi}분`, b.minute === mi && !b.timeUnknown)));
    const unk = h('input', { type: 'checkbox', id: 'b-unknown', checked: b.timeUnknown ? true : null });
    const syncTime = () => { hSel.disabled = unk.checked; miSel.disabled = unk.checked; };
    unk.addEventListener('change', syncTime);
    const rSel = h('select', { class: 'field', id: 'b-region', 'aria-label': '태어난 지역' },
      REGIONS.map((r) => opt(r.id, r.label, (b.region || 'seoul') === r.id)));
    const regionHint = h('p', { class: 'hint' });
    const syncRegion = () => {
      regionHint.textContent = rSel.value === 'unknown'
        ? '해외에서 태어났다면 태어난 시각을 한국 시각으로 바꿔 넣어 주세요. 서울 기준으로 계산해요.'
        : '지역에 따라 태양 시각이 조금씩 달라서 시각을 보정해요(서울은 약 30분 당겨 봐요).';
    };
    rSel.addEventListener('change', syncRegion);
    syncRegion();

    const seg = (name, items, cur, onPick) => {
      const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name });
      const draw = (v) => put(box, ...items.map(([val, label]) => h('button', {
        type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(val === v), text: label,
        onclick: () => { draw(val); onPick(val); },
      })));
      draw(cur);
      return box;
    };
    const calSeg = seg('양력 또는 음력', [['solar', '양력'], ['lunar', '음력']], cal, (v) => { cal = v; fillDays(); });
    const genSeg = seg('성별', [['M', '남'], ['F', '여'], ['N', '선택 안 함']], gender, (v) => { gender = v; });
    fillDays();
    if (b.day) dSel.value = String(b.day);
    syncTime();
    const err = h('p', { class: 'err', role: 'alert' });

    const submit = btn('다음', () => {
      err.textContent = '';
      const y = +ySel.value, mm = +mSel.value, dd = +dSel.value;
      if (!y || !mm || !dd) { err.textContent = '태어난 해, 달, 날을 모두 골라 주세요.'; return; }
      const timeUnknown = unk.checked;
      if (!timeUnknown && (hSel.value === '' || miSel.value === '')) { err.textContent = '태어난 시각을 고르거나 \'시간 몰라요\'에 표시해 주세요.'; return; }
      const birth = {
        calendar: cal, leap: cal === 'lunar' && leapBox.checked, year: y, month: mm, day: dd,
        timeUnknown, hour: timeUnknown ? null : +hSel.value, minute: timeUnknown ? null : +miSel.value,
        region: rSel.value || 'seoul', gender: gender === 'N' ? null : gender,
      };
      try {
        const full = computeSaju(birth);
        if (!full) throw new Error('empty');
      } catch (e) {
        err.textContent = (e && e.message && /날짜|윤달|음력/.test(e.message)) ? e.message : '그 날짜로는 사주를 계산하지 못했어요. 음력이라면 윤달 여부도 확인해 주세요.';
        return;
      }
      p.birth = birth;
      next('q');
    });

    put(stage, h('div', { class: 'wrap step' }, h('div', { class: 'step-lead' },
      h('p', { class: 'step-count', text: '2 / 3' }),
      h('h1', { class: 'page-title', text: '언제 태어났어요?' }),
      h('p', { class: 'muted', text: '사주 풀이와 2027년 미리보기에 꼭 필요해요. 태어난 시각을 모르면 \'시간 몰라요\'에 표시해 주세요. 불러올 때도 이 날짜를 써요.' })),
      h('div', { class: 'form' },
        h('div', { class: 'row-between' }, calSeg, leapRow),
        leapHint,
        h('div', { class: 'row3' }, ySel, mSel, dSel),
        h('fieldset', { class: 'fs' },
          h('legend', { class: 'label', text: '태어난 시각' }),
          h('div', { class: 'row2' }, hSel, miSel),
          h('label', { class: 'check', for: 'b-unknown' }, unk, h('span', { text: '시간 몰라요' }))),
        h('label', { class: 'label', for: 'b-region', text: '태어난 지역' }),
        rSel,
        regionHint,
        h('div', { class: 'fs' },
          h('span', { class: 'label', text: '성별' }),
          genSeg,
          h('p', { class: 'hint', text: '대운(10년 단위 흐름)의 방향을 셀 때만 써요.' })),
        h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), '생년월일은 나만 볼 수 있어요. 남들에게는 결과만 보여요.'),
        err,
        h('div', { class: 'btn-col' }, submit),
        h('button', { type: 'button', class: 'btn-text small back', text: '이름 다시 쓰기', onclick: () => next('name') }))));
  }

  function stepQuestions() {
    const N = ITEMS.length;
    const every = Math.max(6, Math.min(14, Number(Q.INTERLUDE_EVERY) || Math.ceil(N / ((INTERLUDES || []).length + 1)) || 9));
    let locked = false;
    let interTimer = null;
    if (!Number.isInteger(p.idx) || p.idx < 0) p.idx = 0;
    if (p.idx >= N) { finish(); return; }

    const label = h('span', { class: 'qprog-label' });
    const fill = h('span', { class: 'qprog-fill' });
    const qText = h('h1', { class: 'q-text', id: 'q-text' });
    const opts = h('div', { class: 'q-opts', role: 'radiogroup', 'aria-labelledby': 'q-text' });
    const back = h('button', { type: 'button', class: 'btn-text q-back', text: '이전 문항', onclick: () => goBack() });
    const inter = h('div', { class: 'interlude', hidden: true, role: 'status', onclick: () => endInterlude() });
    const box = h('div', { class: 'wrap qwrap' },
      h('div', { class: 'qprog', 'aria-hidden': 'true' }, label, h('span', { class: 'qprog-track' }, fill)),
      h('div', { class: 'qcard' }, qText, opts),
      h('div', { class: 'q-nav' }, back),
      inter);
    put(stage, box);

    function draw() {
      const item = ITEMS[p.idx];
      const sel = p.answers[item.id];
      label.textContent = `결 짜는 중 ${p.idx + 1}/${N}`;
      fill.style.width = `${(answeredCount(p) / N) * 100}%`;
      qText.textContent = item.text;
      qText.classList.remove('q-in');
      void qText.offsetWidth;
      qText.classList.add('q-in');
      put(opts, ...SCALE.map((s, i) => {
        const v = scaleValue(s, i);
        return h('button', {
          type: 'button', role: 'radio', class: `q-opt q-opt-${i + 1}`, 'aria-checked': String(sel === v), dataset: { v: String(v) },
          onclick: () => answer(v),
        }, h('span', { class: 'q-dot', 'aria-hidden': 'true' }), h('span', { class: 'q-opt-label', text: scaleLabel(s) }));
      }));
      back.textContent = p.idx === 0 ? '생년월일 다시 고르기' : '이전 문항';
      locked = false;
    }

    function answer(v) {
      if (locked) return;
      locked = true;
      const item = ITEMS[p.idx];
      p.answers[item.id] = v;
      opts.querySelectorAll('.q-opt').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === String(v))));
      fill.style.width = `${(answeredCount(p) / N) * 100}%`;
      saveProg(p);
      setTimeout(() => {
        if (!ctx.alive()) return;
        const done = p.idx + 1;
        p.idx = done;
        saveProg(p);
        if (done >= N) { finish(); return; }
        const k = done / every - 1;
        if (done % every === 0 && Number.isInteger(k) && INTERLUDES && INTERLUDES[k]) showInterlude(interText(INTERLUDES[k]));
        else draw();
      }, 200);
    }

    function showInterlude(text) {
      locked = true;
      put(inter, 
        h('div', { class: 'interlude-art', 'aria-hidden': 'true', svg: drawGyeol({ nickname: p.nickname, createdAt: String(p.idx), dims: scoreLite() }, { width: 600, height: 260, detail: 0.6, strokeScale: 1.3, dark: isDark(), animate: !reduceMotion(), bg: 'none' }) }),
        h('p', { class: 'interlude-text', text }),
        h('span', { class: 'interlude-tap', text: '누르면 바로 이어져요' }));
      inter.hidden = false;
      interTimer = setTimeout(endInterlude, 2200);
    }
    function endInterlude() {
      if (inter.hidden) return;
      clearTimeout(interTimer);
      inter.hidden = true;
      draw();
    }
    // 중간 무늬: 지금까지 응답으로 대충 그린 결
    function scoreLite() {
      try {
        const s = scoreAnswers(p.answers);
        return buildCard({ nickname: p.nickname, scores: s, sajuPublic: null }).dims;
      } catch { return null; }
    }

    function goBack() {
      if (!inter.hidden) { endInterlude(); return; }
      if (p.idx === 0) { next('birth'); return; }
      p.idx -= 1;
      saveProg(p);
      draw();
    }

    const onKey = (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      if (!inter.hidden && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); endInterlude(); return; }
      const n = Number(e.key);
      if (n >= 1 && n <= SCALE.length) { const s = SCALE[n - 1]; answer(scaleValue(s, n - 1)); }
      else if (e.key === 'Backspace' || e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
    };
    document.addEventListener('keydown', onKey);
    onLeave(() => { document.removeEventListener('keydown', onKey); clearTimeout(interTimer); });
    draw();
  }

  /** 새로고침 등으로 비밀번호를 잃었으면 저장 전에 한 번 더 묻는다 */
  function askPassword() {
    return new Promise((resolve) => {
      const pwInput = h('input', { class: 'field', id: 'pw', type: 'password', minlength: '4', maxlength: '40', placeholder: '4자 이상', autocomplete: 'new-password' });
      const err = h('p', { class: 'err', role: 'alert' });
      const ok = btn('결 저장하기', () => {
        if ([...pwInput.value].length < 4) { err.textContent = '비밀번호는 4자 이상으로 정해 주세요.'; return; }
        resolve(pwInput.value);
      });
      pwInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') ok.click(); });
      put(stage, h('div', { class: 'wrap step' },
        h('h1', { class: 'page-title', text: '비밀번호를 정해 주세요' }),
        h('p', { class: 'muted', text: '응답은 그대로 남아 있어요. 나중에 다른 기기나 모임에서 내 결을 불러올 때 이름·생년월일과 함께 써요.' }),
        h('div', { class: 'form' }, h('label', { class: 'label', for: 'pw', text: '비밀번호' }), pwInput, err, ok)));
      pwInput.focus();
    });
  }

  async function finish() {
    p.step = 'q';
    saveProg(p);
    if (!p.birth) { next('birth'); return; }
    let card, raw;
    try {
      const scores = scoreAnswers(p.answers);
      let sajuFull = null, sajuPublic = null;
      try {
        sajuFull = computeSaju(p.birth);
        sajuPublic = sajuFull ? toPublicSaju(sajuFull) : null;
      } catch (e) { console.warn('사주 계산 실패', e); }
      if (!sajuPublic) { toast('그 생년월일로는 사주를 계산하지 못했어요. 날짜를 다시 골라 주세요.'); next('birth'); return; }
      card = buildCard({ nickname: p.nickname, scores, sajuPublic });
      raw = { answers: { ...p.answers }, birth: p.birth, sajuFull: JSON.parse(JSON.stringify(sajuFull)), scores, savedAt: new Date().toISOString() };
    } catch (e) {
      console.error(e);
      put(stage, h('div', { class: 'wrap step' },
        h('h1', { class: 'page-title', text: '결을 읽다가 실이 엉켰어요' }),
        h('p', { class: 'muted', text: '응답은 그대로 남아 있어요. 새로고침한 뒤 이어서 하기를 눌러 주세요.' }),
        btn('새로고침', () => location.reload())));
      return;
    }
    const birthKey = birthKeyOf(p.birth);
    const before = store.me();
    if (!before && !pw) {
      pw = await askPassword();
      if (!ctx.alive()) return;
    }

    const lines = ['응답을 한 올씩 고르는 중', '타고난 오행을 펼쳐 보는 중', '이름의 소리를 읽는 중', '세 렌즈를 겹쳐 보는 중', '결 무늬를 짜는 중'];
    const msg = h('p', { class: 'reading-text', role: 'status', text: lines[0] });
    put(stage, h('div', { class: 'reading', style: accentStyle(card) },
      h('div', { class: 'reading-art', 'aria-hidden': 'true', svg: drawGyeol(card, { width: 800, height: 800, dark: isDark(), animate: !reduceMotion(), element: nameOf(card).element || undefined }) }),
      h('div', { class: 'reading-box' }, h('h1', { class: 'reading-title', text: '결을 읽는 중' }), msg)));
    let li = 0;
    const ticker = setInterval(() => { li = Math.min(lines.length - 1, li + 1); msg.textContent = lines[li]; }, 650);
    onLeave(() => clearInterval(ticker));
    const t0 = Date.now();

    let ok = false, err = null;
    try {
      if (before) ok = await store.updateProfile({ name: p.nickname, birthKey, card, raw });
      else { await store.createProfile({ name: p.nickname, birthKey, password: pw, card, raw }); ok = true; }
    } catch (e) { err = e; }
    await sleep(Math.max(0, (reduceMotion() ? 600 : 2800) - (Date.now() - t0)));
    clearInterval(ticker);
    if (!ctx.alive()) return;
    if (!ok) {
      if (err && err.code === 'exists') {
        ssSet(PREFILL_KEY, { name: p.nickname, birth: p.birth });
        const q = new URLSearchParams({ resume: '1' });
        if (p.room) q.set('room', p.room);
        if (p.with) q.set('with', p.with);
        put(stage, h('div', { class: 'wrap step' },
          h('h1', { class: 'page-title', text: '이미 만든 결이 있어요' }),
          h('p', { class: 'muted', text: `${josa(nim(p.nickname), '의')} 이름과 생년월일로 만든 결이 이미 있어요. 불러오면 방금 한 응답으로 결을 새로 바꿀 수 있어요. 응답은 이 기기에 그대로 있어요.` }),
          h('div', { class: 'btn-col' },
            linkBtn('불러와서 새 응답으로 바꾸기', `#/login?${q}`),
            btn('이름을 다르게 적기', () => next('name'), 'btn-line'))));
        return;
      }
      put(stage, h('div', { class: 'wrap step' },
        h('h1', { class: 'page-title', text: '결을 저장하지 못했어요' }),
        h('p', { class: 'muted', text: (err && err.message) || '인터넷 연결을 확인하고 다시 눌러 주세요. 응답은 이 기기에 그대로 있어요.' }),
        btn('다시 저장하기', () => finish())));
      return;
    }
    const me = store.me();
    const room = p.room, withId = p.with;
    clearProg();
    if (room) {
      try { await store.joinRoom(room); toast('모임에 내 결을 올렸어요'); } catch { toast('모임 참여는 다시 눌러 주세요'); }
      go(`/r/${room}`);
    } else if (withId && withId !== me.id) {
      go(`/p/${withId}?pick=1`);
    } else {
      go(`/p/${me.id}`);
    }
  }

  next(p.step && steps[p.step] ? p.step : 'name');
}

// ====================================================================== 개인 결과
async function viewProfile(ctx, id) {
  loading('결을 펼치는 중');
  const prof = await store.getProfile(id);
  if (!ctx.alive()) return;
  if (!prof || !prof.card) {
    emptyState('결을 찾을 수 없어요', '지워졌거나 주소가 잘못된 결이에요.', [linkBtn('처음으로', '#/')]);
    return;
  }
  const card = prof.card;
  const m = store.me();
  const mine = !!(m && m.id === id);
  let rep;
  try { rep = selfReport(card); } catch (e) {
    console.error(e);
    emptyState('보고서를 짜지 못했어요', '잠시 뒤 새로고침해 주세요.', [btn('새로고침', () => location.reload())]);
    return;
  }
  const hero = rep.hero || {};
  const gname = (hero.name && hero.name.full) ? hero.name : nameOf(card);
  document.title = `${josa(nim(card.nickname || prof.nickname), '의')} 결 - ${gname.full} | 결`;

  const art = h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: artFor(card, 900, 640, { animate: !reduceMotion() }) });
  const actions = mine
    ? h('div', { class: 'actions' },
        btn('링크 복사', () => shareLink(linkTo(`/p/${id}`), { title: `${josa(nim(card.nickname), '의')} 결 | 결`, text: `나는 ${gname.full}래요. 너는 무슨 결이야?` })),
        btn('이미지로 저장', async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try { const how = await saveCardImage(card, { name: gname, tags: hero.tags || [], element: nameOf(card).element, siteUrl: siteBase() }); if (how === 'download') toast('이미지를 저장했어요'); }
          catch (er) { console.error(er); toast('이미지를 만들지 못했어요'); }
          b.disabled = false;
        }, 'btn-line'),
        linkBtn('내 원자료', '#/me/raw', 'btn-line'),
        linkBtn('다시 검사', '#/start', 'btn-line'),
        linkBtn('모임 만들기', '#/new-room', 'btn-line'))
    : otherActions();

  function otherActions() {
    if (!m) {
      return h('div', { class: 'actions actions-other' },
        linkBtn('나도 검사하고 관계 유형 분석해보기', `#/start?with=${encodeURIComponent(id)}`),
        linkBtn('이미 해 봤어요 · 불러오기', `#/login?with=${encodeURIComponent(id)}`, 'btn-line'),
        h('p', { class: 'fine', text: '내 결이 있어야 관계 유형을 골라 둘의 결을 볼 수 있어요.' }));
    }
    const slot = h('div', { class: 'picker-slot' });
    const open = () => {
      trigger.hidden = true;
      put(slot, modePicker({ initial: lsGet(MODE_KEY), onGo: (mode) => { lsSet(MODE_KEY, mode); go(`/pair/${m.id}/${id}?mode=${mode}`); } }), privateNote('small'));
      requestAnimationFrame(() => slot.scrollIntoView({ behavior: reduceMotion() ? 'auto' : 'smooth', block: 'center' }));
    };
    const trigger = btn('관계 유형 분석해보기', open);
    if (ctx.query.get('pick')) setTimeout(() => { if (ctx.alive()) open(); }, 60);
    return h('div', { class: 'actions actions-other' }, trigger, slot);
  }

  const content = h('div', { class: 'report-wrap' });
  const lenses = (rep.lenses || []).filter(Boolean);
  const VIEWS = ['all', 'deep', 'lens', 'manual', 'y2027'];
  const view = VIEWS.includes(ctx.query.get('view')) && (ctx.query.get('view') !== 'deep' || mine) ? ctx.query.get('view') : 'all';
  const secs = (rep.sections || []).filter(Boolean);
  const pick = (id) => secs.find((x) => x.id === id);
  const manual = rep.manual || pick('manual');
  const detailOpts = { style: accentStyle(card) };

  const SIX = ['work', 'learn', 'people', 'mood', 'body', 'future'];
  // AI 풀이 칸: 켜져 있으면 누구 결이든, 꺼져 있으면 내 결에서만 켜는 안내를 보여 준다
  let aiBox = null;
  const aiPanel = () => {
    if (!aiBox) aiBox = AI.panel({
      title: `${josa(nim(card.nickname || prof.nickname), '의')} 점수 조합으로 더 풀어 보기`,
      intro: mine
        ? '여섯 갈래 풀이는 정해진 문장에서 골라 써요. AI 풀이를 켜면 내 점수 조합에 꼭 맞춰 강점·약점·주의할 점, 대인관계, 앞날 계획을 더 세세하게 풀어 줘요.'
        : '정해진 문장 위에, 이 사람 점수 조합에 꼭 맞춘 풀이를 Claude가 더 써 줘요.',
      sendNote: '보내는 것: 이름, 점수, 16유형 성향 코드, 사주 요약, 위 풀이의 요약. 생년월일·응답 원본은 보내지 않아요. 받은 풀이는 이 기기에만 저장돼요.',
      build: () => selfRequest(card, rep, { length: AI.get().length }),
      offHidden: !mine,
      onLeave,
    });
    return aiBox;
  };
  // 내 상황 물어보기(결 3.6): 내 결에서만. 깊은 풀이를 열어 봤으면 그 요약도 함께 보낸다
  let askBox = null;
  const askPanel = () => {
    if (!mine) return null;
    if (!askBox) askBox = AI.ask({
      title: '내 상황 물어보기',
      intro: '지금 고민을 적으면 내 결(성격·성향·사주 풀이)을 바탕으로 Claude가 답해 줘요. 받은 답은 저장하지 않아요.',
      examples: ['요즘 일이 손에 안 잡혀요. 어떻게 다시 힘을 낼까요?', '이직을 고민 중이에요. 나에게 맞는 일터는 어떤 곳일까요?', '가까운 사람과 자꾸 부딪혀요. 내가 먼저 바꿀 수 있는 건?', '새로 배우고 싶은 게 있는데, 어떻게 시작하면 오래 갈까요?'],
      sendNote: '보내는 것: 질문, 이름, 점수, 16유형 성향 코드, 사주 요약, 풀이 요약(깊은 풀이를 열었다면 그 요약 포함). 생년월일·응답 원본은 보내지 않아요.',
      build: (q) => askRequest(card, rep, deepCache && deepCache.sections ? deepCache : null, q),
      onLeave,
    });
    return askBox;
  };
  const drawAll = () => {
    const six = SIX.map(pick).filter(Boolean);
    const synth = pick('synthesis') || pick('mirrors');
    const rest = secs.filter((x) => ![...SIX, 'map', 'synthesis', 'mirrors', 'manual'].includes(x.id));
    put(content,
      six.length ? h('h2', { class: 'block-title', text: `${['', '한', '두', '세', '네', '다섯', '여섯'][six.length] || six.length} 갈래로 본 나` }) : null,
      six.length ? h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }) : null,
      six.length ? cardsOf(six, detailOpts) : null,
      synth ? renderSections([synth]) : null,
      rest.length ? cardsOf(rest, detailOpts) : null,
      aiPanel(),
      askPanel());
  };
  const drawYear = () => {
    let Y = null;
    try { Y = yearPreview(card, { year: 2027 }); } catch (e) { console.warn('2027 미리보기를 만들지 못했어요', e); }
    if (!Y || !(Y.sections || []).length) { put(content, h('p', { class: 'callout-lite', text: '2027년 미리보기를 짜지 못했어요. 잠시 뒤 다시 열어 주세요.' })); return; }
    const ys = Y.summary || {};
    put(content,
      h('div', { class: 'year-head' },
        h('h2', { class: 'block-title' }, Y.emoji ? h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: Y.emoji }) : null, h('span', { text: Y.title || '2027년 미리보기' })),
        ys.lead ? h('p', { class: 'group-lead' }, rich(ys.lead)) : null,
        (ys.points || []).length ? h('div', { class: 'card-points' }, ys.points.map((t) => h('span', { class: 'card-pt', text: t }))) : null),
      mine ? h('aside', { class: 'b-callout b-callout-fun' }, h('p', null, '달마다 흐름, 토정비결, 길게 풀어 쓴 결론까지 담은 2027년 총평은 ', h('a', { href: '#/future/y2027', text: '미래 엿보기' }), '에 있어요.')) : null,
      cardsOf(Y.sections, detailOpts));
  };
  const shareManual = () => shareLink(linkTo(`/m/${id}`), { title: `${nim(card.nickname || prof.nickname)} 사용 설명서 | 결`, text: `${nim(card.nickname || prof.nickname)} 사용 설명서예요. 이렇게 대해 주면 좋아요.` });
  const drawManual = () => {
    if (!manual) { put(content, h('p', { class: 'callout-lite', text: '사용 설명서를 짜지 못했어요.' })); return; }
    put(content,
      h('div', { class: 'manual-bar' },
        h('p', { class: 'small muted', text: '이 설명서만 따로 보낼 수 있어요. 받는 사람에게는 설명서만 보여요.' }),
        btn('설명서만 공유하기', shareManual, 'btn-sm')),
      renderSections([manual]));
  };
  const drawLens = () => {
    if (!lenses.length) { put(content, h('p', { class: 'muted', text: '렌즈별 내용이 아직 없어요.' })); return; }
    const pseudo = lenses.map((L) => ({
      id: L.id, title: L.title, emoji: L.emoji,
      summary: L.summary || autoSummary((L.sections || [])[0] || {}),
      __full: (L.sections || []).length ? L.sections : [{ id: `${L.id}-empty`, title: L.title, blocks: [{ type: 'callout', tone: 'info', text: '이 렌즈로 읽을 내용이 없어요.' }] }],
    }));
    put(content,
      h('p', { class: 'block-sub', text: '같은 사람을 네 가지 렌즈로 따로 봐요. 카드를 누르면 그 렌즈의 이야기만 모아서 열려요.' }),
      renderCards(pseudo, (x) => openDetail(x.__full, detailOpts), { moreLabel: '이 렌즈로 보기' }));
  };
  // 깊은 풀이(결 3.6): 원자료(생년월일)로 계산하므로 본인만. 남에게는 탭도 보이지 않는다.
  let deepCache = null;
  const drawDeep = async () => {
    if (!mine) { drawAll(); return; }
    if (!deepCache) {
      put(content, h('p', { class: 'muted center', text: '사주의 자리와 흐름을 읽는 중이에요…' }));
      try {
        const raw = await store.getRaw();
        let full = null;
        try { full = raw && raw.birth ? computeSaju(raw.birth) : null; } catch (e) { full = null; }
        if (!full && raw && raw.sajuFull) full = raw.sajuFull;
        const deep = full ? deepSaju(full) : null;
        deepCache = deep ? deepReport(card, deep, { name: nim(card.nickname || prof.nickname) }) : { empty: true };
      } catch (e) {
        console.warn('깊은 풀이 실패', e);
        deepCache = { error: true };
      }
      if (!ctx.alive() || cur !== 'deep') return;
    }
    if (deepCache.error) { put(content, h('p', { class: 'callout-lite', text: '깊은 풀이를 열지 못했어요. 로그인이 풀렸다면 불러오기로 다시 들어와 주세요.' })); return; }
    if (deepCache.empty || !(deepCache.sections || []).length) { put(content, h('p', { class: 'callout-lite', text: '깊은 풀이는 생년월일이 있어야 볼 수 있어요.' })); return; }
    put(content,
      h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), deepCache.intro),
      cardsOf(deepCache.sections, detailOpts),
      askPanel());
  };
  let cur = view;
  const drawView = (v) => { cur = v; return ({ all: drawAll, deep: drawDeep, y2027: drawYear, manual: drawManual, lens: drawLens }[v] || drawAll)(); };

  const who = nim(card.nickname || prof.nickname);
  page('page-profile',
    h('section', { class: 'hero', style: accentStyle(card) },
      art,
      h('div', { class: 'hero-sheet' },
        h('div', { class: 'wrap' },
          h('p', { class: 'hero-who' }, h('span', { text: `${josa(who, '의')} 결` }), card.code ? h('span', { class: 'code', text: card.code }) : null),
          h('h1', { class: 'hero-name', text: gname.full }),
          hero.tagline ? h('p', { class: 'hero-tagline' }, rich(hero.tagline)) : null,
          hero.tags && hero.tags.length ? renderBlock({ type: 'tags', items: hero.tags }) : null,
          actions))),
    h('div', { class: 'wrap body', style: accentStyle(card) },
      hero.intro ? h('p', { class: 'intro' }, rich(hero.intro)) : null,
      tabs([{ id: 'all', label: '통합 결과' }, mine ? { id: 'deep', label: '깊은 풀이' } : null, { id: 'lens', label: '렌즈별' }, { id: 'manual', label: '사용 설명서' }, { id: 'y2027', label: '2027 미리보기' }].filter(Boolean), view, (v) => {
        replaceQuery(v === 'all' ? {} : { view: v });
        drawView(v);
      }, 'tabs tabs-main tabs-scroll'),
      content,
      h('div', { class: 'after' },
        mine
          ? h('p', { class: 'fine', text: '다시 검사하면 결 무늬도 새로 짜여요. 링크와 모임은 그대로예요. 다른 기기나 카톡 안 브라우저에서는 이름·생년월일·비밀번호로 불러오면 돼요.' })
          : h('p', { class: 'fine', text: '이 화면에는 이름과 결과만 있어요. 응답과 생년월일은 본인만 볼 수 있어요.' }))));
  drawView(view);

  // 계산 방식이 바뀌었으면 저장된 응답으로 내 결을 다시 계산해 둔다 (검사를 다시 할 필요 없음)
  if (mine && needsRebuild(card)) {
    (async () => {
      try {
        const raw = await store.getRaw();
        const built = cardFromRaw(raw, card.nickname || prof.nickname, card.createdAt);
        if (!built) return;
        await store.updateProfile({ name: prof.nickname || card.nickname, card: built.card, raw: built.raw });
        store.clearCache();
        if (ctx.alive()) { toast('저장된 응답으로 결을 새로 읽었어요'); route(); }
      } catch (e) { console.warn('결 다시 계산 실패', e); }
    })();
  }
}

// ====================================================================== 관계 결과
async function viewPair(ctx, aId, bId) {
  if (aId === bId) { go(`/p/${aId}`); return; }
  loading('두 결을 엮는 중');
  const list = await store.getProfiles([aId, bId]);
  if (!ctx.alive()) return;
  const A = list.find((x) => x.id === aId), B = list.find((x) => x.id === bId);
  if (!A || !B) {
    emptyState('한 사람의 결을 찾을 수 없어요', '결과를 지웠거나 주소가 잘못됐어요.', [linkBtn('처음으로', '#/')]);
    return;
  }
  const modes = (MODES || []).filter(Boolean);
  const saved = lsGet(MODE_KEY);
  let mode = modes.some((x) => x.id === ctx.query.get('mode')) ? ctx.query.get('mode') : (modes.some((x) => x.id === saved) ? saved : 'friend');
  if (!modes.some((x) => x.id === mode)) mode = modes[0] ? modes[0].id : 'friend';
  let tab = ['all', 'personality', 'saju'].includes(ctx.query.get('tab')) ? ctx.query.get('tab') : 'all';
  const m = store.me();

  const heroText = h('div', { class: 'pair-text' });
  const content = h('div', { class: 'report-wrap' });
  const aiSlot = h('div', { class: 'ai-slot' });
  let rep = null;

  const build = () => {
    try { rep = pairReport(A.card, B.card, mode); } catch (e) { console.error(e); rep = null; }
    if (!rep) {
      put(heroText, h('h1', { class: 'hero-name', text: `${josa(nim(A.nickname), '과')} ${nim(B.nickname)}` }));
      put(content, h('p', { class: 'callout-lite', text: '관계 보고서를 짜지 못했어요. 잠시 뒤 새로고침해 주세요.' }));
      return;
    }
    document.title = `${josa(nim(A.nickname), '과')} ${nim(B.nickname)} - ${rep.comboName || '둘의 결'} | 결`;
    const modeObj = modes.find((x) => x.id === mode) || {};
    const repNow = rep;
    put(aiSlot, AI.panel({
      title: `${modeObj.label || '이 관계'} 사이로 더 풀어 보기`,
      intro: `두 사람 점수 조합과 고른 관계(${modeObj.label || ''})에 꼭 맞춰, 잘 맞물리는 순간과 어긋나기 쉬운 지점을 Claude가 더 세세하게 풀어 줘요.`,
      sendNote: '보내는 것: 두 사람의 이름·점수·16유형 성향 코드·사주 요약과 위 풀이의 요약. 생년월일·응답 원본은 보내지 않아요. 받은 풀이는 이 기기에만 저장돼요.',
      build: () => pairRequest(A.card, B.card, repNow, modeObj, { length: AI.get().length }),
      offHidden: !m,
      onLeave,
    }));
    put(heroText, 
      h('h1', { class: 'hero-name', text: rep.comboName || '둘의 결' }),
      rep.chem ? h('p', { class: 'chem' },
        rep.chem.emoji ? h('span', { class: 'chem-emoji', 'aria-hidden': 'true', text: rep.chem.emoji }) : null,
        h('strong', { text: rep.chem.name || '' })) : null,
      rep.tagline ? h('p', { class: 'hero-tagline' }, rich(rep.tagline)) : null,
      rep.tags && rep.tags.length ? renderBlock({ type: 'tags', items: rep.tags }) : null);
    drawTab();
  };
  const isMap = (x) => x && (x.blocks || []).some((b) => b.type === 'meter') && !(x.blocks || []).some((b) => b.type === 'list' || b.type === 'scene');
  const drawTab = () => {
    if (!rep) return;
    const opts = { names: [nim(A.nickname), nim(B.nickname)], style: accentStyle(A.card) };
    const lay = (list) => {
      const secs = (list || []).filter(Boolean);
      const map = secs.find(isMap);
      const rest = secs.filter((x) => x !== map);
      return [map ? mapPanel(map, opts) : null, rest.length ? cardsOf(rest, opts) : null];
    };
    if (tab === 'all') {
      put(content, h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }), lay(rep.sections));
      return;
    }
    const L = (rep.lenses || []).find((l) => l && l.id === tab);
    if (!L || !(L.sections || []).length) {
      put(content, h('p', { class: 'callout-lite', text: tab === 'saju' ? '두 사람 모두 생년월일을 넣어야 사주 궁합을 볼 수 있어요.' : '이 렌즈로 읽을 내용이 없어요.' }));
      return;
    }
    put(content, lay(L.sections));
  };

  const chips = tabs(modes.map((x) => ({ id: x.id, label: x.label, emoji: x.emoji })), mode, (x) => {
    mode = x;
    lsSet(MODE_KEY, x);
    replaceQuery({ mode: x, tab: tab === 'all' ? '' : tab });
    build();
  }, 'chips mode-chips');
  chips.setAttribute('aria-label', '관계 유형');

  const art = h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: drawPair(A.card, B.card, { width: 900, height: 640, dark: isDark(), animate: !reduceMotion(), elementA: nameOf(A.card).element || undefined, elementB: nameOf(B.card).element || undefined }) });
  const meIsA = m && m.id === aId;
  const pairUrl = () => linkTo(`/pair/${aId}/${bId}?mode=${mode}`);
  const goodLines = () => {
    const sec = (rep && rep.sections || []).find((x) => x && (x.id === 'pair-good' || /잘 맞는/.test(x.title || '')));
    const list = sec && (sec.blocks || []).find((b) => b.type === 'list');
    return list ? list.items.map((it) => (typeof it === 'string' ? it : [it.title, it.text].filter(Boolean).join(': ')).replace(/\*\*/g, '')).slice(0, 2) : [];
  };
  const openShare = () => {
    const modeObj = modes.find((x) => x.id === mode) || {};
    openSheet('공유하기',
      h('p', { class: 'muted small', text: '공유는 원할 때만 해요. 링크를 받은 사람도 이 관계 결과를 그대로 볼 수 있어요.' }),
      h('div', { class: 'btn-col' },
        btn('링크 공유', () => shareLink(pairUrl(), { title: `${josa(nim(A.nickname), '과')} ${nim(B.nickname)}의 결 | 결`, text: rep && rep.comboName ? `우리는 ${rep.comboName}래요` : '' })),
        btn('이미지로 저장', async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try {
            const how = await savePairImage(A.card, B.card, {
              names: [nim(A.nickname), nim(B.nickname)], comboName: rep && rep.comboName, chem: rep && rep.chem, mode: modeObj, good: goodLines(),
              elementA: nameOf(A.card).element, elementB: nameOf(B.card).element, siteUrl: siteBase(),
            });
            if (how === 'download') toast('이미지를 저장했어요');
          } catch (er) { console.error(er); toast('이미지를 만들지 못했어요'); }
          b.disabled = false;
        }, 'btn-line')));
  };

  page('page-pair',
    h('div', { class: 'wrap' }, privateNote('top')),
    h('section', { class: 'hero hero-pair', style: accentStyle(A.card) },
      art,
      h('div', { class: 'hero-sheet' },
        h('div', { class: 'wrap' },
          h('div', { class: 'pair-people' },
            personChip(A, aId), h('span', { class: 'pair-knot', 'aria-hidden': 'true' }), personChip(B, bId)),
          heroText,
          h('div', { class: 'actions actions-pair' }, btn('공유하기', openShare))))),
    h('div', { class: 'wrap body', style: accentStyle(A.card) },
      h('div', { class: 'mode-wrap' }, h('p', { class: 'label', text: '둘은 어떤 사이예요?' }), chips),
      tabs([{ id: 'all', label: '통합' }, { id: 'personality', label: '성격 궁합' }, { id: 'saju', label: '사주 궁합' }], tab, (x) => {
        tab = x;
        replaceQuery({ mode, tab: x === 'all' ? '' : x });
        drawTab();
      }, 'tabs tabs-main'),
      content,
      aiSlot,
      h('div', { class: 'actions after' },
        btn('공유하기', openShare, 'btn-line'),
        linkBtn(`${josa(nim(B.nickname), '의')} 결 보기`, `#/p/${bId}`, 'btn-line'),
        meIsA ? null : linkBtn(`${josa(nim(A.nickname), '의')} 결 보기`, `#/p/${aId}`, 'btn-line')),
      h('p', { class: 'fine', text: '관계 유형 분석은 누가 낫고 못하다를 가리는 게 아니라, 두 결이 만나는 모양을 읽는 거예요.' })));
  build();
}

function personChip(P, id) {
  return h('a', { class: 'pchip', href: `#/p/${id}`, style: accentStyle(P.card) },
    h('span', { class: 'pchip-art', 'aria-hidden': 'true', svg: thumbFor(P.card) }),
    h('span', { class: 'pchip-text' }, h('strong', { text: nim(P.nickname) }), h('span', { text: nameOf(P.card).full })));
}

// ====================================================================== 내 원자료
const BIG5_LABEL = { E: '외향성', A: '친화성', C: '성실성', N: '정서 반응성', O: '개방성' };
const AXIS_LABEL = {
  EI: { label: '에너지 방향', left: '내향 I', right: '외향 E' },
  SN: { label: '정보를 받아들이는 방식', left: '감각 S', right: '직관 N' },
  TF: { label: '결정할 때 기준', left: '사고 T', right: '감정 F' },
  JP: { label: '생활 리듬', left: '계획 J', right: '유연 P' },
};

async function viewRaw(ctx) {
  document.title = '내 원자료 | 결';
  const m = store.me();
  if (!m) {
    emptyState('이 기기에는 내 결이 없어요', '다른 기기에서 검사했다면 이름·생년월일·비밀번호로 불러와 주세요.', [linkBtn('불러오기', '#/login'), linkBtn('내 결 알아보기', '#/start', 'btn-line')]);
    return;
  }
  loading('내 원자료를 여는 중');
  let raw = null, prof = null;
  try { [raw, prof] = await Promise.all([store.getRaw(), store.getProfile(m.id)]); } catch (e) { if (!ctx.alive()) return; throw e; }
  if (!ctx.alive()) return;
  if (!raw) {
    emptyState('원자료를 열지 못했어요', '로그인이 풀렸거나 원자료가 지워졌어요. 다시 불러온 뒤 열어 보세요.', [linkBtn('불러오기', '#/login')]);
    return;
  }
  const sections = [];
  const b = raw.birth;
  const region = b ? (REGIONS.find((r) => r.id === b.region) || {}).label : '';
  sections.push({
    id: 'birth', title: '출생 정보', emoji: '🗓️',
    blocks: b ? [{ type: 'kv', items: [
      { k: '달력', v: b.calendar === 'lunar' ? `음력${b.leap ? ' (윤달)' : ''}` : '양력' },
      { k: '날짜', v: `${b.year}년 ${b.month}월 ${b.day}일` },
      { k: '시각', v: b.timeUnknown ? '모름' : `${b.hour}시 ${b.minute}분` },
      { k: '태어난 지역', v: region || '서울·경기·인천' },
      { k: '성별', v: b.gender === 'M' ? '남' : b.gender === 'F' ? '여' : '선택 안 함' },
    ] }] : [{ type: 'p', text: '저장된 출생 정보가 없어요. 다시 검사하면서 넣을 수 있어요.' }],
  });
  if (raw.sajuFull) {
    const blocks = [];
    try { blocks.push(sajuPillarsBlock(raw.sajuFull)); } catch (e) { console.warn(e); }
    const f = raw.sajuFull;
    if (f.pillars) {
      const nm = ['year', 'month', 'day', 'time'].map((k) => f.pillars[k] ? `${f.pillars[k].ganKo}${f.pillars[k].zhiKo}${{ year: '년', month: '월', day: '일', time: '시' }[k]}` : null).filter(Boolean).join(' ');
      blocks.push({ type: 'p', text: `네 기둥: ${nm}` });
    }
    try { for (const t of edgeNotes(f)) blocks.push({ type: 'callout', tone: 'info', text: t }); } catch (e) { /* 예전 원자료 */ }
    if (f.corrected && f.corrected.text) blocks.push({ type: 'p', text: f.corrected.text });
    if (Array.isArray(f.daewoonList) && f.daewoonList.length) {
      blocks.push({ type: 'kv', items: f.daewoonList.slice(0, 10).map((d) => ({ k: `${d.from}~${d.to}`, v: `${d.ko || ''}${d.god ? ` (${d.god})` : ''}` })) });
    }
    if (Array.isArray(f.note) && f.note.length) blocks.push({ type: 'list', style: 'plain', items: f.note.map((t) => ({ text: t })) });
    sections.push({ id: 'pillars', title: '사주 원국', emoji: '🀄', subtitle: '네 기둥 전체는 나만 봐요. 남들에게는 일간과 오행 비율 같은 요약만 보여요.', blocks });
  }
  const sc = raw.scores || {};
  const scoreBlocks = [];
  if (sc.big5) scoreBlocks.push({ type: 'bars', items: Object.keys(BIG5_LABEL).filter((k) => sc.big5[k] != null).map((k) => ({ label: BIG5_LABEL[k], value: Math.round(sc.big5[k]) })) });
  if (sc.axes) scoreBlocks.push({ type: 'meter', items: Object.keys(AXIS_LABEL).filter((k) => sc.axes[k] != null).map((k) => ({ ...AXIS_LABEL[k], value: Math.round(sc.axes[k]), note: sc.clarity && sc.clarity[k] != null ? `선호가 뚜렷한 정도 ${Math.round(sc.clarity[k])}` : undefined })) });
  if (sc.attach) scoreBlocks.push({ type: 'bars', items: [{ label: '관계 불안', value: Math.round(sc.attach.ANX) }, { label: '관계 회피', value: Math.round(sc.attach.AVO) }] });
  if (sc.meta) scoreBlocks.push({ type: 'p', text: `${ITEMS.length}문항 중 ${sc.meta.answered ?? answeredCount({ answers: raw.answers })}문항에 답했어요.` });
  sections.push({ id: 'scores', title: '채점 세부', emoji: '🧮', blocks: scoreBlocks });

  const answers = raw.answers || {};
  const answerList = h('ol', { class: 'answers' }, ITEMS.map((it) => {
    const v = answers[it.id];
    const s = SCALE.find((x, i) => scaleValue(x, i) === v);
    return h('li', null, h('span', { class: 'ans-q', text: it.text }), h('span', { class: `ans-v${v ? '' : ' none'}`, text: v ? scaleLabel(s) : '응답 없음' }));
  }));

  page('page-raw wrap',
    h('h1', { class: 'page-title', text: '내 원자료' }),
    h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), `${prof ? josa(nim(prof.nickname), '의') + ' ' : ''}원자료예요. 이 내용은 나만 볼 수 있어요.`),
    renderSections(sections),
    h('details', { class: 'answers-box' },
      h('summary', { text: `문항별 응답 ${Object.keys(answers).length}개 펼쳐 보기` }),
      answerList),
    h('div', { class: 'btn-col after' }, linkBtn('내 결로 돌아가기', `#/p/${m.id}`, 'btn-line'), linkBtn('내 정보', '#/me', 'btn-text')));
}

// ====================================================================== 불러오기
function birthPicker(prefix, b = {}) {
  const nowY = new Date().getFullYear();
  const opt = (v, label, sel) => h('option', { value: String(v), selected: sel ? true : null, text: label });
  const ySel = h('select', { class: 'field', id: `${prefix}-year`, 'aria-label': '태어난 해' }, opt('', '년도', !b.year),
    Array.from({ length: nowY - 1930 + 1 }, (_, i) => nowY - i).map((y) => opt(y, `${y}년`, b.year === y)));
  const mSel = h('select', { class: 'field', id: `${prefix}-month`, 'aria-label': '태어난 달' }, opt('', '월', !b.month),
    Array.from({ length: 12 }, (_, i) => i + 1).map((mm) => opt(mm, `${mm}월`, b.month === mm)));
  const dSel = h('select', { class: 'field', id: `${prefix}-day`, 'aria-label': '태어난 날' }, opt('', '일', !b.day),
    Array.from({ length: 31 }, (_, i) => i + 1).map((dd) => opt(dd, `${dd}일`, b.day === dd)));
  return { el: h('div', { class: 'row3' }, ySel, mSel, dSel), value: () => ({ year: +ySel.value, month: +mSel.value, day: +dSel.value }) };
}

async function viewLogin(ctx) {
  document.title = '불러오기 | 결';
  const room = ctx.query.get('room'), withId = ctx.query.get('with'), resume = ctx.query.get('resume');
  const pre = ssGet(PREFILL_KEY) || {};
  const nameIn = h('input', { class: 'field field-big', id: 'login-name', maxlength: '12', value: pre.name || '', placeholder: '검사할 때 적은 이름', autocomplete: 'name' });
  const bp = birthPicker('l', pre.birth || {});
  const pwIn = h('input', { class: 'field', id: 'login-pw', type: 'password', maxlength: '40', placeholder: '비밀번호', autocomplete: 'current-password' });
  const err = h('p', { class: 'err', role: 'alert' });
  const goBtn = btn('불러오기', async () => {
    err.textContent = '';
    const name = nameIn.value.trim();
    const b = bp.value();
    if (!name) { err.textContent = '이름을 적어 주세요.'; nameIn.focus(); return; }
    if (!b.year || !b.month || !b.day) { err.textContent = '생년월일을 모두 골라 주세요.'; return; }
    if (!pwIn.value) { err.textContent = '비밀번호를 적어 주세요.'; pwIn.focus(); return; }
    goBtn.disabled = true;
    try {
      const res = await store.login({ name, birthKey: birthKeyOf(b), password: pwIn.value });
      if (!ctx.alive()) return;
      try { sessionStorage.removeItem(PREFILL_KEY); } catch { /* 무시 */ }
      toast(`${josa(nim(res.name || name), '의')} 결을 불러왔어요`);
      if (resume) { go('/start'); return; }
      if (room) {
        try { await store.joinRoom(room); toast('모임에 내 결을 올렸어요'); } catch { toast('모임 참여는 다시 눌러 주세요'); }
        if (withId && withId !== res.id) { go(`/p/${withId}?pick=1`); return; }
        go(`/r/${room}`); return;
      }
      if (withId && withId !== res.id) { go(`/p/${withId}?pick=1`); return; }
      go(`/p/${res.id}`);
    } catch (e) {
      err.textContent = (e && e.message) || '불러오지 못했어요. 잠시 뒤 다시 해 주세요.';
      goBtn.disabled = false;
    }
  });
  pwIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') goBtn.click(); });
  const startQ = new URLSearchParams();
  if (room) startQ.set('room', room);
  if (withId) startQ.set('with', withId);
  page('page-login login-split wrap',
    sideArt(),
    legacyBanner(),
    h('h1', { class: 'page-title', text: '내 결 불러오기' }),
    h('p', { class: 'muted', text: room ? '혼자 해 둔 결을 불러와서 이 모임에 바로 올려요. 다시 검사하지 않아도 돼요.' : '다른 기기나 카톡 안 브라우저에서 해 둔 결을 불러와요.' }),
    h('div', { class: 'form' },
      h('label', { class: 'label', for: 'login-name', text: '이름' }), nameIn,
      h('span', { class: 'label', text: '생년월일 (검사할 때 고른 그대로)' }), bp.el,
      h('label', { class: 'label', for: 'login-pw', text: '비밀번호' }), pwIn,
      err,
      h('div', { class: 'btn-col' }, goBtn)),
    h('div', { class: 'or-line', text: '처음이라면' }),
    linkBtn(room ? '검사하고 참여하기' : '내 결 알아보기', `#/start${startQ.toString() ? `?${startQ}` : ''}`, 'btn-line'),
    h('p', { class: 'fine', text: '비밀번호를 잊었다면 다시 검사해서 새로 만들 수 있어요. 같은 이름과 생년월일은 한 번만 쓸 수 있으니, 그때는 이름을 조금 다르게 적어 주세요.' }));
  (pre.name ? pwIn : nameIn).focus();
}

// ====================================================================== 내 정보
async function viewMe(ctx) {
  document.title = '내 정보 | 결';
  const m = store.me();
  const accounts = (store.knownAccounts ? store.knownAccounts() : []).filter((a) => !m || a.id !== m.id);
  const switchBox = accounts.length ? h('section', { class: 'key-switch' },
    h('h2', { class: 'mini-title', text: '이 기기의 다른 결' }),
    h('p', { class: 'muted small', text: '한 기기로 여러 사람이 검사했다면 여기서 바꿔요.' }),
    h('ul', { class: 'switch-list' }, accounts.map((a) => h('li', null,
      h('span', { text: nim(a.name || '이름 없음') }),
      h('button', { type: 'button', class: 'btn btn-line btn-sm', text: '이 사람으로 바꾸기', onclick: () => { try { store.switchTo(a.id); toast(`${josa(nim(a.name || '그 사람'), '으로')} 바꿨어요`); go(`/p/${a.id}`); } catch (e) { toast(e.message || '바꾸지 못했어요'); } } }))))) : null;

  if (!m) {
    page('page-key wrap',
      h('h1', { class: 'page-title', text: '내 정보' }),
      h('p', { class: 'muted', text: '이 기기에는 지금 들고 있는 결이 없어요.' }),
      h('div', { class: 'btn-col' }, linkBtn('이미 해 봤어요 · 불러오기', '#/login'), linkBtn('내 결 알아보기', '#/start', 'btn-line')),
      switchBox,
      AI.statusBox());
    return;
  }

  const pw1 = h('input', { class: 'field', type: 'password', id: 'new-pw', maxlength: '40', placeholder: '새 비밀번호 (4자 이상)', autocomplete: 'new-password' });
  const pwErr = h('p', { class: 'err', role: 'alert' });
  const pwBtn = btn('비밀번호 바꾸기', async () => {
    pwErr.textContent = '';
    if ([...pw1.value].length < 4) { pwErr.textContent = '4자 이상으로 정해 주세요.'; return; }
    pwBtn.disabled = true;
    try { await store.changePassword(pw1.value); pw1.value = ''; toast('비밀번호를 바꿨어요'); }
    catch (e) { pwErr.textContent = (e && e.message) || '바꾸지 못했어요. 다시 불러온 뒤 해 주세요.'; }
    pwBtn.disabled = false;
  }, 'btn-line');

  const confirmBox = h('div', { class: 'danger-confirm', hidden: true },
    h('p', null, h('strong', { text: '정말 지울까요?' }), ' 결과 카드, 응답, 생년월일이 모두 지워지고 들어가 있던 모임에서도 빠져요. 되돌릴 수 없어요.'),
    h('div', { class: 'btn-row' },
      btn('네, 지울게요', async (e) => {
        e.currentTarget.disabled = true;
        try {
          const ok = await store.deleteMe();
          if (!ok) throw new Error('지우지 못했어요. 다시 불러온 뒤 해 주세요.');
          lsDel(PROG_KEY);
          toast('내 결을 지웠어요');
          go('/');
        } catch (er) { toast(er.message || '지우지 못했어요'); e.currentTarget.disabled = false; }
      }, 'btn-danger'),
      btn('그만두기', () => { confirmBox.hidden = true; delBtn.hidden = false; }, 'btn-line')));
  const delBtn = btn('내 결 삭제하기', () => { confirmBox.hidden = false; delBtn.hidden = true; }, 'btn-line btn-danger-line');

  // 내 결 + 내가 참여한 모임 (모임마다 바로 들어가 볼 수 있게)
  const meBox = h('section', { class: 'me-mine' },
    h('div', { class: 'me-mine-head' }, h('span', { class: 'pchip-art', 'aria-hidden': 'true' }), h('div', null, h('p', { class: 'me-mine-name', text: nim(m.name || '') }), h('p', { class: 'muted small me-mine-gname', text: '결을 펼치는 중' }))),
    h('div', { class: 'btn-row me-mine-btns' },
      linkBtn('내 결 보기', `#/p/${m.id}`, 'btn-sm'),
      linkBtn('사용 설명서', `#/p/${m.id}?view=manual`, 'btn-line btn-sm'),
      linkBtn('내 원자료', '#/me/raw', 'btn-line btn-sm')));
  const roomsList = h('ul', { class: 'me-rooms-list' });
  const roomsNote = h('p', { class: 'muted small', text: '모임을 불러오는 중이에요.' });
  const roomsBox = h('section', { class: 'me-rooms' },
    h('div', { class: 'me-rooms-title' }, h('h2', { class: 'mini-title', text: '내가 참여한 모임' }), linkBtn('새 모임 만들기', '#/new-room', 'btn-line btn-sm')),
    roomsNote, roomsList);

  const roomItem = (r, joined) => {
    const meta = h('span', { class: 'me-room-meta', text: joined ? '' : '아직 내 결을 올리지 않았어요' });
    const line = h('p', { class: 'me-room-line' });
    const faces = h('span', { class: 'me-room-faces', 'aria-hidden': 'true' });
    const li = h('li', null, h('a', { class: 'me-room', href: `#/r/${r.id}` },
      h('span', { class: 'me-room-top' }, h('strong', { class: 'me-room-name', text: r.name || '이름 없는 모임' }), faces),
      meta, line,
      h('span', { class: 'me-room-go', text: joined ? '모임 결 보기 ›' : '들어가서 내 결 올리기 ›' })));
    return { li, fill: (room) => {
      if (!room) { meta.textContent = '지워졌거나 열 수 없는 모임이에요'; li.classList.add('is-gone'); return; }
      const mem = room.members || [];
      meta.textContent = joined ? `${mem.length}명 · 나도 있어요` : (mem.length ? `${mem.length}명 · 아직 내 결을 올리지 않았어요` : '아직 아무도 결을 올리지 않았어요');
      put(faces, mem.slice(0, 5).map((x) => h('span', { class: 'pchip-art', style: accentStyle(x.card), svg: thumbFor(x.card) })), mem.length > 5 ? h('span', { class: 'me-room-more', text: `+${mem.length - 5}` }) : null);
      if (mem.length >= 2) {
        try { const G = groupReport(mem.map((x) => ({ id: x.id, nickname: x.nickname, card: x.card }))); if (G && G.headline) line.textContent = G.headline; } catch { /* 무시 */ }
      } else line.textContent = mem.length ? '아직 혼자예요. 링크를 보내 사람들을 모아 보세요.' : '링크를 보내 사람들을 모아 보세요.';
    } };
  };

  (async () => {
    try {
      const mine = await store.getProfile(m.id);
      if (!ctx.alive()) return;
      if (mine && mine.card) {
        const art = meBox.querySelector('.pchip-art');
        Object.assign(art.style, accentStyle(mine.card));
        art.innerHTML = thumbFor(mine.card);
        meBox.querySelector('.me-mine-gname').textContent = nameOf(mine.card).full;
      }
    } catch { /* 무시 */ }
    let rooms = [];
    try { rooms = await store.myRooms(); } catch { rooms = []; }
    if (!ctx.alive()) return;
    const madeAll = Array.isArray(lsGet(MADE_KEY)) ? lsGet(MADE_KEY) : [];
    const made = madeAll.filter((r) => r && r.id && !rooms.some((x) => x.id === r.id));
    if (!rooms.length && !made.length) {
      roomsNote.textContent = '아직 참여한 모임이 없어요. 모임을 만들거나 받은 모임 링크로 들어가 보세요.';
      return;
    }
    roomsNote.textContent = rooms.length > 1 ? `${rooms.length}곳에 참여하고 있어요. 모임을 누르면 그 모임의 결 지도와 총평이 열려요.` : '모임을 누르면 그 모임의 결 지도와 총평이 열려요.';
    const items = [...rooms.map((r) => ({ r, joined: true })), ...made.map((r) => ({ r, joined: false }))].map(({ r, joined }) => ({ r, ...roomItem(r, joined) }));
    put(roomsList, items.map((x) => x.li));
    // 모임마다 사람 수·얼굴·한 줄 총평 채우기 (한 번에 네 곳씩)
    for (let i = 0; i < items.length; i += 4) {
      await Promise.all(items.slice(i, i + 4).map(async (x) => {
        let room = null;
        try { room = await store.getRoom(x.r.id); } catch { room = null; }
        if (ctx.alive()) x.fill(room);
      }));
      if (!ctx.alive()) return;
    }
  })();

  page('page-key wrap',
    h('h1', { class: 'page-title', text: '내 정보' }),
    h('p', { class: 'muted', text: `지금 이 기기는 ${josa(nim(m.name || ''), '의')} 결을 들고 있어요.` }),
    meBox,
    roomsBox,
    AI.statusBox(),
    h('section', { class: 'key-card' },
      h('h2', { class: 'mini-title', text: '다른 기기에서 불러오기' }),
      h('p', { class: 'small', text: '다른 기기나 카톡 안 브라우저에서 이름·생년월일·비밀번호를 넣으면 내 결이 그대로 열려요. 복잡한 링크를 챙길 필요가 없어요.' })),
    h('section', { class: 'key-card' },
      h('h2', { class: 'mini-title', text: '비밀번호 바꾸기' }),
      pw1, pwErr, pwBtn),
    switchBox,
    h('section', { class: 'key-actions' },
      h('h2', { class: 'mini-title', text: '같은 기기로 다른 사람이 검사하기' }),
      h('p', { class: 'muted small', text: '지금 결은 이 기기 목록에 남겨 두고, 새 사람으로 처음부터 검사해요.' }),
      btn('다른 사람으로 검사하기', () => { store.signOut(); lsDel(PROG_KEY); go('/start'); }, 'btn-line'),
      btn('이 기기에서 내려놓기', () => { store.signOut(); toast('이 기기에서 내려놓았어요. 불러오기로 다시 열 수 있어요.'); go('/'); }, 'btn-text')),
    h('section', { class: 'danger' },
      h('h2', { class: 'mini-title', text: '결과 삭제' }),
      delBtn, confirmBox));
}

// ====================================================================== 예전 결 옮기기
/** 이 기기에 예전(열쇠 방식) 검사가 남아 있으면 옮기기 안내 */
function legacyBanner() {
  let keys = [];
  try { keys = store.legacyKeys ? store.legacyKeys() : []; } catch { keys = []; }
  if (!keys.length) return null;
  const k = keys[0];
  const who = k.nickname ? nim(k.nickname) : '';
  return h('div', { class: 'legacy-box' },
    h('p', { class: 'legacy-title', text: '예전에 한 검사가 이 기기에 남아 있어요' }),
    h('p', { class: 'small', text: `${who ? `${josa(who, '의')} ` : ''}응답을 그대로 옮기면 다시 검사하지 않아도 돼요. 이름·생년월일은 예전 그대로 쓰고, 비밀번호만 새로 정하면 돼요.` }),
    linkBtn(keys.length > 1 ? '예전 결 고르고 옮기기' : '다시 검사 없이 옮기기', keys.length > 1 ? '#/move' : `#/move/${k.id}`));
}

/** 예전 복구 링크(#/restore/아이디.열쇠) → 열쇠를 적어 두고 옮기기 화면으로 */
function viewRestore(token) {
  const [id, secret] = String(token || '').split('.');
  if (!id || !secret || !store.addLegacyKey({ id, secret })) {
    emptyState('복구 링크가 잘렸어요', '링크 끝까지 복사됐는지 확인해 주세요. 이제는 이름·생년월일·비밀번호로 불러와요.', [linkBtn('불러오기', '#/login'), linkBtn('처음으로', '#/', 'btn-line')]);
    return;
  }
  // 열쇠가 든 주소는 방문 기록에서 바로 지운다
  location.replace(`#/move/${id}`);
}

async function viewMove(ctx, id) {
  document.title = '예전 결 옮기기 | 결';
  const keys = store.legacyKeys();
  if (!keys.length) {
    emptyState('옮길 예전 결이 없어요', '이 기기에는 예전 방식으로 저장된 검사가 없어요. 예전에 검사한 휴대폰이나 브라우저에서 이 사이트를 열어 주세요.', [linkBtn('불러오기', '#/login'), linkBtn('처음으로', '#/', 'btn-line')]);
    return;
  }
  const key = id ? keys.find((k) => k.id === id) : (keys.length === 1 ? keys[0] : null);
  if (!key) {
    page('page-move wrap',
      h('h1', { class: 'page-title', text: '어떤 결을 옮길까요?' }),
      h('p', { class: 'muted', text: '이 기기에 예전 방식으로 저장된 결이 여러 개 있어요.' }),
      h('div', { class: 'btn-col' }, keys.map((k) => linkBtn(k.nickname ? nim(k.nickname) : `결 ${k.id.slice(0, 4)}…`, `#/move/${k.id}`, 'btn-line'))));
    return;
  }
  loading('예전 결을 찾는 중');
  let peek;
  try { peek = await store.legacyPeek(key); } catch (e) {
    if (!ctx.alive()) return;
    emptyState('예전 결을 열지 못했어요', e.message || '잠시 뒤 다시 해 주세요.', [
      btn('이 기기에서 예전 기록 지우기', () => { store.forgetLegacyKey(key.id); toast('예전 기록을 지웠어요'); go('/'); }, 'btn-line'),
      linkBtn('처음으로', '#/')]);
    return;
  }
  if (!ctx.alive()) return;
  if (!peek.ready) {
    emptyState('옮길 응답이 없어요', '예전 결에 응답이나 생년월일이 남아 있지 않아요. 새로 검사해 주세요.', [linkBtn('검사하기', '#/start')]);
    return;
  }
  const b = peek.birth || {};
  const pw1 = h('input', { class: 'field', id: 'move-pw', type: 'password', minlength: '4', maxlength: '40', placeholder: '4자 이상', autocomplete: 'new-password' });
  const pw2 = h('input', { class: 'field', id: 'move-pw2', type: 'password', maxlength: '40', placeholder: '한 번 더', autocomplete: 'new-password' });
  const err = h('p', { class: 'err', role: 'alert' });
  const goBtn = btn('옮기기', async () => {
    err.textContent = '';
    if ([...pw1.value].length < 4) { err.textContent = '비밀번호는 4자 이상으로 정해 주세요.'; pw1.focus(); return; }
    if (pw1.value !== pw2.value) { err.textContent = '두 비밀번호가 달라요.'; pw2.focus(); return; }
    goBtn.disabled = true;
    goBtn.textContent = '옮기는 중';
    try {
      const r = await store.moveLegacy({ key, password: pw1.value, rebuild: cardFromRaw });
      store.clearCache();
      toast('예전 응답 그대로 옮겼어요');
      location.replace(`#/p/${r.id}`);
    } catch (e) {
      err.textContent = e.message || '옮기지 못했어요. 잠시 뒤 다시 해 주세요.';
      goBtn.disabled = false;
      goBtn.textContent = '옮기기';
      if (e.code === 'exists') put(err, e.message, ' ', h('a', { href: '#/login', text: '불러오기' }));
    }
  });
  pw2.addEventListener('keydown', (e) => { if (e.key === 'Enter') goBtn.click(); });
  page('page-move wrap',
    h('div', { class: 'step' },
      h('h1', { class: 'page-title', text: '예전 결 옮기기' }),
      h('p', { class: 'muted', text: '예전에 한 검사 응답을 그대로 가져와서 지금 방식으로 다시 풀어 드려요. 검사를 다시 할 필요가 없어요.' }),
      renderBlock({ type: 'kv', items: [
        { k: '이름', v: peek.nickname || '-' },
        { k: '생년월일', v: b.year ? `${b.year}년 ${b.month}월 ${b.day}일${b.calendar === 'lunar' ? ' (음력)' : ''}` : '-' },
        { k: '모임', v: peek.rooms ? `${peek.rooms}곳에 다시 들어가요` : '들어가 있던 모임 없음' },
      ] }),
      h('div', { class: 'form' },
        h('label', { class: 'label', for: 'move-pw', text: '새 비밀번호' }), pw1,
        h('label', { class: 'label', for: 'move-pw2', text: '새 비밀번호 확인' }), pw2,
        h('p', { class: 'hint', text: '앞으로는 어느 기기에서든 이름·생년월일·이 비밀번호로 내 결을 불러와요.' }),
        err,
        h('div', { class: 'btn-col' }, goBtn)),
      h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), '생년월일과 응답은 지금처럼 나만 봐요.')));
  pw1.focus();
}

// ====================================================================== 사용 설명서만
async function viewManualOnly(ctx, id) {
  loading('사용 설명서를 펼치는 중');
  const prof = await store.getProfile(id);
  if (!ctx.alive()) return;
  if (!prof || !prof.card) {
    emptyState('사용 설명서를 찾을 수 없어요', '지워졌거나 주소가 잘못됐어요.', [linkBtn('처음으로', '#/')]);
    return;
  }
  const card = prof.card;
  let rep;
  try { rep = selfReport(card); } catch (e) { console.error(e); }
  const manual = rep && (rep.sections || []).find((x) => x.id === 'manual');
  if (!manual) { emptyState('사용 설명서를 짜지 못했어요', '잠시 뒤 새로고침해 주세요.', [btn('새로고침', () => location.reload())]); return; }
  const who = nim(card.nickname || prof.nickname);
  const gname = (rep.hero && rep.hero.name && rep.hero.name.full) ? rep.hero.name : nameOf(card);
  const m = store.me();
  document.title = `${who} 사용 설명서 | 결`;
  page('page-manual-only',
    h('div', { class: 'wrap body', style: accentStyle(card) },
      h('div', { class: 'manual-head' },
        h('span', { class: 'pchip-art', 'aria-hidden': 'true', svg: thumbFor(card) }),
        h('div', null,
          h('p', { class: 'hero-who', text: `${josa(who, '의')} 결` }),
          h('p', { class: 'manual-gname', text: gname.full }))),
      renderSections([manual]),
      h('div', { class: 'btn-col after' },
        btn('이 설명서 공유하기', () => shareLink(linkTo(`/m/${id}`), { title: `${who} 사용 설명서 | 결`, text: `${who} 사용 설명서예요. 이렇게 대해 주면 좋아요.` })),
        linkBtn(`${josa(who, '의')} 결 전체 보기`, `#/p/${id}`, 'btn-line'),
        m ? null : linkBtn('나도 내 사용 설명서 만들기', `#/start?with=${encodeURIComponent(id)}`, 'btn-line')),
      h('p', { class: 'fine', text: '결은 재미로 읽는 자기 이해 놀이예요. 이 화면에는 이름과 결과만 있어요.' })));
}

// ====================================================================== 시작
function boot() {
  if (store.mode === 'local') {
    const badge = document.getElementById('mode-badge');
    if (badge) {
      badge.hidden = false;
      badge.title = '파이어베이스가 연결되지 않아 이 기기 안에만 저장돼요. README의 1단계를 따라 config.js를 채우면 사라져요.';
    }
  }
  const boot = document.getElementById('boot');
  if (boot) boot.remove();
  window.__gyeolReady = true;
  window.addEventListener('hashchange', () => { if (!freshen()) route(); });
  route();
  watchVersion();
}

// 새 판이 올라왔는데 기기에 남은 예전 화면을 보고 있으면, 첫 화면이나 결 점으로 옮겨 갈 때 새 판으로 바꿔 연다
let newVersion = '';
async function watchVersion() {
  const mine = (document.querySelector('.site-foot') || {}).dataset?.version;
  let touched = false;
  window.addEventListener('pointerdown', () => { touched = true; }, { once: true, capture: true });
  const look = async () => {
    try {
      const r = await fetch(`index.html?t=${Date.now()}`, { cache: 'no-store' });
      const v = r.ok ? (/data-version="([\d.]+)"/.exec(await r.text()) || [])[1] : '';
      newVersion = v && mine && v !== mine ? v : '';
    } catch { /* 인터넷이 끊겼으면 지금 화면 그대로 */ }
  };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  await look();
  if (!touched) freshen();
}
function freshen() {
  if (!newVersion || !['/', '/jeom'].includes(parseHash().path)) return false;
  try {
    if (sessionStorage.getItem('gyeol-fresh') === newVersion) return false; // 한 번 바꿔 열었는데도 예전 판이면 되풀이하지 않는다
    sessionStorage.setItem('gyeol-fresh', newVersion);
  } catch { return false; }
  location.replace(`${location.pathname}?v=${newVersion}${location.hash}`);
  return true;
}

boot();
