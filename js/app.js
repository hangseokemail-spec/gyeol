// 결 — 라우터와 화면
// 해시 라우팅(#/...)이라 깃허브 페이지의 하위 경로(/저장소이름/)에서도 그대로 동작한다.
import * as store from './store.js';
import { SCALE, ITEMS, INTERLUDES } from './questions.js';
import * as Q from './questions.js';
import { scoreAnswers } from './scoring.js';
import { REGIONS, computeSaju, toPublicSaju, sajuPillarsBlock } from './saju.js';
import { buildCard, DIMS } from './integrate.js';
import { gyeolName, selfReport } from './reportSelf.js';
import { MODES, pairSummary, pairReport } from './reportPair.js';
import { h, rich, renderSections, renderBlock } from './render.js';
import { drawGyeol, drawThumb, drawPair, paletteOf, mix } from './pattern.js';
import { saveCardImage, savePairImage } from './shareImage.js';
import { josa } from './util/text.js';

const $app = document.getElementById('app');
const $nav = document.getElementById('topnav');
const PROG_KEY = 'gyeol.progress';
const MODE_KEY = 'gyeol.pairMode';
const PRIVATE_NOTE = '나만 보는 결과예요. 내 화면에서 바로 계산하고 어디에도 저장하지 않아요. 상대에게 알림도 가지 않아요.';

// ====================================================================== 공용 도구
/** 자식 갈아 끼우기 (null·false는 건너뜀, 배열은 펼침) */
function put(node, ...kids) {
  node.replaceChildren();
  for (const k of kids.flat(Infinity)) if (k != null && k !== false) node.append(k);
  return node;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const isDark = () => !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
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
  if (!n || !n.full) n = { adj: '', noun: '', full: `${(card && card.nickname) || ''}의 결`, element: null, emoji: '' };
  nameCache.set(key, n);
  return n;
}

/** 사람의 포인트 색을 화면 변수로 */
function accentStyle(card) {
  const dark = isDark();
  const pal = paletteOf(card, { element: nameOf(card).element || undefined, dark });
  return { '--el': pal.base, '--el-deep': pal.deep, '--el-light': pal.light, '--el-soft': mix(dark ? '#1B1916' : '#F2ECDF', pal.base, dark ? 0.34 : 0.22) };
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
    toast('링크를 복사했어요. 단톡방에 붙여 넣어 보세요.');
    return 'copied';
  }
  showManualCopy(url);
  return 'manual';
}

// ---------- 화면 틀 ----------
function setNav() {
  const m = store.me();
  put($nav, 
    m ? h('a', { href: `#/p/${m.id}`, class: 'nav-link', text: '내 결' }) : h('a', { href: '#/start', class: 'nav-link', text: '검사하기' }),
    h('a', { href: '#/key', class: 'nav-link', text: '내 열쇠' }));
}

function page(cls, ...kids) {
  const el = h('div', { class: `page ${cls || ''}` }, ...kids);
  put($app, el);
  return el;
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
    else if (a === 'me' && b === 'raw') await viewRaw(ctx);
    else if (a === 'key') await viewKey(ctx);
    else if (a === 'restore' && b) await viewRestore(ctx, b);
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
  const actions = mine
    ? [linkBtn('내 결 보기', `#/p/${m.id}`), linkBtn('우리 모임 만들기', '#/new-room', 'btn-line')]
    : [linkBtn('내 결 알아보기', '#/start'), linkBtn('우리 모임 만들기', '#/new-room', 'btn-line')];

  page('page-home',
    h('section', { class: 'home-hero' },
      heroArt,
      h('div', { class: 'home-hero-text wrap' },
        h('h1', { class: 'home-title' }, h('span', { class: 'home-mark', text: '결' })),
        h('p', { class: 'home-lead', text: '나무에도 물에도 결이 있듯, 사람에게도 저마다의 결이 있어요.' }),
        mine ? h('p', { class: 'home-hello' }, `${josa(mine.nickname, '은')} `, h('strong', { text: nameOf(mine.card).full }), `${josa(nameOf(mine.card).full, '이에요').slice(nameOf(mine.card).full.length)}.`) : null)),
    h('div', { class: 'wrap home-body' },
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
        h('li', null, h('strong', { text: '세 개의 거울' }), h('span', { text: '성격 5요인, 16유형 성향, 사주가 같은 곳을 가리키는지 비교해 드려요.' })),
        h('li', null, h('strong', { text: '관계 유형 분석' }), h('span', { text: '연인, 가족, 친구, 직장 동료, 선후배마다 부딪히는 장면이 달라요.' })),
        h('li', null, h('strong', { text: '원자료는 나만' }), h('span', { text: '응답과 생년월일은 열쇠를 가진 나만 봐요. 남들에게는 결과 카드만 보여요.' }))),
      h('p', { class: 'fine', text: '결은 재미로 읽는 자기 이해 놀이예요. 진단이나 상담을 대신하지 않아요.' })));

  if (m) {
    store.myRooms().then((rooms) => {
      if (!ctx.alive() || !rooms.length) return;
      put(roomsBox, 
        h('h2', { class: 'mini-title', text: '내 모임' }),
        h('ul', { class: 'room-list' }, rooms.map((r) => h('li', null, h('a', { href: `#/r/${r.id}`, text: r.name })))));
    }).catch(() => {});
  }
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
      const url = linkTo(`/r/${room.id}`);
      form.hidden = true;
      put(out, 
        h('h2', { class: 'big-serif', text: room.name }),
        h('p', { text: '모임이 생겼어요. 아래 링크를 단톡방에 보내면 사람들이 검사하고 바로 모여요.' }),
        h('div', { class: 'link-box' }, h('span', { class: 'link-text', text: url })),
        h('div', { class: 'btn-col' },
          btn('링크 복사해서 단톡방에 보내기', () => shareLink(url, { title: `${room.name} | 결`, text: `${room.name} 사람들의 결을 모아 봐요` })),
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
    h('p', { class: 'muted', text: '단톡방 이름처럼 편하게 지어 주세요. 모임에 들어온 사람들끼리 서로의 결을 보고, 궁금한 사람과는 관계 유형을 분석해 볼 수 있어요.' }),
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
      h('p', { class: 'fine', text: '참여하면 이 모임 사람들에게 내 결과 카드가 보여요. 생년월일과 응답은 나만 봐요.' }));
  } else if (!meIn) {
    const joinBtn = btn('내 결 올리기', async () => {
      joinBtn.disabled = true;
      try {
        const ok = await store.joinRoom(room.id);
        if (!ok) throw new Error('참여하지 못했어요. 내 열쇠를 확인해 주세요.');
        toast('모임에 내 결을 올렸어요');
        route();
      } catch (e) { toast(e.message || '참여하지 못했어요'); joinBtn.disabled = false; }
    });
    joinBox = h('div', { class: 'join' }, joinBtn,
      h('p', { class: 'fine', text: '이 모임 사람들에게 내 결과 카드가 보여요. 생년월일과 응답은 나만 봐요. 누가 봐도 알림은 가지 않아요.' }));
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
        h('strong', { class: 'sheet-name', text: `${josa(x.nick, '과')} ${y.nick}` })),
      modePicker({ initial: lsGet(MODE_KEY), onGo: (mode) => { lsSet(MODE_KEY, mode); go(`/pair/${x.id}/${y.id}?mode=${mode}`); } }),
      privateNote('small'));
  };
  const openMember = (c) => {
    if (m && c.id === m.id) { go(`/p/${c.id}`); return; }
    openSheet(`${josa(c.nick, '의')} 결`,
      h('div', { class: 'sheet-head', style: accentStyle(c.card) },
        h('span', { class: 'pchip-art', 'aria-hidden': 'true', svg: thumbFor(c.card) }),
        h('span', { class: 'sheet-who' }, h('strong', { class: 'sheet-name', text: nameOf(c.card).full }), h('span', { class: 'muted small', text: c.nick }))),
      m
        ? modePicker({ initial: lsGet(MODE_KEY), goLabel: '관계 결과 보기', onGo: (mode) => { lsSet(MODE_KEY, mode); go(`/pair/${m.id}/${c.id}?mode=${mode}`); } })
        : h('div', { class: 'btn-col' },
            linkBtn('나도 검사하고 관계 유형 분석해보기', `#/start?with=${encodeURIComponent(c.id)}`),
            h('p', { class: 'fine', text: '검사가 끝나면 관계 유형을 골라 둘의 결을 바로 볼 수 있어요.' })),
      m ? privateNote('small') : null,
      h('a', { class: 'btn btn-line sheet-more', href: `#/p/${c.id}`, text: `${josa(c.nick, '의')} 결 전체 보기` }));
  };
  const hlCard = (kind, p, names) => p && h('button', { type: 'button', class: 'hl', onclick: () => openPairSheet(p.a, p.b, kind) },
    h('div', { class: 'hl-art', 'aria-hidden': 'true', svg: drawPair(p.a.card, p.b.card, { width: 360, height: 260, detail: 0.45, strokeScale: 1.8, dark: isDark(), elementA: nameOf(p.a.card).element || undefined, elementB: nameOf(p.b.card).element || undefined }) }),
    h('div', { class: 'hl-body' },
      h('span', { class: 'hl-kind', text: kind }),
      h('strong', { class: 'hl-names', text: names || `${josa(p.a.nick, '과')} ${p.b.nick}` }),
      p.s.chem ? h('span', { class: 'hl-chem', text: [p.s.chem.emoji, p.s.chem.name].filter(Boolean).join(' ') }) : null,
      p.s.chem && p.s.chem.short ? h('p', { class: 'hl-note', text: p.s.chem.short }) : null));

  let mapBox = null;
  if (pairs.length >= 1) {
    const used = new Set();
    const hls = [];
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
        hls.push(hlCard('나와 가장 잘 통하는 사람', { a: meCard, b: other, s: best.s, k: best.k }, other.nick));
      }
    }
    if (pairs.length >= 2) {
      const sim = bestBy(pairs, 'similarity', used); if (sim) { used.add(sim.k); hls.push(hlCard('닮은꼴 콤비', sim)); }
      const comp = bestBy(pairs, 'complement', used); if (comp) { used.add(comp.k); hls.push(hlCard('환상의 보완 콤비', comp)); }
      const spark = bestBy(pairs, 'spark', used); if (spark) { used.add(spark.k); hls.push(hlCard('불꽃 콤비', spark)); }
    } else if (!hls.length) {
      hls.push(hlCard('우리 둘의 결', pairs[0]));
    }
    mapBox = h('section', { class: 'room-map' },
      h('h2', { class: 'sec-title', text: '우리 모임 결 지도' }),
      h('div', { class: 'hl-grid' }, hls.filter(Boolean)));
  }

  // 모임 안 분포
  let spread = null;
  if (cards.length >= 2) {
    spread = h('section', { class: 'room-spread' },
      h('h2', { class: 'sec-title', text: '모임 안에서 우리는 어디쯤' }),
      h('p', { class: 'muted small', text: '동그라미 하나가 한 사람이에요. 가운데 선이 한가운데예요.' }),
      DIMS.map((d) => h('div', { class: 'spread' },
        h('div', { class: 'meter-label', text: d.label }),
        h('div', { class: 'spread-track', role: 'img', 'aria-label': `${d.label}: ${cards.map((c) => `${c.nick} ${c.card.dims ? c.card.dims[d.id] : ''}`).join(', ')}` },
          h('span', { class: 'meter-mid', 'aria-hidden': 'true' }),
          cards.map((c, i) => h('span', {
            class: `spread-dot${m && c.id === m.id ? ' is-me' : ''}`,
            style: { left: `${Math.max(0, Math.min(100, Number(c.card.dims && c.card.dims[d.id]) || 50))}%`, top: `${[50, 18, 82][i % 3]}%`, ...accentStyle(c.card) },
            title: c.nick, text: [...String(c.nick)][0] || '?',
          }))),
        h('div', { class: 'meter-ends' }, h('span', { text: d.left }), h('span', { text: d.right })))));
  }

  // 참여자 카드
  const grid = h('ul', { class: 'mgrid' }, cards.map((c) => {
    const isMe = m && c.id === m.id;
    return h('li', null, h('button', { type: 'button', class: 'mcard', onclick: () => openMember(c), style: accentStyle(c.card), 'aria-label': `${c.nick}, ${nameOf(c.card).full}` },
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
      cards.length === 1 ? h('p', { class: 'callout-lite', text: '아직 한 명뿐이에요. 단톡방에 링크를 보내면 결 지도가 그려져요.' }) : null,
      mapBox,
      cards.length ? h('section', { class: 'room-members' }, h('h2', { class: 'sec-title', text: '모인 결' }), grid) : null,
      spread,
      h('div', { class: 'room-foot' },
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
  const fresh = () => ({ v: 1, step: 'name', nickname: '', birth: null, skipSaju: false, answers: {}, idx: 0, room: null, with: null, startedAt: new Date().toISOString() });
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
        h('p', { text: `${p.nickname ? josa(p.nickname, '의') + ' ' : ''}결을 ${ITEMS.length}올 중 ${answeredCount(p)}올까지 짜 두었어요.` }),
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
  const stage = h('div', { class: 'stage' });
  page('page-start', stage);
  const steps = { name: stepName, birth: stepBirth, q: stepQuestions };
  const next = (step) => {
    p.step = step;
    saveProg(p);
    window.scrollTo(0, 0);
    (steps[step] || stepName)();
  };

  function stepName() {
    const input = h('input', { class: 'field field-big', id: 'nick', maxlength: '12', value: p.nickname || '', placeholder: '예: 지혜, 민준, 서연', autocomplete: 'off', enterkeyhint: 'next' });
    const err = h('p', { class: 'err', role: 'alert' });
    const go2 = btn('다음', () => {
      const v = input.value.trim();
      if (!v) { err.textContent = '한 글자 이상 적어 주세요.'; input.focus(); return; }
      if ([...v].length > 12) { err.textContent = '12자까지만 돼요.'; return; }
      p.nickname = v;
      next('birth');
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go2.click(); });
    put(stage, h('div', { class: 'wrap step' },
      h('p', { class: 'step-count', text: '1 / 3' }),
      h('h1', { class: 'page-title', text: '뭐라고 불러 드릴까요?' }),
      h('p', { class: 'muted', text: '모임 사람들에게 보이는 이름이에요. 단톡방에서 부르는 이름이면 제일 좋아요.' }),
      h('label', { class: 'sr-only', for: 'nick', text: '닉네임' }),
      input, err,
      myNick ? h('p', { class: 'callout-lite small' }, `이 기기에는 이미 ${josa(myNick, '의')} 결이 있어요. 다시 검사하면 새 결과로 바뀌고 링크와 모임은 그대로예요. 다른 사람이라면 `, h('a', { href: '#/key', text: '내 열쇠' }), '에서 사람을 바꿔 주세요.') : null,
      h('div', { class: 'btn-col' }, go2)));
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
      const max = cal === 'lunar' ? 30 : new Date(y, mm, 0).getDate();
      const cur = +dSel.value || b.day || 0;
      put(dSel, opt('', '일', !cur), ...Array.from({ length: max }, (_, i) => i + 1).map((dd) => opt(dd, `${dd}일`, cur === dd)));
      if (cur > max) dSel.value = '';
    };
    ySel.addEventListener('change', fillDays);
    mSel.addEventListener('change', fillDays);
    const leapBox = h('input', { type: 'checkbox', id: 'b-leap', checked: b.leap ? true : null });
    const leapRow = h('label', { class: 'check', for: 'b-leap' }, leapBox, h('span', { text: '윤달이에요' }));
    const hSel = h('select', { class: 'field', id: 'b-hour', 'aria-label': '태어난 시' }, opt('', '시', b.hour == null),
      Array.from({ length: 24 }, (_, i) => i).map((hh) => opt(hh, `${hh}시`, b.hour === hh && !b.timeUnknown)));
    const miSel = h('select', { class: 'field', id: 'b-min', 'aria-label': '태어난 분' }, opt('', '분', b.minute == null),
      Array.from({ length: 60 }, (_, i) => i).map((mi) => opt(mi, `${mi}분`, b.minute === mi && !b.timeUnknown)));
    const unk = h('input', { type: 'checkbox', id: 'b-unknown', checked: b.timeUnknown ? true : null });
    const syncTime = () => { hSel.disabled = unk.checked; miSel.disabled = unk.checked; };
    unk.addEventListener('change', syncTime);
    const rSel = h('select', { class: 'field', id: 'b-region', 'aria-label': '태어난 지역' },
      REGIONS.map((r) => opt(r.id, r.label, (b.region || 'seoul') === r.id)));

    const seg = (name, items, cur, onPick) => {
      const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name });
      const draw = (v) => put(box, ...items.map(([val, label]) => h('button', {
        type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(val === v), text: label,
        onclick: () => { draw(val); onPick(val); },
      })));
      draw(cur);
      return box;
    };
    const calSeg = seg('양력 또는 음력', [['solar', '양력'], ['lunar', '음력']], cal, (v) => { cal = v; leapRow.hidden = v !== 'lunar'; fillDays(); });
    leapRow.hidden = cal !== 'lunar';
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
      p.skipSaju = false;
      next('q');
    });
    const skip = h('button', { type: 'button', class: 'btn btn-text', text: '사주 없이 진행하기', onclick: () => { p.birth = null; p.skipSaju = true; next('q'); } });

    put(stage, h('div', { class: 'wrap step' },
      h('p', { class: 'step-count', text: '2 / 3' }),
      h('h1', { class: 'page-title', text: '언제 태어났어요?' }),
      h('p', { class: 'muted', text: '사주로 읽는 결에 써요. 몰라도 괜찮아요, 건너뛰어도 성격 결과는 그대로 나와요.' }),
      h('div', { class: 'form' },
        h('div', { class: 'row-between' }, calSeg, leapRow),
        h('div', { class: 'row3' }, ySel, mSel, dSel),
        h('fieldset', { class: 'fs' },
          h('legend', { class: 'label', text: '태어난 시각' }),
          h('div', { class: 'row2' }, hSel, miSel),
          h('label', { class: 'check', for: 'b-unknown' }, unk, h('span', { text: '시간 몰라요' }))),
        h('label', { class: 'label', for: 'b-region', text: '태어난 지역' }),
        rSel,
        h('p', { class: 'hint', text: '지역에 따라 태양 시각이 조금씩 달라서 시각을 보정해요.' }),
        h('div', { class: 'fs' },
          h('span', { class: 'label', text: '성별' }),
          genSeg,
          h('p', { class: 'hint', text: '대운(10년 단위 흐름)의 방향을 셀 때만 써요.' })),
        h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), '생년월일은 나만 볼 수 있어요. 남들에게는 결과만 보여요.'),
        err,
        h('div', { class: 'btn-col' }, submit, skip),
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

  async function finish() {
    p.step = 'q';
    saveProg(p);
    let card, raw;
    try {
      const scores = scoreAnswers(p.answers);
      let sajuFull = null, sajuPublic = null;
      if (p.birth && !p.skipSaju) {
        try {
          sajuFull = computeSaju(p.birth);
          sajuPublic = sajuFull ? toPublicSaju(sajuFull) : null;
        } catch (e) { console.warn('사주 계산 실패', e); toast('사주를 계산하지 못해 성격 결과만 담았어요'); }
      }
      card = buildCard({ nickname: p.nickname, scores, sajuPublic });
      raw = { answers: { ...p.answers }, birth: p.birth || null, sajuFull: sajuFull ? JSON.parse(JSON.stringify(sajuFull)) : null, scores, savedAt: new Date().toISOString() };
    } catch (e) {
      console.error(e);
      put(stage, h('div', { class: 'wrap step' },
        h('h1', { class: 'page-title', text: '결을 읽다가 실이 엉켰어요' }),
        h('p', { class: 'muted', text: '응답은 그대로 남아 있어요. 새로고침한 뒤 이어서 하기를 눌러 주세요.' }),
        btn('새로고침', () => location.reload())));
      return;
    }

    const lines = ['응답을 한 올씩 고르는 중', p.birth ? '타고난 오행을 펼쳐 보는 중' : '성향의 방향을 맞춰 보는 중', '세 거울을 마주 세우는 중', '결 무늬를 짜는 중'];
    const msg = h('p', { class: 'reading-text', role: 'status', text: lines[0] });
    put(stage, h('div', { class: 'reading', style: accentStyle(card) },
      h('div', { class: 'reading-art', 'aria-hidden': 'true', svg: drawGyeol(card, { width: 800, height: 800, dark: isDark(), animate: !reduceMotion(), element: nameOf(card).element || undefined }) }),
      h('div', { class: 'reading-box' }, h('h1', { class: 'reading-title', text: '결을 읽는 중' }), msg)));
    let li = 0;
    const ticker = setInterval(() => { li = Math.min(lines.length - 1, li + 1); msg.textContent = lines[li]; }, 750);
    onLeave(() => clearInterval(ticker));
    const t0 = Date.now();

    let ok = false, err = null;
    try {
      const m = store.me();
      if (m) ok = await store.updateProfile({ nickname: p.nickname, card, raw });
      if (!ok) { await store.createProfile({ nickname: p.nickname, card, raw }); ok = true; }
    } catch (e) { err = e; }
    await sleep(Math.max(0, (reduceMotion() ? 600 : 2800) - (Date.now() - t0)));
    clearInterval(ticker);
    if (!ctx.alive()) return;
    if (!ok) {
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
  document.title = `${josa(card.nickname || prof.nickname, '의')} 결 - ${gname.full} | 결`;

  const art = h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: artFor(card, 900, 640, { animate: !reduceMotion() }) });
  const actions = mine
    ? h('div', { class: 'actions' },
        btn('링크 복사', () => shareLink(linkTo(`/p/${id}`), { title: `${josa(card.nickname, '의')} 결 | 결`, text: `나는 ${gname.full}래요. 너는 무슨 결이야?` })),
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
        h('p', { class: 'fine', text: '내 결을 먼저 알아보면 관계 유형을 골라 둘의 결을 볼 수 있어요.' }));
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
  const lensBox = h('div', { class: 'lens-box' });
  const lenses = (rep.lenses || []).filter(Boolean);
  const view = ctx.query.get('view') === 'lens' ? 'lens' : 'all';
  const lensId = lenses.some((l) => l.id === ctx.query.get('lens')) ? ctx.query.get('lens') : (lenses[0] && lenses[0].id);

  const drawLens = (lid) => {
    const L = lenses.find((l) => l.id === lid) || lenses[0];
    if (!L) { put(lensBox, h('p', { class: 'muted', text: '렌즈별 내용이 아직 없어요.' })); return; }
    const secs = (L.sections || []).length ? renderSections(L.sections) : h('p', { class: 'callout-lite', text: '이 렌즈로 읽을 내용이 없어요.' });
    put(lensBox, secs);
  };
  const drawView = (v, lid) => {
    if (v === 'lens') {
      const sub = tabs(lenses.map((l) => ({ id: l.id, label: l.title, emoji: l.emoji })), lid, (x) => { replaceQuery({ view: 'lens', lens: x }); drawLens(x); }, 'chips');
      put(content, sub, lensBox);
      drawLens(lid);
    } else {
      put(content, renderSections(rep.sections || []));
    }
  };

  page('page-profile',
    h('section', { class: 'hero', style: accentStyle(card) },
      art,
      h('div', { class: 'hero-sheet' },
        h('div', { class: 'wrap' },
          h('p', { class: 'hero-who' }, h('span', { text: `${josa(card.nickname || prof.nickname, '의')} 결` }), card.code ? h('span', { class: 'code', text: card.code }) : null),
          h('h1', { class: 'hero-name', text: gname.full }),
          hero.tagline ? h('p', { class: 'hero-tagline' }, rich(hero.tagline)) : null,
          hero.tags && hero.tags.length ? renderBlock({ type: 'tags', items: hero.tags }) : null,
          actions))),
    h('div', { class: 'wrap body', style: accentStyle(card) },
      hero.intro ? h('p', { class: 'intro' }, rich(hero.intro)) : null,
      tabs([{ id: 'all', label: '통합 결과' }, { id: 'lens', label: '렌즈별로 보기' }], view, (v) => {
        replaceQuery(v === 'lens' ? { view: 'lens', lens: lensId } : {});
        drawView(v, lensId);
      }, 'tabs tabs-main'),
      content,
      h('div', { class: 'after' },
        mine
          ? h('p', { class: 'fine' }, '다시 검사하면 결 무늬도 새로 짜여요. 링크는 그대로예요. 내 결을 다른 기기에서 열려면 ', h('a', { href: '#/key', text: '내 열쇠' }), '를 챙겨 두세요.')
          : h('p', { class: 'fine', text: '이 화면에는 결과만 있어요. 응답과 생년월일은 본인만 볼 수 있어요.' }))));
  drawView(view, lensId);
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
  let rep = null;

  const build = () => {
    try { rep = pairReport(A.card, B.card, mode); } catch (e) { console.error(e); rep = null; }
    if (!rep) {
      put(heroText, h('h1', { class: 'hero-name', text: `${josa(A.nickname, '과')} ${B.nickname}` }));
      put(content, h('p', { class: 'callout-lite', text: '관계 보고서를 짜지 못했어요. 잠시 뒤 새로고침해 주세요.' }));
      return;
    }
    document.title = `${josa(A.nickname, '과')} ${B.nickname} - ${rep.comboName || '둘의 결'} | 결`;
    put(heroText, 
      h('h1', { class: 'hero-name', text: rep.comboName || '둘의 결' }),
      rep.chem ? h('p', { class: 'chem' },
        rep.chem.emoji ? h('span', { class: 'chem-emoji', 'aria-hidden': 'true', text: rep.chem.emoji }) : null,
        h('strong', { text: rep.chem.name || '' })) : null,
      rep.tagline ? h('p', { class: 'hero-tagline' }, rich(rep.tagline)) : null,
      rep.tags && rep.tags.length ? renderBlock({ type: 'tags', items: rep.tags }) : null);
    drawTab();
  };
  const drawTab = () => {
    if (!rep) return;
    const opts = { names: [A.nickname, B.nickname] };
    if (tab === 'all') { put(content, renderSections(rep.sections || [], opts)); return; }
    const L = (rep.lenses || []).find((l) => l && l.id === tab);
    if (!L || !(L.sections || []).length) {
      put(content, h('p', { class: 'callout-lite', text: tab === 'saju' ? '두 사람 모두 생년월일을 넣어야 사주 궁합을 볼 수 있어요.' : '이 렌즈로 읽을 내용이 없어요.' }));
      return;
    }
    put(content, renderSections(L.sections, opts));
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
        btn('링크 공유', () => shareLink(pairUrl(), { title: `${josa(A.nickname, '과')} ${B.nickname}의 결 | 결`, text: rep && rep.comboName ? `우리는 ${rep.comboName}래요` : '' })),
        btn('이미지로 저장', async (e) => {
          const b = e.currentTarget; b.disabled = true;
          try {
            const how = await savePairImage(A.card, B.card, {
              names: [A.nickname, B.nickname], comboName: rep && rep.comboName, chem: rep && rep.chem, mode: modeObj, good: goodLines(),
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
      h('div', { class: 'actions after' },
        btn('공유하기', openShare, 'btn-line'),
        linkBtn(`${josa(B.nickname, '의')} 결 보기`, `#/p/${bId}`, 'btn-line'),
        meIsA ? null : linkBtn(`${josa(A.nickname, '의')} 결 보기`, `#/p/${aId}`, 'btn-line')),
      h('p', { class: 'fine', text: '관계 유형 분석은 누가 낫고 못하다를 가리는 게 아니라, 두 결이 만나는 모양을 읽는 거예요.' })));
  build();
}

function personChip(P, id) {
  return h('a', { class: 'pchip', href: `#/p/${id}`, style: accentStyle(P.card) },
    h('span', { class: 'pchip-art', 'aria-hidden': 'true', svg: thumbFor(P.card) }),
    h('span', { class: 'pchip-text' }, h('strong', { text: P.nickname }), h('span', { text: nameOf(P.card).full })));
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
    emptyState('이 기기에는 내 결이 없어요', '다른 기기에서 검사했다면 그 기기의 \'내 열쇠\' 화면에서 복구 링크를 복사해 여기서 열어 주세요.', [linkBtn('내 결 알아보기', '#/start'), linkBtn('내 열쇠', '#/key', 'btn-line')]);
    return;
  }
  loading('열쇠로 여는 중');
  let raw = null, prof = null;
  try { [raw, prof] = await Promise.all([store.getRaw(), store.getProfile(m.id)]); } catch (e) { if (!ctx.alive()) return; throw e; }
  if (!ctx.alive()) return;
  if (!raw) {
    emptyState('원자료를 열지 못했어요', '열쇠가 맞지 않거나 원자료가 지워졌어요. 복구 링크로 다시 열어 보세요.', [linkBtn('내 열쇠', '#/key')]);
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
      { k: '태어난 지역', v: region || '서울' },
      { k: '성별', v: b.gender === 'M' ? '남' : b.gender === 'F' ? '여' : '선택 안 함' },
    ] }] : [{ type: 'p', text: '사주 없이 진행해서 출생 정보가 없어요. 다시 검사하면서 넣을 수 있어요.' }],
  });
  if (raw.sajuFull) {
    const blocks = [];
    try { blocks.push(sajuPillarsBlock(raw.sajuFull)); } catch (e) { console.warn(e); }
    const f = raw.sajuFull;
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
    h('p', { class: 'privacy' }, h('span', { class: 'lock', 'aria-hidden': 'true' }), `${prof ? josa(prof.nickname, '의') + ' ' : ''}열쇠로 연 화면이에요. 이 내용은 나만 볼 수 있어요.`),
    renderSections(sections),
    h('details', { class: 'answers-box' },
      h('summary', { text: `문항별 응답 ${Object.keys(answers).length}개 펼쳐 보기` }),
      answerList),
    h('div', { class: 'btn-col after' }, linkBtn('내 결로 돌아가기', `#/p/${m.id}`, 'btn-line'), linkBtn('내 열쇠', '#/key', 'btn-text')));
}

// ====================================================================== 내 열쇠
async function viewKey(ctx) {
  document.title = '내 열쇠 | 결';
  const m = store.me();
  const keys = store.knownKeys();
  let prof = null;
  if (m) { try { prof = await store.getProfile(m.id); } catch { prof = null; } }
  if (!ctx.alive()) return;

  const restoreInput = h('input', { class: 'field', placeholder: '복구 링크를 붙여 넣어 주세요', 'aria-label': '복구 링크', autocomplete: 'off' });
  const restoreErr = h('p', { class: 'err', role: 'alert' });
  const restoreBox = h('div', { class: 'form key-restore' },
    h('h2', { class: 'mini-title', text: '다른 기기의 결 불러오기' }),
    h('p', { class: 'muted small', text: '다른 기기에서 복사해 둔 복구 링크를 붙여 넣으면 그 결이 이 기기의 내 결이 돼요.' }),
    restoreInput, restoreErr,
    btn('불러오기', () => {
      const v = restoreInput.value.trim();
      const mt = v.match(/restore\/([A-Za-z0-9]+\.[A-Za-z0-9]+)/) || v.match(/^([A-Za-z0-9]{6,20}\.[A-Za-z0-9]{10,64})$/);
      if (!mt) { restoreErr.textContent = '복구 링크 모양이 아니에요. 링크 전체를 붙여 넣어 주세요.'; return; }
      go(`/restore/${mt[1]}`);
    }, 'btn-line'));

  const others = keys.filter((k) => !m || k.id !== m.id);
  const switchBox = others.length ? h('div', { class: 'key-switch' },
    h('h2', { class: 'mini-title', text: '이 기기의 다른 결' }),
    h('p', { class: 'muted small', text: '한 기기로 여러 사람이 검사했다면 여기서 사람을 바꿔요.' }),
    h('ul', { class: 'switch-list' }, others.map((k) => h('li', null,
      h('span', { text: k.nickname || k.id }),
      h('button', { type: 'button', class: 'btn btn-line btn-sm', text: '이 사람으로 바꾸기', onclick: () => { store.setMe(k); toast(`${josa(k.nickname || '그 사람', '으로')} 바꿨어요`); go(`/p/${k.id}`); } }))))) : null;

  if (!m) {
    page('page-key wrap',
      h('h1', { class: 'page-title', text: '내 열쇠' }),
      h('p', { class: 'muted', text: '이 기기에는 지금 들고 있는 결이 없어요. 검사를 하면 열쇠가 자동으로 만들어져요.' }),
      h('div', { class: 'btn-col' }, linkBtn('내 결 알아보기', '#/start')),
      switchBox, restoreBox);
    return;
  }

  const restoreUrl = linkTo(`/restore/${m.id}.${m.secret}`);
  const confirmBox = h('div', { class: 'danger-confirm', hidden: true },
    h('p', null, h('strong', { text: '정말 지울까요?' }), ' 결과 카드, 응답, 생년월일이 모두 지워지고 들어가 있던 모임에서도 빠져요. 되돌릴 수 없어요.'),
    h('div', { class: 'btn-row' },
      btn('네, 지울게요', async (e) => {
        e.currentTarget.disabled = true;
        try {
          const ok = await store.deleteMe();
          if (!ok) throw new Error('열쇠가 맞지 않아 지우지 못했어요.');
          lsDel(PROG_KEY);
          toast('내 결을 지웠어요');
          go('/');
        } catch (er) { toast(er.message || '지우지 못했어요'); e.currentTarget.disabled = false; }
      }, 'btn-danger'),
      btn('그만두기', () => { confirmBox.hidden = true; delBtn.hidden = false; }, 'btn-line')));
  const delBtn = btn('내 결 삭제하기', () => { confirmBox.hidden = false; delBtn.hidden = true; }, 'btn-line btn-danger-line');

  page('page-key wrap',
    h('h1', { class: 'page-title', text: '내 열쇠' }),
    h('p', { class: 'muted' }, prof ? `지금 이 기기는 ${josa(prof.nickname, '의')} 결을 들고 있어요.` : '지금 이 기기가 들고 있는 결이에요.'),
    h('section', { class: 'key-card' },
      h('h2', { class: 'mini-title', text: '복구 링크' }),
      h('p', { class: 'small', text: '이 링크가 내 열쇠예요. 휴대폰을 바꾸거나 다른 기기에서 열면 내 결과 원자료가 그대로 돌아와요. 메모장이나 나에게 보내는 카톡에 보관해 두세요.' }),
      h('div', { class: 'link-box' }, h('span', { class: 'link-text', text: restoreUrl })),
      h('div', { class: 'btn-col' }, btn('복구 링크 복사', async () => { if (await copyText(restoreUrl)) toast('복구 링크를 복사했어요. 단톡방에는 올리지 마세요'); else showManualCopy(restoreUrl); })),
      h('p', { class: 'warn-line', text: '단톡방에는 올리지 마세요. 이 링크를 가진 사람은 내 원자료를 보고 결을 지울 수 있어요.' })),
    switchBox,
    h('section', { class: 'key-actions' },
      h('h2', { class: 'mini-title', text: '같은 기기로 다른 사람이 검사하기' }),
      h('p', { class: 'muted small', text: '지금 결은 이 기기 목록에 남겨 두고, 새 사람으로 처음부터 검사해요.' }),
      btn('다른 사람으로 검사하기', () => { store.clearMe(); lsDel(PROG_KEY); go('/start'); }, 'btn-line')),
    restoreBox,
    h('section', { class: 'danger' },
      h('h2', { class: 'mini-title', text: '결과 삭제' }),
      delBtn, confirmBox));
}

// ====================================================================== 복구
async function viewRestore(ctx, token) {
  const [id, secret] = String(token).split('.');
  if (!id || !secret) { emptyState('복구 링크가 잘렸어요', '링크 끝까지 복사됐는지 확인해 주세요.', [linkBtn('내 열쇠', '#/key')]); return; }
  loading('열쇠를 맞춰 보는 중');
  let ok = false;
  try { ok = await store.verifyKey({ id, secret }); } catch (e) { if (!ctx.alive()) return; throw e; }
  if (!ctx.alive()) return;
  if (!ok) {
    emptyState('열쇠가 맞지 않아요', '링크가 잘렸거나 이미 지운 결이에요.', [linkBtn('처음으로', '#/')]);
    return;
  }
  let nick = '';
  try { const p = await store.getProfile(id); nick = p ? p.nickname : ''; } catch { /* 무시 */ }
  store.setMe({ id, secret, nickname: nick });
  toast(nick ? `${josa(nick, '의')} 결을 불러왔어요` : '내 결을 불러왔어요');
  // 열쇠가 든 주소는 방문 기록에서 바로 지운다
  location.replace(`#/p/${id}`);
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
  window.addEventListener('hashchange', route);
  route();
}

boot();
