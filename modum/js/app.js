// 모둠결 — 화면과 길 찾기
// 선생님: 로그인 → 새 학년 만들기(학년·학급 수·반별 인원·조별 인원) → 반 링크 한꺼번에 → 출석부 → 조 짜기 → 발표
// 학생: 반 링크 → 번호·이름·생년월일·비밀번호 → 7분 검사 → 내 결 → (발표 후) 우리 모둠·친구 관계
import './school/adapt.js';            // 학교판 문구를 가장 먼저 씌운다(보고서 모듈보다 앞)
import * as store from './mstore.js';
import { SCALE, ITEMS, INTERLUDES } from './questions.js';
import * as Q from './questions.js';
import { scoreAnswers } from './scoring.js';
import { computeSaju, toPublicSaju } from './saju.js';
import { buildCard } from './integrate.js';
import { gyeolName, selfReport } from './reportSelf.js';
import { pairReport } from './reportPair.js';
import { groupReport } from './reportGroup.js';
import { h, rich, renderSections, renderBlock, renderCards, compactSection, autoSummary } from './render.js';
import { drawGyeol, drawThumb, drawPair, paletteOf, mix } from './pattern.js';
import { josa } from './util/text.js';
import { groupSizes, sizeOptions, sizesLabel, sizesWords, checkSizes, sum } from './groupSizes.js';
import { makePlans, evaluate, describePlan, ACTIVITY } from './grouping.js';

const APP = '모둠결';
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
const ACT_LABEL = { general: '일반', lab: '실험', debate: '토의', project: '프로젝트' };
const PROG_KEY = 'modum.testProgress';

function put(node, ...kids) { node.replaceChildren(); for (const k of kids.flat(Infinity)) if (k != null && k !== false) node.append(k instanceof Node ? k : document.createTextNode(String(k))); return node; }
let toastTimer = null;
function toast(msg) { const t = document.getElementById('toast'); if (!t) return; t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); }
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
function loading(text = '불러오는 중') { page('page-loading', h('div', { class: 'loader', role: 'status' }, h('span', { class: 'loader-line', 'aria-hidden': 'true' }), h('span', { text }))); }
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
  const draw = () => put(box, ...options.map(([v, label]) => h('button', { type: 'button', role: 'radio', class: 'seg-btn', 'aria-checked': String(v === value), onclick: () => { value = v; draw(); onPick(v); } , text: label })));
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
const plateNum = (c) => `${c.grade}-${c.no}`;
function plate(c, extra) {
  return h('div', { class: 'plate' },
    h('span', { class: 'plate-num', text: plateNum(c) }),
    h('span', {}, h('span', { class: 'plate-school', text: c.school || '' }), h('span', { class: 'plate-class', text: `${c.grade}학년 ${c.no}반` }), extra ? h('span', { class: 'plate-count', text: extra }) : null));
}
const localNote = () => (store.remoteReady ? null : h('p', { class: 'local-note', text: '로컬 미리보기예요. 모든 자료가 이 브라우저에만 저장되고, 학생 링크도 이 브라우저에서만 열려요. 실제 반에 나눠 주려면 파이어베이스 연결이 필요해요.' }));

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
    T ? h('a', { href: '#/t', class: 'nav-link', text: '내 학년' }) : null,
    S ? h('a', { href: '#/s', class: 'nav-link', text: '내 결' }) : null,
    !T && !S ? h('a', { href: '#/', class: 'nav-link', text: '로그인' }) : null);
}
async function route() {
  cleanups.forEach((f) => { try { f(); } catch { /* 무시 */ } }); cleanups = [];
  const seq = ++routeSeq;
  const { parts, query } = parseHash();
  const ctx = { query, alive: () => seq === routeSeq };
  setNav();
  const [a, b, c, d] = parts;
  document.body.classList.toggle('is-login', !a);
  try {
    if (!a) await viewLogin(ctx);
    else if (a === 'c') await viewEnter(ctx, b);
    else if (a === 't') {
      if (b === 'signup') await viewSignup(ctx);
      else if (!store.teacher()) { go('/'); return; }
      else if (!b) await viewTeacherHome(ctx);
      else if (b === 'new') await viewNewTerm(ctx);
      else if (b === 'term') await viewTerm(ctx, c);
      else if (b === 'class') await viewClass(ctx, c);
      else if (b === 'print') await viewPrint(ctx, c);
      else if (b === 'student') await viewTeacherStudent(ctx, c, d);
      else if (b === 'group') await viewTeacherGroup(ctx, c, d);
      else emptyState('길을 잃었어요', '주소가 조금 달라진 것 같아요.', [linkBtn('내 학년으로', '#/t')]);
    } else if (a === 's') {
      if (!store.student()) { emptyState('반 링크로 들어와 주세요', '선생님이 나눠 준 반 링크를 누르거나, 처음 화면에서 입장 코드를 넣어 주세요.', [linkBtn('처음 화면', '#/')]); return; }
      if (!b) await viewStudentHome(ctx);
      else if (b === 'test') await viewTest(ctx);
      else if (b === 'me') await viewMe(ctx);
      else if (b === 'group') await viewGroup(ctx);
      else if (b === 'pair') await viewPair(ctx, c);
      else go('/s');
    } else emptyState('길을 잃었어요', '주소가 조금 달라진 것 같아요. 처음 화면에서 다시 시작해 볼까요?', [linkBtn('처음으로', '#/')]);
  } catch (e) {
    console.error(e);
    if (!ctx.alive()) return;
    if (e && e.code === 'need_teacher') { go('/'); return; }
    emptyState('화면을 열지 못했어요', (e && e.message) || '잠시 뒤 다시 시도해 주세요.', [btn('새로고침', () => location.reload()), linkBtn('처음으로', '#/', 'btn-line')]);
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

async function viewLogin(ctx) {
  document.title = `${APP} | 학생들의 결을 보고 조를 짜요`;
  const T = store.teacher(), S = store.student();
  const role = ctx.query.get('as') === 'student' ? 'student' : 'teacher';
  // 선생님
  const email = h('input', { class: 'field', id: 't-email', type: 'email', inputmode: 'email', autocomplete: 'username', placeholder: 'school@example.com' });
  const pw = pwField('t-pw', '비밀번호', 'current-password');
  const tErr = h('p', { class: 'err', role: 'alert' });
  const tForm = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); tErr.textContent = ''; clearInvalid(tForm);
    const v = email.value.trim();
    if (!v) return fail(tErr, email, '이메일을 적어 주세요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return fail(tErr, email, '이메일 모양을 확인해 주세요. 예: school@example.com');
    if (!pw.input.value) return fail(tErr, pw.input, '비밀번호를 적어 주세요.');
    try { await store.teacherLogin({ email: v, password: pw.input.value }); toast('어서 오세요, 선생님'); go('/t'); } catch (x) { tErr.textContent = x.message; }
  } },
  h('label', { class: 'label', for: 't-email', text: '이메일' }), email,
  h('label', { class: 'label', for: 't-pw', text: '비밀번호' }), pw.el, tErr,
  h('button', { class: 'btn btn-board', type: 'submit', text: '로그인' }),
  h('p', { class: 'center' }, h('button', { type: 'button', class: 'btn-text', text: '비밀번호를 잊었어요', onclick: async () => {
    tErr.textContent = ''; clearInvalid(tForm);
    const v = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return fail(tErr, email, '비밀번호를 다시 정할 이메일을 위 칸에 먼저 적어 주세요.');
    try { toast(await store.teacherResetPassword(v)); } catch (x) { tErr.textContent = x.message; }
  } })));
  const tPanel = h('section', { id: 'panel-teacher', role: 'tabpanel', 'aria-labelledby': 'tab-teacher' },
    h('h2', { class: 'sheet-title', text: '선생님 로그인' }),
    h('p', { class: 'sheet-lead', text: '학년과 반을 만들고, 반마다 들어올 링크를 한꺼번에 받아요.' }),
    T ? h('p', { class: 'callout-lite' }, `${nim(T.name)}으로 로그인되어 있어요. `, h('a', { href: '#/t', text: '내 학년으로 가기' })) : null,
    tForm,
    h('div', { class: 'or-line', text: '처음 오셨나요' }),
    linkBtn('선생님 계정 만들기', '#/t/signup', 'btn-line'),
    h('p', { class: 'fine', text: '학생들의 결과는 그 반을 만든 선생님만 모아 볼 수 있어요. 학생이 적은 생년월일과 문항 응답은 선생님에게도 보이지 않아요.' }));
  // 학생
  const code = h('input', { class: 'field field-code', id: 's-code', maxlength: '6', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: '예: K7P2QM' });
  code.addEventListener('input', () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); });
  const sErr = h('p', { class: 'err', role: 'alert' });
  const sForm = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); sErr.textContent = ''; clearInvalid(sForm);
    if (code.value.length !== 6) return fail(sErr, code, '입장 코드 6자를 모두 적어 주세요.');
    const c = await store.classByCode(code.value);
    if (!c) return fail(sErr, code, '그 코드로 된 반이 없어요. 선생님이 알려 준 코드를 다시 확인해 주세요.');
    go(`/c/${c.code}`);
  } },
  h('label', { class: 'label', for: 's-code' }, '입장 코드 ', h('span', { class: 'hint', text: '선생님이 알려 준 6자' })),
  h('div', { class: 'code-row' }, code, h('button', { class: 'btn btn-board', type: 'submit', text: '반 찾기' })), sErr);
  const sPanel = h('section', { id: 'panel-student', role: 'tabpanel', 'aria-labelledby': 'tab-student' },
    h('h2', { class: 'sheet-title', text: '우리 반 들어가기' }),
    h('p', { class: 'sheet-lead', text: '선생님이 보낸 반 링크를 누르면 바로 들어갈 수 있어요. 링크가 안 열리면 입장 코드를 넣어 주세요.' }),
    S ? h('p', { class: 'callout-lite' }, `${nim(S.name)}으로 들어와 있어요. `, h('a', { href: '#/s', text: '내 결로 가기' })) : null,
    sForm,
    h('p', { class: 'fine', text: '내 결과는 나와 선생님이 보고, 조가 정해지면 같은 조 친구들도 볼 수 있어요.' }));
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
  const err = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; clearInvalid(form);
    if (!name.value.trim()) return fail(err, name, '이름을 적어 주세요.');
    if (!school.value.trim()) return fail(err, school, '학교 이름을 적어 주세요. 학생 화면의 반 문패에 나와요.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())) return fail(err, email, '이메일 모양을 확인해 주세요.');
    if (pw.input.value.length < 6) return fail(err, pw.input, '비밀번호는 6자 이상으로 정해 주세요.');
    try { await store.teacherSignUp({ name: name.value, school: school.value, email: email.value, password: pw.input.value }); toast('계정을 만들었어요'); go('/t'); } catch (x) { err.textContent = x.message; }
  } },
  h('label', { class: 'label', for: 'su-name', text: '이름' }), name,
  h('label', { class: 'label', for: 'su-school', text: '학교' }), school,
  h('label', { class: 'label', for: 'su-email', text: '이메일' }), email,
  h('label', { class: 'label', for: 'su-pw', text: '비밀번호' }), pw.el, err,
  h('button', { class: 'btn btn-board', type: 'submit', text: '계정 만들기' }));
  page('page-narrow wrap', h('a', { class: 'back', href: '#/', text: '처음 화면' }), h('h1', { class: 'page-title', text: '선생님 계정 만들기' }), localNote(), form);
  name.focus();
}

// ====================================================================== 선생님: 내 학년
async function viewTeacherHome(ctx) {
  document.title = `내 학년 | ${APP}`;
  const T = store.teacher();
  const terms = await store.listTerms();
  if (!ctx.alive()) return;
  const list = terms.length
    ? h('div', { class: 'term-list' }, terms.map((t) => {
      const total = sum(t.classes.map((c) => c.size)), joined = sum(t.classes.map((c) => c.joined)), done = sum(t.classes.map((c) => c.done));
      return h('a', { class: 'term-card', href: `#/t/term/${t.id}` },
        h('span', { class: 'term-year', text: `${t.year}학년도 ${t.semester}학기` }),
        h('strong', { class: 'term-title', text: `${t.grade}학년${t.title ? ` ${t.title}` : ''}` }),
        h('span', { class: 'term-meta', text: `${t.classes.length}개 반, 검사 마친 학생 ${done}/${total}명` }),
        h('span', { class: 'prog' }, h('span', { class: 'prog-fill', style: { width: `${total ? Math.round((done / total) * 100) : 0}%` } })),
        joined > done ? h('span', { class: 'term-meta muted', text: `들어와서 검사 중인 학생 ${joined - done}명` }) : null);
    }))
    : h('div', { class: 'empty-card' }, h('p', { text: '아직 만든 학년이 없어요. 학년과 반을 만들면 반마다 링크가 생겨요.' }));
  page('page-teacher wrap-wide',
    h('div', { class: 'head-row' },
      h('div', {}, h('p', { class: 'eyebrow-name', text: `${nim(T.name)} · ${T.school}` }), h('h1', { class: 'page-title', text: '내 학년' })),
      linkBtn('새 학년 만들기', '#/t/new', 'btn-board')),
    localNote(), list,
    h('div', { class: 'after' }, btn('로그아웃', () => { store.signOutTeacher(); toast('로그아웃했어요'); go('/'); }, 'btn-text')));
}

/** 반별 인원·조 인원 고치기 칸(새 학년 만들기와 나중에 고치기에서 같이 씀)
 *  st = { perGroup, modeAll, classes:[{ no, size, mode, custom }] } */
function rowsEditor(st, onChange = () => {}) {
  const box = h('div', { class: 'class-rows' });
  const summary = h('p', { class: 'summary-line' });
  const sizesOf = (c) => (c.mode === 'custom' && c.custom ? c.custom : groupSizes(c.size, st.perGroup, c.mode));
  const draw = () => {
    put(box, st.classes.map((c) => {
      const opts = sizeOptions(c.size, st.perGroup);
      const sizes = sizesOf(c);
      const chk = checkSizes(sizes, c.size);
      const sizeIn = h('input', { class: 'field field-num', type: 'number', inputmode: 'numeric', min: '2', max: String(store.LIMITS.classSize), value: String(c.size), 'aria-label': `${c.no}반 인원` });
      sizeIn.addEventListener('change', () => { const v = Math.max(2, Math.min(store.LIMITS.classSize, Math.floor(+sizeIn.value || 0))); c.size = v; if (c.mode === 'custom') c.custom = groupSizes(v, st.perGroup, 'more'); draw(); });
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
        h('span', { class: 'cr-name', text: `${c.no}반` }),
        h('span', { class: 'cr-size' }, sizeIn, h('span', { text: '명' })),
        h('span', { class: 'cr-result' }, h('strong', { text: sizesLabel(sizes) }), h('span', { class: `cr-check${chk.ok ? ' ok' : ''}`, text: chk.ok ? sizesWords(sizes) : chk.text })),
        chips, custom);
    }));
    const total = sum(st.classes.map((c) => c.size)), groups = sum(st.classes.map((c) => sizesOf(c).length));
    const bad = st.classes.filter((c) => !checkSizes(sizesOf(c), c.size).ok).length;
    summary.textContent = `${st.classes.length}개 반, 학생 ${total}명, 조 ${groups}개${bad ? ` — 인원이 안 맞는 반이 ${bad}개 있어요` : ''}`;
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

// ====================================================================== 선생님: 새 학년 만들기
async function viewNewTerm() {
  document.title = `새 학년 만들기 | ${APP}`;
  const T = store.teacher();
  const nowY = new Date().getFullYear();
  const st = { year: new Date().getMonth() >= 9 ? nowY + 1 : nowY, semester: 1, grade: 1, activity: 'general', count: 8, base: 24, perGroup: 4, modeAll: 'more', classes: [] };
  const sync = () => { const old = st.classes; st.classes = Array.from({ length: st.count }, (_, i) => old[i] || { no: i + 1, size: st.base, mode: st.modeAll, custom: null }); };
  sync();
  const ed = rowsEditor(st);
  const yearSel = h('select', { class: 'field field-year', 'aria-label': '학년도' }, Array.from({ length: 12 }, (_, i) => nowY - 1 + i).map((y) => h('option', { value: String(y), selected: y === st.year ? true : null, text: `${y}학년도` })));
  yearSel.addEventListener('change', () => { st.year = +yearSel.value; });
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
      const term = await store.createTerm({ year: st.year, semester: st.semester, grade: st.grade, title: title.value, perGroup: st.perGroup, activity: st.activity, classes: st.classes.map((c) => ({ no: c.no, size: c.size, mode: c.mode, sizes: ed.sizesOf(c) })) });
      toast(`${st.classes.length}개 반을 만들었어요`);
      go(`/t/term/${term.id}`);
    } catch (x) { err.textContent = x.message; make.disabled = false; }
  }, 'btn-board btn-wide');
  page('page-teacher wrap',
    h('a', { class: 'back', href: '#/t', text: '내 학년' }),
    h('h1', { class: 'page-title', text: '새 학년 만들기' }),
    h('p', { class: 'muted', text: `${T.school}의 반을 한꺼번에 만들어요. 다 만들면 반마다 들어올 링크와 입장 코드가 생겨요. 인원과 조는 만든 뒤에도 고칠 수 있어요.` }),
    h('section', { class: 'step-card' },
      h('h2', { class: 'step-title' }, h('span', { class: 'step-no', text: '1' }), '어느 학년인가요'),
      h('div', { class: 'grid2' },
        h('div', {}, h('span', { class: 'label', text: '학년도' }), yearSel),
        h('div', {}, h('span', { class: 'label', text: '학기' }), seg('학기', [[1, '1학기'], [2, '2학기']], st.semester, (v) => { st.semester = v; }))),
      h('span', { class: 'label', text: '학년' }), seg('학년', [[1, '1학년'], [2, '2학년'], [3, '3학년']], st.grade, (v) => { st.grade = v; }),
      h('label', { class: 'label' }, '이름표 ', h('span', { class: 'hint', text: '없어도 돼요' })), title,
      h('span', { class: 'label', text: '어떤 활동의 조인가요' }),
      activityPicker(st.activity, (v) => { st.activity = v; }),
      h('p', { class: 'fine', text: '활동에 따라 조마다 꼭 들어가야 할 친구가 달라지고, 역할 이름도 바뀌어요. 반마다 조를 짤 때 다시 고를 수 있어요.' })),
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

/** 만든 뒤에 반 인원·조 인원 고치기(학년 전체 또는 반 하나) */
function editSizesSheet(term, only, done) {
  const classes = (only ? term.classes.filter((c) => c.id === only) : term.classes).map((c) => ({ id: c.id, no: c.no, size: c.size, mode: c.mode || 'more', custom: c.mode === 'custom' ? c.sizes.slice() : null, orig: c }));
  const st = { perGroup: term.perGroup || 4, modeAll: 'more', classes };
  const ed = rowsEditor(st);
  const perStep = stepper(st.perGroup, store.LIMITS.perGroupMin, store.LIMITS.perGroupMax, (v) => { st.perGroup = v; st.classes.forEach((c) => { if (c.mode === 'custom') { c.mode = 'more'; c.custom = null; } }); ed.draw(); }, '조별 인원');
  const err = h('p', { class: 'err', role: 'alert' });
  const addBtn = !only ? btn('반 더하기', () => { const no = Math.max(0, ...st.classes.map((c) => c.no)) + 1; st.classes.push({ id: null, no, size: st.classes.length ? st.classes[st.classes.length - 1].size : 24, mode: 'more', custom: null }); ed.draw(); }, 'btn-line btn-sm') : null;
  const dropBtn = !only ? btn('마지막 반 빼기', () => {
    const last = st.classes[st.classes.length - 1];
    if (!last) return;
    if (last.orig && (last.orig.joined || 0) > 0) { err.textContent = `${last.no}반에는 학생이 들어와 있어서 뺄 수 없어요. 출석부에서 먼저 정리해 주세요.`; return; }
    st.classes.pop(); ed.draw();
  }, 'btn-line btn-sm') : null;
  const saveBtn = btn('고친 내용 저장', async () => {
    err.textContent = '';
    const bad = ed.firstBad(); if (bad) { err.textContent = `${bad.no}반은 조 인원의 합이 반 인원과 맞지 않아요.`; return; }
    saveBtn.disabled = true;
    try {
      if (!only && st.perGroup !== term.perGroup) await store.updateTerm(term.id, { perGroup: st.perGroup });
      for (const c of st.classes) {
        const sizes = ed.sizesOf(c);
        if (c.id) { const o = c.orig; if (o.size !== c.size || o.mode !== c.mode || (o.sizes || []).join() !== sizes.join()) await store.updateClass(c.id, { size: c.size, mode: c.mode, sizes }); }
        else await store.addClass(term.id, { no: c.no, size: c.size, mode: c.mode, sizes });
      }
      if (!only) for (const c of term.classes) if (!st.classes.some((x) => x.id === c.id)) await store.deleteClass(c.id);
      s.close(); toast('고친 인원과 조를 저장했어요'); done();
    } catch (x) { err.textContent = x.message; saveBtn.disabled = false; }
  }, 'btn-board');
  const s = openSheet(only ? '반 인원과 조 고치기' : '반 인원과 조 고치기',
    h('p', { class: 'muted small', text: '이미 짠 조가 있으면 저장한 뒤 조 짜기에서 다시 섞어 주세요. 학생이 고른 번호는 그대로 남아요.' }),
    !only ? h('div', { class: 'grid2' }, h('div', {}, h('span', { class: 'label', text: '조별 인원' }), perStep), h('div', { class: 'btn-row-tight sheet-btns' }, addBtn, dropBtn)) : null,
    ed.box, ed.summary, err, h('div', { class: 'btn-col' }, saveBtn));
  ed.draw();
}

// ───────────── 안내문(팝업에서 고치고 복사)
const NOTICE_DEFAULT = '[{학년}학년 {반}반] 모둠결 검사 링크예요.\n번호, 이름, 생년월일을 정확히 넣고 7분쯤 걸리는 검사를 해 주세요. 비밀번호는 나만 아는 걸로 정해요.\n{링크}\n(링크가 안 열리면 입장 코드: {코드})';
const fillNotice = (tpl, c) => String(tpl || NOTICE_DEFAULT).replaceAll('{학년}', c.grade).replaceAll('{반}', c.no).replaceAll('{링크}', classUrl(c)).replaceAll('{코드}', c.code);
const toTemplate = (text, c) => text.replaceAll(classUrl(c), '{링크}').replaceAll(c.code, '{코드}').replaceAll(`${c.grade}학년 ${c.no}반`, '{학년}학년 {반}반');
function noticeSheet(term, c, done) {
  const area = h('textarea', { class: 'field notice-area', rows: '8', 'aria-label': `${c.no}반 안내문` });
  area.value = fillNotice(term.notice, c);
  const s = openSheet(`${c.grade}학년 ${c.no}반 안내문`,
    h('p', { class: 'muted small', text: '그대로 복사해도 되고, 고친 뒤 복사해도 돼요. 반 단체 대화방에 붙여 넣으면 링크가 바로 눌려요.' }),
    area,
    h('div', { class: 'btn-row-tight notice-btns' },
      btn('복사하기', () => copyWithToast(area.value, `${c.no}반 안내문을 복사했어요`), 'btn-board'),
      btn('이 문구를 모든 반에 쓰기', async () => {
        const tpl = toTemplate(area.value, c);
        if (!tpl.includes('{링크}')) { toast('링크가 빠져 있어요. 링크 줄을 남겨 주세요.'); return; }
        await store.updateTerm(term.id, { notice: tpl }); term.notice = tpl; toast('모든 반 안내문을 이 문구로 바꿨어요'); done && done();
      }, 'btn-line'),
      btn('처음 문구로', () => { area.value = fillNotice(NOTICE_DEFAULT, c); }, 'btn-text')));
  area.focus();
  return s;
}
function allNoticeSheet(term, done) {
  const area = h('textarea', { class: 'field notice-area', rows: '7', 'aria-label': '모든 반 안내문 문구' });
  area.value = term.notice || NOTICE_DEFAULT;
  const first = term.classes[0];
  const preview = h('pre', { class: 'notice-preview' });
  const upd = () => { preview.textContent = first ? fillNotice(area.value, first) : ''; };
  area.addEventListener('input', upd); upd();
  const allText = () => term.classes.map((c) => fillNotice(area.value, c)).join('\n\n');
  openSheet('모든 반 안내문',
    h('p', { class: 'muted small' }, '반마다 바뀌는 칸: ', h('code', { text: '{학년}' }), ' ', h('code', { text: '{반}' }), ' ', h('code', { text: '{링크}' }), ' ', h('code', { text: '{코드}' }), '. 나머지 글은 마음대로 고쳐도 돼요.'),
    area,
    first ? h('p', { class: 'label', text: `${first.no}반에 보낼 모습` }) : null, preview,
    h('div', { class: 'btn-row-tight notice-btns' },
      btn('모든 반 안내문 복사하기', () => copyWithToast(allText(), `${term.classes.length}개 반 안내문을 복사했어요`), 'btn-board'),
      btn('이 문구 저장', async () => { if (!area.value.includes('{링크}')) { toast('{링크} 칸을 남겨 주세요'); return; } await store.updateTerm(term.id, { notice: area.value }); term.notice = area.value; toast('저장했어요. 반마다 안내문을 열면 이 문구로 나와요.'); done && done(); }, 'btn-line'),
      btn('처음 문구로', () => { area.value = NOTICE_DEFAULT; upd(); }, 'btn-text')),
    h('p', { class: 'fine', text: '반 단체 대화방마다 따로 보내려면 반 카드의 "안내문"을 눌러 그 반 것만 복사하세요.' }));
}

// ====================================================================== 선생님: 학년(반 링크 모음)
const classUrl = (c) => linkTo(`/c/${c.code}`);
function showQr(c) {
  let svg = '';
  try { const qr = window.qrcode(0, 'M'); qr.addData(classUrl(c)); qr.make(); svg = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { console.warn(e); }
  openSheet(`${c.grade}학년 ${c.no}반 QR`,
    h('div', { class: 'qr-box' },
      svg ? h('div', { class: 'qr', svg }) : h('p', { class: 'muted', text: 'QR을 그리지 못했어요. 아래 링크를 써 주세요.' }),
      h('p', { class: 'qr-code', text: c.code }),
      h('p', { class: 'fine', text: '교실 화면에 띄워 두면 학생들이 휴대폰 카메라로 바로 들어올 수 있어요.' }),
      btn('링크 복사', () => copyWithToast(classUrl(c), '링크를 복사했어요'), 'btn-line')));
}
async function viewTerm(ctx, id) {
  const term = await store.getTerm(id);
  if (!ctx.alive()) return;
  if (!term) { emptyState('학년을 찾을 수 없어요', '지워졌거나 주소가 잘못됐어요.', [linkBtn('내 학년', '#/t')]); return; }
  document.title = `${term.grade}학년 반 링크 | ${APP}`;
  const all = term.classes.map((c) => `[${c.grade}학년 ${c.no}반] ${classUrl(c)}`).join('\n');
  const again = () => route();
  const del = () => {
    const s = openSheet('이 학년 지우기',
      h('p', { text: `${term.grade}학년 ${term.classes.length}개 반의 링크, 참여 기록, 조 편성이 모두 지워져요. 학생 각자의 결은 학생 것으로 남아요. 되돌릴 수 없어요.` }),
      h('div', { class: 'btn-col' }, btn('지우기', async () => { await store.deleteTerm(id); s.close(); toast('지웠어요'); go('/t'); }, 'btn-danger'), btn('그만두기', () => s.close(), 'btn-line')));
  };
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: '#/t', text: '내 학년' }),
    h('div', { class: 'head-row' },
      h('div', {}, h('p', { class: 'eyebrow-name', text: `${term.year}학년도 ${term.semester}학기, 활동: ${ACT_LABEL[term.activity] || '일반'}` }), h('h1', { class: 'page-title', text: `${term.grade}학년${term.title ? ` ${term.title}` : ''}` })),
      h('div', { class: 'btn-row-tight' },
        btn('전체 링크 복사', () => copyWithToast(all, `${term.classes.length}개 반 링크를 복사했어요`), 'btn-board btn-sm'),
        btn('모든 반 안내문', () => allNoticeSheet(term, again), 'btn-line btn-sm'),
        btn('반 인원·조 고치기', () => editSizesSheet(term, null, again), 'btn-line btn-sm'))),
    h('p', { class: 'muted small', text: '반마다 링크나 안내문을 반 단체 대화방에 올려 주세요. 안내문은 눌러서 고친 뒤 복사할 수 있어요.' }),
    localNote(),
    h('div', { class: 'class-grid' }, term.classes.map((c) => {
      const pct = c.size ? Math.round((c.done / c.size) * 100) : 0;
      return h('div', { class: 'class-card' },
        h('div', { class: 'cc-top' }, h('span', { class: 'plate-num', text: plateNum(c) }),
          h('span', { class: 'cc-info' }, h('strong', { text: `${c.no}반` }), h('span', { class: 'small muted', text: `${c.size}명, ${sizesLabel(c.sizes)}` })),
          c.published ? h('span', { class: 'badge badge-pub', text: '발표함' }) : (!c.open ? h('span', { class: 'badge', text: '마감' }) : null)),
        h('div', { class: 'cc-prog' }, h('span', { class: 'prog' }, h('span', { class: 'prog-fill', style: { width: `${pct}%` } })), h('span', { class: 'small', text: `검사 ${c.done}/${c.size}${c.joined > c.done ? `, 진행 중 ${c.joined - c.done}` : ''}` })),
        h('p', { class: 'cc-code' }, '입장 코드 ', h('strong', { text: c.code })),
        h('div', { class: 'cc-btns' },
          btn('링크', () => copyWithToast(classUrl(c), `${c.no}반 링크를 복사했어요`), 'btn-line btn-sm'),
          btn('안내문', () => noticeSheet(term, c, again), 'btn-line btn-sm'),
          btn('QR', () => showQr(c), 'btn-line btn-sm'),
          linkBtn('반 열기', `#/t/class/${c.id}`, 'btn-board btn-sm')));
    })),
    h('div', { class: 'after' }, btn('이 학년 지우기', del, 'btn-text danger-text')));
}

// ====================================================================== 선생님: 반(출석부 → 조 짜기 → 발표)
function randomCard(name, seed) {
  const r = mulberry(seed * 7919 + 13);
  const answers = {}; for (const it of ITEMS) answers[it.id] = 1 + Math.floor(r() * 5);
  // 응답을 사람마다 한쪽으로 살짝 기울여 성향이 고르게 퍼지게
  const lean = {}; for (const k of ['E', 'A', 'C', 'N', 'O', 'EI', 'SN', 'TF', 'JP', 'ANX', 'AVO']) lean[k] = Math.floor(r() * 3) - 1;
  for (const it of ITEMS) answers[it.id] = Math.max(1, Math.min(5, answers[it.id] + lean[it.key] * (it.sign || 1)));
  const scores = scoreAnswers(answers);
  const birth = { calendar: 'solar', leap: false, year: 2010 + Math.floor(r() * 2), month: 1 + Math.floor(r() * 12), day: 1 + Math.floor(r() * 28), timeUnknown: true, hour: null, minute: null, region: 'seoul', gender: null };
  let sajuPublic = null; try { sajuPublic = toPublicSaju(computeSaju(birth)); } catch { /* 무시 */ }
  const card = buildCard({ nickname: name, scores, sajuPublic });
  return card;
}
function memberChip(m, extra = {}) {
  const st = m.card ? accentStyle(m.card) : null;
  return h('button', { type: 'button', class: `mchip${m.card ? '' : ' mchip-none'}${extra.selected ? ' on' : ''}${extra.locked ? ' locked' : ''}`, style: st, onclick: extra.onclick || null, 'aria-pressed': extra.selected ? 'true' : null },
    h('span', { class: 'mchip-no', text: String(m.no) }),
    h('span', { class: 'mchip-name', text: m.name }),
    extra.locked ? h('span', { class: 'mchip-lock', 'aria-label': '고정', text: '고정' }) : null,
    extra.roles && extra.roles.length ? h('span', { class: 'mchip-roles', text: extra.roles.join(', ') }) : (!m.card ? h('span', { class: 'mchip-roles', text: '결 없음' }) : null));
}
async function viewClass(ctx, cid) {
  let C = await store.getClass(cid);
  if (!ctx.alive()) return;
  const term = C.term || {};
  let activity = C.activity || term.activity || 'general';
  document.title = `${C.grade}학년 ${C.no}반 | ${APP}`;
  let tab = ctx.query.get('tab') || (C.plan ? 'plan' : 'roll');
  const body = h('div', { class: 'class-body' });
  const reload = async () => { C = await store.getClass(cid); };
  const people = () => C.members.map((m) => ({ pid: m.pid, name: m.name, no: m.no, card: m.card }));

  // ── 출석부
  const drawRoll = () => {
    const byNo = new Map(C.members.map((m) => [m.no, m]));
    const cells = Array.from({ length: C.size }, (_, i) => {
      const no = i + 1, m = byNo.get(no);
      const state = !m ? 'empty' : m.card ? 'done' : (m.placeholder ? 'hold' : 'doing');
      return h('button', { type: 'button', class: `roll-cell ${state}`, onclick: () => rollMenu(no, m) },
        h('span', { class: 'roll-no', text: String(no) }),
        h('span', { class: 'roll-name', text: m ? m.name : '' }),
        h('span', { class: 'roll-state', text: { empty: '아직', done: '검사 끝', doing: '검사 중', hold: '이름만' }[state] }));
    });
    const extra = C.members.filter((m) => m.no > C.size);
    put(body,
      h('div', { class: 'roll-legend small muted' }, `검사 끝 ${C.members.filter((m) => m.card).length}명, 들어와서 검사 중 ${C.members.filter((m) => !m.card && !m.placeholder).length}명, 아직 ${C.size - C.members.filter((m) => m.no <= C.size).length}명`),
      h('div', { class: 'roll' }, cells),
      extra.length ? h('p', { class: 'err', text: `반 인원보다 큰 번호로 들어온 학생: ${extra.map((m) => `${m.no}번 ${m.name}`).join(', ')}` }) : null,
      h('div', { class: 'btn-row-tight after' },
        btn('반 링크 복사', () => copyWithToast(classUrl(C), '링크를 복사했어요'), 'btn-line btn-sm'),
        btn('QR', () => showQr(C), 'btn-line btn-sm'),
        btn(C.open ? '모집 마감하기' : '모집 다시 열기', async () => { await store.updateClass(cid, { open: !C.open }); await reload(); toast(C.open ? '다시 열었어요' : '마감했어요'); drawRoll(); }, 'btn-line btn-sm'),
        btn('가상 학생으로 채우기(시험용)', async (e) => {
          e.currentTarget.disabled = true;
          const n = await store.demoFill(cid, (name, no) => randomCard(name, hashSeed(`${cid}|${no}`)));
          await reload(); toast(`가상 학생 ${n}명을 채웠어요`); drawRoll();
        }, 'btn-line btn-sm'),
        C.members.some((m) => m.demo) ? btn('가상 학생 모두 빼기', async () => { const n = await store.clearDemo(cid); await reload(); toast(`가상 학생 ${n}명을 뺐어요`); drawRoll(); }, 'btn-line btn-sm') : null),
      h('p', { class: 'fine', text: '가상 학생은 조 짜기를 미리 시험해 보라고 빈 번호에 넣는 무작위 응답이에요. 실제 반에 쓰기 전에 "가상 학생 모두 빼기"로 정리해 주세요.' }));
  };
  const rollMenu = (no, m) => {
    if (!m) {
      const nameIn = h('input', { class: 'field', maxlength: '12', placeholder: '이름(없어도 돼요)' });
      const s = openSheet(`${no}번 자리`,
        h('p', { class: 'muted', text: '아직 들어오지 않은 학생이에요. 검사를 못 하는 학생이면 이름만 넣어 두세요. 조 짜기에 "결 없음"으로 들어가고, 나중에 그 학생이 들어오면 자리를 비켜 줘요.' }),
        nameIn, h('div', { class: 'btn-col' }, btn('이름만 넣어 두기', async () => { await store.addPlaceholder(cid, { no, name: nameIn.value.trim() || `${no}번` }); await reload(); s.close(); drawRoll(); })));
      return;
    }
    const s = openSheet(`${no}번 ${m.name}`,
      m.card ? h('p', { class: 'muted', text: `결 이름: ${nameOf(m.card).full}` }) : h('p', { class: 'muted', text: m.placeholder ? '선생님이 이름만 넣어 둔 자리예요.' : '들어와서 아직 검사 중이에요.' }),
      h('div', { class: 'btn-col' },
        m.card ? linkBtn('결과 보기', `#/t/student/${cid}/${m.pid}`) : null,
        btn('이 번호에서 빼기', async () => { await store.removeMember(cid, m.pid); await reload(); s.close(); toast('뺐어요'); drawRoll(); }, 'btn-danger-line')));
  };

  // ── 조 짜기
  let plans = null, pi = 0, sel = null, working = null;
  const curPlan = () => { if (plans) return plans[pi]; if (!working && C.plan) working = { groups: C.plan.groups.map((g) => g.slice()), seed: C.plan.seed || 1, saved: true }; return working; };
  const rules = () => C.rules || { locked: {}, apart: [], together: [] };
  const run = (seed) => {
    const P = people();
    if (!P.length) { toast('아직 들어온 학생이 없어요'); return; }
    plans = makePlans(P, C.sizes, rules(), { count: 3, seed, activity });
    pi = 0; sel = null; drawPlan();
  };
  const drawPlan = () => {
    const P = people();
    const stale = C.plan && C.plan.groups.map((g) => g.length).sort().join() !== C.sizes.slice().sort().join();
    const sizesTxt = h('div', { class: 'plan-head' },
      h('div', { class: 'plan-sizes' },
        h('p', { class: 'muted small', text: `${C.size}명, 조 인원 ${sizesLabel(C.sizes)}` }),
        btn('인원·조 고치기', () => editSizesSheet({ id: C.termId, perGroup: term.perGroup, classes: [C] }, cid, async () => { await reload(); plans = null; working = null; drawPlan(); }), 'btn-text small')),
      h('span', { class: 'label', text: '이번 조는 어떤 활동에 쓰나요' }),
      activityPicker(activity, async (v) => { activity = v; await store.updateClass(cid, { activity: v }); if (plans) run(plans[0].seed); else drawPlan(); }),
      stale ? h('p', { class: 'callout-lite', text: '조 인원이 바뀌었어요. "다시 섞기"를 누르면 새 인원대로 짜요.' }) : null);
    const doneN = P.filter((p) => p.card).length;
    const pidName = (pid) => { const p = P.find((x) => x.pid === pid); return p ? `${p.no}번 ${p.name}` : '(빠진 학생)'; };
    const ruleBox = () => {
      const R = rules();
      const opt = (p) => h('option', { value: p.pid, text: `${p.no}번 ${p.name}` });
      const a = h('select', { class: 'field field-sm', 'aria-label': '학생 1' }, P.map(opt));
      const b = h('select', { class: 'field field-sm', 'aria-label': '학생 2' }, P.map(opt));
      const add = async (kind) => {
        if (a.value === b.value) { toast('서로 다른 두 학생을 골라 주세요'); return; }
        const R2 = { ...R, [kind]: [...(R[kind] || []), [a.value, b.value]] };
        await store.updateClass(cid, { rules: R2 }); await reload(); drawPlan();
      };
      const drop = async (kind, i) => { const R2 = { ...R, [kind]: (R[kind] || []).filter((_, j) => j !== i) }; await store.updateClass(cid, { rules: R2 }); await reload(); drawPlan(); };
      return h('details', { class: 'rules', open: (R.apart || []).length || (R.together || []).length ? true : null },
        h('summary', { text: '선생님 조건 (같은 조 금지 짝, 꼭 같이 짝)' }),
        h('div', { class: 'rule-add' }, a, b, btn('같은 조 금지', () => add('apart'), 'btn-line btn-sm'), btn('꼭 같이', () => add('together'), 'btn-line btn-sm')),
        h('ul', { class: 'rule-list' },
          (R.apart || []).map(([x, y], i) => h('li', {}, `떼어 놓기: ${pidName(x)}, ${pidName(y)} `, h('button', { type: 'button', class: 'btn-text small', text: '지우기', onclick: () => drop('apart', i) }))),
          (R.together || []).map(([x, y], i) => h('li', {}, `같이: ${pidName(x)}, ${pidName(y)} `, h('button', { type: 'button', class: 'btn-text small', text: '지우기', onclick: () => drop('together', i) })))),
        h('p', { class: 'fine', text: '고정은 아래 조 편성안에서 학생을 누른 뒤 "이 조에 고정"으로 정해요.' }));
    };
    const current = curPlan();
    const editor = current ? planEditor(current) : h('div', { class: 'empty-card' }, h('p', { text: doneN ? `검사를 마친 학생 ${doneN}명으로 조를 짤 수 있어요. 아직 안 한 학생은 "결 없음"으로 고르게 들어가요.` : '검사를 마친 학생이 없어요. 출석부에서 진행 상황을 확인해 주세요.' }));
    put(body, sizesTxt, ruleBox(),
      h('div', { class: 'btn-row-tight' }, btn(current ? '다시 섞기' : '조 짜기', () => run(Math.floor(Math.random() * 1e6) + 1), current ? 'btn-line' : 'btn-board'), current ? h('span', { class: 'small muted', text: '다시 섞어도 고정한 학생과 선생님 조건은 지켜요.' }) : null),
      plans && plans.length > 1 ? tabs(plans.map((p, i) => ({ id: String(i), label: `${'가나다라'[i]}안 ${p.grade.label}` })), String(pi), (v) => { pi = +v; sel = null; drawPlan(); }, 'tabs plan-tabs') : null,
      editor);
  };
  const planEditor = (plan) => {
    const P = people();
    const R = rules();
    const ev = evaluate(P, plan.groups, R, activity);
    const desc = describePlan(P, plan.groups, activity);
    const byPid = new Map(P.map((p) => [p.pid, p]));
    const locked = R.locked || {};
    const tapChip = async (pid) => {
      if (!sel) { sel = pid; drawPlan(); return; }
      if (sel === pid) { sel = null; drawPlan(); return; }
      const g1 = plan.groups.findIndex((g) => g.includes(sel)), g2 = plan.groups.findIndex((g) => g.includes(pid));
      if (g1 === g2) { sel = pid; drawPlan(); return; }
      plan.groups[g1][plan.groups[g1].indexOf(sel)] = pid;
      plan.groups[g2][plan.groups[g2].indexOf(pid)] = sel;
      sel = null; plan.edited = true; plan.saved = false; drawPlan();
    };
    const selBar = sel ? h('div', { class: 'sel-bar' },
      h('span', { text: `${byPid.get(sel) ? byPid.get(sel).name : ''} 선택. 다른 조 학생을 누르면 자리를 바꿔요.` }),
      btn(Number.isInteger(locked[sel]) ? '고정 풀기' : '이 조에 고정', async () => {
        const L = { ...locked };
        if (Number.isInteger(L[sel])) delete L[sel]; else L[sel] = plan.groups.findIndex((g) => g.includes(sel));
        await store.updateClass(cid, { rules: { ...R, locked: L } }); await reload(); sel = null; drawPlan();
      }, 'btn-line btn-sm'),
      btn('취소', () => { sel = null; drawPlan(); }, 'btn-text small')) : null;
    const isSaved = !!plan.saved && !plan.edited;
    const save = btn(isSaved ? '저장된 안이에요' : '이 안으로 정하기', async () => {
      await store.savePlan(cid, { groups: plan.groups.map((g) => g.slice()), seed: plan.seed || 1, savedAt: new Date().toISOString() });
      await reload(); plans = null; working = { groups: plan.groups.map((g) => g.slice()), seed: plan.seed || 1, saved: true };
      toast(C.published ? '바꾼 조를 저장했어요. 학생 화면에도 바로 반영돼요.' : '조 편성을 저장했어요. 조 발표 탭에서 학생들에게 공개할 수 있어요.'); drawPlan();
    }, 'btn-board', { disabled: isSaved ? true : null });
    return h('div', { class: 'plan' },
      h('div', { class: `grade grade-${ev.grade.id}` }, h('strong', { text: `균형: ${ev.grade.label}` }), h('span', { text: ev.grade.note })),
      selBar,
      h('div', { class: 'group-grid' }, plan.groups.map((g, gi) => {
        const d = desc[gi] || { roleOf: {}, why: '', cautions: [] };
        return h('section', { class: 'gcard' },
          h('h3', { class: 'gcard-title' }, h('span', { text: `${gi + 1}조` }), h('span', { class: 'small muted', text: `${g.length}명` })),
          h('div', { class: 'gcard-members' }, g.map((pid) => { const p = byPid.get(pid); return p ? memberChip(p, { selected: sel === pid, locked: Number.isInteger(locked[pid]), roles: d.roleOf[pid], onclick: () => tapChip(pid) }) : null; })),
          d.why ? h('p', { class: 'gcard-why', text: d.why }) : null,
          (d.covers || []).length ? h('ul', { class: 'gcard-cover' }, d.covers.map((t) => h('li', { text: t }))) : null,
          d.cautions.length ? h('ul', { class: 'gcard-care' }, d.cautions.map((t) => h('li', { text: t }))) : null);
      })),
      h('div', { class: 'btn-row-tight after' }, save),
      h('p', { class: 'fine', text: '균형은 숫자 점수 대신 말로 보여 줘요. 사주는 조 짜기 계산에 넣지 않아요.' }));
  };

  // ── 발표
  const drawPublish = () => {
    if (!C.plan) { put(body, h('div', { class: 'empty-card' }, h('p', { text: '아직 정한 조 편성이 없어요. 조 짜기 탭에서 안을 고르고 "이 안으로 정하기"를 눌러 주세요.' }))); return; }
    const byPid = new Map(C.members.map((m) => [m.pid, m]));
    put(body,
      h('div', { class: `pub-state${C.published ? ' on' : ''}` },
        h('strong', { text: C.published ? '학생들에게 공개했어요' : '아직 학생들에게 공개하지 않았어요' }),
        h('span', { class: 'small', text: C.published ? '학생 화면의 "우리 모둠"에서 같은 조 친구들과 모둠 총평을 볼 수 있어요.' : '공개하면 학생마다 같은 조 친구의 이름과 결, 친구 관계를 볼 수 있어요.' })),
      h('div', { class: 'btn-row-tight' },
        btn(C.published ? '공개 취소' : '학생들에게 공개하기', async (e) => { e.currentTarget.disabled = true; await store.setPublished(cid, !C.published); await reload(); toast(C.published ? '공개했어요' : '공개를 거뒀어요'); drawPublish(); }, C.published ? 'btn-line' : 'btn-board'),
        linkBtn('인쇄·칠판 화면', `#/t/print/${cid}`, 'btn-line')),
      h('div', { class: 'group-grid' }, C.plan.groups.map((g, gi) => h('section', { class: 'gcard' },
        h('h3', { class: 'gcard-title' }, h('span', { text: `${gi + 1}조` }), h('a', { class: 'small', href: `#/t/group/${cid}/${gi}`, text: '모둠 총평 보기' })),
        h('div', { class: 'gcard-members' }, g.map((pid) => byPid.get(pid)).filter(Boolean).map((m) => memberChip(m, { onclick: m.card ? () => go(`/t/student/${cid}/${m.pid}`) : null })))))));
  };

  const draw = (v) => { tab = v; ({ roll: drawRoll, plan: drawPlan, pub: drawPublish }[v] || drawRoll)(); };
  page('page-teacher wrap-wide',
    h('a', { class: 'back', href: `#/t/term/${C.termId}`, text: `${C.grade}학년 반 링크` }),
    h('div', { class: 'head-row' }, plate(C, `${C.size}명, 입장 코드 ${C.code}${C.open ? '' : ', 모집 마감'}`)),
    localNote(),
    tabs([{ id: 'roll', label: '출석부' }, { id: 'plan', label: '조 짜기' }, { id: 'pub', label: '조 발표' }], tab, draw, 'tabs tabs-main'),
    body);
  draw(tab);
}
function hashSeed(s) { let x = 2166136261; for (const ch of s) { x ^= ch.codePointAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }

async function viewPrint(ctx, cid) {
  const C = await store.getClass(cid);
  if (!ctx.alive()) return;
  if (!C.plan) { emptyState('정한 조 편성이 없어요', '조 짜기에서 안을 먼저 정해 주세요.', [linkBtn('반으로', `#/t/class/${cid}`)]); return; }
  document.title = `${C.grade}학년 ${C.no}반 조 편성 | ${APP}`;
  const byPid = new Map(C.members.map((m) => [m.pid, m]));
  page('page-print',
    h('div', { class: 'print-bar no-print' }, h('a', { class: 'back', href: `#/t/class/${cid}?tab=pub`, text: '반으로' }), btn('인쇄', () => window.print(), 'btn-line btn-sm')),
    h('h1', { class: 'print-title', text: `${C.grade}학년 ${C.no}반 모둠` }),
    h('div', { class: 'print-grid' }, C.plan.groups.map((g, gi) => h('section', { class: 'print-card' },
      h('h2', { text: `${gi + 1}조` }),
      h('ul', {}, g.map((pid) => byPid.get(pid)).filter(Boolean).sort((a, b) => a.no - b.no).map((m) => h('li', {}, h('span', { class: 'pno', text: `${m.no}` }), m.name)))))));
}

// ====================================================================== 결과 화면(학생 본인·선생님 공용)
function selfView(card, { back, backLabel, who = 'self', note }) {
  let rep;
  try { rep = selfReport(card); } catch (e) { console.error(e); emptyState('보고서를 짜지 못했어요', '잠시 뒤 새로고침해 주세요.', [btn('새로고침', () => location.reload())]); return; }
  const hero = rep.hero || {};
  const gname = hero.name && hero.name.full ? hero.name : nameOf(card);
  document.title = `${josa(nim(card.nickname), '의')} 결 - ${gname.full} | ${APP}`;
  const content = h('div', { class: 'report-wrap' });
  const secs = (rep.sections || []).filter(Boolean);
  const pick = (id) => secs.find((x) => x.id === id);
  const opts = { style: accentStyle(card) };
  const SIX = ['work', 'learn', 'people', 'mood', 'body', 'future'];
  const drawAll = () => {
    const six = SIX.map(pick).filter(Boolean);
    const synth = pick('synthesis');
    put(content, h('h2', { class: 'block-title', text: `${KO_NUM[six.length] || six.length} 갈래로 본 나` }), h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }), cardsOf(six, opts), synth ? renderSections([synth]) : null);
  };
  const drawLens = () => {
    const lenses = (rep.lenses || []).filter(Boolean);
    const pseudo = lenses.map((L) => ({ id: L.id, title: L.title, emoji: L.emoji, summary: L.summary || autoSummary((L.sections || [])[0] || {}), __full: L.sections || [] }));
    put(content, h('p', { class: 'block-sub', text: '같은 사람을 네 가지 렌즈로 따로 봐요. 사주와 이름 풀이는 재미로 읽는 해석이에요.' }), renderCards(pseudo, (x) => openDetail(x.__full, opts), { moreLabel: '이 렌즈로 보기' }));
  };
  const drawManual = () => { const m = pick('manual'); put(content, m ? renderSections([m]) : h('p', { class: 'muted', text: '사용 설명서를 짜지 못했어요.' })); };
  const draw = (v) => ({ all: drawAll, lens: drawLens, manual: drawManual }[v] || drawAll)();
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
      tabs([{ id: 'all', label: '통합 결과' }, { id: 'lens', label: '렌즈별' }, { id: 'manual', label: '사용 설명서' }], 'all', draw, 'tabs tabs-main tabs-scroll'),
      content,
      h('p', { class: 'fine after', text: note || (who === 'teacher' ? '선생님 화면에는 학생의 이름과 결과만 보여요. 생년월일과 문항 응답은 학생 본인만 볼 수 있어요.' : '사주와 이름 풀이는 재미로 읽는 해석이에요. 조를 짤 때는 검사 응답만 써요.') })));
  draw('all');
}
async function viewTeacherStudent(ctx, cid, pid) {
  const s = await store.studentCardForTeacher(cid, pid);
  if (!ctx.alive()) return;
  if (!s || !s.card) { emptyState('결과가 아직 없어요', '이 학생은 아직 검사를 마치지 않았어요.', [linkBtn('반으로', `#/t/class/${cid}`)]); return; }
  selfView(s.card, { back: `#/t/class/${cid}`, backLabel: `${s.no}번 ${s.name}, 반으로`, who: 'teacher' });
}

function groupView(members, { back, backLabel, title, onPerson }) {
  const withCard = members.filter((m) => m.card);
  let rep = null;
  try { rep = withCard.length >= 2 ? groupReport(withCard.map((m) => ({ id: m.pid, nickname: m.name, card: m.card }))) : null; } catch (e) { console.error(e); }
  const opts = { style: withCard[0] ? accentStyle(withCard[0].card) : null };
  page('page-group wrap',
    back ? h('a', { class: 'back', href: back, text: backLabel || '돌아가기' }) : null,
    h('h1', { class: 'page-title', text: title }),
    h('div', { class: 'people-row' }, members.map((m) => h('button', { type: 'button', class: `person${m.me ? ' me' : ''}`, style: m.card ? accentStyle(m.card) : null, onclick: onPerson && m.card && !m.me ? () => onPerson(m) : null, disabled: !(onPerson && m.card && !m.me) ? true : null },
      m.card ? h('span', { class: 'person-art', 'aria-hidden': 'true', svg: thumbFor(m.card) }) : h('span', { class: 'person-art empty', 'aria-hidden': 'true' }),
      h('span', { class: 'person-name', text: m.me ? `${m.name} (나)` : m.name }),
      h('span', { class: 'person-sub', text: m.card ? nameOf(m.card).full : '아직 결 없음' })))),
    onPerson ? h('p', { class: 'block-sub', text: '친구를 누르면 둘 사이의 친구 관계를 볼 수 있어요.' }) : null,
    rep ? h('div', { class: 'group-head' },
      rep.headline ? h('p', { class: 'group-lead' }, rich(rep.headline)) : null,
      rep.tags && rep.tags.length ? renderBlock({ type: 'tags', items: rep.tags }) : null) : h('p', { class: 'callout-lite', text: '두 명 이상이 검사를 마치면 모둠 총평이 열려요.' }),
    rep ? cardsOf(rep.sections || [], opts) : null,
    h('p', { class: 'fine after', text: '모둠 총평은 누가 낫고 못하다를 가리는 게 아니라, 결이 모였을 때의 모양을 읽는 거예요. 사주 이야기는 재미로 읽어 주세요.' }));
}
async function viewTeacherGroup(ctx, cid, gi) {
  const C = await store.getClass(cid);
  if (!ctx.alive()) return;
  const g = C.plan && C.plan.groups[+gi];
  if (!g) { emptyState('모둠을 찾을 수 없어요', '', [linkBtn('반으로', `#/t/class/${cid}?tab=pub`)]); return; }
  const byPid = new Map(C.members.map((m) => [m.pid, m]));
  document.title = `${C.no}반 ${+gi + 1}조 | ${APP}`;
  groupView(g.map((pid) => byPid.get(pid)).filter(Boolean), { back: `#/t/class/${cid}?tab=pub`, backLabel: `${C.no}반 조 발표`, title: `${C.grade}학년 ${C.no}반 ${+gi + 1}조` });
}

// ====================================================================== 학생: 반 들어가기
function birthSelects(prefix) {
  const nowY = new Date().getFullYear();
  const y = h('select', { class: 'field', id: `${prefix}-year`, 'aria-label': '태어난 해' }, h('option', { value: '', text: '년도' }), Array.from({ length: 16 }, (_, i) => nowY - 9 - i).map((v) => h('option', { value: String(v), text: `${v}년` })));
  const m = h('select', { class: 'field', id: `${prefix}-month`, 'aria-label': '태어난 달' }, h('option', { value: '', text: '월' }), Array.from({ length: 12 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}월` })));
  const d = h('select', { class: 'field', id: `${prefix}-day`, 'aria-label': '태어난 날' }, h('option', { value: '', text: '일' }), Array.from({ length: 31 }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}일` })));
  return { el: h('div', { class: 'row3', role: 'group', 'aria-label': '생년월일' }, y, m, d), y, m, d, key: () => (y.value && m.value && d.value ? `${y.value}-${pad2(m.value)}-${pad2(d.value)}` : '') };
}
async function viewEnter(ctx, code) {
  const c = await store.classByCode(code);
  if (!ctx.alive()) return;
  if (!c) { emptyState('반을 찾을 수 없어요', '링크가 잘렸거나 지워진 반이에요. 선생님께 링크나 입장 코드를 다시 받아 주세요.', [linkBtn('입장 코드로 들어가기', '#/?as=student')]); return; }
  document.title = `${c.grade}학년 ${c.no}반 들어가기 | ${APP}`;
  const no = h('select', { class: 'field', id: 'e-no' }, h('option', { value: '', text: '번호' }), Array.from({ length: c.size }, (_, i) => h('option', { value: String(i + 1), text: `${i + 1}번` })));
  const name = h('input', { class: 'field', id: 'e-name', maxlength: '12', autocomplete: 'name', placeholder: '실명으로 적어 주세요' });
  const birth = birthSelects('e');
  const pw = pwField('e-pw', '나만 아는 비밀번호', 'current-password');
  const err = h('p', { class: 'err', role: 'alert' });
  const form = h('form', { novalidate: true, onsubmit: async (e) => {
    e.preventDefault(); err.textContent = ''; clearInvalid(form);
    if (!no.value) return fail(err, no, '번호를 골라 주세요.');
    if (!name.value.trim()) return fail(err, name, '이름을 적어 주세요.');
    if (!birth.key()) return fail(err, [birth.y, birth.m, birth.d].find((s) => !s.value), '생년월일을 모두 골라 주세요.');
    if (pw.input.value.length < 4) return fail(err, pw.input, '비밀번호는 4자 이상으로 정해 주세요.');
    try {
      const s = await store.studentEnter({ code: c.code, no: +no.value, name: name.value.trim(), birthKey: birth.key(), password: pw.input.value });
      toast(`${nim(s.name)}, 반가워요`);
      go(s.hasCard ? '/s' : '/s/test');
    } catch (x) { err.textContent = x.message; }
  } },
  h('div', { class: 'row-no' },
    h('div', {}, h('label', { class: 'label', for: 'e-no', text: '번호' }), no),
    h('div', {}, h('label', { class: 'label', for: 'e-name', text: '이름' }), name)),
  h('span', { class: 'label', text: '생년월일' }), birth.el,
  h('label', { class: 'label', for: 'e-pw' }, '비밀번호 ', h('span', { class: 'hint', text: '4자 이상' })), pw.el, err,
  h('button', { class: 'btn btn-board', type: 'submit', text: '들어가기' }));
  page('page-enter',
    h('div', { class: 'enter-wrap' },
      h('div', { class: 'paper' },
        h('h1', { class: 'sheet-title', text: '우리 반 들어가기' }),
        plate(c, c.joined == null ? `${c.size}명 반` : `${c.size}명 중 ${c.joined}명이 들어왔어요`),
        !c.open ? h('p', { class: 'callout-lite', text: '이 반은 모집이 끝났어요. 이미 들어온 학생만 다시 들어갈 수 있어요.' }) : null,
        form,
        h('p', { class: 'fine', text: '처음이면 지금 적은 비밀번호로 내 자리가 만들어져요. 다음에는 같은 이름, 생년월일, 비밀번호로 이어서 볼 수 있어요.' }),
        h('p', { class: 'fine', text: '내 결과는 나와 선생님이 보고, 조가 정해지면 같은 조 친구들도 볼 수 있어요.' })),
      localNote()));
}

// ====================================================================== 학생: 홈
async function viewStudentHome(ctx) {
  const S = store.student();
  const [c, card] = await Promise.all([store.myClass(), store.myCard()]);
  if (!ctx.alive()) return;
  document.title = `내 결 | ${APP}`;
  const g = c && c.published ? await store.myGroup() : null;
  page('page-student wrap',
    c ? plate(c, c.myNo ? `${c.myNo}번 ${S.name}` : S.name) : null,
    h('h1', { class: 'page-title', text: `${nim(S.name)}, 반가워요` }),
    card
      ? h('a', { class: 'me-card', href: '#/s/me', style: accentStyle(card) },
        h('span', { class: 'me-art', 'aria-hidden': 'true', svg: thumbFor(card) }),
        h('span', {}, h('span', { class: 'small muted', text: '내 결' }), h('strong', { class: 'me-name', text: nameOf(card).full }), h('span', { class: 'small', text: '눌러서 자세히 보기' })))
      : h('div', { class: 'empty-card' }, h('p', { text: '아직 검사를 하지 않았어요. 54문항이고 7분쯤 걸려요. 정답이 없으니 처음 떠오르는 대로 고르면 돼요.' }), linkBtn('검사 시작하기', '#/s/test', 'btn-board')),
    h('section', { class: 'group-status' },
      h('h2', { class: 'mini-title', text: '우리 모둠' }),
      g && g.index >= 0
        ? h('a', { class: 'btn btn-board', href: '#/s/group', text: `${g.index + 1}조 친구들 보기` })
        : h('p', { class: 'muted', text: c && c.published ? '아직 모둠에 들어 있지 않아요. 선생님께 여쭤 보세요.' : '선생님이 조를 발표하면 여기에서 같은 조 친구들과 모둠 총평을 볼 수 있어요.' })),
    h('div', { class: 'after btn-row-tight' },
      card ? linkBtn('다시 검사하기', '#/s/test?again=1', 'btn-line btn-sm') : null,
      btn('이 기기에서 나가기', () => { store.signOutStudent(); toast('나갔어요'); go('/'); }, 'btn-text')));
}

// ====================================================================== 학생: 검사
async function viewTest(ctx) {
  const S = store.student();
  const birthKey = await store.myBirthKey();
  if (!ctx.alive()) return;
  document.title = `검사 | ${APP}`;
  const fresh = () => ({ v: 1, owner: S.id, step: 'birth', birth: null, answers: {}, idx: 0 });
  let p = lsGet(PROG_KEY);
  if (!p || p.owner !== S.id || ctx.query.get('again')) p = fresh();
  const save = () => lsSet(PROG_KEY, p);
  const stage = h('div', { class: 'stage' });
  page('page-start', stage);
  const [by, bm, bd] = (birthKey || '').split('-').map(Number);
  const N = ITEMS.length;
  const answered = () => Object.keys(p.answers).filter((k) => ITEMS.some((it) => it.id === k)).length;

  function stepBirth() {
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
      const item = ITEMS[p.idx], sel = p.answers[item.id];
      label.textContent = `결 짜는 중 ${p.idx + 1}/${N}`;
      fill.style.width = `${(answered() / N) * 100}%`;
      qText.textContent = item.text;
      put(opts, ...SCALE.map((s, i) => { const v = s.v || i + 1; return h('button', { type: 'button', role: 'radio', class: `q-opt q-opt-${i + 1}`, 'aria-checked': String(sel === v), dataset: { v: String(v) }, onclick: () => answer(v) }, h('span', { class: 'q-dot', 'aria-hidden': 'true' }), h('span', { class: 'q-opt-label', text: s.label })); }));
      back.textContent = p.idx === 0 ? '생년월일로 돌아가기' : '이전 문항';
      locked = false;
    }
    function answer(v) {
      if (locked) return; locked = true;
      p.answers[ITEMS[p.idx].id] = v;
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
      const scores = scoreAnswers(p.answers);
      let full = null, pub = null;
      try { full = computeSaju(p.birth); pub = full ? toPublicSaju(full) : null; } catch (e) { console.warn(e); }
      card = buildCard({ nickname: S.name, scores, sajuPublic: pub });
      raw = { answers: { ...p.answers }, birth: p.birth, sajuFull: full ? JSON.parse(JSON.stringify(full)) : null, scores, savedAt: new Date().toISOString() };
    } catch (e) {
      console.error(e);
      put(stage, h('div', { class: 'wrap step' }, h('h1', { class: 'page-title', text: '결을 읽다가 실이 엉켰어요' }), h('p', { class: 'muted', text: '응답은 그대로 남아 있어요. 새로고침한 뒤 이어서 해 주세요.' }), btn('새로고침', () => location.reload())));
      return;
    }
    const lines = ['응답을 한 올씩 고르는 중', '타고난 오행을 펼쳐 보는 중', '이름의 소리를 읽는 중', '결 무늬를 짜는 중'];
    const msg = h('p', { class: 'reading-text', role: 'status', text: lines[0] });
    put(stage, h('div', { class: 'reading', style: accentStyle(card) }, h('div', { class: 'reading-art', 'aria-hidden': 'true', svg: artFor(card, 800, 800, { animate: !reduceMotion() }) }), h('div', { class: 'reading-box' }, h('h1', { class: 'reading-title', text: '결을 읽는 중' }), msg)));
    let li = 0; const ticker = setInterval(() => { li = Math.min(lines.length - 1, li + 1); msg.textContent = lines[li]; }, 650); onLeave(() => clearInterval(ticker));
    const t0 = Date.now();
    await store.saveResult({ card, raw });
    await sleep(Math.max(0, (reduceMotion() ? 500 : 2400) - (Date.now() - t0)));
    clearInterval(ticker);
    lsDel(PROG_KEY);
    if (ctx.alive()) go('/s/me');
  }
  if (p.step === 'q' && p.birth) stepQuestions(); else stepBirth();
}

async function viewMe(ctx) {
  const card = await store.myCard();
  if (!ctx.alive()) return;
  if (!card) { go('/s/test'); return; }
  selfView(card, { back: '#/s', backLabel: '내 반으로', who: 'self' });
}
async function viewGroup(ctx) {
  const g = await store.myGroup();
  if (!ctx.alive()) return;
  if (!g || g.index < 0) { emptyState('아직 모둠이 없어요', '선생님이 조를 발표하면 여기서 볼 수 있어요.', [linkBtn('내 반으로', '#/s')]); return; }
  document.title = `우리 모둠 | ${APP}`;
  groupView(g.members, { back: '#/s', backLabel: '내 반으로', title: `우리 ${g.index + 1}조`, onPerson: (m) => go(`/s/pair/${m.pid}`) });
}
async function viewPair(ctx, pid) {
  const [mine, other] = await Promise.all([store.myCard(), store.friendCard(pid)]);
  if (!ctx.alive()) return;
  if (!mine || !other || !other.card) { emptyState('친구 결을 볼 수 없어요', '같은 조로 발표된 친구만 볼 수 있어요.', [linkBtn('우리 모둠', '#/s/group')]); return; }
  let rep = null;
  try { rep = pairReport(mine, other.card, 'friend'); } catch (e) { console.error(e); }
  const S = store.student();
  document.title = `${josa(nim(S.name), '과')} ${nim(other.name)} | ${APP}`;
  if (!rep) { emptyState('관계 보고서를 짜지 못했어요', '잠시 뒤 다시 열어 주세요.', [linkBtn('우리 모둠', '#/s/group')]); return; }
  const content = h('div', { class: 'report-wrap' });
  const opts = { names: [nim(S.name), nim(other.name)], style: accentStyle(mine) };
  const isMap = (x) => x && (x.blocks || []).some((b) => b.type === 'meter') && !(x.blocks || []).some((b) => b.type === 'list' || b.type === 'scene');
  const lay = (list) => { const secs = (list || []).filter(Boolean); const map = secs.find(isMap); const rest = secs.filter((x) => x !== map); return [map ? mapPanel(map, opts) : null, rest.length ? cardsOf(rest, opts) : null]; };
  const lensTabs = (rep.lenses || []).filter((l) => l && (l.sections || []).length).map((l) => ({ id: l.id, label: l.title }));
  const draw = (t) => { if (t === 'all') put(content, h('p', { class: 'block-sub', text: '카드를 누르면 자세한 이야기가 열려요.' }), lay(rep.sections)); else { const L = rep.lenses.find((l) => l.id === t); put(content, lay(L ? L.sections : [])); } };
  page('page-pair',
    h('section', { class: 'hero hero-pair', style: accentStyle(mine) },
      h('div', { class: 'hero-art', 'aria-hidden': 'true', svg: drawPair(mine, other.card, { width: 900, height: 640, dark: isDark(), animate: !reduceMotion(), elementA: nameOf(mine).element || undefined, elementB: nameOf(other.card).element || undefined }) }),
      h('div', { class: 'hero-sheet' }, h('div', { class: 'wrap' },
        h('a', { class: 'back', href: '#/s/group', text: '우리 모둠' }),
        h('p', { class: 'hero-who', text: `${josa(nim(S.name), '과')} ${nim(other.name)}, 같은 반 친구` }),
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

// ====================================================================== 시작
function boot() {
  window.__modumReady = true;
  const b = document.getElementById('boot'); if (b) b.remove();
  window.addEventListener('hashchange', route);
  route();
}
boot();
