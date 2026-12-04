// 모둠결 2.0 — 화면과 길 찾기
// 선생님: 로그인 → 모임 만들기(링크) → 학생 명부(한 번 검사한 학생은 계속 남음) → 모임마다 조를 여러 번 → 정하기 → 공개
// 학생: 링크 → 처음이에요/결이 있어요 → (처음이면) 7분 검사 → 내 결 → 공개된 조·친구 관계
import './school/adapt.js';            // 학교판 문구를 가장 먼저 씌운다(보고서 모듈보다 앞)
import * as store from './mstore.js?v=2.0';
import { CONFIG } from './config.js';
import { SCALE, INTERLUDES } from './questions.js';
import * as Q from './questions.js';
import { scoreAnswers } from './scoring.js';
import { computeSaju, toPublicSaju } from './saju.js';
import { buildCard } from './integrate.js';
import { needsRebuild, cardFromRaw } from './rebuild.js';
import { gyeolName, selfReport } from './reportSelf.js';
import { pairReport } from './reportPair.js';
import { groupReport } from './reportGroup.js';
import { h, rich, renderSections, renderBlock, renderCards, compactSection, autoSummary } from './render.js';
import { drawGyeol, drawThumb, drawPair, paletteOf, mix } from './pattern.js';
import { josa } from './util/text.js';
import { groupSizes, sizeOptions, sizesLabel, sizesWords, checkSizes, sum } from './groupSizes.js';
import { makePlans, placeInto, evaluate, describePlan, ACTIVITY } from './grouping.js?v=2.0';
import { TEST_ITEMS, teamScores, teamSection } from './school/teamItems.js?v=2.0.1';
import { pruneSlimReport } from './school/slimReport.js';
import { createAI } from './ai.js';
import { askRequest } from './aiPrompts.js';
import { deepSaju } from './sajuDeep.js';
import { deepReport } from './reportDeep.js';
import { teamRequest, studentRequest } from './school/aiSchool.js';

const APP = '모둠결';
// AI 풀이(선택): 선생님 기기 브라우저에만 키를 둔다. 켜는 곳은 선생님 첫 화면
const AI = createAI({ prefix: 'modum', openSheet: (...a) => openSheet(...a), mainBtn: 'btn-board', toast: (t) => toast(t), server: CONFIG.aiServer ? { url: CONFIG.aiServer, token: () => store.aiToken() } : null });
const $app = document.getElementById('app');
const $nav = document.getElementById('topnav');
const nim = (n) => `${String(n || '').trim()} 님`;
const pad2 = (n) => String(n).padStart(2, '0');
const isDark = () => !!(window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
const reduceMotion = () => !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
const siteBase = () => location.href.split('#')[0];
const linkTo = (path) => `${siteBase()}#${path}`;
const go = (path) => { if (location.hash === `#${path}`) route(); else location.hash = path; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const KO_NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
const PROG_KEY = 'modum.testProgress';

function put(node, ...kids) { node.replaceChildren(); for (const k of kids.flat(Infinity)) if (k != null && k !== false) node.append(k instanceof Node ? k : document.createTextNode(String(k))); return node; }
let toastTimer = null;
function toast(msg) { const t = document.getElementById('toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2800); }
function lsGet(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 무시 */ } }
function lsDel(k) { try { localStorage.removeItem(k); } catch { /* 무시 */ } }

const nameCache = new Map();
function nameOf(card) {
  const key = `${card && card.nickname}|${card && card.createdAt}`;
  if (nameCache.has(key)) return nameCache.get(key);
  let n; try { n = gyeolName(card); } catch { n = null; }
  if (!n || !n.full) n = { full: `${nim((card && card.nickname) || '')}의 결`, element: null };
  nameCache.set(key, n); return n;
}
function accentStyle(card) {
  if (!card) return null;
  const dark = isDark();
  const pal = paletteOf(card, { element: nameOf(card).element || undefined, dark });
  return { '--el': pal.base, '--el-deep': pal.deep, '--el-light': pal.light, '--el-soft': mix(dark ? '#17201C' : '#EEF1EB', pal.base, dark ? 0.34 : 0.22) };
}
const artFor = (card, w, hgt, extra = {}) => drawGyeol(card, { width: w, height: hgt, element: nameOf(card).element || undefined, dark: isDark(), ...extra });
const thumbFor = (card) => drawThumb(card, { element: nameOf(card).element || undefined, dark: isDark() });

async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch { /* 아래로 */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px'; document.body.append(ta);
    ta.select(); ta.setSelectionRange(0, text.length); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}
async function copyWithToast(text, done = '복사했어요') {
  if (await copyText(text)) toast(done);
  else openSheet('직접 복사해 주세요', h('textarea', { class: 'field copy-area', readonly: true, rows: '8', text }), h('p', { class: 'fine', text: '글 상자를 길게 눌러 모두 선택한 뒤 복사해 주세요.' }));
}

function page(cls, ...kids) { const el = h('div', { class: `page ${cls || ''}` }, ...kids); put($app, el); window.scrollTo(0, 0); return el; }
function emptyState(title, body, actions = []) {
  return page('page-empty wrap', h('div', { class: 'empty' }, h('h1', { class: 'empty-title', text: title }), body ? h('p', { class: 'muted' }, rich(body)) : null, h('div', { class: 'btn-col' }, actions)));
}
const btn = (label, onclick, cls = 'btn-ink', attrs = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs, text: label });
const linkBtn = (label, href, cls = 'btn-ink', attrs = {}) => h('a', { class: `btn ${cls}`, href, ...attrs, text: label });
function tabs(list, active, onPick, cls = 'tabs') {
  const bar = h('div', { class: cls, role: 'tablist' });
  const draw = (cur) => put(bar, ...list.map((t) => h('button', { type: 'button', role: 'tab', class: 'tab', 'aria-selected': String(t.id === cur), dataset: { id: t.id }, onclick: () => { draw(t.id); onPick(t.id); } },
    t.emoji ? h('span', { class: 'tab-emoji', 'aria-hidden': 'true', text: t.emoji }) : null, h('span', { text: t.label }))));
  draw(active); return bar;
}
function seg(name, options, value, onPick) {
  const box = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': name });
  const draw = () => put(box, ...options.map(([v, label]) => h('button', { type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(v === value), onclick: () => { value = v; draw(); onPick(v); }, text: label })));
  draw(); return box;
}
let cleanups = [];
const onLeave = (fn) => cleanups.push(fn);
function openSheet(label, ...content) {
  const old = document.getElementById('sheet'); if (old) old.remove();
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { box.remove(); document.removeEventListener('keydown', onKey); };
  const panel = h('div', { class: 'sheet', tabindex: '-1' }, h('div', { class: 'sheet-bar' }, h('span', { class: 'sheet-label', text: label }), h('button', { type: 'button', class: 'btn-text small sheet-close', text: '닫기', onclick: close })), content);
  const box = h('div', { id: 'sheet', class: 'overlay overlay-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': label, onclick: (e) => { if (e.target === box) close(); } }, panel);
  document.addEventListener('keydown', onKey); onLeave(close);
  document.body.append(box); panel.focus({ preventScroll: true });
  return { close };
}
function openDetail(section, opts = {}) {
  const secs = Array.isArray(section) ? section : [section];
  return openSheet((secs[0] || {}).title || '자세히', h('div', { class: 'sheet-detail', style: opts.style || null }, renderSections(secs, opts)));
}
const cardsOf = (sections, opts = {}) => renderCards(sections, (s) => openDetail(s.__full || s, opts), opts);
function mapPanel(section, opts = {}) {
  if (!section) return null;
  return h('div', { class: 'panel', style: opts.style || null },
    h('h2', { class: 'block-title' }, section.emoji ? h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: section.emoji }) : null, h('span', { text: section.title || '' })),
    section.subtitle ? h('p', { class: 'block-sub' }, rich(section.subtitle)) : null,
    renderSections([compactSection(section)], opts).querySelector('.b-meter') || null,
    h('div', { class: 'panel-foot' }, h('button', { type: 'button', class: 'link-more', text: '한 줄 풀이 보기', onclick: () => openDetail(section, opts) })));
}
const localNote = () => (store.remoteReady ? null : h('p', { class: 'local-note', text: '로컬 미리보기예요. 모든 자료가 이 브라우저에만 저장되고, 학생 링크도 이 브라우저에서만 열려요. 실제 학생에게 나눠 주려면 파이어베이스 연결이 필요해요.' }));

// ====================================================================== 길 찾기
let routeSeq = 0;
function parseHash() {
  const raw = (location.hash || '#/').slice(1) || '/';
  const [path, qs] = raw.split('?');
  return { parts: path.split('/').filter(Boolean).map(decodeURIComponent), query: new URLSearchParams(qs || '') };
}
function setNav() {
  const T = store.teacher(), S = store.student();
  put($nav,
    T ? h('a', { href: '#/t', class: 'nav-link', text: '모임' }) : null,
    T ? h('a', { href: '#/t/roster', class: 'nav-link', text: '학생 명부' }) : null,
    S && !T ? h('a', { href: '#/s', class: 'nav-link', text: '내 결' }) : null,
    T ? h('button', { type: 'button', class: 'nav-link nav-btn', text: '로그아웃', onclick: () => { store.signOutTeacher(); TD = null; toast('로그아웃했어요'); go('/'); } }) : null,
    !T && !S ? h('a', { href: '#/', class: 'nav-link', text: '로그인' }) : null);
}
async function route() {
  cleanups.forEach((f) => { try { f(); } catch { /* 무시 */ } }); cleanups = [];
  const seq = ++routeSeq;
  const { parts, query } = parseHash();
  const ctx = { query, alive: () => seq === routeSeq };
  setNav();
  const [a, b, c, d, e] = parts;
  document.body.classList.toggle('is-login', !a);
  try {
    if (!a) await viewLogin(ctx);
    else if (a === 'c') await viewEnter(ctx, b);
    else if (a === 't') {
      if (b === 'signup') await viewSignup(ctx);
      else if (!store.teacher()) { go('/'); return; }
      else if (!b) await viewTeacherHome(ctx);
      else if (b === 'new') await viewNewGathering(ctx);
      else if (b === 'set') await viewSet(ctx, c);
      else if (b === 'g') await viewGathering(ctx, c);
      else if (b === 'plan') await viewPlan(ctx, c, d);
      else if (b === 'print') await viewPrint(ctx, c, d);
      else if (b === 'group') await viewTeacherGroup(ctx, c, d, e);
      else if (b === 'roster') await viewRoster(ctx);
      else if (b === 'student') await viewTeacherStudent(ctx, c);
      else emptyState('길을 잃었어요', '주소가 조금 달라진 것 같아요.', [linkBtn('내 모임으로', '#/t')]);
    } else if (a === 's') {
      if (!store.student()) { emptyState('선생님 링크로 들어와 주세요', '선생님이 나눠 준 링크를 누르거나, 처음 화면에서 입장 코드를 넣어 주세요.', [linkBtn('처음 화면', '#/?as=student')]); return; }
      if (!b) await viewStudentHome(ctx);
      else if (b === 'test') await viewTest(ctx);
      else if (b === 'me') await viewMe(ctx);
      else if (b === 'my') await viewMyData(ctx);
      else if (b === 'g' && d === 'p') await viewPair(ctx, c, e);
      else if (b === 'g') await viewTeam(ctx, c);
      else go('/s');
    } else emptyState('길을 잃었어요', '주소가 조금 달라진 것 같아요. 처음 화면에서 다시 시작해 볼까요?', [linkBtn('처음으로', '#/')]);
  } catch (x) {
    console.error(x);
    if (!ctx.alive()) return;
    if (x && x.code === 'need_teacher') { store.signOutTeacher(); go('/'); return; }
    if (x && x.code === 'need_student') { store.signOutStudent(); emptyState('다시 들어와 주세요', x.message, [linkBtn('처음 화면', '#/?as=student')]); return; }
    emptyState('화면을 열지 못했어요', (x && x.message) || '잠시 뒤 다시 시도해 주세요.', [btn('새로고침', () => location.reload()), linkBtn('처음으로', '#/', 'btn-line')]);
  }
}

// ====================================================================== 처음 화면(로그인)
function chalkBoard() {
  const svg = seatsSvg(17, 4);
  const d = new Date(), days = ['일', '월', '화', '수', '목', '금', '토'];
  return h('div', { class: 'board-wrap' },
    h('section', { class: 'board', 'aria-label': '소개' },
      h('div', { class: 'board-top' }, h('span', { class: 'board-logo', text: APP }), h('span', { class: 'board-date', text: `${d.getMonth() + 1}월 ${d.getDate()}일 ${days[d.getDay()]}요일` })),
      h('h1', { class: 'board-title' }, '학생들의 결을 보고', h('br'), '조를 짜요'),
      h('figure', { class: 'seats' }, svg.el, h('figcaption', { text: svg.caption }))),
    h('div', { class: 'ledge', 'aria-hidden': 'true' }, h('span', { class: 'stick' }), h('span', { class: 'stick' }), h('span', { class: 'stick' })));
}
function mulberry(a) { return function () { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function seatsSvg(n, k) {
  const NS = 'http://www.w3.org/2000/svg';
  const E = (tag, attrs = {}, text) => { const x = document.createElementNS(NS, tag); for (const [kk, v] of Object.entries(attrs)) x.setAttribute(kk, v); if (text != null) x.textContent = text; return x; };
  const sizes = groupSizes(n, k, 'more');
  const rnd = mulberry(17042);
  const W = 560, deskW = 40, deskH = 27, gap = 5;
  const colors = ['var(--chalk)', 'var(--chalk-yellow)', 'var(--chalk-pink)', 'var(--chalk-blue)', 'var(--chalk-green)'];
  const nums = Array.from({ length: n }, (_, i) => i + 1).sort(() => rnd() - 0.5);
  const svg = E('svg', { viewBox: '0 0 560 300', role: 'img', 'aria-label': `칠판 그림: ${n}명을 ${sizes.length}개 조로 나눈 자리 배치` });
  const defs = E('defs'); const f = E('filter', { id: 'chalk', x: '-10%', y: '-10%', width: '120%', height: '120%' });
  f.append(E('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.75', numOctaves: '2', seed: '4', result: 'warp' }), E('feDisplacementMap', { in: 'SourceGraphic', in2: 'warp', scale: '2.4', result: 'shaky' }),
    E('feTurbulence', { type: 'fractalNoise', baseFrequency: '1.9', numOctaves: '1', seed: '9', result: 'grain' }), E('feColorMatrix', { in: 'grain', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -2.2 1.75', result: 'holes' }),
    E('feComposite', { in: 'shaky', in2: 'holes', operator: 'in' }));
  defs.append(f); svg.append(defs);
  const g = E('g', { filter: 'url(#chalk)' }); const numsG = E('g'); svg.append(g, numsG);
  g.append(E('rect', { class: 'chalk-front', x: W / 2 - 46, y: 6, width: 92, height: 26, rx: 2 }));
  g.append(E('text', { class: 'chalk-front-text', x: W / 2, y: 19.5 }, '교탁'));
  const rows = []; for (let i = 0; i < sizes.length; i += 3) rows.push(sizes.slice(i, i + 3));
  const rowY = rows.length === 1 ? [168] : rows.length === 2 ? [112, 232] : [92, 178, 264];
  let gi = 0, ni = 0;
  const loop = (cx, cy, rx, ry) => {
    const start = -2.25 + rnd() * 0.5, turn = Math.PI * 2 + 0.42, steps = 22; const pts = [];
    for (let i = 0; i <= steps; i++) { const ang = start + (turn * i) / steps; const wob = 1 + (rnd() - 0.5) * 0.07 + (i / steps) * 0.05; pts.push([cx + Math.cos(ang) * rx * wob, cy + Math.sin(ang) * ry * wob]); }
    let dd = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) { const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)]; dd += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)} ${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)} ${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`; }
    return dd;
  };
  rows.forEach((row, r) => row.forEach((s, c) => {
    const cx = (W * (c + 1)) / (row.length + 1), cy = rowY[r];
    const cols = s <= 4 ? 2 : 3, dr = Math.ceil(s / cols);
    const cw = cols * deskW + (cols - 1) * gap, ch = dr * deskH + (dr - 1) * gap;
    for (let dI = 0; dI < s; dI++) {
      const rr = Math.floor(dI / cols), inRow = rr === dr - 1 ? s - rr * cols : cols, rowW = inRow * deskW + (inRow - 1) * gap;
      const x = cx - rowW / 2 + (dI % cols) * (deskW + gap), y = cy - ch / 2 + rr * (deskH + gap);
      g.append(E('rect', { class: 'chalk-desk', x: x.toFixed(1), y: y.toFixed(1), width: deskW, height: deskH, rx: 2 }));
      numsG.append(E('text', { class: 'chalk-num', x: (x + deskW / 2).toFixed(1), y: (y + deskH / 2 + 0.5).toFixed(1), fill: colors[Math.floor(rnd() * colors.length)] }, String(nums[ni++])));
    }
    const rx = cw / 2 + 21, ry = ch / 2 + 17;
    g.append(E('path', { class: 'chalk-ring', d: loop(cx, cy, rx, ry), pathLength: '1', style: `--i:${gi}` }));
    g.append(E('text', { class: 'chalk-label', x: (cx - rx + 4).toFixed(1), y: (cy - ry - 5).toFixed(1), style: `--i:${gi}` }, `${gi + 1}조`));
    gi++;
  }));
  requestAnimationFrame(() => { try { const bb = svg.getBBox(); if (bb.width) svg.setAttribute('viewBox', `${(bb.x - 6).toFixed(0)} ${(bb.y - 6).toFixed(0)} ${(bb.width + 12).toFixed(0)} ${(bb.height + 12).toFixed(0)}`); } catch { /* 무시 */ } });
  return { el: svg, caption: `${n}명 ÷ ${k}명씩 → ${sizes.join('·')}, ${KO_NUM[sizes.length] || sizes.length} 조` };
}

function pwField(id, placeholder, autocomplete) {
  const input = h('input', { class: 'field', id, type: 'password', placeholder, autocomplete, maxlength: '64' });
  const toggle = h('button', { type: 'button', class: 'pw-toggle', 'aria-controls': id, 'aria-pressed': 'false', text: '보기', onclick: () => { const show = input.type === 'password'; input.type = show ? 'text' : 'password'; toggle.textContent = show ? '숨기기' : '보기'; toggle.setAttribute('aria-pressed', String(show)); } });
  return { input, el: h('div', { class: 'pw' }, input, toggle) };
}
function fail(errEl, field, msg) { errEl.textContent = msg; if (field) { field.setAttribute('aria-invalid', 'true'); field.focus(); } return false; }
function clearInvalid(root) { root.querySelectorAll('[aria-invalid]').forEach((n) => n.removeAttribute('aria-invalid')); }

function keepBox() {
  const input = h('input', { type: 'checkbox', checked: true });
  return { input, el: h('label', { class: 'check-row small' }, input, h('span', { text: '이 기기에서 로그인 유지' })), hint: h('p', { class: 'fine', text: '교실 공용 컴퓨터라면 끄고 로그인하세요. 창을 닫으면 로그아웃돼요.' }) };
}
async function viewLogin(ctx) {
  document.title = `${APP} | 학생들의 결을 보고 조를 짜요`;
  const T = store.teacher(), S = store.student();
  const role = ctx.query.get('as') === 'student' ? 'student' : 'teacher';
  // 선생님
  const email = h('input', { class: 'field', id: 't-email', type: 'email', inputmode: 'email', autocomplete: 'username', placeholder: 'school@example.com' });
  const pw = pwField('t-pw', '비밀번호', 'current-password');
  const keep = keepBox();
  const tErr = h('p', { class: 'err', role: 'alert' });
  const tForm = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); tErr.textContent = ''; clearInvalid(tForm);
    const v = email.value.trim();
    if (!v) return fail(tErr, email, '이메일을 적어 주세요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return fail(tErr, email, '이메일 모양을 확인해 주세요. 예: school@example.com');
    if (!pw.input.value) return fail(tErr, pw.input, '비밀번호를 적어 주세요.');
    const sub = tForm.querySelector('button[type=submit]'); sub.disabled = true;
    try { await store.teacherLogin({ email: v, password: pw.input.value, keep: keep.input.checked }); toast('어서 오세요, 선생님'); go('/t'); } catch (x) { tErr.textContent = x.message; sub.disabled = false; }
  } },
  h('label', { class: 'label', for: 't-email', text: '이메일' }), email,
  h('label', { class: 'label', for: 't-pw', text: '비밀번호' }), pw.el, keep.el, tErr,
  h('button', { class: 'btn btn-board', type: 'submit', text: '로그인' }),
  h('p', { class: 'center' }, h('button', { type: 'button', class: 'btn-text', text: '비밀번호를 잊었어요', onclick: async () => {
    tErr.textContent = ''; clearInvalid(tForm);
    const v = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return fail(tErr, email, '비밀번호를 다시 정할 이메일을 위 칸에 먼저 적어 주세요.');
    try { toast(await store.teacherResetPassword(v)); } catch (x) { tErr.textContent = x.message; }
  } })));
  const tPanel = h('section', { id: 'panel-teacher', role: 'tabpanel', 'aria-labelledby': 'tab-teacher' },
    h('h2', { class: 'sheet-title', text: '선생님 로그인' }),
    h('p', { class: 'sheet-lead', text: '모임을 만들어 링크를 나눠 주면, 한 번 검사한 학생은 명부에 남아 다음 모임에도 그대로 써요.' }),
    T ? h('p', { class: 'callout-lite' }, `${nim(T.name)}으로 로그인되어 있어요. `, h('a', { href: '#/t', text: '내 모임으로 가기' })) : null,
    tForm,
    h('div', { class: 'or-line', text: '처음 오셨나요' }),
    linkBtn('선생님 계정 만들기', '#/t/signup', 'btn-line'),
    h('p', { class: 'fine', text: '학생들의 결과는 학생이 들어온 링크의 선생님만 모아 볼 수 있어요. 학생이 적은 생년월일과 문항 응답은 선생님에게도 보이지 않아요.' }));
  // 학생
  const code = h('input', { class: 'field field-code', id: 's-code', maxlength: '6', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: '예: K7P2QM' });
  code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const sErr = h('p', { class: 'err', role: 'alert' });
  const sForm = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); sErr.textContent = ''; clearInvalid(sForm);
    if (code.value.length !== 6) return fail(sErr, code, '입장 코드 6자를 모두 적어 주세요.');
    const d = await store.doorByCode(code.value).catch(() => null);
    if (!d) return fail(sErr, code, '그 코드로 된 링크가 없어요. 선생님이 알려 준 코드를 다시 확인해 주세요.');
    go(`/c/${d.code}`);
  } },
  h('label', { class: 'label', for: 's-code' }, '입장 코드 ', h('span', { class: 'hint', text: '선생님이 알려 준 6자' })),
  h('div', { class: 'code-row' }, code, h('button', { class: 'btn btn-board', type: 'submit', text: '찾기' })), sErr);
  const sPanel = h('section', { id: 'panel-student', role: 'tabpanel', 'aria-labelledby': 'tab-student' },
    h('h2', { class: 'sheet-title', text: '학생 들어가기' }),
    h('p', { class: 'sheet-lead', text: '선생님이 보낸 링크를 누르면 바로 들어갈 수 있어요. 링크가 안 열리면 입장 코드를 넣어 주세요.' }),
    S ? h('p', { class: 'callout-lite' }, `${nim(S.name)}으로 들어와 있어요. `, h('a', { href: '#/s', text: '내 결로 가기' })) : null,
    sForm,
    h('p', { class: 'fine', text: '결 검사는 한 번만 하면 돼요. 다른 선생님 링크로 들어갈 때는 \'결이 있어요\'를 고르면 같은 결을 그대로 써요.' }));
  const tabBtns = [['teacher', '선생님'], ['student', '학생']].map(([id, label]) => h('button', { class: 'role-tab', role: 'tab', id: `tab-${id}`, 'aria-controls': `panel-${id}`, type: 'button', text: label }));
  const select = (r, focus) => {
    tabBtns.forEach((b) => { const on = b.id === `tab-${r}`; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    tPanel.hidden = r !== 'teacher'; sPanel.hidden = r !== 'student';
  };
  tabBtns.forEach((b, i) => {
    b.addEventListener('click', () => select(i ? 'student' : 'teacher'));
    b.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') select(i ? 'teacher' : 'student', true); });
  });
  page('page-login',
    h('div', { class: 'login-room' },
      chalkBoard(),
      h('div', { class: 'sheet-wrap' },
        h('div', { class: 'role-tabs', role: 'tablist', 'aria-label': '누구로 들어갈까요' }, tabBtns),
        h('div', { class: 'paper' }, tPanel, sPanel),
        localNote())));
  select(role);
}

async function viewSignup() {
  document.title = `선생님 계정 만들기 | ${APP}`;
  const name = h('input', { class: 'field', id: 'su-name', maxlength: '12', autocomplete: 'name', placeholder: '예: 최항석' });
  const school = h('input', { class: 'field', id: 'su-school', maxlength: '30', placeholder: '예: 새봄고등학교' });
  const email = h('input', { class: 'field', id: 'su-email', type: 'email', inputmode: 'email', autocomplete: 'username', placeholder: 'school@example.com' });
  const pw = pwField('su-pw', '6자 이상', 'new-password');
  const keep = keepBox();
  const err = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; clearInvalid(form);
    if (!name.value.trim()) return fail(err, name, '이름을 적어 주세요.');
    if (!school.value.trim()) return fail(err, school, '학교 이름을 적어 주세요. 학생이 링크로 들어올 때 보여요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) return fail(err, email, '이메일 모양을 확인해 주세요.');
    if (pw.input.value.length < 6) return fail(err, pw.input, '비밀번호는 6자 이상으로 정해 주세요.');
    const sub = form.querySelector('button[type=submit]'); sub.disabled = true;
    try { await store.teacherSignUp({ name: name.value, school: school.value, email: email.value, password: pw.input.value, keep: keep.input.checked }); toast('계정을 만들었어요'); go('/t'); } catch (x) { err.textContent = x.message; sub.disabled = false; }
  } },
  h('label', { class: 'label', for: 'su-name', text: '이름' }), name,
  h('label', { class: 'label', for: 'su-school', text: '학교' }), school,
  h('label', { class: 'label', for: 'su-email', text: '이메일' }), email,
  h('label', { class: 'label', for: 'su-pw', text: '비밀번호' }), pw.el, keep.el, keep.hint, err,
  h('button', { class: 'btn btn-board', type: 'submit', text: '계정 만들기' }));
  page('page-narrow wrap', h('a', { class: 'back', href: '#/', text: '처음 화면' }), h('h1', { class: 'page-title', text: '선생님 계정 만들기' }), localNote(), form);
  name.focus();
}

/** 반별 인원·조 인원 고치기 칸(여러 반 한꺼번에, 조 인원 고치기에서 같이 씀)
 *  st = { perGroup, modeAll, single?, classes:[{ no, label?, size, mode, custom }] } */
function rowsEditor(st, onChange = () => {}) {
  const box = h('div', { class: 'class-rows' });
  const summary = h('p', { class: 'summary-line' });
  const sizesOf = (c) => (c.mode === 'custom' && c.custom ? c.custom : groupSizes(c.size, st.perGroup, c.mode === 'fewer' ? 'fewer' : 'more'));
  const draw = () => {
    put(box, st.classes.map((c) => {
      const opts = sizeOptions(c.size, st.perGroup);
      const sizes = sizesOf(c);
      const chk = checkSizes(sizes, c.size);
      const sizeIn = h('input', { class: 'field field-num', type: 'number', inputmode: 'numeric', min: '2', max: String(store.LIMITS.gatheringMax), value: String(c.size), 'aria-label': `${c.label || `${c.no}반`} 인원` });
      sizeIn.addEventListener('change', () => { const v = Math.max(2, Math.min(st.single ? store.LIMITS.gatheringMax : store.LIMITS.classSize, Math.floor(+sizeIn.value || 0))); c.size = v; if (c.mode === 'custom') c.custom = groupSizes(v, st.perGroup, 'more'); draw(); });
      const customBtn = h('button', { type: 'button', class: 'chip', 'aria-pressed': String(c.mode === 'custom'), onclick: () => { if (c.mode !== 'custom') { c.custom = sizes.slice(); c.mode = 'custom'; } draw(); }, text: '직접' });
      const chips = h('div', { class: 'size-chips' },
        opts.length > 1
          ? opts.map((o) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(c.mode === o.mode), onclick: () => { c.mode = o.mode; c.custom = null; draw(); }, text: o.mode === 'more' ? `조 하나 더 ${o.sizes.join('·')}` : `조 수 그대로 ${o.sizes.join('·')}` }))
          : h('span', { class: 'chip chip-static', text: `딱 맞아요 ${groupSizes(c.size, st.perGroup).join('·')}` }),
        customBtn);
      const custom = c.mode === 'custom' ? h('div', { class: 'custom-sizes' },
        c.custom.map((s, gi) => h('span', { class: 'cs-item' }, h('span', { class: 'cs-label', text: `${gi + 1}조` }),
          h('button', { type: 'button', class: 'cs-btn', 'aria-label': `${gi + 1}조 줄이기`, text: '−', onclick: () => { if (c.custom[gi] > 1) c.custom[gi]--; draw(); } }),
          h('span', { class: 'cs-val', text: String(s) }),
          h('button', { type: 'button', class: 'cs-btn', 'aria-label': `${gi + 1}조 늘리기`, text: '+', onclick: () => { c.custom[gi]++; draw(); } }))),
        h('button', { type: 'button', class: 'cs-add', text: '조 더하기', onclick: () => { c.custom.push(1); draw(); } }),
        c.custom.length > 1 ? h('button', { type: 'button', class: 'cs-add', text: '조 빼기', onclick: () => { c.custom.pop(); draw(); } }) : null) : null;
      return h('div', { class: `class-row${chk.ok ? '' : ' bad'}` },
        h('span', { class: 'cr-name', text: c.label || `${c.no}반` }),
        st.single ? h('span', { class: 'cr-size', text: `${c.size}명` }) : h('span', { class: 'cr-size' }, sizeIn, h('span', { text: '명' })),
        h('span', { class: 'cr-result' }, h('strong', { text: sizesLabel(sizes) }), h('span', { class: `cr-check${chk.ok ? ' ok' : ''}`, text: chk.ok ? sizesWords(sizes) : chk.text })),
        chips, custom);
    }));
    const total = sum(st.classes.map((c) => c.size)), groups = sum(st.classes.map((c) => sizesOf(c).length));
    const bad = st.classes.filter((c) => !checkSizes(sizesOf(c), c.size).ok).length;
    summary.textContent = st.single ? `학생 ${total}명, 조 ${groups}개${bad ? ' — 조 인원의 합이 학생 수와 맞지 않아요' : ''}` : `${st.classes.length}개 반, 학생 ${total}명, 조 ${groups}개${bad ? ` — 인원이 안 맞는 반이 ${bad}개 있어요` : ''}`;
    summary.classList.toggle('bad', !!bad);
    onChange();
  };
  const firstBad = () => st.classes.find((c) => !checkSizes(sizesOf(c), c.size).ok);
  return { box, summary, draw, sizesOf, firstBad };
}

function stepper(value, min, max, onChange, label) {
  const out = h('output', { class: 'step-val', 'aria-live': 'polite', text: String(value) });
  const set = (v) => { value = Math.max(min, Math.min(max, v)); out.textContent = String(value); onChange(value); };
  const el = h('div', { class: 'stepper', role: 'group', 'aria-label': label }, h('button', { type: 'button', class: 'step-btn', 'aria-label': `${label} 줄이기`, text: '−', onclick: () => set(value - 1) }), out, h('button', { type: 'button', class: 'step-btn', 'aria-label': `${label} 늘리기`, text: '+', onclick: () => set(value + 1) }));
  el.setValue = (v) => { value = v; out.textContent = String(v); };
  return el;
}
function activityPicker(value, onPick) {
  const note = h('p', { class: 'act-note', text: ACTIVITY[value] ? ACTIVITY[value].desc : '' });
  const segEl = seg('활동 종류', Object.entries(ACTIVITY).map(([k, a]) => [k, a.label]), value, (v) => { note.textContent = ACTIVITY[v].desc; onPick(v); });
  return h('div', { class: 'act-pick' }, segEl, note);
}

// ====================================================================== 가상 학생·학생 칩
function randomCard(name, seed) {
  const r = mulberry(seed * 7919 + 13);
  const answers = {}; for (const it of TEST_ITEMS) answers[it.id] = 1 + Math.floor(r() * 5);
  // 응답을 사람마다 한쪽으로 살짝 기울여 성향이 고르게 퍼지게
  const lean = {}; for (const k of ['E', 'A', 'C', 'N', 'O', 'EI', 'SN', 'TF', 'JP', 'ANX', 'AVO', 'T_START', 'T_PLAN', 'T_IDEA', 'T_LINK', 'T_FINISH']) lean[k] = Math.floor(r() * 3) - 1;
  for (const it of TEST_ITEMS) answers[it.id] = Math.max(1, Math.min(5, answers[it.id] + (lean[it.key] || 0) * (it.sign || 1)));
  const scores = scoreAnswers(answers, TEST_ITEMS);
  const birth = { calendar: 'solar', leap: false, year: 2009 + Math.floor(r() * 3), month: 1 + Math.floor(r() * 12), day: 1 + Math.floor(r() * 28), timeUnknown: true, hour: null, minute: null, region: 'seoul', gender: null };
  let sajuPublic = null; try { sajuPublic = toPublicSaju(computeSaju(birth)); } catch { /* 무시 */ }
  const card = buildCard({ nickname: name, scores, sajuPublic });
  const team = teamScores(answers); if (team) card.team = team;
  return card;
}
function hashSeed(s) { let x = 2166136261; for (const ch of s) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
function memberChip(m, extra = {}) {
  const st = m.card ? accentStyle(m.card) : null;
  return h('button', { type: 'button', class: `mchip${m.card ? '' : ' mchip-none'}${extra.selected ? ' on' : ''}${extra.locked ? ' locked' : ''}`, style: st, onclick: extra.onclick || null, 'aria-pressed': extra.selected ? 'true' : null },
    h('span', { class: 'mchip-no', text: String(m.no || '') }),
    h('span', { class: 'mchip-name' }, m.name, extra.changed ? h('span', { class: 'mchip-dot', title: '조를 정한 뒤 결이 바뀜', 'aria-label': '조를 정한 뒤 결이 바뀜', text: ' ●' }) : null),
    extra.locked ? h('span', { class: 'mchip-lock', 'aria-label': '고정', text: '고정' }) : null,
    extra.roles && extra.roles.length ? h('span', { class: 'mchip-roles', text: extra.roles.join(', ') }) : (!m.card ? h('span', { class: 'mchip-roles', text: '결 없음' }) : null));
}

// ====================================================================== 결과 화면(학생 본인·선생님 공용)
function selfView(card, { back, backLabel, who = 'self', note, foot = null }) {
  let rep;
  try { rep = selfReport(card); if (card.slim) rep = pruneSlimReport(rep); } catch (e) { console.error(e); emptyState('보고서를 짜지 못했어요', '잠시 뒤 새로고침해 주세요.', [btn('새로고침', () => location.reload())]); return; }
  const hero = rep.hero || {};
  const gname = hero.name && hero.name.full ? hero.name : nameOf(card);
  document.title = `${josa(nim(card.nickname), '의')} 결 - ${gname.full} | ${APP}`;
  const content = h('div', { class: 'report-wrap' });
  const secs = (rep.sections || []).filter(Boolean);
  const pick = (id) => secs.find((x) => x.id === id);
  const opts = { style: accentStyle(card) };
  const SIX = ['work', 'learn', 'people', 'mood', 'body', 'future'];
  let team = null; try { team = teamSection(card, card.nickname); } catch (e) { console.warn(e); }
  // 선생님 화면: 이 학생 점수 조합으로 더 풀어 보기(AI, 선택). 학생 화면에서는 이 기기에 키가 있을 때만
  const aiBox = AI.panel({
    title: `${josa(nim(card.nickname), '의')} 점수 조합으로 더 풀어 보기`,
    intro: '여섯 갈래 풀이는 정해진 문장에서 골라 써요. AI 풀이를 켜면 이 학생 점수 조합에 꼭 맞춰 수업·조별 활동·친구 관계·진로를 더 세세하게 풀어 줘요.',
    sendNote: '보내는 것: 점수와 위 풀이의 요약. 이름은 기호(〔A〕)로 바꿔 보내고, 생년월일·응답 원본은 보내지 않아요. 받은 풀이는 이 기기에만 저장돼요.',
    build: () => studentRequest(card, rep, { length: AI.get().length }),
    offHidden: who !== 'teacher',
    onLeave,
  });
  const drawAll = () => {
    const six = SIX.map(pick).filter(Boolean);
    const synth = pick('synthesis');
    put(content,
      team ? h('div', { class: 'panel team-panel' }, renderSections([team], opts)) : null,
      h('h2', { class: 'block-title', text: `${KO_NUM[six.length] || six.length} 갈래로 본 나` }), h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }), cardsOf(six, opts), synth ? renderSections([synth]) : null,
      aiBox);
  };
  const drawLens = () => {
    const lenses = (rep.lenses || []).filter(Boolean);
    const pseudo = lenses.map((L) => ({ id: L.id, title: L.title, emoji: L.emoji, summary: L.summary || autoSummary((L.sections || [])[0] || {}), __full: L.sections || [] }));
    put(content, h('p', { class: 'block-sub', text: '같은 사람을 여러 렌즈로 따로 봐요. 사주와 이름 풀이는 재미로 읽는 해석이에요.' }), renderCards(pseudo, (x) => openDetail(x.__full, opts), { moreLabel: '이 렌즈로 보기' }));
  };
  const drawManual = () => { const m = pick('manual'); put(content, m ? renderSections([m]) : h('p', { class: 'muted', text: '사용 설명서를 짜지 못했어요.' })); };
  // 깊은 풀이(모둠결 2.3, 결 3.6 바탕): 학생 본인만. 원자료(생년월일)로 계산하고 선생님 화면에는 탭도 없다
  let deepRep = null, askBox = null, cur = 'all';
  const askPanel = () => {
    if (!askBox) askBox = AI.ask({
      title: '내 상황 물어보기',
      intro: '요즘 고민을 적으면 내 결을 바탕으로 Claude가 답해 줘요. 받은 답은 저장하지 않아요.',
      examples: ['모둠 활동에서 자꾸 혼자 다 하게 돼요. 어떻게 나눌까요?', '시험 기간에 집중이 안 돼요. 나에게 맞는 공부법은?', '새 반 친구들과 가까워지고 싶어요. 어떻게 다가갈까요?', '진로를 고민 중이에요. 나는 어떤 쪽이 잘 맞을까요?'],
      sendNote: '보내는 것: 질문, 이름, 점수, 사주 요약, 풀이 요약(깊은 풀이를 열었다면 그 요약 포함). 생년월일·응답 원본은 보내지 않아요.',
      build: (q) => askRequest(card, rep, deepRep && deepRep.sections ? deepRep : null, q, { school: true }),
      offHidden: true,
      onLeave,
    });
    return askBox;
  };
  const drawDeep = async () => {
    if (!deepRep) {
      put(content, h('p', { class: 'muted center', text: '사주의 자리와 흐름을 읽는 중이에요…' }));
      try {
        const raw = await store.myRaw();
        let full = null;
        try { full = raw && raw.birth ? computeSaju(raw.birth) : null; } catch (e) { full = null; }
        if (!full && raw && raw.sajuFull) full = raw.sajuFull;
        const deep = full ? deepSaju(full) : null;
        deepRep = deep ? deepReport(card, deep, { name: nim(card.nickname), school: true }) : { empty: true };
      } catch (e) { console.warn('깊은 풀이 실패', e); deepRep = { error: true }; }
      if (cur !== 'deep') return;
    }
    if (deepRep.error) { put(content, h('p', { class: 'callout-lite', text: '깊은 풀이를 열지 못했어요. 다시 들어와서 열어 주세요.' })); return; }
    if (deepRep.empty || !(deepRep.sections || []).length) { put(content, h('p', { class: 'callout-lite', text: '깊은 풀이는 생년월일이 있어야 볼 수 있어요.' })); return; }
    put(content, h('p', { class: 'fine', text: deepRep.intro }), cardsOf(deepRep.sections, opts), askPanel());
  };
  const draw = (v) => { cur = v; return ({ all: drawAll, deep: drawDeep, lens: drawLens, manual: drawManual }[v] || drawAll)(); };
  page('page-profile',
    h('section', { class: 'hero', style: accentStyle(card) },
      h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: artFor(card, 900, 640, { animate: !reduceMotion() }) }),
      h('div', { class: 'hero-sheet' }, h('div', { class: 'wrap' },
        back ? h('a', { class: 'back', href: back, text: backLabel || '돌아가기' }) : null,
        h('p', { class: 'hero-who' }, h('span', { text: `${josa(nim(card.nickname), '의')} 결` }), card.code ? h('span', { class: 'code', text: card.code }) : null),
        h('h1', { class: 'hero-name', text: gname.full }),
        hero.tagline ? h('p', { class: 'hero-tagline' }, rich(hero.tagline)) : null,
        hero.tags && hero.tags.length ? renderBlock({ type: 'tags', items: hero.tags }) : null))),
    h('div', { class: 'wrap body', style: accentStyle(card) },
      hero.intro ? h('p', { class: 'intro' }, rich(hero.intro)) : null,
      tabs([{ id: 'all', label: '통합 결과' }, who === 'self' ? { id: 'deep', label: '깊은 풀이' } : null, { id: 'lens', label: '렌즈별' }, { id: 'manual', label: '사용 설명서' }].filter(Boolean), 'all', draw, 'tabs tabs-main tabs-scroll'),
      content,
      foot,
      h('p', { class: 'fine after', text: note || (who === 'teacher' ? '선생님 화면에는 학생의 이름과 결과만 보여요. 생년월일과 문항 응답은 학생 본인만 볼 수 있어요.' : '사주와 이름 풀이는 재미로 읽는 해석이에요. 조를 짤 때는 검사 응답만 써요.') })));
  draw('all');
}

function groupView(members, { back, backLabel, title, sub, onPerson, emptyLabel = '아직 결 없음', hiddenNote = '', foot = null }) {
  const withCard = members.filter((m) => m.card);
  let rep = null;
  try { rep = withCard.length >= 2 ? groupReport(withCard.map((m) => ({ id: m.pid, nickname: m.name, card: m.card }))) : null; } catch (e) { console.error(e); }
  const opts = { style: withCard[0] ? accentStyle(withCard[0].card) : null };
  page('page-group wrap',
    back ? h('a', { class: 'back', href: back, text: backLabel || '돌아가기' }) : null,
    sub ? h('p', { class: 'eyebrow-name', text: sub }) : null,
    h('h1', { class: 'page-title', text: title }),
    h('div', { class: 'people-row' }, members.map((m) => h('button', { type: 'button', class: `person${m.me ? ' me' : ''}`, style: m.card ? accentStyle(m.card) : null, onclick: onPerson && m.card && !m.me ? () => onPerson(m) : null, disabled: !(onPerson && m.card && !m.me) ? true : null },
      m.card ? h('span', { class: 'person-art', 'aria-hidden': 'true', svg: thumbFor(m.card) }) : h('span', { class: 'person-art empty', 'aria-hidden': 'true' }),
      h('span', { class: 'person-name', text: m.me ? `${m.name} (나)` : m.name }),
      h('span', { class: 'person-sub', text: m.card ? nameOf(m.card).full : emptyLabel })))),
    onPerson && withCard.length >= 2 ? h('p', { class: 'block-sub', text: '친구를 누르면 둘 사이의 친구 관계를 볼 수 있어요.' }) : null,
    hiddenNote && members.some((m) => !m.card) ? h('p', { class: 'fine', text: hiddenNote }) : null,
    rep ? h('div', { class: 'group-head' },
      rep.headline ? h('p', { class: 'group-lead' }, rich(rep.headline)) : null,
      rep.tags && rep.tags.length ? renderBlock({ type: 'tags', items: rep.tags }) : null) : h('p', { class: 'callout-lite', text: '결이 보이는 친구가 두 명 넘게 모이면 조 총평이 열려요.' }),
    rep ? cardsOf(rep.sections || [], opts) : null,
    foot,
    h('p', { class: 'fine after', text: '조 총평은 누가 낫고 못하다를 가리는 게 아니라, 결이 모였을 때의 모양을 읽는 거예요. 사주 이야기는 재미로 읽어 주세요.' }));
}

// ====================================================================== 선생님 공통
let TD = null;   // 선생님 문서(data: 같은 조 금지 짝, 안내문 틀, 마지막 값)
async function tdata(fresh = false) { TD = await store.teacherInfo(fresh); return TD; }
const yearNow = () => { const d = new Date(); return d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(); };   // 1~2월은 지난 학년도
const semNow = () => { const m = new Date().getMonth() + 1; return m >= 3 && m <= 8 ? '1' : '2'; };
const SEM_LABEL = { 1: '1학기', 2: '2학기', all: '1년 내내' };
const mLabel = (m, g) => (g && g.kind === 'one' ? `${m.no || '-'}` : (m.grade ? `${m.grade}-${m.ban}-${m.no || '?'}` : '-'));
const md = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getMonth() + 1}.${d.getDate()}`; };
const ym = (iso) => { if (!iso) return ''; const d = new Date(iso); return `${d.getFullYear()}년 ${d.getMonth() + 1}월`; };
function statusText(l) {
  const st = store.statusOf(l);
  if (st === 'done') return `결 있음(${ym(l.card.createdAt)})`;
  if (st === 'redone') return `새로 함 ${md(l.card.createdAt)}`;
  if (st === 'asked') return `다시 검사 부탁함 ${md(l.askAt)}`;
  if (st === 'kept') return `그대로 둠 ${md(l.replyAt)}`;
  return store.STATUS_LABEL[st] || '';
}
const statusClass = (l) => `st st-${store.statusOf(l)}`;
const doorUrl = (code) => linkTo(`/c/${code}`);
const NOTICE_DEFAULT = '[{모임}] 모둠결 링크예요.\n모둠결 검사를 이미 한 학생은 \'결이 있어요\'로 들어오기만 하면 돼요. 검사를 다시 하지 않아요.\n처음이면 7분쯤 걸리는 검사를 해 주세요. 비밀번호는 나만 아는 걸로 정해요.\n{링크}\n(링크가 안 열리면 입장 코드: {코드})';
const fillNotice = (tpl, g) => String(tpl || NOTICE_DEFAULT).replaceAll('{모임}', g.title).replaceAll('{링크}', doorUrl(g.door)).replaceAll('{코드}', g.door).replaceAll('{학년}', g.grade || '').replaceAll('{반}', g.ban || '');
const toTemplate = (text, g) => text.replaceAll(doorUrl(g.door), '{링크}').replaceAll(g.door, '{코드}').replaceAll(g.title, '{모임}');
function staleAware(e) { if (e && e.code === 'stale') { toast(e.message); setTimeout(() => route(), 300); return true; } return false; }
const peopleOf = (g, plan) => {
  const away = new Set(plan ? plan.away || [] : []);
  return (g.members || []).filter((m) => !m.missing && !away.has(m.pid) && !(m.left && !m.card) && !(plan && plan.nocard === 'skip' && !m.card))
    .map((m) => ({ pid: m.pid, name: m.name, no: m.no, label: mLabel(m, g), home: m.grade ? `${m.grade}-${m.ban}` : '', card: m.left ? null : m.card }));
};
const planSizes = (n, plan) => (plan.mode === 'custom' && plan.sizes && sum(plan.sizes) === n ? plan.sizes : groupSizes(n, plan.perGroup || 4, plan.mode === 'fewer' ? 'fewer' : 'more'));
function prefsFor(g, plan, P) {
  const others = (g.plans || []).filter((p) => p.plid !== plan.plid && p.groups && (p.state === 'set' || p.state === 'live')).sort((a, b) => String(b.savedAt || '').localeCompare(String(a.savedAt || ''))).slice(0, 3);
  const homes = new Set(P.map((p) => p.home).filter(Boolean));
  return {
    avoid: plan.prefs && plan.prefs.avoid === false ? [] : others.map((p, i) => ({ groups: p.groups, weight: i === 0 ? 1.5 : 0.8, title: p.title })),
    home: homes.size >= 2 && !(plan.prefs && plan.prefs.home === 'off') ? 'mix' : 'off',
  };
}
function rulesFor(g, plan, P) {
  const have = new Set(P.map((p) => p.pid));
  const pairIn = (pr) => have.has(pr[0]) && have.has(pr[1]);
  return { locked: plan.locked || {}, apart: ((TD && TD.data.apart) || []).filter(pairIn), together: (g.together || []).filter(pairIn) };
}
function showQr(g) {
  let svg = '';
  try { const qr = window.qrcode(0, 'M'); qr.addData(doorUrl(g.door)); qr.make(); svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { console.warn(e); }
  openSheet(`${g.title} QR`,
    h('div', { class: 'qr-box' },
      svg ? h('div', { class: 'qr', svg }) : h('p', { class: 'muted', text: 'QR을 그리지 못했어요. 아래 링크를 써 주세요.' }),
      h('p', { class: 'qr-code', text: g.door }),
      h('p', { class: 'fine', text: '교실 화면에 띄워 두면 학생들이 휴대폰 카메라로 바로 들어올 수 있어요.' }),
      btn('링크 복사', () => copyWithToast(doorUrl(g.door), '링크를 복사했어요'), 'btn-line')));
}
function noticeSheet(g, done) {
  const area = h('textarea', { class: 'field notice-area', rows: '8', 'aria-label': `${g.title} 안내문` });
  area.value = fillNotice(TD && TD.data.noticeTpl, g);
  openSheet(`${g.title} 안내문`,
    h('p', { class: 'muted small', text: '그대로 복사해도 되고, 고친 뒤 복사해도 돼요. 단체 대화방에 붙여 넣으면 링크가 바로 눌려요.' }),
    area,
    h('div', { class: 'btn-row-tight notice-btns' },
      btn('복사하기', () => copyWithToast(area.value, '안내문을 복사했어요'), 'btn-board'),
      btn('이 문구를 모든 모임에 쓰기', async () => {
        const tpl = toTemplate(area.value, g);
        if (!tpl.includes('{링크}')) { toast('링크가 빠져 있어요. 링크 줄을 남겨 주세요.'); return; }
        await store.saveTeacherData((d) => { d.noticeTpl = tpl; }); await tdata(); toast('모든 모임 안내문을 이 문구로 바꿨어요'); done && done();
      }, 'btn-line'),
      btn('처음 문구로', () => { area.value = fillNotice(NOTICE_DEFAULT, g); }, 'btn-text')));
  area.focus();
}
function allNoticeSheet(gs) {
  const area = h('textarea', { class: 'field notice-area', rows: '7', 'aria-label': '모든 반 안내문 문구' });
  area.value = (TD && TD.data.noticeTpl) || NOTICE_DEFAULT;
  const first = gs[0];
  const preview = h('pre', { class: 'notice-preview' });
  const upd = () => { preview.textContent = first ? fillNotice(area.value, first) : ''; };
  area.addEventListener('input', upd); upd();
  openSheet('모든 반 안내문',
    h('p', { class: 'muted small' }, '반마다 바뀌는 칸: ', h('code', { text: '{모임}' }), ' ', h('code', { text: '{링크}' }), ' ', h('code', { text: '{코드}' }), '. 나머지 글은 마음대로 고쳐도 돼요.'),
    area,
    first ? h('p', { class: 'label', text: `${first.title}에 보낼 모습` }) : null, preview,
    h('div', { class: 'btn-row-tight notice-btns' },
      btn('모든 반 안내문 복사하기', () => copyWithToast(gs.map((g) => fillNotice(area.value, g)).join('\n\n'), `${gs.length}개 반 안내문을 복사했어요`), 'btn-board'),
      btn('이 문구 저장', async () => { if (!area.value.includes('{링크}')) { toast('{링크} 칸을 남겨 주세요'); return; } await store.saveTeacherData((d) => { d.noticeTpl = area.value; }); await tdata(); toast('저장했어요'); }, 'btn-line'),
      btn('처음 문구로', () => { area.value = NOTICE_DEFAULT; upd(); }, 'btn-text')));
}
function yearSelect(value, onPick) {
  const nowY = new Date().getFullYear();
  const s = h('select', { class: 'field field-year', 'aria-label': '학년도' }, Array.from({ length: 12 }, (_, i) => nowY - 1 + i).map((y) => h('option', { value: String(y), selected: y === value ? true : null, text: `${y}학년도` })));
  s.addEventListener('change', () => onPick(+s.value));
  return s;
}
const numSelect = (label, max, value, first = '') => h('select', { class: 'field', 'aria-label': label }, first ? h('option', { value: '', text: first }) : null, Array.from({ length: max }, (_, i) => h('option', { value: String(i + 1), selected: value === i + 1 ? true : null, text: `${i + 1}` })));

// ====================================================================== 선생님: 내 모임(첫 화면)
async function viewTeacherHome(ctx) {
  document.title = `모임 | ${APP}`;
  const T = store.teacher();
  await tdata(true);
  let moved = null;
  if (TD.v < 2) { try { moved = await store.migrateV1(); await tdata(true); } catch (e) { console.warn(e); } }
  const gs = await store.listGatherings({ fresh: ctx.query.get('fresh') === '1' });
  if (!ctx.alive()) return;
  // 학기별 묶음, 여러 반 한꺼번에 만든 것은 한 카드
  const bySem = new Map();
  for (const g of gs) { const k = `${g.year}|${g.semester}`; if (!bySem.has(k)) bySem.set(k, []); bySem.get(k).push(g); }
  const semKeys = [...bySem.keys()].sort((a, b) => b.localeCompare(a));
  const card = (g) => {
    const real = g.members.filter((m) => !m.missing && !m.left);
    const done = real.filter((m) => m.card).length;
    const total = Math.max(real.length, g.kind === 'one' ? g.size : 0);
    const notyet = real.filter((m) => !m.card).map((m) => m.name);
    const last = (g.plans || []).slice().sort((a, b) => String(b.savedAt || b.createdAt || '').localeCompare(String(a.savedAt || a.createdAt || '')))[0];
    const stateTxt = (p) => ({ draft: '짜는 중', set: '정함', live: '공개 중' }[p.state] || '');
    return h('div', { class: 'gather-card' },
      h('div', { class: 'gc-top' }, h('strong', { class: 'gc-title', text: g.title }), h('span', { class: 'small muted', text: `${real.length}명` })),
      h('div', { class: 'cc-prog' }, h('span', { class: 'prog' }, h('span', { class: 'prog-fill', style: { width: `${total ? Math.round((done / total) * 100) : 0}%` } })), h('span', { class: 'small', text: `검사 ${done}/${total}` })),
      notyet.length ? h('p', { class: 'small muted gc-notyet', text: `아직: ${notyet.slice(0, 3).join(', ')}${notyet.length > 3 ? ` 외 ${notyet.length - 3}명` : ''}` }) : null,
      last ? h('p', { class: 'small gc-plan' }, h('span', { text: `${last.title} · ` }), h('span', { class: `pstate pstate-${last.state}`, text: stateTxt(last) })) : null,
      h('div', { class: 'cc-btns' },
        done >= 2 ? btn('새 조 짜기', () => newPlanSheet(g), 'btn-board btn-sm') : null,
        btn('링크', () => copyWithToast(doorUrl(g.door), '링크를 복사했어요'), 'btn-line btn-sm'),
        linkBtn('열기', `#/t/g/${g.id}`, done >= 2 ? 'btn-line btn-sm' : 'btn-board btn-sm')));
  };
  const setCard = (list) => {
    const s = list[0].set;
    const total = sum(list.map((g) => g.size)), done = sum(list.map((g) => g.members.filter((m) => m.card && !m.left).length));
    return h('div', { class: 'gather-card set-card' },
      h('div', { class: 'gc-top' }, h('strong', { class: 'gc-title', text: s.title }), h('span', { class: 'small muted', text: `${list.length}개 반` })),
      h('div', { class: 'cc-prog' }, h('span', { class: 'prog' }, h('span', { class: 'prog-fill', style: { width: `${total ? Math.round((done / total) * 100) : 0}%` } })), h('span', { class: 'small', text: `검사 ${done}/${total}` })),
      h('div', { class: 'set-chips' }, list.slice().sort((a, b) => a.ban - b.ban).map((g) => h('a', { class: 'chip', href: `#/t/g/${g.id}`, text: `${g.grade}-${g.ban} ${g.members.filter((m) => m.card && !m.left).length}/${g.size}` }))),
      h('div', { class: 'cc-btns' }, linkBtn('링크 모음', `#/t/set/${s.id}`, 'btn-line btn-sm'), btn('모든 반 안내문', () => allNoticeSheet(list.slice().sort((a, b) => a.ban - b.ban)), 'btn-line btn-sm')));
  };
  const semBlock = (k, i) => {
    const [y, s] = k.split('|'); const list = bySem.get(k);
    const sets = new Map(); const singles = [];
    for (const g of list) { if (g.set && g.set.id) { if (!sets.has(g.set.id)) sets.set(g.set.id, []); sets.get(g.set.id).push(g); } else singles.push(g); }
    const cards = [...singles.map(card), ...[...sets.values()].map((l) => (l.length > 1 ? setCard(l) : card(l[0])))];
    const inner = h('div', { class: 'gather-grid' }, cards);
    return i === 0 ? h('section', { class: 'sem' }, h('h2', { class: 'mini-title', text: `${y}학년도 ${SEM_LABEL[s] || ''}` }), inner)
      : h('details', { class: 'sem' }, h('summary', { text: `${y}학년도 ${SEM_LABEL[s] || ''} (모임 ${list.length}개)` }), inner);
  };
  page('page-teacher wrap-wide',
    h('div', { class: 'head-row' },
      h('div', {}, h('p', { class: 'eyebrow-name', text: `${nim(T.name)} · ${T.school}` }), h('h1', { class: 'page-title', text: '내 모임' })),
      h('div', { class: 'btn-row-tight' }, linkBtn('새 모임', '#/t/new', 'btn-board'), linkBtn('여러 반 한꺼번에', '#/t/new?many=1', 'btn-line'))),
    moved && moved.moved.length ? h('p', { class: 'callout-lite', text: `1.2에서 만든 ${moved.sets.length ? `'${moved.sets.join("', '")}' ` : ''}반 ${moved.moved.length}개를 모임으로 옮겼어요. 링크와 입장 코드는 그대로 열려요.` }) : null,
    localNote(),
    gs.length ? semKeys.map(semBlock) : h('div', { class: 'empty-card' },
      h('p', { text: '아직 모임이 없어요. 모임을 만들면 학생들이 들어올 링크가 생기고, 한 번 검사한 학생은 학생 명부에 남아 다음 모임에도 그대로 쓸 수 있어요.' }),
      h('div', { class: 'btn-col' }, linkBtn('모임 하나 만들기', '#/t/new', 'btn-board'), linkBtn('여러 반 한꺼번에', '#/t/new?many=1', 'btn-line'))),
    AI.statusBox({ title: 'AI 풀이 (선택)', cls: 'key-card ai-status', desc: '조를 짠 뒤 "이 조는 이렇게 역할을 나누면 좋아요" 같은 설명과, 학생마다 점수 조합에 맞춘 풀이를 Claude가 더 써 줘요. 선생님의 Anthropic API 키가 있어야 하고, 학생 이름은 보내지 않아요.' }));
}

// ====================================================================== 선생님: 새 모임
async function pickFromRosterSheet(title, preset, onDone, { exclude = [] } = {}) {
  const lines = (await store.getRoster()).filter((l) => !l.hidden && !l.left && !exclude.includes(l.pid));
  const chosen = new Set(preset || []);
  const yr = yearNow();
  let onlyThisYear = true, q = '';
  const list = h('div', { class: 'pick-list' });
  const foot = h('p', { class: 'pick-foot' });
  const search = h('input', { class: 'field', type: 'search', placeholder: '이름이나 학번으로 찾기', 'aria-label': '찾기' });
  search.addEventListener('input', () => { q = search.value.trim(); draw(); });
  const draw = () => {
    const vis = lines.filter((l) => (!onlyThisYear || store.gradYearOf(l) >= yr) && (!q || l.name.includes(q) || `${l.grade}-${l.ban}-${l.no}`.includes(q) || `${l.grade}${l.ban}${String(l.no).padStart(2, '0')}`.includes(q)));
    const byHome = new Map(); for (const l of vis) { const k = l.grade ? `${l.grade}학년 ${l.ban}반` : '학번 없음'; if (!byHome.has(k)) byHome.set(k, []); byHome.get(k).push(l); }
    put(list, vis.length ? [...byHome].map(([k, ls]) => h('div', { class: 'pick-group' },
      h('div', { class: 'pick-head' }, h('strong', { text: k }), btn(ls.every((l) => chosen.has(l.pid)) ? '이 반 모두 빼기' : '이 반 모두', () => { const all = ls.every((l) => chosen.has(l.pid)); ls.forEach((l) => (all ? chosen.delete(l.pid) : chosen.add(l.pid))); draw(); }, 'btn-text small')),
      ls.map((l) => h('label', { class: 'pick-row' },
        h('input', { type: 'checkbox', checked: chosen.has(l.pid) ? true : null, onchange: (e) => { if (e.target.checked) chosen.add(l.pid); else chosen.delete(l.pid); drawFoot(); } }),
        h('span', { class: 'pick-no', text: `${l.grade}-${l.ban}-${l.no}` }), h('span', { class: 'pick-name', text: l.name }), h('span', { class: statusClass(l), text: statusText(l) })))))
      : h('p', { class: 'muted', text: lines.length ? '찾는 학생이 없어요.' : '명부에 아직 학생이 없어요. 모임 링크로 학생이 들어오면 명부에 쌓여요.' }));
    drawFoot();
  };
  const drawFoot = () => { const n = chosen.size, none = lines.filter((l) => chosen.has(l.pid) && !l.card).length; foot.textContent = `고른 학생 ${n}명${none ? ` (검사 전 ${none}명)` : ''}`; };
  const s = openSheet(title,
    h('div', { class: 'pick-tools' }, search, seg('범위', [['y', '올해 학생'], ['all', '모든 해']], 'y', (v) => { onlyThisYear = v === 'y'; draw(); })),
    list,
    h('div', { class: 'pick-bar' }, foot, btn('넣기', () => { s.close(); onDone([...chosen]); }, 'btn-board')));
  draw();
}
function pasteSheet(title, onDone, defaults = {}) {
  const area = h('textarea', { class: 'field', rows: '8', placeholder: '예)\n20103\t김가람\n2-3-8 박지우\n2\t3\t11\t이서윤' });
  const err = h('p', { class: 'err', role: 'alert' });
  const s = openSheet(title,
    h('p', { class: 'muted small', text: '나이스나 엑셀에서 학번과 이름 칸을 복사해 그대로 붙여 넣어요. 명부에 있는 학생은 그대로 넣고, 없는 학생은 이름만 넣어 둬요. 이름만 넣은 학생이 링크로 같은 학번·이름으로 들어오면 저절로 이어져요.' }),
    area, err,
    h('div', { class: 'btn-col' }, btn('맞춰서 넣기', async (e) => {
      const rows = store.parseRows(area.value, defaults);
      if (!rows.length) { err.textContent = '학번과 이름을 찾지 못했어요. 한 줄에 한 학생씩 붙여 넣어 주세요.'; return; }
      e.currentTarget.disabled = true;
      try { const r = await store.matchRows(rows.map((x) => ({ ...x, year: defaults.year || yearNow() }))); s.close(); toast(`${r.pids.length}명을 넣었어요${r.created ? ` (이름만 ${r.created}명)` : ''}`); onDone(r.pids); }
      catch (x) { err.textContent = x.message; e.currentTarget.disabled = false; }
    }, 'btn-board')));
  area.focus();
}
async function fromGatheringSheet(onDone, exceptId) {
  const gs = (await store.listGatherings()).filter((g) => g.id !== exceptId);
  const s = openSheet('지난 모임에서 가져오기',
    gs.length ? h('div', { class: 'pick-list' }, gs.map((g) => h('button', { type: 'button', class: 'pick-row pick-gather', onclick: () => { s.close(); onDone(g.members.filter((m) => !m.missing).map((m) => m.pid), g); } },
      h('strong', { text: g.title }), h('span', { class: 'small muted', text: `${g.year}학년도 ${SEM_LABEL[g.semester] || ''} · ${g.members.filter((m) => !m.missing).length}명` }))))
      : h('p', { class: 'muted', text: '아직 다른 모임이 없어요.' }));
}
async function viewNewGathering(ctx) {
  if (ctx.query.get('many')) { viewNewSet(ctx); return; }
  document.title = `새 모임 | ${APP}`;
  await tdata();
  const from = ctx.query.get('from');
  const st = { title: '', year: yearNow(), semester: semNow(), kind: 'mixed', grade: 2, ban: 1, size: 30, pids: [], from: null, together: [] };
  if (from) { try { const og = await store.getGathering(from); st.pids = og.members.filter((m) => !m.missing && !m.left).map((m) => m.pid); st.title = `${og.title}`; st.kind = og.kind; st.grade = og.grade; st.ban = og.ban; st.size = og.size; st.together = og.together || []; st.from = og.id; st.year = yearNow(); st.semester = semNow(); } catch { /* 무시 */ } }
  if (!ctx.alive()) return;
  const title = h('input', { class: 'field', maxlength: '40', placeholder: '예: 2학년 3반, 생명과학Ⅱ A반, 과학 축제 부스', value: st.title });
  const picked = h('p', { class: 'summary-line' });
  const drawPicked = () => { picked.textContent = st.pids.length ? `고른 학생 ${st.pids.length}명` : '아직 고른 학생이 없어요. 지금 안 넣어도 돼요. 링크로 들어오는 학생은 저절로 이 모임에 들어와요.'; };
  const gradeSel = numSelect('학년', 6, st.grade); gradeSel.addEventListener('change', () => { st.grade = +gradeSel.value; });
  const banSel = numSelect('반', 30, st.ban); banSel.addEventListener('change', () => { st.ban = +banSel.value; });
  const oneRow = h('div', { class: 'grid2', hidden: st.kind !== 'one' ? true : null }, h('div', {}, h('span', { class: 'label', text: '학년' }), gradeSel), h('div', {}, h('span', { class: 'label', text: '반' }), banSel));
  const sizeIn = h('input', { class: 'field field-num', type: 'number', inputmode: 'numeric', min: '2', max: '60', value: String(st.size), 'aria-label': '인원' });
  sizeIn.addEventListener('change', () => { st.size = Math.max(2, Math.min(60, +sizeIn.value || 30)); sizeIn.value = String(st.size); });
  const err = h('p', { class: 'err', role: 'alert' });
  const make = btn('만들기', async () => {
    err.textContent = '';
    if (!title.value.trim()) { err.textContent = '모임 이름을 적어 주세요.'; title.focus(); return; }
    make.disabled = true;
    try {
      const g = await store.createGathering({ title: title.value.trim(), year: st.year, semester: st.semester, kind: st.kind, grade: st.kind === 'one' ? st.grade : 0, ban: st.kind === 'one' ? st.ban : 0, size: st.size, perGroup: (TD.data.last || {}).perGroup || 4, mode: (TD.data.last || {}).mode || 'more', activity: (TD.data.last || {}).activity || 'general', pids: st.pids, together: st.together, from: st.from });
      toast('모임을 만들었어요'); go(`/t/g/${g.id}`);
    } catch (x) { err.textContent = x.message; make.disabled = false; }
  }, 'btn-board btn-wide');
  drawPicked();
  page('page-teacher wrap',
    h('a', { class: 'back', href: '#/t', text: '내 모임' }),
    h('h1', { class: 'page-title', text: '새 모임' }),
    h('p', { class: 'muted', text: '모임은 이번 학기에 함께 조를 짤 학생 묶음이에요. 모임 하나에서 활동마다 조를 여러 번 짤 수 있어요.' }),
    h('section', { class: 'step-card' },
      h('label', { class: 'label' }, '이름 ', h('span', { class: 'hint', text: '학생에게도 보여요' })), title,
      h('div', { class: 'grid2' },
        h('div', {}, h('span', { class: 'label', text: '학년도' }), yearSelect(st.year, (v) => { st.year = v; })),
        h('div', {}, h('span', { class: 'label', text: '학기' }), seg('학기', [['1', '1학기'], ['2', '2학기'], ['all', '1년 내내']], st.semester, (v) => { st.semester = v; }))),
      h('span', { class: 'label', text: '학생들의 반' }),
      seg('학생들의 반', [['mixed', '여러 반이 섞여요'], ['one', '한 반이에요']], st.kind, (v) => { st.kind = v; oneRow.hidden = v !== 'one'; }),
      h('p', { class: 'fine', text: '여러 반이면 학생이 들어올 때 학년·반·번호를 고르고, 한 반이면 번호만 골라요.' }),
      oneRow,
      h('label', { class: 'label' }, '인원 ', h('span', { class: 'hint', text: '번호를 고를 수 있는 끝 번호' })), h('span', { class: 'num-row' }, sizeIn, h('span', { text: '명' }))),
    h('section', { class: 'step-card' },
      h('h2', { class: 'mini-title', text: '학생 넣기' }),
      h('div', { class: 'btn-row-tight' },
        btn('지난 모임에서 가져오기', () => fromGatheringSheet((pids, og) => { st.pids = [...new Set([...st.pids, ...pids])]; if (!title.value.trim()) title.value = og.title; st.together = og.together || []; drawPicked(); }), 'btn-line btn-sm'),
        btn('명부에서 고르기', () => pickFromRosterSheet('명부에서 고르기', st.pids, (pids) => { st.pids = pids; drawPicked(); }), 'btn-line btn-sm'),
        btn('명단 붙여 넣기', () => pasteSheet('명단 붙여 넣기', (pids) => { st.pids = [...new Set([...st.pids, ...pids])]; drawPicked(); }, { year: st.year, grade: st.kind === 'one' ? st.grade : 0, ban: st.kind === 'one' ? st.ban : 0 }), 'btn-line btn-sm')),
      picked),
    err, make,
    h('p', { class: 'fine after' }, '같은 학년 여러 반을 한꺼번에 만들려면 ', h('a', { href: '#/t/new?many=1', text: '여러 반 한꺼번에' }), '.'));
  title.focus();
}

// ====================================================================== 선생님: 여러 반 한꺼번에(1.2 새 학년 만들기)
async function viewNewSet() {
  document.title = `여러 반 한꺼번에 | ${APP}`;
  const T = store.teacher();
  const st = { year: yearNow(), semester: semNow(), grade: 1, activity: 'general', count: 8, base: 24, perGroup: 4, modeAll: 'more', classes: [] };
  const sync = () => { const old = st.classes; st.classes = Array.from({ length: st.count }, (_, i) => old[i] || { no: i + 1, size: st.base, mode: st.modeAll, custom: null }); };
  sync();
  const ed = rowsEditor(st);
  const pasteArea = h('textarea', { class: 'field', rows: '3', placeholder: '예: 17 18 17 16 17 18 …  (엑셀 한 줄이나 한 열을 그대로 붙여 넣어도 돼요)' });
  const countStep = stepper(st.count, 1, store.LIMITS.classes, (v) => { st.count = v; sync(); ed.draw(); }, '학급 수');
  const applyPaste = () => {
    const nums = (pasteArea.value.match(/\d+/g) || []).map(Number).filter((x) => x >= 2 && x <= store.LIMITS.classSize);
    if (!nums.length) { toast('숫자를 찾지 못했어요'); return; }
    st.count = Math.min(store.LIMITS.classes, nums.length); countStep.setValue(st.count);
    st.classes = nums.slice(0, st.count).map((n, i) => ({ no: i + 1, size: n, mode: st.modeAll, custom: null }));
    ed.draw(); toast(`${st.count}개 반 인원을 넣었어요`);
  };
  const baseIn = h('input', { class: 'field field-num', type: 'number', inputmode: 'numeric', min: '2', max: String(store.LIMITS.classSize), value: String(st.base), 'aria-label': '기본 인원' });
  baseIn.addEventListener('change', () => { st.base = Math.max(2, Math.min(store.LIMITS.classSize, Math.floor(+baseIn.value || 0))); baseIn.value = String(st.base); st.classes.forEach((c) => { c.size = st.base; if (c.mode === 'custom') { c.custom = null; c.mode = st.modeAll; } }); ed.draw(); });
  const perStep = stepper(st.perGroup, store.LIMITS.perGroupMin, store.LIMITS.perGroupMax, (v) => { st.perGroup = v; st.classes.forEach((c) => { if (c.mode === 'custom') { c.mode = st.modeAll; c.custom = null; } }); ed.draw(); }, '조별 인원');
  const modeAll = seg('나머지 처리', [['more', '조 하나 더'], ['fewer', '조 수 그대로']], st.modeAll, (v) => { st.modeAll = v; st.classes.forEach((c) => { if (c.mode !== 'custom') c.mode = v; }); ed.draw(); });
  const title = h('input', { class: 'field', maxlength: '24', placeholder: '예: 생명과학 실험 조' });
  const err = h('p', { class: 'err', role: 'alert' });
  const make = btn('반 만들고 링크 받기', async () => {
    err.textContent = '';
    const bad = ed.firstBad();
    if (bad) { err.textContent = `${bad.no}반은 조 인원의 합이 반 인원과 맞지 않아요.`; return; }
    make.disabled = true;
    try {
      const r = await store.createSet({ year: st.year, semester: st.semester, grade: st.grade, title: title.value, perGroup: st.perGroup, activity: st.activity, classes: st.classes.map((c) => ({ no: c.no, size: c.size, mode: c.mode, sizes: ed.sizesOf(c) })) });
      await store.saveTeacherData((d) => { d.last = { ...(d.last || {}), perGroup: st.perGroup, mode: st.modeAll, activity: st.activity }; });
      toast(`${st.classes.length}개 반을 만들었어요`);
      go(`/t/set/${r.set.id}`);
    } catch (x) { err.textContent = x.message; make.disabled = false; }
  }, 'btn-board btn-wide');
  page('page-teacher wrap',
    h('a', { class: 'back', href: '#/t', text: '내 모임' }),
    h('h1', { class: 'page-title', text: '여러 반 한꺼번에' }),
    h('p', { class: 'muted', text: `${T.school}의 같은 학년 여러 반을 한꺼번에 만들어요. 반마다 모임 하나와 링크·입장 코드가 생겨요. 인원과 조는 만든 뒤에도 고칠 수 있어요.` }),
    h('section', { class: 'step-card' },
      h('h2', { class: 'step-title' }, h('span', { class: 'step-no', text: '1' }), '어느 학년인가요'),
      h('div', { class: 'grid2' },
        h('div', {}, h('span', { class: 'label', text: '학년도' }), yearSelect(st.year, (v) => { st.year = v; })),
        h('div', {}, h('span', { class: 'label', text: '학기' }), seg('학기', [['1', '1학기'], ['2', '2학기'], ['all', '1년 내내']], st.semester, (v) => { st.semester = v; }))),
      h('span', { class: 'label', text: '학년' }), seg('학년', [[1, '1학년'], [2, '2학년'], [3, '3학년']], st.grade, (v) => { st.grade = v; }),
      h('label', { class: 'label' }, '이름표 ', h('span', { class: 'hint', text: '없어도 돼요' })), title,
      h('span', { class: 'label', text: '처음 짤 조는 어떤 활동인가요' }),
      activityPicker(st.activity, (v) => { st.activity = v; })),
    h('section', { class: 'step-card' },
      h('h2', { class: 'step-title' }, h('span', { class: 'step-no', text: '2' }), '반은 몇 개, 몇 명인가요'),
      h('div', { class: 'grid2' },
        h('div', {}, h('span', { class: 'label', text: '학급 수' }), countStep),
        h('div', {}, h('span', { class: 'label', text: '반 인원(기본값)' }), h('span', { class: 'num-row' }, baseIn, h('span', { text: '명' })))),
      h('details', { class: 'paste' }, h('summary', { text: '반별 인원을 엑셀에서 붙여 넣기' }), pasteArea, btn('붙여 넣은 인원 적용', applyPaste, 'btn-line btn-sm'))),
    h('section', { class: 'step-card' },
      h('h2', { class: 'step-title' }, h('span', { class: 'step-no', text: '3' }), '몇 명씩 조를 짤까요'),
      h('div', { class: 'grid2' },
        h('div', {}, h('span', { class: 'label', text: '조별 인원' }), perStep),
        h('div', {}, h('span', { class: 'label', text: '딱 나눠지지 않을 때' }), modeAll)),
      h('p', { class: 'fine', text: '예를 들어 17명을 4명씩 나누면 "조 하나 더"는 4·4·3·3·3, "조 수 그대로"는 5·4·4·4가 돼요. 반마다 다르게 고르거나 직접 고칠 수도 있어요.' }),
      h('h3', { class: 'mini-title', text: '반마다 조 인원 확인' }),
      ed.box, ed.summary),
    err, make);
  ed.draw();
}

// ====================================================================== 선생님: 링크 모음(여러 반 묶음)
async function viewSet(ctx, setId) {
  await tdata();
  const gs = (await store.listGatherings()).filter((g) => g.set && g.set.id === setId).sort((a, b) => a.ban - b.ban);
  if (!ctx.alive()) return;
  if (!gs.length) { emptyState('묶음을 찾을 수 없어요', '지워졌거나 주소가 잘못됐어요.', [linkBtn('내 모임', '#/t')]); return; }
  const s = gs[0].set;
  document.title = `${s.title} 링크 모음 | ${APP}`;
  const all = gs.map((g) => `[${g.title}] ${doorUrl(g.door)}`).join('\n');
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: '#/t', text: '내 모임' }),
    h('div', { class: 'head-row' },
      h('div', {}, h('p', { class: 'eyebrow-name', text: `${gs[0].year}학년도 ${SEM_LABEL[gs[0].semester] || ''}` }), h('h1', { class: 'page-title', text: `${s.title} 링크 모음` })),
      h('div', { class: 'btn-row-tight' },
        btn('전체 링크 복사', () => copyWithToast(all, `${gs.length}개 반 링크를 복사했어요`), 'btn-board btn-sm'),
        btn('모든 반 안내문', () => allNoticeSheet(gs), 'btn-line btn-sm'))),
    h('p', { class: 'muted small', text: '반마다 링크나 안내문을 반 단체 대화방에 올려 주세요. 이미 검사한 학생은 로그인만 하면 돼요.' }),
    localNote(),
    h('div', { class: 'class-grid' }, gs.map((g) => {
      const done = g.members.filter((m) => m.card && !m.left).length;
      const pct = g.size ? Math.round((done / g.size) * 100) : 0;
      return h('div', { class: 'class-card' },
        h('div', { class: 'cc-top' }, h('span', { class: 'plate-num', text: `${g.grade}-${g.ban}` }),
          h('span', { class: 'cc-info' }, h('strong', { text: `${g.ban}반` }), h('span', { class: 'small muted', text: `${g.size}명` })),
          (g.plans || []).some((p) => p.state === 'live') ? h('span', { class: 'badge badge-pub', text: '공개 중' }) : (g.open === false ? h('span', { class: 'badge', text: '마감' }) : null)),
        h('div', { class: 'cc-prog' }, h('span', { class: 'prog' }, h('span', { class: 'prog-fill', style: { width: `${pct}%` } })), h('span', { class: 'small', text: `검사 ${done}/${g.size}` })),
        h('p', { class: 'cc-code' }, '입장 코드 ', h('strong', { text: g.door })),
        h('div', { class: 'cc-btns' },
          btn('링크', () => copyWithToast(doorUrl(g.door), `${g.ban}반 링크를 복사했어요`), 'btn-line btn-sm'),
          btn('안내문', () => noticeSheet(g), 'btn-line btn-sm'),
          btn('QR', () => showQr(g), 'btn-line btn-sm'),
          linkBtn('열기', `#/t/g/${g.id}`, 'btn-board btn-sm')));
    })));
}

// ====================================================================== 선생님: 모임(조 편성 · 학생)
function sizesSheet(g, plan, P, done) {
  const st = { single: true, perGroup: plan.perGroup || g.perGroup || 4, modeAll: plan.mode === 'fewer' ? 'fewer' : 'more', classes: [{ no: 0, label: '이번 조', size: P.length, mode: plan.mode === 'custom' && !(plan.sizes && sum(plan.sizes) === P.length) ? 'more' : (plan.mode || 'more'), custom: plan.mode === 'custom' && plan.sizes && sum(plan.sizes) === P.length ? plan.sizes.slice() : null }] };
  const ed = rowsEditor(st);
  const perStep = stepper(st.perGroup, store.LIMITS.perGroupMin, store.LIMITS.perGroupMax, (v) => { st.perGroup = v; st.classes[0].mode = st.classes[0].mode === 'custom' ? 'more' : st.classes[0].mode; st.classes[0].custom = null; ed.draw(); }, '조별 인원');
  const s = openSheet('조 인원',
    h('div', {}, h('span', { class: 'label', text: '조별 인원' }), perStep),
    ed.box, ed.summary,
    h('div', { class: 'btn-col' }, btn('이 인원으로', () => {
      const bad = ed.firstBad(); if (bad) { toast('조 인원의 합이 학생 수와 맞지 않아요'); return; }
      const c = st.classes[0]; s.close(); done({ perGroup: st.perGroup, mode: c.mode, sizes: c.mode === 'custom' ? ed.sizesOf(c) : null });
    }, 'btn-board')));
  ed.draw();
}
/** 새 조 짜기 시트 → 안 세 개를 계산해 조 편성 화면으로 */
async function newPlanSheet(g0) {
  await tdata();
  let g = g0.members ? g0 : await store.getGathering(g0.id);
  const last = (g.plans || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')))[0];
  const d = { activity: (last && last.activity) || g.activity || 'general', perGroup: (last && last.perGroup) || g.perGroup || 4, mode: (last && last.mode !== 'custom' && last.mode) || g.mode || 'more', sizes: null, away: [], nocard: 'spread', avoid: true };
  const titleOf = (act) => { const base = `${ACTIVITY[act].label} 조`; const names = new Set((g.plans || []).map((p) => p.title)); if (!names.has(base)) return base; let i = 2; while (names.has(`${base} ${i}`)) i++; return `${base} ${i}`; };
  const title = h('input', { class: 'field', maxlength: '24', value: titleOf(d.activity) });
  let titleTouched = false; title.addEventListener('input', () => { titleTouched = true; });
  const others = (g.plans || []).filter((p) => p.groups && p.state !== 'draft');
  const sizeLine = h('p', { class: 'summary-line' });
  const awayLine = h('p', { class: 'small muted' });
  const P = () => peopleOf(g, { away: d.away, nocard: d.nocard });
  const drawSize = () => { const n = P().length; const sz = planSizes(n, d); sizeLine.textContent = `${n}명 → ${sizesLabel(sz)}`; awayLine.textContent = d.away.length ? `이번에 빠지는 학생 ${d.away.length}명` : '이번에 빠지는 학생 없음'; };
  const noCardN = g.members.filter((m) => !m.missing && !m.card).length;
  const s = openSheet(`새 조 짜기 — ${g.title}`,
    h('span', { class: 'label', text: '활동' }),
    activityPicker(d.activity, (v) => { d.activity = v; if (!titleTouched) title.value = titleOf(v); }),
    h('label', { class: 'label' }, '이름 ', h('span', { class: 'hint', text: '학생에게도 보여요' })), title,
    h('div', { class: 'plan-sizes' }, sizeLine, btn('인원 고치기', () => sizesSheet(g, d, P(), (r) => { Object.assign(d, r); drawSize(); }), 'btn-text small')),
    h('div', { class: 'plan-sizes' }, awayLine, btn('고르기', () => pickMembersSheet(g, '이번에 빠지는 학생', d.away, (pids) => { d.away = pids; drawSize(); }), 'btn-text small')),
    noCardN ? h('div', {}, h('span', { class: 'label', text: `검사 전 학생 ${noCardN}명` }), seg('검사 전 학생', [['spread', '결 없이 여러 조에 고르게'], ['skip', '이번엔 빼기']], d.nocard, (v) => { d.nocard = v; drawSize(); })) : null,
    others.length ? h('label', { class: 'check-row' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { d.avoid = e.target.checked; } }), h('span', { text: '지난 조 편성과 되도록 다른 친구와 묶기' })) : null,
    h('div', { class: 'btn-col' }, btn('조 짜기', async (e) => {
      const people = P();
      if (people.length < 2) { toast('조를 짤 학생이 두 명 넘게 있어야 해요'); return; }
      e.currentTarget.disabled = true;
      const plan = { plid: rid8(), title: title.value.trim() || titleOf(d.activity), activity: d.activity, perGroup: d.perGroup, mode: d.mode, sizes: d.sizes, away: d.away, nocard: d.nocard, prefs: { avoid: d.avoid, home: 'mix' }, locked: {}, groups: null, state: 'draft', seed: Math.floor(Math.random() * 1e6) + 1, names: {}, createdAt: new Date().toISOString(), until: g.until };
      const opts = makePlans(people, planSizes(people.length, plan), rulesFor(g, plan, people), { count: 3, seed: plan.seed, activity: plan.activity, prefs: prefsFor(g, plan, people) });
      plan.groups = opts[0].groups.map((x) => x.slice());
      g.plans = [...(g.plans || []), plan];
      try { await store.savePlans(g); await store.saveTeacherData((x) => { x.last = { ...(x.last || {}), perGroup: d.perGroup, mode: d.mode === 'custom' ? 'more' : d.mode, activity: d.activity }; }); }
      catch (x) { if (!staleAware(x)) toast(x.message); return; }
      s.close(); go(`/t/plan/${g.id}/${plan.plid}?fresh=1`);
    }, 'btn-board')));
  drawSize();
}
const rid8 = () => Array.from({ length: 8 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(Math.random() * 32)]).join('');
function pickMembersSheet(g, title, preset, onDone) {
  const chosen = new Set(preset || []);
  const s = openSheet(title,
    h('div', { class: 'pick-list' }, g.members.filter((m) => !m.missing).map((m) => h('label', { class: 'pick-row' },
      h('input', { type: 'checkbox', checked: chosen.has(m.pid) ? true : null, onchange: (e) => { if (e.target.checked) chosen.add(m.pid); else chosen.delete(m.pid); } }),
      h('span', { class: 'pick-no', text: mLabel(m, g) }), h('span', { class: 'pick-name', text: m.name })))),
    h('div', { class: 'pick-bar' }, h('span'), btn('정하기', () => { s.close(); onDone([...chosen]); }, 'btn-board')));
}
async function viewGathering(ctx, id) {
  await tdata();
  let g = await store.getGathering(id, { fresh: ctx.query.get('fresh') === '1' });
  if (!ctx.alive()) return;
  document.title = `${g.title} | ${APP}`;
  const real = () => g.members.filter((m) => !m.missing);
  let tab = ctx.query.get('tab') || ((g.plans || []).length ? 'plans' : 'students');
  const body = h('div', { class: 'class-body' });
  const reload = async (fresh = false) => { g = await store.getGathering(id, { fresh }); };
  const doneN = () => real().filter((m) => m.card && !m.left).length;

  const drawPlans = () => {
    const plans = (g.plans || []).slice().sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    put(body,
      h('div', { class: 'btn-row-tight' }, btn('＋ 새 조 짜기', () => newPlanSheet(g), doneN() >= 2 ? 'btn-board' : 'btn-line', { disabled: real().length < 2 ? true : null }),
        real().length < 2 ? h('span', { class: 'small muted', text: '학생이 두 명 넘게 모이면 조를 짤 수 있어요.' }) : null),
      plans.length ? h('div', { class: 'plan-list' }, plans.map((p) => {
        const changed = p.savedAt ? real().filter((m) => m.card && m.card.createdAt > p.savedAt && (p.groups || []).some((x) => x.includes(m.pid))).length : 0;
        const st = { draft: '짜는 중', set: '정함', live: '공개 중' }[p.state] || '';
        return h('div', { class: 'plan-card' },
          h('div', { class: 'gc-top' }, h('strong', { text: p.title }), h('span', { class: `pstate pstate-${p.state}`, text: st })),
          h('p', { class: 'small muted', text: `${ACTIVITY[p.activity] ? ACTIVITY[p.activity].label : ''} · ${(p.groups || []).length}개 조 · ${md(p.savedAt || p.createdAt)}` }),
          changed ? h('p', { class: 'small callout-mini', text: `조를 정한 뒤 결이 바뀐 학생이 ${changed}명 있어요.` }) : null,
          h('div', { class: 'cc-btns' },
            linkBtn('열기', `#/t/plan/${g.id}/${p.plid}`, 'btn-board btn-sm'),
            p.groups ? linkBtn('칠판 화면', `#/t/print/${g.id}/${p.plid}?big=1`, 'btn-line btn-sm') : null,
            btn('그대로 복사', async () => {
              const np = { ...JSON.parse(JSON.stringify(p)), plid: rid8(), title: `${p.title} 복사`, state: p.groups ? 'set' : 'draft', teams: 0, createdAt: new Date().toISOString(), savedAt: new Date().toISOString() };
              g.plans = [...g.plans, np]; try { await store.savePlans(g); toast('복사했어요'); drawPlans(); } catch (x) { if (!staleAware(x)) toast(x.message); }
            }, 'btn-text small'),
            btn('지우기', () => {
              const sh = openSheet(`${p.title} 지우기`, h('p', { text: p.state === 'live' ? '공개 중인 조예요. 지우면 학생 화면에서도 사라져요.' : '이 조 편성을 지워요. 되돌릴 수 없어요.' }),
                h('div', { class: 'btn-col' }, btn('지우기', async () => {
                  try { if (p.state === 'live') g = await store.publishPlan(g, p.plid, false); g.plans = g.plans.filter((x) => x.plid !== p.plid); await store.savePlans(g); sh.close(); toast('지웠어요'); drawPlans(); } catch (x) { if (!staleAware(x)) toast(x.message); }
                }, 'btn-danger'), btn('그만두기', () => sh.close(), 'btn-line')));
            }, 'btn-text small danger-text')));
      })) : h('div', { class: 'empty-card' }, h('p', { text: '아직 짠 조가 없어요. "새 조 짜기"를 누르면 활동에 맞춰 안 세 개를 바로 짜 드려요.' })));
  };

  let picking = false; const picked = new Set();
  let live = null;
  const drawStudents = () => {
    const ms = real();
    const notyet = ms.filter((m) => !m.card && !m.left);
    const dup = new Map(); for (const m of ms) { const k = `${m.grade}-${m.ban}-${m.no}`; if (!m.no) continue; dup.set(k, [...(dup.get(k) || []), m]); }
    const dups = [...dup.values()].filter((x) => x.length > 1);
    const row = (m) => h(picking ? 'label' : 'button', { type: picking ? null : 'button', class: `roster-row${m.left ? ' is-left' : ''}`, onclick: picking ? null : () => studentSheet(m, { g, onChange: async () => { await reload(); drawStudents(); } }) },
      picking ? h('input', { type: 'checkbox', checked: picked.has(m.pid) ? true : null, onchange: (e) => { if (e.target.checked) picked.add(m.pid); else picked.delete(m.pid); } }) : null,
      h('span', { class: 'rr-no', text: mLabel(m, g) }), h('span', { class: 'rr-name', text: m.name }),
      m.kind === 'demo' ? h('span', { class: 'badge', text: '가상' }) : null,
      h('span', { class: statusClass(m), text: statusText(m) }));
    put(body,
      h('div', { class: 'door-box' },
        h('div', { class: 'btn-row-tight' },
          btn('링크 복사', () => copyWithToast(doorUrl(g.door), '링크를 복사했어요'), 'btn-board btn-sm'),
          btn('안내문', () => noticeSheet(g), 'btn-line btn-sm'),
          btn('QR', () => showQr(g), 'btn-line btn-sm'),
          btn(g.open === false ? '모집 다시 열기' : '모집 마감하기', async () => { try { g = await store.setDoorOpen(g, g.open === false); await reload(); toast(g.open === false ? '마감했어요' : '다시 열었어요'); drawStudents(); } catch (x) { if (!staleAware(x)) toast(x.message); } }, 'btn-line btn-sm'),
          btn(live ? '새로 읽기 멈추기' : '들어오는 학생 지켜보기', () => { if (live) stopLive(); else startLive(); drawStudents(); }, 'btn-text small')),
        h('p', { class: 'small muted' }, `입장 코드 `, h('strong', { text: g.door }), ` · ${g.open === false ? '모집 마감' : '받는 중'} · 이미 검사한 학생은 로그인만 하면 돼요(검사를 다시 하지 않아요).`),
        notyet.length ? h('p', { class: 'small warn-line', text: `아직 ${notyet.length}명: ${notyet.slice(0, 6).map((m) => `${mLabel(m, g)} ${m.name}(${statusText(m)})`).join(' · ')}${notyet.length > 6 ? ' …' : ''}` }) : null),
      dups.length ? h('p', { class: 'warn-line', text: `같은 번호에 두 학생이 있어요: ${dups.map((x) => `${mLabel(x[0], g)} ${x.map((m) => m.name).join('·')}`).join(', ')}. 학생을 눌러 번호를 고치거나 이어 붙여 주세요.` }) : null,
      h('div', { class: 'btn-row-tight' },
        btn('명부에서 더 넣기', () => pickFromRosterSheet('명부에서 더 넣기', [], async (pids) => { g.pids = [...new Set([...g.pids, ...pids])]; g.out = (g.out || []).filter((p) => !pids.includes(p)); try { await store.saveGathering(g); await reload(); drawStudents(); toast(`${pids.length}명을 넣었어요`); } catch (x) { if (!staleAware(x)) toast(x.message); } }, { exclude: g.pids }), 'btn-line btn-sm'),
        btn('명단 붙여 넣기', () => pasteSheet('명단 붙여 넣기', async (pids) => { g.pids = [...new Set([...g.pids, ...pids])]; try { await store.saveGathering(g); await reload(true); drawStudents(); } catch (x) { if (!staleAware(x)) toast(x.message); } }, { year: g.year, grade: g.kind === 'one' ? g.grade : 0, ban: g.kind === 'one' ? g.ban : 0 }), 'btn-line btn-sm'),
        btn(picking ? '고르기 끝' : '고르기', () => { picking = !picking; picked.clear(); drawStudents(); }, 'btn-text small'),
        btn('새로 고침', async () => { await reload(true); drawStudents(); }, 'btn-text small')),
      picking ? h('div', { class: 'sel-bar' },
        btn('이 모임에서 빼기', async () => { if (!picked.size) return; g.pids = g.pids.filter((p) => !picked.has(p)); g.out = [...new Set([...(g.out || []), ...picked])]; try { await store.saveGathering(g); picking = false; await reload(); drawStudents(); toast('뺐어요. 학생 명부에는 그대로 있어요.'); } catch (x) { if (!staleAware(x)) toast(x.message); } }, 'btn-line btn-sm'),
        btn('다시 검사 부탁', () => { if (picked.size) askSheet([...picked], async () => { picking = false; await reload(true); drawStudents(); }); }, 'btn-line btn-sm')) : null,
      ms.length ? h('div', { class: 'roster-list' }, ms.map(row)) : h('div', { class: 'empty-card' }, h('p', { text: '아직 들어온 학생이 없어요. 링크나 QR을 학생들에게 나눠 주세요.' })),
      h('details', { class: 'more' }, h('summary', { text: '그 밖의 일' }),
        h('div', { class: 'btn-col' },
          btn('이름·학기 고치기', () => editGatheringSheet(g, async () => { await reload(); route(); }), 'btn-line'),
          linkBtn('이 학생들로 새 모임', `#/t/new?from=${g.id}`, 'btn-line'),
          btn('가상 학생으로 채우기(시험용)', async (e) => { e.currentTarget.disabled = true; const n = await store.fillDemo(g, (name, no) => randomCard(name, hashSeed(`${g.id}|${no}`))); await reload(true); toast(`가상 학생 ${n}명을 채웠어요`); drawStudents(); }, 'btn-line'),
          ms.some((m) => m.kind === 'demo') ? btn('가상 학생 모두 빼기', async () => { const n = await store.clearDemo(); await reload(true); toast(`가상 학생 ${n}명을 뺐어요`); drawStudents(); }, 'btn-line') : null,
          btn('모임 지우기', () => {
            const sh = openSheet(`${g.title} 지우기`, h('p', { text: `${g.title}과 조 편성 ${(g.plans || []).length}개, 공개한 조, 링크가 지워져요. 학생 명부의 학생과 학생 각자의 결은 그대로 남아요. 되돌릴 수 없어요.` }),
              h('div', { class: 'btn-col' }, btn('지우기', async () => { await store.deleteGathering(g); sh.close(); toast('지웠어요'); go('/t'); }, 'btn-danger'), btn('그만두기', () => sh.close(), 'btn-line')));
          }, 'btn-danger-line')),
        h('p', { class: 'fine', text: '가상 학생은 조 짜기를 미리 시험해 보라고 넣는 무작위 응답이에요. 실제로 쓰기 전에 "가상 학생 모두 빼기"로 정리해 주세요.' })));
  };
  // 링크를 띄워 둔 동안 들어오는 학생 새로 읽기(30초, 탭이 가려지면 멈춤, 10분 뒤 멈춤)
  let liveTimer = null, liveEnd = 0;
  const tick = async () => { if (document.hidden || Date.now() > liveEnd) { stopLive(); if (tab === 'students') drawStudents(); return; } try { await store.doorLines(g.door); await reload(); if (tab === 'students' && !picking) drawStudents(); } catch { /* 다음에 */ } };
  const startLive = () => { live = true; liveEnd = Date.now() + 10 * 60 * 1000; liveTimer = setInterval(tick, 30000); toast('30초마다 새로 읽어요. 10분 뒤 저절로 멈춰요.'); };
  const stopLive = () => { live = null; clearInterval(liveTimer); };
  onLeave(stopLive);

  const draw = (v) => { tab = v; if (v === 'plans') drawPlans(); else drawStudents(); };
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: g.set ? `#/t/set/${g.set.id}` : '#/t', text: g.set ? `${g.set.title} 링크 모음` : '내 모임' }),
    h('div', { class: 'head-row' },
      h('div', {}, h('p', { class: 'eyebrow-name', text: `${g.year}학년도 ${SEM_LABEL[g.semester] || ''} · ${g.kind === 'one' ? `${g.grade}학년 ${g.ban}반` : '여러 반'} · ${real().length}명 · 검사 끝 ${doneN()}` }),
        h('h1', { class: 'page-title', text: g.title }))),
    localNote(),
    tabs([{ id: 'plans', label: '조 편성' }, { id: 'students', label: '학생' }], tab, draw, 'tabs tabs-main'),
    body);
  draw(tab);
}
function editGatheringSheet(g, done) {
  const title = h('input', { class: 'field', maxlength: '40', value: g.title });
  let year = g.year, semester = g.semester;
  const sizeIn = h('input', { class: 'field field-num', type: 'number', min: '2', max: '60', value: String(g.size) });
  const s = openSheet('이름·학기 고치기',
    h('label', { class: 'label', text: '이름' }), title,
    h('div', { class: 'grid2' }, h('div', {}, h('span', { class: 'label', text: '학년도' }), yearSelect(year, (v) => { year = v; })), h('div', {}, h('span', { class: 'label', text: '학기' }), seg('학기', [['1', '1학기'], ['2', '2학기'], ['all', '1년 내내']], semester, (v) => { semester = v; }))),
    h('label', { class: 'label', text: '인원(끝 번호)' }), sizeIn,
    h('div', { class: 'btn-col' }, btn('저장', async () => {
      g.title = title.value.trim() || g.title; g.year = year; g.semester = semester; g.size = Math.max(2, Math.min(60, +sizeIn.value || g.size));
      g.until = semester === '1' ? `${year}-08-31T15:00:00.000Z` : `${year + 1}-02-28T15:00:00.000Z`;
      try { await store.saveGathering(g); await store.updateDoorInfo(g); s.close(); toast('고쳤어요'); done(); } catch (x) { if (!staleAware(x)) toast(x.message); }
    }, 'btn-board')));
}
function askSheet(pids, done) {
  const s = openSheet('다시 검사 부탁',
    h('p', { text: `${pids.length}명에게 다시 검사를 부탁해요. 학생이 모둠결에 들어오면 '선생님이 다시 검사를 부탁했어요'가 보여요. 다시 하기 전까지는 지금 결과로 조를 짜요. 결과는 학생마다 하나라서, 다시 하면 새 결과로 바뀌어요.` }),
    h('p', { class: 'fine', text: '부탁하는 이유는 학생에게 보이지 않아요. 이미 정한 조는 바뀌지 않아요.' }),
    h('div', { class: 'btn-col' }, btn('부탁하기', async () => {
      const n = await store.askRetest(pids, true); s.close();
      openSheet('부탁했어요',
        h('p', { text: `${n}명에게 부탁했어요. 아래 글을 단체 대화방에 올려 알려 주세요(이름은 넣지 않았어요).` }),
        h('pre', { class: 'notice-preview', text: '모둠결 검사를 한 번 더 부탁해요. 모둠결에 들어가서 \'다시 검사하기\'를 눌러 주세요. 지금 결이 그대로라고 느끼면 \'지금 결 그대로 둘게요\'를 눌러도 괜찮아요.' }),
        btn('글 복사', () => copyWithToast('모둠결 검사를 한 번 더 부탁해요. 모둠결에 들어가서 \'다시 검사하기\'를 눌러 주세요. 지금 결이 그대로라고 느끼면 \'지금 결 그대로 둘게요\'를 눌러도 괜찮아요.'), 'btn-line'));
      done && done();
    }, 'btn-board')));
}
/** 학생 한 명(선생님 시트) */
async function studentSheet(m, { g = null, onChange = () => {} } = {}) {
  const lines = await store.getRoster();
  const L = lines.find((x) => x.pid === m.pid) || m;
  const gs = (await store.listGatherings()).filter((x) => x.members.some((y) => y.pid === L.pid));
  const twins = lines.filter((x) => x.pid !== L.pid && x.kind !== 'demo' && store.normName(x.name) === store.normName(L.name) && x.grade === L.grade && x.ban === L.ban);
  const gIn = numSelect('학년', 6, L.grade), bIn = numSelect('반', 30, L.ban), nIn = numSelect('번호', 60, L.no);
  const nameIn = L.kind !== 'student' ? h('input', { class: 'field', maxlength: '12', value: L.name }) : null;
  const s = openSheet(`${L.grade ? `${L.grade}-${L.ban}-${L.no} ` : ''}${nim(L.name)}`,
    L.kind === 'hold' ? h('p', { class: 'muted', text: '아직 들어오지 않았어요. 링크로 같은 학번·이름으로 들어오면 이 자리로 이어져요.' })
      : L.left ? h('p', { class: 'callout-lite', text: '학생이 선생님 명부에서 나갔어요. 이름과 번호만 남아 있고 결은 보이지 않아요. 같은 링크로 다시 들어오면 이어져요.' })
        : L.card ? h('p', { class: 'muted' }, `결 이름: `, h('strong', { text: nameOf(L.card).full }), ` · ${statusText(L)}`) : h('p', { class: 'muted', text: '들어와서 아직 검사 중이에요.' }),
    gs.length ? h('p', { class: 'small', text: `들어 있는 모임: ${gs.map((x) => x.title).join(', ')}` }) : null,
    h('div', { class: 'btn-col' },
      L.card && !L.left ? linkBtn('결과 보기', `#/t/student/${L.pid}`) : null,
      L.kind === 'student' && !L.left ? btn(L.askAt && store.statusOf(L) === 'asked' ? '다시 검사 부탁 거두기' : '다시 검사 부탁', async () => {
        if (L.askAt && store.statusOf(L) === 'asked') { await store.askRetest([L.pid], false); toast('부탁을 거뒀어요'); s.close(); onChange(); }
        else { s.close(); askSheet([L.pid], onChange); }
      }, 'btn-line') : null,
      L.kind === 'hold' && g ? btn('링크 복사', () => copyWithToast(doorUrl(g.door), '링크를 복사했어요'), 'btn-line') : null),
    h('span', { class: 'label', text: '학번' }), h('div', { class: 'row3' }, gIn, bIn, nIn),
    nameIn ? h('span', { class: 'label', text: '이름' }) : null, nameIn,
    btn('학번 고치기', async () => { await store.editStudent(L.pid, { grade: +gIn.value, ban: +bIn.value, no: +nIn.value, ...(nameIn ? { name: nameIn.value } : {}) }); toast('고쳤어요'); s.close(); onChange(); }, 'btn-line btn-sm'),
    twins.length ? h('div', { class: 'callout-lite' },
      h('p', { text: `같은 이름의 학생이 명부에 또 있어요(${twins.map((x) => `${x.grade}-${x.ban}-${x.no}, ${statusText(x)}`).join(' / ')}). 비밀번호를 잊어 새로 시작한 학생이거나 이름만 넣어 둔 줄일 수 있어요.` }),
      twins.map((x) => btn(`${x.grade}-${x.ban}-${x.no} 줄을 이 학생으로 이어 붙이기`, async () => { await store.mergeStudent(x.pid, L.pid); toast('이어 붙였어요. 모임과 조 편성도 이 학생으로 바뀌었어요.'); s.close(); onChange(); }, 'btn-line btn-sm'))) : null,
    h('div', { class: 'btn-row-tight after' },
      g ? btn('이 모임에서 빼기', async () => { g.pids = g.pids.filter((p) => p !== L.pid); g.out = [...new Set([...(g.out || []), L.pid])]; try { await store.saveGathering(g); s.close(); toast('뺐어요. 학생 명부에는 그대로 있어요.'); onChange(); } catch (x) { if (!staleAware(x)) toast(x.message); } }, 'btn-line btn-sm') : null,
      L.hidden ? btn('되살리기', async () => { await store.hideStudents([L.pid], false); toast('되살렸어요'); s.close(); onChange(); }, 'btn-line btn-sm')
        : btn('명부에서 빼기', async () => { await store.hideStudents([L.pid], true); toast('명부에서 뺐어요. "뺀 학생 보기"에서 되살릴 수 있어요.'); s.close(); onChange(); }, 'btn-line btn-sm'),
      L.hidden || L.left || L.kind !== 'student' ? btn('완전히 지우기', () => {
        const sh = openSheet('완전히 지우기', h('p', { text: `${nim(L.name)}을 명부와 모든 모임에서 지워요. 지난 조 편성에는 이름만 남아요. 되돌릴 수 없어요.` }),
          h('div', { class: 'btn-col' }, btn('지우기', async () => { await store.removeStudents([L.pid]); sh.close(); s.close(); toast('지웠어요'); onChange(); }, 'btn-danger'), btn('그만두기', () => sh.close(), 'btn-line')));
      }, 'btn-text small danger-text') : null));
}

// ====================================================================== 선생님: 조 편성 화면(짜기 · 정하기 · 공개)
let planDirty = false;
async function viewPlan(ctx, gid, plid) {
  await tdata();
  let g = await store.getGathering(gid);
  if (!ctx.alive()) return;
  let plan = (g.plans || []).find((p) => p.plid === plid);
  if (!plan) { emptyState('조 편성을 찾을 수 없어요', '지워졌거나 주소가 잘못됐어요.', [linkBtn('모임으로', `#/t/g/${gid}`)]); return; }
  document.title = `${g.title} · ${plan.title} | ${APP}`;
  const body = h('div', { class: 'plan-body' });
  let options = null, oi = 0, sel = null, hideWhy = false;
  planDirty = false;
  // AI 역할 풀이 칸: 조 구성이 같으면 같은 칸을 다시 쓴다(다시 그려도 쓰는 중인 글이 끊기지 않게)
  const aiBoxes = new Map();
  const aiKey = (x) => `${plan.activity}|${x.slice().sort().join(',')}`;
  const aiFor = (x, gi, d) => {
    const k = aiKey(x);
    if (aiBoxes.has(k)) { aiBoxes.get(k).__hold.d = d; return aiBoxes.get(k); }
    const bp0 = new Map(g.members.map((m) => [m.pid, m]));
    const members = x.map((pid) => bp0.get(pid)).filter(Boolean).map((m) => ({ pid: m.pid, name: m.name, card: m.left ? null : m.card }));
    const hold = { d };
    const box = AI.panel({
      title: '역할 나누기 풀이', compact: true, offHidden: true, runLabel: 'AI로 역할 풀이',
      intro: '이 조원들 점수 조합에 맞춰 역할을 어떻게 나누면 서로 살리는지 풀어 줘요.',
      sendNote: '학생 이름은 기호로 바꿔 보내요.',
      build: () => teamRequest({ members, desc: hold.d, activity: plan.activity, length: AI.get().length }),
      onLeave,
    });
    box.__hold = hold;
    aiBoxes.set(k, box);
    return box;
  };
  const P = () => peopleOf(g, plan);
  const byPid = () => new Map(g.members.map((m) => [m.pid, m]));
  const compute = (seed) => {
    const people = P();
    options = makePlans(people, planSizes(people.length, plan), rulesFor(g, plan, people), { count: 3, seed, activity: plan.activity, prefs: prefsFor(g, plan, people) });
    oi = 0; plan.seed = seed; plan.groups = options[0].groups.map((x) => x.slice()); sel = null;
    if (plan.state !== 'live') { plan.state = 'draft'; } planDirty = true;
  };
  if (ctx.query.get('fresh') === '1' && plan.state === 'draft') {
    const people = P();
    options = makePlans(people, planSizes(people.length, plan), rulesFor(g, plan, people), { count: 3, seed: plan.seed || 1, activity: plan.activity, prefs: prefsFor(g, plan, people) });
  }
  const save = async (stateTo) => {
    plan.savedAt = new Date().toISOString(); if (stateTo) plan.state = stateTo;
    const names = {}; for (const m of g.members) if ((plan.groups || []).some((x) => x.includes(m.pid))) names[m.pid] = m.name; plan.names = { ...(plan.names || {}), ...names };
    g.plans = g.plans.map((p) => (p.plid === plan.plid ? plan : p));
    g = await store.savePlans(g, { liveChanged: plan.state === 'live' ? [plan.plid] : [] });
    plan = g.plans.find((p) => p.plid === plid); planDirty = false;
  };
  const guard = async (fn) => { try { await fn(); } catch (x) { if (!staleAware(x)) toast(x.message); } };

  const draw = () => {
    const people = P(); const bp = byPid();
    const R = rulesFor(g, plan, people); const prefs = prefsFor(g, plan, people);
    const groups = plan.groups || [];
    const ev = groups.length ? evaluate(people, groups, R, plan.activity, prefs) : null;
    const desc = groups.length ? describePlan(people, groups, plan.activity, prefs) : [];
    const inGroups = new Set(groups.flat());
    const tray = people.filter((p) => !inGroups.has(p.pid));
    const away = (plan.away || []).map((pid) => bp.get(pid)).filter(Boolean);
    const changed = plan.savedAt ? people.filter((p) => p.card && p.card.createdAt > plan.savedAt && inGroups.has(p.pid)).map((p) => p.pid) : [];
    const homes = new Set(people.map((p) => p.home).filter(Boolean));
    const otherSet = (g.plans || []).filter((p) => p.plid !== plan.plid && p.groups && p.state !== 'draft');
    const locked = plan.locked || {};
    const tap = (pid) => {
      if (!sel) { sel = pid; draw(); return; }
      if (sel === pid) { sel = null; draw(); return; }
      const g1 = groups.findIndex((x) => x.includes(sel)), g2 = groups.findIndex((x) => x.includes(pid));
      if (g1 < 0 || g2 < 0 || g1 === g2) { sel = pid; draw(); return; }
      groups[g1][groups[g1].indexOf(sel)] = pid; groups[g2][groups[g2].indexOf(pid)] = sel;
      sel = null; options = null; planDirty = true; draw();
    };
    const moveTo = (gi) => {
      if (!sel) return;
      for (const x of groups) { const k = x.indexOf(sel); if (k >= 0) x.splice(k, 1); }
      groups[gi].push(sel); sel = null; options = null; planDirty = true; draw();
    };
    const selM = sel ? bp.get(sel) : null;
    const selBar = sel ? h('div', { class: 'sel-bar' },
      h('span', { text: `${selM ? nim(selM.name) : ''}을 골랐어요. 다른 조 학생을 누르면 자리를 바꾸고, 조 이름을 누르면 그 조로 옮겨요.` }),
      inGroups.has(sel) ? btn(Number.isInteger(locked[sel]) ? '고정 풀기' : '이 조에 고정', () => { const L = { ...locked }; if (Number.isInteger(L[sel])) delete L[sel]; else L[sel] = groups.findIndex((x) => x.includes(sel)); plan.locked = L; planDirty = true; sel = null; draw(); }, 'btn-line btn-sm') : null,
      btn('이번엔 빼기', () => { for (const x of groups) { const k = x.indexOf(sel); if (k >= 0) x.splice(k, 1); } plan.away = [...new Set([...(plan.away || []), sel])]; sel = null; options = null; planDirty = true; draw(); }, 'btn-line btn-sm'),
      btn('취소', () => { sel = null; draw(); }, 'btn-text small')) : null;
    const chip = (pid, gi) => {
      const m = bp.get(pid); if (!m) return h('span', { class: 'mchip mchip-none' }, h('span', { class: 'mchip-name', text: (plan.names || {})[pid] || '(빠진 학생)' }));
      const d = gi != null ? desc[gi] : null;
      return memberChip({ ...m, no: mLabel(m, g), card: m.left ? null : m.card }, { selected: sel === pid, locked: Number.isInteger(locked[pid]), roles: d ? d.roleOf[pid] : null, changed: changed.includes(pid), onclick: () => tap(pid) });
    };
    const bottom = (() => {
      if (!groups.length) return null;
      if (plan.state === 'live' && !planDirty) return h('div', { class: 'plan-bar' }, h('span', { class: 'small', text: '학생들에게 공개했어요. 고치면 학생 화면에도 바로 바뀌어요.' }), btn('공개 내리기', () => guard(async () => { g = await store.publishPlan(g, plan.plid, false); plan = g.plans.find((p) => p.plid === plid); toast('공개를 내렸어요'); draw(); }), 'btn-line'));
      if (plan.state === 'live') return h('div', { class: 'plan-bar' }, h('span', { class: 'small', text: '공개 중인 조를 고쳤어요.' }), btn('바꾼 조 저장', () => guard(async () => { await save(); toast('바꾼 조를 저장했어요. 학생 화면에도 바뀌었어요.'); draw(); }), 'btn-board'));
      if (plan.state === 'set' && !planDirty) return h('div', { class: 'plan-bar' }, h('span', { class: 'small', text: '정했어요 · 아직 학생에게 공개 전' }), btn('학생들에게 공개하기', () => publish(), 'btn-board'));
      return h('div', { class: 'plan-bar' }, h('span', { class: 'small', text: '아직 정하지 않았어요' }), btn('이 안으로 정하기', () => guard(async () => { if (tray.length) { toast('조에 안 든 학생을 먼저 넣어 주세요'); return; } await save('set'); options = null; toast('정했어요. 공개하면 학생 화면에 보여요.'); draw(); }), 'btn-board'));
    })();
    const ruleBox = () => {
      const opt = (p) => h('option', { value: p.pid, text: `${p.label} ${p.name}` });
      const a = h('select', { class: 'field field-sm', 'aria-label': '학생 1' }, people.map(opt));
      const b = h('select', { class: 'field field-sm', 'aria-label': '학생 2' }, people.map(opt));
      const nm = (pid) => { const m = bp.get(pid); return m ? `${mLabel(m, g)} ${m.name}` : '(빠진 학생)'; };
      const add = (kind) => guard(async () => {
        if (a.value === b.value) { toast('서로 다른 두 학생을 골라 주세요'); return; }
        if (kind === 'apart') { await store.saveTeacherData((d) => { d.apart = [...(d.apart || []), [a.value, b.value]]; }); await tdata(); }
        else { g.together = [...(g.together || []), [a.value, b.value]]; await store.saveGathering(g); }
        draw();
      });
      const dropApart = (pr) => guard(async () => { await store.saveTeacherData((d) => { d.apart = (d.apart || []).filter((x) => !(x[0] === pr[0] && x[1] === pr[1])); }); await tdata(); draw(); });
      const dropTogether = (i) => guard(async () => { g.together = g.together.filter((_, j) => j !== i); await store.saveGathering(g); draw(); });
      return h('details', { class: 'rules', open: R.apart.length || R.together.length ? true : null },
        h('summary', { text: `선생님 조건 · 같은 조 금지 ${R.apart.length}쌍 · 꼭 같이 ${R.together.length}쌍 · 고정 ${Object.keys(locked).length}명` }),
        h('div', { class: 'rule-add' }, a, b, btn('같은 조 금지', () => add('apart'), 'btn-line btn-sm'), btn('꼭 같이', () => add('together'), 'btn-line btn-sm')),
        h('ul', { class: 'rule-list' },
          R.apart.map((pr) => h('li', {}, `떼어 놓기: ${nm(pr[0])}, ${nm(pr[1])} `, h('span', { class: 'small muted', text: '(내 모든 모임) ' }), h('button', { type: 'button', class: 'btn-text small', text: '지우기', onclick: () => dropApart(pr) }))),
          (g.together || []).map((pr, i) => (R.together.some((x) => x[0] === pr[0] && x[1] === pr[1]) ? h('li', {}, `같이: ${nm(pr[0])}, ${nm(pr[1])} `, h('span', { class: 'small muted', text: '(이 모임) ' }), h('button', { type: 'button', class: 'btn-text small', text: '지우기', onclick: () => dropTogether(i) })) : null))),
        h('p', { class: 'fine', text: '같은 조 금지는 선생님의 모든 모임에서 지켜요. 이유는 적지 않아요. 고정은 학생을 누른 뒤 "이 조에 고정"으로 정해요.' }));
    };
    put(body,
      h('div', { class: 'plan-head' },
        h('div', { class: 'plan-sizes' }, h('span', { class: 'label', text: '활동' })),
        activityPicker(plan.activity, (v) => { plan.activity = v; if (plan.state === 'draft') compute(Math.floor(Math.random() * 1e6) + 1); else planDirty = true; draw(); }),
        h('div', { class: 'plan-sizes' },
          h('p', { class: 'small muted', text: `${people.length}명 · ${sizesLabel(groups.map((x) => x.length).filter(Boolean))}` }),
          btn('인원 고치기', () => sizesSheet(g, plan, people, (r) => { Object.assign(plan, r); compute(Math.floor(Math.random() * 1e6) + 1); draw(); }), 'btn-text small'),
          away.length ? h('span', { class: 'small muted' }, `이번에 빠짐 ${away.length}명 `, btn('다시 넣기', () => { plan.away = []; planDirty = true; draw(); }, 'btn-text small')) : null),
        h('div', { class: 'plan-sizes' },
          otherSet.length ? h('label', { class: 'check-row small' }, h('input', { type: 'checkbox', checked: !(plan.prefs && plan.prefs.avoid === false) ? true : null, onchange: (e) => { plan.prefs = { ...(plan.prefs || {}), avoid: e.target.checked }; planDirty = true; draw(); } }), h('span', { text: '지난 조와 되도록 다른 친구와' })) : null,
          homes.size >= 2 ? h('label', { class: 'check-row small' }, h('input', { type: 'checkbox', checked: !(plan.prefs && plan.prefs.home === 'off') ? true : null, onchange: (e) => { plan.prefs = { ...(plan.prefs || {}), home: e.target.checked ? 'mix' : 'off' }; planDirty = true; draw(); } }), h('span', { text: '같은 반 친구가 한 조에 몰리지 않게' })) : null)),
      ruleBox(),
      changed.length ? h('p', { class: 'callout-lite', text: `조를 정한 뒤 결이 바뀐 학생이 ${changed.length}명 있어요(칩에 ● 표시). 조는 그대로 두고, 아래 균형은 새 결로 다시 본 거예요.` }) : null,
      h('div', { class: 'btn-row-tight' },
        btn(groups.length ? '다시 섞기' : '조 짜기', () => { compute(Math.floor(Math.random() * 1e6) + 1); draw(); }, groups.length ? 'btn-line' : 'btn-board'),
        groups.length ? h('span', { class: 'small muted', text: '다시 섞어도 고정한 학생과 선생님 조건은 지켜요.' }) : null,
        groups.length ? btn(hideWhy ? '설명 보이기' : '설명 가리기', () => { hideWhy = !hideWhy; draw(); }, 'btn-text small') : null,
        groups.length && !hideWhy ? (AI.ready()
          ? btn('모든 조 AI 역할 풀이', async (e) => {
            const b = e.currentTarget; b.disabled = true;
            const boxes = groups.filter((x) => x.length >= 2).map((x) => aiBoxes.get(aiKey(x))).filter(Boolean);
            for (let i = 0; i < boxes.length; i += 2) await Promise.all(boxes.slice(i, i + 2).map((bx) => bx.run(false)));
            b.disabled = false;
          }, 'btn-line btn-sm')
          : btn('AI 역할 풀이 켜기', () => AI.openSettings({ onSaved: () => draw() }), 'btn-text small')) : null),
      options && options.length > 1 ? tabs(options.map((o, i) => ({ id: String(i), label: `${'가나다'[i]}안 ${o.grade.label}` })), String(oi), (v) => { oi = +v; plan.groups = options[oi].groups.map((x) => x.slice()); sel = null; planDirty = true; draw(); }, 'tabs plan-tabs') : null,
      ev ? h('div', { class: `grade grade-${ev.grade.id}` }, h('strong', { text: `균형: ${ev.grade.label}` }), h('span', { text: ev.grade.note }), ev.repeats ? h('span', { class: 'small', text: ` 지난 조와 겹친 짝 ${ev.repeats}쌍.` }) : null) : null,
      selBar,
      h('div', { class: `group-grid${hideWhy ? ' hide-why' : ''}` }, groups.map((x, gi) => {
        const d = desc[gi] || { roleOf: {}, why: '', cautions: [], covers: [] };
        return h('section', { class: 'gcard' },
          h('h3', { class: 'gcard-title' }, sel ? h('button', { type: 'button', class: 'gtitle-btn', text: `${gi + 1}조로 옮기기`, onclick: () => moveTo(gi) }) : h('span', { text: `${gi + 1}조` }), h('span', { class: 'small muted', text: `${x.length}명` })),
          h('div', { class: 'gcard-members' }, x.map((pid) => chip(pid, gi))),
          !hideWhy && d.why ? h('p', { class: 'gcard-why', text: d.why }) : null,
          !hideWhy && (d.covers || []).length ? h('ul', { class: 'gcard-cover' }, d.covers.map((t) => h('li', { text: t }))) : null,
          !hideWhy && d.cautions.length ? h('ul', { class: 'gcard-care' }, d.cautions.map((t) => h('li', { text: t }))) : null,
          !hideWhy && x.length >= 2 ? aiFor(x, gi, d) : null,
          plan.state !== 'draft' ? h('a', { class: 'small', href: `#/t/group/${g.id}/${plan.plid}/${gi}`, text: '조 총평 보기' }) : null);
      })),
      tray.length ? h('div', { class: 'tray' },
        h('strong', { text: `조에 안 든 학생 (${tray.length})` }),
        h('div', { class: 'gcard-members' }, tray.map((p) => chip(p.pid))),
        btn('알맞은 조에 넣기', () => { plan.groups = placeInto(people, groups, tray.map((p) => p.pid), R, plan.activity, prefs); options = null; planDirty = true; draw(); }, 'btn-line btn-sm'),
        h('span', { class: 'small muted', text: '다른 학생은 옮기지 않고 벌점이 가장 적게 느는 조에 한 명씩 넣어요.' })) : null,
      groups.length ? h('div', { class: 'btn-row-tight after' },
        linkBtn('칠판 화면', `#/t/print/${g.id}/${plan.plid}?big=1`, 'btn-line btn-sm'),
        linkBtn('인쇄', `#/t/print/${g.id}/${plan.plid}`, 'btn-line btn-sm'),
        btn('글로 복사', () => copyWithToast(`[${g.title} ${plan.title}]\n${groups.map((x, i) => `${i + 1}조: ${x.map((pid) => (bp.get(pid) || {}).name || (plan.names || {})[pid] || '').filter(Boolean).join(', ')}`).join('\n')}`, '조 편성을 글로 복사했어요'), 'btn-line btn-sm')) : null,
      h('p', { class: 'fine', text: '균형은 숫자 점수 대신 말로 보여 줘요. 사주는 조 짜기 계산에 넣지 않아요. 교실 화면에 띄울 때는 "칠판 화면"을 써 주세요(설명 문장이 없어요).' }),
      bottom);
  };
  const publish = () => {
    const liveOther = (g.plans || []).filter((p) => p.plid !== plan.plid && p.state === 'live');
    const go2 = (replace) => guard(async () => { g = await store.publishPlan(g, plan.plid, true, { replace }); plan = g.plans.find((p) => p.plid === plid); toast('학생들에게 공개했어요'); draw(); });
    if (!liveOther.length) { go2(false); return; }
    const s = openSheet('공개하기',
      h('p', { text: `'${liveOther.map((p) => p.title).join("', '")}'이 지금 공개 중이에요.` }),
      h('div', { class: 'btn-col' },
        btn(`그것은 내리고 '${plan.title}' 공개하기`, () => { s.close(); go2(true); }, 'btn-board'),
        btn('둘 다 공개해 두기', () => { s.close(); go2(false); }, 'btn-line'),
        h('p', { class: 'fine', text: '둘 다 공개하면 학생 화면에 조가 둘 보여요.' })));
  };
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: `#/t/g/${g.id}`, text: g.title }),
    h('div', { class: 'head-row' }, h('div', {},
      h('p', { class: 'eyebrow-name', text: `${g.title} · ${{ draft: '짜는 중', set: '정함', live: '공개 중' }[plan.state] || ''}` }),
      h('h1', { class: 'page-title' }, plan.title, ' ', h('button', { type: 'button', class: 'btn-text small', text: '이름 고치기', onclick: () => {
        const inp = h('input', { class: 'field', maxlength: '24', value: plan.title });
        const s = openSheet('조 편성 이름', h('p', { class: 'fine', text: '학생에게도 보여요.' }), inp, btn('저장', () => guard(async () => { plan.title = inp.value.trim() || plan.title; await save(); s.close(); route(); }), 'btn-board'));
      } })))),
    localNote(), body);
  draw();
}

async function viewPrint(ctx, gid, plid) {
  const g = await store.getGathering(gid);
  if (!ctx.alive()) return;
  const plan = (g.plans || []).find((p) => p.plid === plid);
  if (!plan || !plan.groups) { emptyState('정한 조 편성이 없어요', '조 편성 화면에서 안을 먼저 정해 주세요.', [linkBtn('모임으로', `#/t/g/${gid}`)]); return; }
  document.title = `${g.title} ${plan.title} | ${APP}`;
  const bp = new Map(g.members.map((m) => [m.pid, m]));
  const big = ctx.query.get('big') === '1';
  page(`page-print${big ? ' print-big' : ''}`,
    h('div', { class: 'print-bar no-print' }, h('a', { class: 'back', href: `#/t/plan/${gid}/${plid}`, text: '조 편성으로' }),
      linkBtn(big ? '인쇄 화면' : '칠판 화면', `#/t/print/${gid}/${plid}${big ? '' : '?big=1'}`, 'btn-line btn-sm'), btn('인쇄', () => window.print(), 'btn-line btn-sm')),
    h('h1', { class: 'print-title', text: `${g.title} · ${plan.title}` }),
    h('div', { class: 'print-grid' }, plan.groups.map((x, gi) => h('section', { class: 'print-card' },
      h('h2', { text: `${gi + 1}조` }),
      h('ul', {}, x.map((pid) => bp.get(pid) || { name: (plan.names || {})[pid] || '', no: '' }).filter((m) => m.name).map((m) => h('li', {}, h('span', { class: 'pno', text: m.no ? mLabel(m, g) : '' }), m.name)))))));
}
async function viewTeacherGroup(ctx, gid, plid, n) {
  const g = await store.getGathering(gid);
  if (!ctx.alive()) return;
  const plan = (g.plans || []).find((p) => p.plid === plid);
  const x = plan && plan.groups && plan.groups[+n];
  if (!x) { emptyState('조를 찾을 수 없어요', '', [linkBtn('모임으로', `#/t/g/${gid}`)]); return; }
  const bp = new Map(g.members.map((m) => [m.pid, m]));
  document.title = `${plan.title} ${+n + 1}조 | ${APP}`;
  const mem = x.map((pid) => bp.get(pid)).filter(Boolean).map((m) => ({ ...m, card: m.left ? null : m.card }));
  let d = {};
  try { await tdata(); const people = peopleOf(g, plan); d = describePlan(people, plan.groups, plan.activity, prefsFor(g, plan, people))[+n] || {}; } catch (e) { console.warn(e); }
  if (!ctx.alive()) return;
  const foot = mem.length >= 2 ? AI.panel({
    title: `${+n + 1}조 역할 나누기 풀이`,
    intro: `이 조원들 점수 조합에 맞춰, ${(ACTIVITY[plan.activity] || ACTIVITY.general).label} 활동에서 역할을 어떻게 나누면 서로 살리는지 Claude가 풀어 줘요.`,
    sendNote: '보내는 것: 조원들의 점수와 앱의 설명. 학생 이름은 기호(〔A〕)로 바꿔 보내고 사주는 보내지 않아요. 받은 풀이는 이 기기에만 저장돼요.',
    build: () => teamRequest({ members: mem.map((m) => ({ pid: m.pid, name: m.name, card: m.card })), desc: d, activity: plan.activity, length: AI.get().length }),
    onLeave,
  }) : null;
  groupView(mem, { back: `#/t/plan/${gid}/${plid}`, backLabel: plan.title, title: `${g.title} · ${plan.title} ${+n + 1}조 조 총평`, foot });
}
async function viewTeacherStudent(ctx, pid) {
  const l = (await store.getRoster()).find((x) => x.pid === pid);
  if (!ctx.alive()) return;
  if (!l || !l.card || l.left) { emptyState('결과를 볼 수 없어요', '아직 검사를 마치지 않았거나 명부에서 나간 학생이에요.', [linkBtn('학생 명부', '#/t/roster')]); return; }
  selfView(l.card, { back: '#/t/roster', backLabel: `${l.grade}-${l.ban}-${l.no} ${l.name}, 학생 명부로`, who: 'teacher' });
}

// ====================================================================== 선생님: 학생 명부
async function viewRoster(ctx) {
  document.title = `학생 명부 | ${APP}`;
  await tdata();
  let lines = await store.getRoster({ fresh: ctx.query.get('fresh') === '1' });
  if (!ctx.alive()) return;
  const yr = yearNow();
  const f = { scope: 'y', q: '', home: '', st: '', hidden: false };
  let picking = false; const picked = new Set();
  const listBox = h('div', {});
  const search = h('input', { class: 'field', type: 'search', placeholder: '이름이나 학번(20315, 2-3-15)으로 찾기', 'aria-label': '찾기' });
  search.addEventListener('input', () => { f.q = search.value.trim(); draw(); });
  const homes = [...new Set(lines.filter((l) => l.grade).map((l) => `${l.grade}-${l.ban}`))].sort();
  const homeSel = h('select', { class: 'field field-sm', 'aria-label': '학년·반' }, h('option', { value: '', text: '모든 반' }), homes.map((x) => h('option', { value: x, text: `${x.replace('-', '학년 ')}반` })));
  homeSel.addEventListener('change', () => { f.home = homeSel.value; draw(); });
  const stSel = h('select', { class: 'field field-sm', 'aria-label': '검사 상태' }, h('option', { value: '', text: '모든 상태' }), Object.entries(store.STATUS_LABEL).map(([k, v]) => h('option', { value: k, text: v })));
  stSel.addEventListener('change', () => { f.st = stSel.value; draw(); });
  const reload = async () => { lines = await store.getRoster({ fresh: true }); draw(); };
  const draw = () => {
    const q = f.q.replace(/\s/g, '');
    const vis = lines.filter((l) => (f.hidden ? l.hidden : !l.hidden) && (f.scope === 'all' || store.gradYearOf(l) >= yr)
      && (!f.home || `${l.grade}-${l.ban}` === f.home) && (!f.st || store.statusOf(l) === f.st)
      && (!q || l.name.includes(q) || `${l.grade}-${l.ban}-${l.no}` === q || `${l.grade}${l.ban}${String(l.no).padStart(2, '0')}` === q || `${l.grade}${l.ban}${l.no}` === q));
    const warn = [];
    const seat = new Map(); for (const l of lines.filter((x) => !x.hidden && x.no && x.kind !== 'demo')) { const k = `${l.year}|${l.grade}-${l.ban}-${l.no}`; seat.set(k, [...(seat.get(k) || []), l]); }
    for (const [k, ls] of seat) if (ls.length > 1) warn.push(`${k.split('|')[1]}에 두 학생이 있어요: ${ls.map((l) => `${l.name}(${statusText(l)})`).join(' · ')}`);
    put(listBox,
      warn.length ? h('div', { class: 'warn-box' }, warn.slice(0, 5).map((t) => h('p', { class: 'warn-line', text: t })), h('p', { class: 'fine', text: '학생을 눌러 번호를 고치거나, 새로 시작한 학생이면 이어 붙여 주세요.' })) : null,
      picking ? h('div', { class: 'sel-bar' },
        h('span', { text: `${picked.size}명 고름` }),
        btn('모임에 넣기', async () => {
          if (!picked.size) return;
          const gs = await store.listGatherings();
          const s = openSheet('어느 모임에 넣을까요', h('div', { class: 'pick-list' }, gs.map((g) => h('button', { type: 'button', class: 'pick-row pick-gather', onclick: async () => {
            g.pids = [...new Set([...g.pids, ...picked])]; g.out = (g.out || []).filter((p) => !picked.has(p));
            try { await store.saveGathering(g); s.close(); toast(`${g.title}에 ${picked.size}명을 넣었어요`); picking = false; picked.clear(); draw(); } catch (x) { if (!staleAware(x)) toast(x.message); }
          } }, h('strong', { text: g.title }), h('span', { class: 'small muted', text: `${g.year}학년도 ${SEM_LABEL[g.semester] || ''}` })))),
            h('p', { class: 'fine' }, '새 모임으로 만들려면 ', h('a', { href: '#/t/new', text: '새 모임' }), '에서 "명부에서 고르기"를 써 주세요.'));
        }, 'btn-line btn-sm'),
        btn('다시 검사 부탁', () => { if (picked.size) askSheet([...picked], async () => { picking = false; picked.clear(); await reload(); }); }, 'btn-line btn-sm'),
        btn(f.hidden ? '되살리기' : '명부에서 빼기', async () => { if (!picked.size) return; await store.hideStudents([...picked], !f.hidden); toast(f.hidden ? '되살렸어요' : '뺐어요. "뺀 학생 보기"에서 되살릴 수 있어요.'); picking = false; picked.clear(); await reload(); }, 'btn-line btn-sm'),
        btn('모두 고르기', () => { vis.forEach((l) => picked.add(l.pid)); draw(); }, 'btn-text small')) : null,
      vis.length ? h('div', { class: 'roster-list' }, vis.map((l) => h(picking ? 'label' : 'button', { type: picking ? null : 'button', class: `roster-row${l.left ? ' is-left' : ''}`, onclick: picking ? null : () => studentSheet(l, { onChange: reload }) },
        picking ? h('input', { type: 'checkbox', checked: picked.has(l.pid) ? true : null, onchange: (e) => { if (e.target.checked) picked.add(l.pid); else picked.delete(l.pid); draw(); } }) : null,
        h('span', { class: 'rr-no', text: l.grade ? `${l.grade}-${l.ban}-${l.no}` : '-' }), h('span', { class: 'rr-name', text: l.name }),
        l.kind === 'demo' ? h('span', { class: 'badge', text: '가상' }) : null,
        h('span', { class: statusClass(l), text: statusText(l) }))))
        : h('div', { class: 'empty-card' }, h('p', { text: lines.length ? '찾는 학생이 없어요.' : '아직 명부에 학생이 없어요. 모임을 만들고 링크를 나눠 주면 들어온 학생이 여기에 쌓여요.' })),
      h('p', { class: 'small muted', text: `보이는 학생 ${vis.length}명 · 명부 전체 ${lines.length}명` }));
  };
  const apartSheet = () => {
    const pairs = (TD.data.apart || []);
    const nm = (pid) => { const l = lines.find((x) => x.pid === pid); return l ? `${l.grade}-${l.ban}-${l.no} ${l.name}` : '(지운 학생)'; };
    const opts = lines.filter((l) => !l.hidden && l.kind !== 'demo').map((l) => h('option', { value: l.pid, text: `${l.grade}-${l.ban}-${l.no} ${l.name}` }));
    const a = h('select', { class: 'field field-sm', 'aria-label': '학생 1' }, opts.map((o) => o.cloneNode(true))), b = h('select', { class: 'field field-sm', 'aria-label': '학생 2' }, opts.map((o) => o.cloneNode(true)));
    const s = openSheet('같은 조 금지 짝',
      h('p', { class: 'muted small', text: '여기 적은 짝은 선생님의 모든 모임에서 같은 조가 되지 않아요. 이유는 적지 않아요.' }),
      h('div', { class: 'rule-add' }, a, b, btn('더하기', async () => { if (a.value === b.value) { toast('서로 다른 두 학생을 골라 주세요'); return; } await store.saveTeacherData((d) => { d.apart = [...(d.apart || []), [a.value, b.value]]; }); await tdata(); s.close(); apartSheet(); }, 'btn-line btn-sm')),
      pairs.length ? h('ul', { class: 'rule-list' }, pairs.map((pr) => h('li', {}, `${nm(pr[0])}, ${nm(pr[1])} `, h('button', { type: 'button', class: 'btn-text small', text: '지우기', onclick: async () => { await store.saveTeacherData((d) => { d.apart = (d.apart || []).filter((x) => !(x[0] === pr[0] && x[1] === pr[1])); }); await tdata(); s.close(); apartSheet(); } })))) : h('p', { class: 'muted', text: '아직 없어요.' }));
  };
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: '#/t', text: '내 모임' }),
    h('div', { class: 'head-row' }, h('h1', { class: 'page-title', text: '학생 명부' }),
      h('div', { class: 'btn-row-tight' }, btn('새로 고침', reload, 'btn-text small'))),
    h('p', { class: 'muted small', text: '모임 링크로 한 번 들어와 검사한 학생은 여기에 계속 남아요. 다음 학기, 다른 과목 모임을 만들 때 다시 검사하지 않고 그대로 골라 쓰면 돼요.' }),
    localNote(),
    h('div', { class: 'pick-tools' }, search, seg('범위', [['y', '올해 학생'], ['all', '모든 해']], 'y', (v) => { f.scope = v; draw(); }), homeSel, stSel),
    h('div', { class: 'btn-row-tight' },
      btn('고르기', () => { picking = !picking; picked.clear(); draw(); }, 'btn-line btn-sm'),
      btn('같은 조 금지 짝', apartSheet, 'btn-line btn-sm'),
      btn('뺀 학생 보기', (e) => { f.hidden = !f.hidden; e.currentTarget.textContent = f.hidden ? '명부로 돌아가기' : '뺀 학생 보기'; draw(); }, 'btn-text small'),
      lines.some((l) => l.kind === 'demo') ? btn('가상 학생 모두 빼기', async () => { const n = await store.clearDemo(); toast(`가상 학생 ${n}명을 뺐어요`); await reload(); }, 'btn-text small') : null),
    listBox);
  draw();
}

// ====================================================================== 학생: 링크로 들어오기
function birthSelects(prefix) {
  const nowY = new Date().getFullYear();
  const y = h('select', { class: 'field', id: `${prefix}-year`, 'aria-label': '태어난 해' }, h('option', { value: '', text: '년도' }), Array.from({ length: 16 }, (_, i) => nowY - 9 - i).map((v) => h('option', { value: String(v), text: `${v}년` })));
  const m = h('select', { class: 'field', id: `${prefix}-month`, 'aria-label': '태어난 달' }, h('option', { value: '', text: '월' }), Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}월` })));
  const d = h('select', { class: 'field', id: `${prefix}-day`, 'aria-label': '태어난 날' }, h('option', { value: '', text: '일' }), Array.from({ length: 31 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}일` })));
  return { el: h('div', { class: 'row3', role: 'group', 'aria-label': '생년월일' }, y, m, d), y, m, d, key: () => (y.value && m.value && d.value ? `${y.value}-${pad2(m.value)}-${pad2(d.value)}` : '') };
}
const LAST_SEAT = 'modum.lastSeat';
function seatFields(door) {
  const last = lsGet(LAST_SEAT) || {};
  const gSel = door.grade ? null : numSelect('학년', 6, last.grade || null, '학년');
  const bSel = door.ban ? null : numSelect('반', 30, last.ban || null, '반');
  const nSel = numSelect('번호', door.size || 40, last.no || null, '번호');
  const el = h('div', { class: door.grade && door.ban ? 'row-no1' : 'row3', role: 'group', 'aria-label': '학번' }, gSel, bSel, nSel);
  const read = () => ({ grade: door.grade || (gSel ? +gSel.value : 0), ban: door.ban || (bSel ? +bSel.value : 0), no: +nSel.value });
  const firstEmpty = () => [gSel, bSel, nSel].find((s) => s && !s.value);
  return { el, read, firstEmpty, label: door.grade && door.ban ? `번호 (${door.grade}학년 ${door.ban}반)` : '학년 · 반 · 번호' };
}
function doorPlate(door) {
  return h('div', { class: 'plate' },
    h('span', { class: 'plate-num', text: door.grade && door.ban ? `${door.grade}-${door.ban}` : '모임' }),
    h('span', {}, h('span', { class: 'plate-school', text: door.school || '' }), h('span', { class: 'plate-class', text: door.title }), h('span', { class: 'plate-count', text: `${door.tname} 선생님` })));
}
async function afterJoin(door, res) {
  const S = store.student();
  if (res.joined === 'same') toast(`이미 ${door.tname} 선생님 명부에 들어가 있어요`);
  else toast(`${door.tname} 선생님 명부에 들어갔어요`);
  go(S && S.hasCard ? '/s' : '/s/test');
}
async function viewEnter(ctx, code) {
  const door = await store.doorByCode(code);
  if (!ctx.alive()) return;
  if (!door) { emptyState('링크를 찾을 수 없어요', '이 링크는 지금 열리지 않아요. 선생님께 새 링크를 받아 주세요. 예전에 만든 결은 그대로 있어서, 새 링크에서 \'결이 있어요\'로 들어오면 돼요.', [linkBtn('입장 코드로 들어가기', '#/?as=student')]); return; }
  document.title = `${door.title} 들어가기 | ${APP}`;
  const S = store.student();
  const seeBox = h('div', { class: 'see-box' }, h('p', { text: `${door.tname} 선생님은 이름, 학년·반·번호, 결 카드를 보게 돼요. 생년월일과 문항에 고른 답은 볼 수 없어요. 조가 공개되면 같은 조 친구도 내 이름과 결을 볼 수 있어요.` }));
  // 이 기기에 이미 들어와 있으면 버튼 하나
  if (S && S.id) {
    const seat = seatFields(door);
    const err = h('p', { class: 'err', role: 'alert' });
    page('page-enter', h('div', { class: 'enter-wrap' }, h('div', { class: 'paper' },
      h('h1', { class: 'sheet-title', text: `${door.tname} 선생님의 '${door.title}'` }),
      doorPlate(door),
      h('p', { text: `${nim(S.name)}으로 들어와 있어요. ${S.hasCard ? '이미 만든 결이 있어서 검사를 다시 하지 않아도 돼요.' : ''} 아래 버튼을 누르면 ${door.tname} 선생님 명부에 이름이 올라가요.` }),
      seeBox,
      h('span', { class: 'label', text: seat.label }), seat.el,
      h('p', { class: 'fine', text: '지난번에 적은 대로 채워 두었어요. 다르면 고쳐 주세요.' }),
      err,
      btn(`${door.tname} 선생님 명부에 들어가기`, async (e) => {
        err.textContent = '';
        if (seat.firstEmpty()) { fail(err, seat.firstEmpty(), '학년·반·번호를 골라 주세요.'); return; }
        e.currentTarget.disabled = true;
        try { const r = seat.read(); lsSet(LAST_SEAT, r); const res = await store.joinDoor(door.code, r); await afterJoin(door, res); } catch (x) { err.textContent = x.message; e.currentTarget.disabled = false; }
      }, 'btn-board btn-wide'),
      h('p', { class: 'center' }, h('button', { type: 'button', class: 'btn-text', text: `${nim(S.name)}이 아니에요`, onclick: () => { store.signOutStudent(); route(); } }))),
      localNote()));
    return;
  }
  let how = ctx.query.get('how') || 'choose';
  const box = h('div', { class: 'paper' });
  const draw = () => {
    if (how === 'choose') {
      put(box,
        h('h1', { class: 'sheet-title', text: '모둠결 들어가기' }),
        doorPlate(door),
        !door.open ? h('p', { class: 'callout-lite', text: '이 링크는 모집이 끝났어요. 이미 들어온 학생만 다시 들어갈 수 있어요.' }) : null,
        h('div', { class: 'choose' },
          h('button', { type: 'button', class: 'choose-btn', onclick: () => { how = 'new'; draw(); } }, h('strong', { text: '처음이에요' }), h('span', { text: '결을 처음 만들어요. 54문항이고 7분쯤 걸려요.' })),
          h('button', { type: 'button', class: 'choose-btn', onclick: () => { how = 'back'; draw(); } }, h('strong', { text: '결이 있어요' }), h('span', { text: '다른 선생님 수업에서 이미 검사했다면 이쪽이에요. 다시 검사하지 않아요.' }))),
        seeBox);
      return;
    }
    const seat = seatFields(door);
    const name = h('input', { class: 'field', id: 'e-name', maxlength: '12', autocomplete: 'name', placeholder: '실명으로 적어 주세요' });
    const birth = birthSelects('e');
    const pw = pwField('e-pw', how === 'back' ? '처음 정한 비밀번호' : '나만 아는 비밀번호', how === 'back' ? 'current-password' : 'new-password');
    const pw2 = how !== 'back' ? pwField('e-pw2', '한 번 더', 'new-password') : null;
    const err = h('p', { class: 'err', role: 'alert' });
    const form = h('form', { novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); err.textContent = ''; clearInvalid(form);
      if (seat.firstEmpty()) return fail(err, seat.firstEmpty(), '학년·반·번호를 골라 주세요.');
      if (!name.value.trim()) return fail(err, name, '이름을 적어 주세요.');
      if (!birth.key()) return fail(err, [birth.y, birth.m, birth.d].find((s) => !s.value), '생년월일을 모두 골라 주세요.');
      if (pw.input.value.length < 4) return fail(err, pw.input, '비밀번호는 4자 이상으로 정해 주세요.');
      if (pw2 && pw2.input.value !== pw.input.value) return fail(err, pw2.input, '두 비밀번호가 달라요. 한 번 더 확인해 주세요.');
      const sub = form.querySelector('button[type=submit]'); sub.disabled = true;
      try {
        await store.studentAuth({ how, name: name.value.trim(), birthKey: birth.key(), password: pw.input.value });
        const r = seat.read(); lsSet(LAST_SEAT, r);
        const res = await store.joinDoor(door.code, r);
        await afterJoin(door, res);
      } catch (x) { err.textContent = x.message; sub.disabled = false; }
    } },
    h('span', { class: 'label', text: seat.label }), seat.el,
    h('label', { class: 'label', for: 'e-name', text: '이름' }), name,
    h('span', { class: 'label', text: '생년월일' }), birth.el,
    h('label', { class: 'label', for: 'e-pw' }, '비밀번호 ', h('span', { class: 'hint', text: '4자 이상' })), pw.el,
    pw2 ? h('label', { class: 'label', for: 'e-pw2', text: '비밀번호 한 번 더' }) : null, pw2 ? pw2.el : null,
    pw2 ? h('p', { class: 'fine', text: '다음에 들어올 때도 이 비밀번호를 써요. 나만 아는 것으로 정해 주세요.' }) : null,
    err,
    h('button', { class: 'btn btn-board', type: 'submit', text: how === 'restart' ? '새로 시작하기' : '들어가기' }));
    put(box,
      h('a', { class: 'back', href: `#/c/${door.code}`, onclick: (e) => { e.preventDefault(); how = 'choose'; draw(); }, text: '처음으로' }),
      h('h1', { class: 'sheet-title', text: { new: '처음이에요', back: '결이 있어요', restart: '새로 시작하기' }[how] }),
      doorPlate(door),
      how === 'restart' ? h('p', { class: 'callout-lite', text: '비밀번호는 다시 찾을 수 없어요. 새로 시작하면 검사를 한 번 다시 하고, 선생님이 명부에서 예전 결과 이어 붙여 줘요. 같은 이름과 생년월일로 새 비밀번호를 정해 주세요.' }) : null,
      form,
      how === 'back' ? h('p', { class: 'center' }, h('button', { type: 'button', class: 'btn-text', text: '비밀번호가 생각나지 않아요', onclick: () => { how = 'restart'; draw(); } })) : null,
      seeBox);
    name.focus();
  };
  page('page-enter', h('div', { class: 'enter-wrap' }, box, localNote()));
  draw();
}

// ====================================================================== 학생: 첫 화면
async function rebuildIfNeeded(card) {
  if (!card || !needsRebuild(card)) return card;
  try {
    const raw = await store.myRaw(); if (!raw) return card;
    const r = cardFromRaw(raw, card.nickname, card.createdAt);
    if (!r) return card;
    const nc = r.card;
    const team = teamScores(raw.answers || {}); if (team) nc.team = team; else if (card.team) nc.team = card.team;
    await store.saveResult({ card: nc, raw: r.raw });
    toast('저장된 응답으로 결을 새로 읽었어요');
    return nc;
  } catch (e) { console.warn(e); return card; }
}
async function viewStudentHome(ctx) {
  let H = await store.studentHome({ fresh: true });
  if (!ctx.alive()) return;
  const card0 = H.me.card;
  const card = await rebuildIfNeeded(card0);
  if (card !== card0) H = await store.studentHome({ fresh: true });
  if (!ctx.alive()) return;
  document.title = `내 결 | ${APP}`;
  const name = H.me.name;
  const asked = H.lines.filter((l) => !l.left && l.askAt && !(l.replyAt && l.replyAt > l.askAt) && !(card && card.createdAt > l.askAt));
  const lastLine = H.lines.filter((l) => !l.left).sort((a, b) => String(b.joinedAt || '').localeCompare(String(a.joinedAt || '')))[0];
  const band = asked.length ? h('div', { class: 'band' },
    h('strong', { text: `${asked.map((l) => `${l.tname} 선생님`).join(', ')}이 다시 검사를 부탁했어요` }),
    h('p', { text: `지금 결은 ${ym(card && card.createdAt)}에 만들었어요. 그사이 내가 달라졌다고 느끼면 다시 해 보세요. 그대로라고 느끼면 지금 결을 계속 써도 괜찮아요.` }),
    h('div', { class: 'btn-row-tight' }, linkBtn('다시 검사하기', '#/s/test?again=1', 'btn-board btn-sm'), btn('지금 결 그대로 둘게요', async () => { await store.replyAsk(); toast("알겠어요. 선생님께 '지금 결 그대로'라고 전해 둘게요."); route(); }, 'btn-line btn-sm'))) : null;
  const teamRow = (t) => {
    const others = (t.members || []).filter((m) => m.k !== (store.student() || {}).uid).map((m) => nim(m.name));
    const who = others.length > 3 ? `${others.slice(0, 2).join(', ')} 외 ${others.length - 2}명` : others.join(', ');
    return h('a', { class: 'team-row', href: `#/s/g/${t.id}` },
      h('span', { class: 'small muted', text: `${t.title} · ${t.tname} 선생님` }),
      h('strong', { text: `${t.n + 1}조` }), h('span', { text: who ? `${who}과 함께해요` : '' }), h('span', { class: 'small', text: '우리 조 보기' }));
  };
  page('page-student wrap',
    lastLine ? h('p', { class: 'eyebrow-name', text: `${lastLine.school || ''} · ${lastLine.grade}학년 ${lastLine.ban}반 ${lastLine.no}번` }) : null,
    h('h1', { class: 'page-title', text: `${nim(name)}, 반가워요` }),
    band,
    card
      ? h('a', { class: 'me-card', href: '#/s/me', style: accentStyle(card) },
        h('span', { class: 'me-art', 'aria-hidden': 'true', svg: thumbFor(card) }),
        h('span', {}, h('span', { class: 'small muted', text: `내 결 · ${ym(card.createdAt)}에 만듦` }), h('strong', { class: 'me-name', text: nameOf(card).full }), h('span', { class: 'small', text: '눌러서 자세히 보기' })))
      : h('div', { class: 'empty-card' }, h('p', { text: '아직 검사를 하지 않았어요. 54문항이고 7분쯤 걸려요. 정답이 없으니 처음 떠오르는 대로 고르면 돼요.' }), linkBtn('검사 시작하기', '#/s/test', 'btn-board')),
    h('section', { class: 'group-status' },
      h('h2', { class: 'mini-title', text: '지금 내 조' }),
      H.teams.length ? h('div', { class: 'team-list' }, H.teams.map(teamRow)) : h('p', { class: 'muted', text: '아직 공개된 조가 없어요. 선생님이 조를 공개하면 여기에 차례로 모여요.' })),
    H.lines.length ? h('details', { class: 'more' }, h('summary', { text: `내 결을 볼 수 있는 선생님 (${H.lines.filter((l) => !l.left).length})` }),
      h('ul', { class: 'line-list' }, H.lines.map((l) => h('li', {}, `${l.tname} 선생님 · ${l.year}학년도 ${l.grade}-${l.ban}-${l.no}`, l.left ? h('span', { class: 'small muted', text: ' (나감)' }) : null))),
      linkBtn('내 자료에서 관리하기', '#/s/my', 'btn-text small')) : null,
    h('div', { class: 'after btn-row-tight' },
      linkBtn('내 자료', '#/s/my', 'btn-line btn-sm'),
      btn('이 기기에서 나가기', () => { store.signOutStudent(); toast('나갔어요'); go('/'); }, 'btn-text')));
}

// ====================================================================== 학생: 검사(학교판 문항)
async function viewTest(ctx) {
  const S = store.student();
  const oldCard = await store.myCard();
  const raw0 = oldCard ? await store.myRaw().catch(() => null) : null;
  const birthKey = store.myBirthKey() || (raw0 && raw0.birth ? `${raw0.birth.year}-${pad2(raw0.birth.month)}-${pad2(raw0.birth.day)}` : '');
  if (!ctx.alive()) return;
  document.title = `검사 | ${APP}`;
  const wantAgain = !!ctx.query.get('again') && !!oldCard;
  const fresh = () => ({ v: 2, owner: S.id, again: wantAgain, step: 'birth', birth: null, answers: {}, idx: 0, startedAt: Date.now() });
  let p = lsGet(PROG_KEY);
  if (!p || p.owner !== S.id || p.v !== 2 || (wantAgain && !p.again)) p = fresh();
  if (oldCard && !p.again) { go('/s/me'); return; }   // 결이 있으면 '다시 검사하기'로만 들어온다
  const again = !!p.again;
  const save = () => lsSet(PROG_KEY, p);
  const stage = h('div', { class: 'stage' });
  page('page-start', stage);
  const ITEMS2 = TEST_ITEMS;
  const N = ITEMS2.length;
  const answered = () => Object.keys(p.answers).filter((k) => ITEMS2.some((it) => it.id === k)).length;

  function stepBirth() {
    const prevBirth = raw0 && raw0.birth ? raw0.birth : null;
    if (!birthKey && !p.birthKey && !prevBirth) {
      // 이 기기에 생년월일이 없으면(새 창 등) 다시 받는다
      const b = birthSelects('t');
      const err = h('p', { class: 'err', role: 'alert' });
      put(stage, h('div', { class: 'wrap step' }, h('h1', { class: 'page-title', text: '생년월일을 알려 주세요' }), h('p', { class: 'muted', text: '사주 풀이에 쓰여요. 조를 짤 때는 검사 응답만 써요.' }), b.el, err,
        btn('다음', () => { if (!b.key()) { err.textContent = '생년월일을 모두 골라 주세요.'; return; } p.birthKey = b.key(); save(); stepBirthMore(b.key()); }, 'btn-board')));
      return;
    }
    if (again && prevBirth) {
      put(stage, h('div', { class: 'wrap step' },
        h('p', { class: 'step-count', text: '다시 검사하기' }),
        h('h1', { class: 'page-title', text: '다시 검사하기 전에' }),
        h('ul', { class: 'plain-list' },
          h('li', { text: '54문항을 처음부터 다시 골라요. 7분쯤 걸려요.' }),
          h('li', { text: '끝까지 마쳐야 바뀌어요. 중간에 그만두면 지금 결이 그대로 남아요.' }),
          h('li', { text: '다 하고 나면 새 결과 지금 결을 나란히 보고 고를 수 있어요.' }),
          h('li', { text: '새 결로 바꾸면 내가 들어간 선생님 명부와, 지금 함께하는 조 친구 화면에도 새 결이 보여요. 이미 정해진 조는 바뀌지 않아요.' })),
        h('p', { class: 'muted', text: '생년월일과 태어난 시각은 지난번 그대로 쓸게요.' }),
        h('div', { class: 'btn-col' }, btn(answered() ? '이어서 하기' : '그대로 시작하기', () => { p.birth = prevBirth; p.step = 'q'; save(); stepQuestions(); }, 'btn-board'), btn('태어난 시각을 새로 알게 됐어요', () => stepBirthMore(`${prevBirth.year}-${pad2(prevBirth.month)}-${pad2(prevBirth.day)}`), 'btn-text'), linkBtn('다음에 할게요', '#/s', 'btn-text'))));
      return;
    }
    stepBirthMore(birthKey || p.birthKey);
  }
  function stepBirthMore(key) {
    const [by, bm, bd] = String(key || '').split('-').map(Number);
    let cal = (p.birth && p.birth.calendar) || 'solar';
    let known = !!(p.birth && !p.birth.timeUnknown);
    const hSel = h('select', { class: 'field', 'aria-label': '태어난 시' }, h('option', { value: '', text: '시' }), Array.from({ length: 24 }, (_, i) => h('option', { value: String(i), text: `${i}시` })));
    const mSel = h('select', { class: 'field', 'aria-label': '태어난 분' }, h('option', { value: '', text: '분' }), Array.from({ length: 12 }, (_, i) => h('option', { value: String(i * 5), text: `${i * 5}분` })));
    const timeRow = h('div', { class: 'row2', hidden: !known ? true : null }, hSel, mSel);
    const err = h('p', { class: 'err', role: 'alert' });
    put(stage, h('div', { class: 'wrap step' },
      h('p', { class: 'step-count', text: '검사 전에 하나만' }),
      h('h1', { class: 'page-title', text: '생년월일을 한 번 더 확인해요' }),
      h('p', { class: 'muted', text: `들어올 때 적은 생년월일은 ${by}년 ${bm}월 ${bd}일이에요. 사주 풀이에 쓰여요. 조를 짤 때는 검사 응답만 쓰고 사주는 쓰지 않아요.` }),
      h('span', { class: 'label', text: '양력인가요, 음력인가요' }),
      seg('양력 또는 음력', [['solar', '양력'], ['lunar', '음력']], cal, (v) => { cal = v; }),
      h('span', { class: 'label', text: '태어난 시각' }),
      seg('태어난 시각', [['no', '몰라요'], ['yes', '알아요']], known ? 'yes' : 'no', (v) => { known = v === 'yes'; timeRow.hidden = !known; }),
      timeRow,
      h('p', { class: 'fine', text: '시각을 몰라도 괜찮아요. 모르면 하루의 기운만 빼고 읽어요.' }),
      err,
      h('div', { class: 'btn-col' }, btn(answered() ? '이어서 하기' : '검사 시작', () => {
        if (known && (hSel.value === '' || mSel.value === '')) { err.textContent = '태어난 시와 분을 골라 주세요. 모르면 "몰라요"를 눌러 주세요.'; return; }
        const birth = { calendar: cal, leap: false, year: by, month: bm, day: bd, timeUnknown: !known, hour: known ? +hSel.value : null, minute: known ? +mSel.value : null, region: 'seoul', gender: null };
        try { if (!computeSaju(birth)) throw new Error('x'); } catch { err.textContent = '그 날짜로는 사주를 계산하지 못했어요. 음력이면 날짜를 다시 확인해 주세요.'; return; }
        p.birth = birth; p.step = 'q'; save(); stepQuestions();
      }, 'btn-board'))));
  }

  function stepQuestions() {
    const every = Math.max(6, Math.min(14, Number(Q.INTERLUDE_EVERY) || 9));
    let locked = false, interTimer = null;
    if (p.idx >= N) { finish(); return; }
    const label = h('span', { class: 'qprog-label' }), fill = h('span', { class: 'qprog-fill' });
    const qText = h('h1', { class: 'q-text', id: 'q-text' });
    const opts = h('div', { class: 'q-opts', role: 'radiogroup', 'aria-labelledby': 'q-text' });
    const back = h('button', { type: 'button', class: 'btn-text q-back', text: '이전 문항', onclick: () => goBack() });
    const inter = h('div', { class: 'interlude', hidden: true, role: 'status', onclick: () => endInter() });
    put(stage, h('div', { class: 'wrap qwrap' }, h('div', { class: 'qprog', 'aria-hidden': 'true' }, label, h('span', { class: 'qprog-track' }, fill)), h('div', { class: 'qcard' }, qText, opts), h('div', { class: 'q-nav' }, back), inter));
    function draw() {
      const item = ITEMS2[p.idx], sel = p.answers[item.id];
      label.textContent = `결 짜는 중 ${p.idx + 1}/${N}`;
      fill.style.width = `${(answered() / N) * 100}%`;
      qText.textContent = item.text;
      put(opts, ...SCALE.map((s, i) => { const v = s.v || i + 1; return h('button', { type: 'button', role: 'radio', class: `q-opt q-opt-${i + 1}`, 'aria-checked': String(sel === v), dataset: { v: String(v) }, onclick: () => answer(v) }, h('span', { class: 'q-dot', 'aria-hidden': 'true' }), h('span', { class: 'q-opt-label', text: s.label })); }));
      back.textContent = p.idx === 0 ? '생년월일로 돌아가기' : '이전 문항';
      locked = false;
    }
    function answer(v) {
      if (locked) return; locked = true;
      p.answers[ITEMS2[p.idx].id] = v;
      opts.querySelectorAll('.q-opt').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === String(v))));
      save();
      setTimeout(() => {
        if (!ctx.alive()) return;
        p.idx += 1; save();
        if (p.idx >= N) { finish(); return; }
        const k = p.idx / every - 1;
        if (p.idx % every === 0 && Number.isInteger(k) && INTERLUDES && INTERLUDES[k]) { put(inter, h('p', { class: 'interlude-text', text: typeof INTERLUDES[k] === 'string' ? INTERLUDES[k] : INTERLUDES[k].text }), h('span', { class: 'interlude-tap', text: '누르면 바로 이어져요' })); inter.hidden = false; locked = true; interTimer = setTimeout(endInter, 2000); }
        else draw();
      }, 180);
    }
    function endInter() { if (inter.hidden) return; clearTimeout(interTimer); inter.hidden = true; draw(); }
    function goBack() { if (!inter.hidden) { endInter(); return; } if (p.idx === 0) { p.step = 'birth'; save(); stepBirth(); return; } p.idx -= 1; save(); draw(); }
    const onKey = (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const n = Number(e.key);
      if (n >= 1 && n <= SCALE.length) answer(SCALE[n - 1].v || n);
      else if (e.key === 'Backspace' || e.key === 'ArrowLeft') { e.preventDefault(); goBack(); }
    };
    document.addEventListener('keydown', onKey); onLeave(() => document.removeEventListener('keydown', onKey));
    draw();
  }

  async function finish() {
    let card, raw;
    try {
      const scores = scoreAnswers(p.answers, TEST_ITEMS);
      let full = null, pub = null;
      try { full = computeSaju(p.birth); pub = full ? toPublicSaju(full) : null; } catch (e) { console.warn(e); }
      card = buildCard({ nickname: S.name, scores, sajuPublic: pub });
      const team = teamScores(p.answers); if (team) card.team = team;
      raw = { answers: { ...p.answers }, birth: p.birth, sajuFull: full ? JSON.parse(JSON.stringify(full)) : null, scores, savedAt: new Date().toISOString() };
    } catch (e) {
      console.error(e);
      put(stage, h('div', { class: 'wrap step' }, h('h1', { class: 'page-title', text: '결을 읽다가 실이 엉켰어요' }), h('p', { class: 'muted', text: '응답은 그대로 남아 있어요. 새로고침한 뒤 이어서 해 주세요.' }), btn('새로고침', () => location.reload())));
      return;
    }
    const commit = async () => {
      const lines = ['응답을 한 올씩 고르는 중', '타고난 오행을 펼쳐 보는 중', '함께할 때의 자리를 찾는 중', '결 무늬를 짜는 중'];
      const msg = h('p', { class: 'reading-text', role: 'status', text: lines[0] });
      put(stage, h('div', { class: 'reading', style: accentStyle(card) }, h('div', { class: 'reading-art', 'aria-hidden': 'true', svg: artFor(card, 800, 800, { animate: !reduceMotion() }) }), h('div', { class: 'reading-box' }, h('h1', { class: 'reading-title', text: '결을 읽는 중' }), msg)));
      let li = 0; const ticker = setInterval(() => { li = Math.min(lines.length - 1, li + 1); msg.textContent = lines[li]; }, 650); onLeave(() => clearInterval(ticker));
      const t0 = Date.now();
      const res = await store.saveResult({ card, raw });
      store.forgetBirthKey();
      await sleep(Math.max(0, (reduceMotion() ? 500 : 2400) - (Date.now() - t0)));
      clearInterval(ticker);
      lsDel(PROG_KEY);
      if (again && res.teachers) toast(`새 결로 바꿨어요. 선생님 명부 ${res.teachers}곳에도 새로 보냈어요.`);
      if (ctx.alive()) go('/s/me');
    };
    // 다시 검사: 새 결과 지금 결을 나란히 보고 고르기
    if (again && oldCard) {
      lsDel(PROG_KEY);
      put(stage, h('div', { class: 'wrap step' },
        h('h1', { class: 'page-title', text: '새 결이 나왔어요' }),
        h('div', { class: 'compare' },
          h('div', { class: 'cmp-card', style: accentStyle(oldCard) }, h('span', { class: 'small muted', text: `지금 결 · ${ym(oldCard.createdAt)}` }), h('span', { class: 'me-art', 'aria-hidden': 'true', svg: thumbFor(oldCard) }), h('strong', { text: nameOf(oldCard).full })),
          h('div', { class: 'cmp-card', style: accentStyle(card) }, h('span', { class: 'small muted', text: '새 결 · 오늘' }), h('span', { class: 'me-art', 'aria-hidden': 'true', svg: thumbFor(card) }), h('strong', { text: nameOf(card).full }))),
        h('p', { text: '어느 결이 지금의 나에 더 가까워요?' }),
        h('div', { class: 'btn-col' },
          btn('새 결로 바꾸기', () => commit(), 'btn-board'),
          btn('지금 결 그대로 두기', async () => { await store.replyAsk().catch(() => 0); toast('지금 결을 그대로 둘게요'); go('/s'); }, 'btn-line')),
        h('p', { class: 'fine', text: '어느 쪽을 골라도 괜찮아요. 고르지 않은 쪽 응답은 저장하지 않아요.' })));
      return;
    }
    await commit();
  }
  if (p.step === 'q' && p.birth) stepQuestions(); else stepBirth();
}

async function viewMe(ctx) {
  const card = await store.myCard();
  if (!ctx.alive()) return;
  if (!card) { go('/s/test'); return; }
  selfView(card, { back: '#/s', backLabel: '첫 화면으로', who: 'self', foot: h('div', { class: 'after btn-row-tight' }, linkBtn('다시 검사하기', '#/s/test?again=1', 'btn-line btn-sm'), h('span', { class: 'small muted', text: '결이 달라졌다고 느낄 때만 해 보세요.' })) });
}
async function viewTeam(ctx, tid) {
  const [t, mine] = await Promise.all([store.myTeam(tid), store.myCard()]);
  if (!ctx.alive()) return;
  if (!t) { emptyState('조를 볼 수 없어요', '선생님이 공개를 내렸거나, 이 조에 들어 있지 않아요.', [linkBtn('첫 화면', '#/s')]); return; }
  document.title = `${t.title} ${t.n + 1}조 | ${APP}`;
  const members = t.members.map((m) => ({ pid: m.pid, name: m.name, me: m.me, card: m.me ? mine : m.card }));
  groupView(members, { back: '#/s', backLabel: '첫 화면', title: `${t.title} ${t.n + 1}조`, sub: `${t.tname} 선생님 · ${t.members.length}명`, onPerson: (m) => go(`/s/g/${tid}/p/${m.pid}`), emptyLabel: '아직 결이 보이지 않아요', hiddenNote: '결이 보이지 않는 친구와는 함께 활동하며 알아가요.' });
}
async function viewPair(ctx, tid, pid) {
  const [mine, t] = await Promise.all([store.myCard(), store.myTeam(tid)]);
  if (!ctx.alive()) return;
  const other = t && t.members.find((m) => m.pid === pid);
  if (!mine || !other || !other.card) { emptyState('친구 결을 볼 수 없어요', '같은 조로 공개된 친구 가운데, 결이 보이는 친구만 볼 수 있어요.', [linkBtn('우리 조', `#/s/g/${tid}`)]); return; }
  let rep = null;
  try { rep = pairReport(mine, other.card, 'friend'); } catch (e) { console.error(e); }
  const S = store.student();
  document.title = `${josa(nim(S.name), '과')} ${nim(other.name)} | ${APP}`;
  if (!rep) { emptyState('관계 보고서를 짜지 못했어요', '잠시 뒤 다시 열어 주세요.', [linkBtn('우리 조', `#/s/g/${tid}`)]); return; }
  const content = h('div', { class: 'report-wrap' });
  const opts = { names: [nim(S.name), nim(other.name)], style: accentStyle(mine) };
  const isMap = (x) => x && (x.blocks || []).some((b) => b.type === 'meter') && !(x.blocks || []).some((b) => b.type === 'list' || b.type === 'scene');
  const lay = (list) => { const secs = (list || []).filter(Boolean); const map = secs.find(isMap); const rest = secs.filter((x) => x !== map); return [map ? mapPanel(map, opts) : null, rest.length ? cardsOf(rest, opts) : null]; };
  const lensTabs = (rep.lenses || []).filter((l) => l && (l.sections || []).length).map((l) => ({ id: l.id, label: l.title }));
  const draw = (x) => { if (x === 'all') put(content, h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }), lay(rep.sections)); else { const L = rep.lenses.find((l) => l.id === x); put(content, lay(L ? L.sections : [])); } };
  page('page-pair',
    h('section', { class: 'hero hero-pair', style: accentStyle(mine) },
      h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: drawPair(mine, other.card, { width: 900, height: 640, dark: isDark(), animate: !reduceMotion(), elementA: nameOf(mine).element || undefined, elementB: nameOf(other.card).element || undefined }) }),
      h('div', { class: 'hero-sheet' }, h('div', { class: 'wrap' },
        h('a', { class: 'back', href: `#/s/g/${tid}`, text: '우리 조' }),
        h('p', { class: 'hero-who', text: `${josa(nim(S.name), '과')} ${nim(other.name)}, 같은 조 친구` }),
        h('h1', { class: 'hero-name', text: rep.comboName || '둘의 결' }),
        rep.chem ? h('p', { class: 'chem' }, rep.chem.emoji ? h('span', { class: 'chem-emoji', 'aria-hidden': 'true', text: rep.chem.emoji }) : null, h('strong', { text: rep.chem.name || '' })) : null,
        rep.tagline ? h('p', { class: 'hero-tagline' }, rich(rep.tagline)) : null,
        rep.tags && rep.tags.length ? renderBlock({ type: 'tags', items: rep.tags }) : null))),
    h('div', { class: 'wrap body', style: accentStyle(mine) },
      tabs([{ id: 'all', label: '한눈에' }, ...lensTabs], 'all', draw, 'tabs tabs-main tabs-scroll'),
      content,
      h('p', { class: 'fine after', text: '친구 관계 보고서는 누가 낫고 못하다를 가리는 게 아니라, 두 결이 만나는 모양을 읽는 거예요.' })));
  draw('all');
}

// ====================================================================== 학생: 내 자료
async function viewMyData(ctx) {
  const H = await store.studentHome({ fresh: true });
  if (!ctx.alive()) return;
  document.title = `내 자료 | ${APP}`;
  const leave = (l) => {
    const s = openSheet(`${l.tname} 선생님 명부에서 나가기`,
      h('p', { text: `나가면 ${l.tname} 선생님은 더 이상 내 결을 볼 수 없어요. 지금 함께하는 조에는 이름만 남고, 친구 화면에서도 내 결이 보이지 않아요.` }),
      h('p', { class: 'fine', text: '선생님 명부와 지난 조 기록에는 이름과 번호만 남아요. 다시 들어오려면 선생님 링크를 한 번 더 누르면 돼요. 다시 검사는 하지 않아요.' }),
      h('div', { class: 'btn-col' }, btn('나가기', async () => { await store.leaveTeacher(l.teacher); s.close(); toast('나갔어요'); route(); }, 'btn-danger'), btn('그만두기', () => s.close(), 'btn-line')));
  };
  const delSheet = () => {
    const b = birthSelects('d'); const pw = pwField('d-pw', '비밀번호', 'current-password'); const err = h('p', { class: 'err', role: 'alert' });
    const s = openSheet('내 자료 모두 지우기',
      h('p', { text: '내 결, 검사 응답, 생년월일이 모두 지워지고, 선생님 명부와 조 친구 화면에서도 내 결이 사라져요.' }),
      h('p', { class: 'callout-lite', text: '선생님 명부와 지난 조 기록에는 이름과 번호만 남아요. 지운 뒤에는 되돌릴 수 없고, 다시 쓰려면 처음부터 검사해야 해요.' }),
      h('span', { class: 'label', text: '생년월일' }), b.el, h('span', { class: 'label', text: '비밀번호' }), pw.el, err,
      h('div', { class: 'btn-col' }, btn('모두 지우기', async (e) => {
        if (!b.key() || !pw.input.value) { err.textContent = '생년월일과 비밀번호를 적어 주세요.'; return; }
        e.currentTarget.disabled = true;
        try { await store.checkStudentPassword({ birthKey: b.key(), password: pw.input.value }); await store.deleteMe(); s.close(); toast('내 자료를 모두 지웠어요'); go('/'); }
        catch (x) { err.textContent = x.message; e.currentTarget.disabled = false; }
      }, 'btn-danger'), btn('그만두기', () => s.close(), 'btn-line')));
  };
  page('page-student wrap',
    h('a', { class: 'back', href: '#/s', text: '첫 화면' }),
    h('h1', { class: 'page-title', text: '내 자료' }),
    h('section', { class: 'step-card' },
      h('h2', { class: 'mini-title', text: '같은 조 친구에게 내 결 보여 주기' }),
      seg('보여 주기', [['on', '보여 줄게요'], ['off', '이름만']], H.me.share ? 'on' : 'off', async (v) => { await store.setShare(v === 'on'); toast(v === 'on' ? '같은 조 친구에게 결이 보여요' : '친구 화면에는 이제 이름만 보여요'); }),
      h('p', { class: 'fine', text: '끄면 친구 화면에는 이름만 보이고, 결 칸은 검사를 안 한 친구와 똑같이 "아직 결이 보이지 않아요"로 나와요. 선생님은 그대로 볼 수 있어요.' })),
    h('section', { class: 'step-card' },
      h('h2', { class: 'mini-title', text: '내 결을 볼 수 있는 선생님' }),
      H.lines.length ? h('ul', { class: 'line-list' }, H.lines.map((l) => h('li', {},
        h('span', { text: `${l.tname} 선생님 · ${l.school || ''} · ${l.year}학년도 ${l.grade}-${l.ban}-${l.no}` }),
        l.left ? h('span', { class: 'small muted', text: ' 나감' }) : btn('나가기', () => leave(l), 'btn-text small')))) : h('p', { class: 'muted', text: '아직 들어간 선생님 명부가 없어요.' })),
    h('section', { class: 'step-card' },
      h('h2', { class: 'mini-title', text: '지우기' }),
      btn('내 자료 모두 지우기', delSheet, 'btn-danger-line')),
    h('div', { class: 'after' }, btn('이 기기에서 나가기', () => { store.signOutStudent(); toast('나갔어요'); go('/'); }, 'btn-text')));
}

// ====================================================================== 시작
let lastHash = location.hash, skipHash = false;
function onHash() {
  if (skipHash) { skipHash = false; lastHash = location.hash; return; }
  if (planDirty && !confirm('바꾼 조 편성을 아직 저장하지 않았어요. 이 화면을 나갈까요?')) { skipHash = true; location.hash = lastHash; return; }
  planDirty = false; lastHash = location.hash; route();
}
function boot() {
  window.__modumReady = true;
  const b = document.getElementById('boot'); if (b) b.remove();
  window.addEventListener('hashchange', onHash);
  window.addEventListener('beforeunload', (e) => { if (planDirty) { e.preventDefault(); e.returnValue = ''; } });
  route();
}
boot();
