// 모둠결 저장소 — 지금은 '로컬 미리보기'(이 브라우저 localStorage)만.
// 파이어베이스를 연결하면 같은 함수 모양으로 원격 저장을 붙인다(계획서 5장).
// 결과 같은 사이트 주소를 쓰므로 저장 이름은 모두 'modum.'으로 시작한다(결의 'gyeol.'과 겹치지 않게).
//
// 신원
//  - 선생님: 이메일 + 비밀번호
//  - 학생: 이름 + 생년월일 + 비밀번호(결과 같은 방식). 번호는 반마다 따로.
//  - 이 기기 세션: 선생님(modum.teacher)과 학생(modum.student)을 따로 둬서, 선생님이 같은 브라우저로 학생 화면을 시험해 볼 수 있다.
// 보이는 범위(원격에서도 같은 규칙으로 막을 것)
//  - 선생님: 자기가 만든 학년·반, 그 반 학생의 이름·번호·결과 카드. 생년월일·문항 응답은 못 봄.
//  - 학생: 내 결과. 조가 공개되면 같은 조 친구의 이름·결과 카드.

import { CONFIG } from './config.js';

const K_DB = 'modum.localdb';
const K_T = 'modum.teacher';
const K_S = 'modum.student';
export const mode = 'local';
export const remoteReady = !!(CONFIG && CONFIG.firebase && CONFIG.firebase.apiKey);
export const LIMITS = { name: 12, passwordMin: 4, classes: 15, classSize: 40, perGroupMin: 2, perGroupMax: 8 };

export class StoreError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const MSG = {
  email_used: '이미 이 이메일로 만든 선생님 계정이 있어요. 로그인해 주세요.',
  bad_login: '이메일 또는 비밀번호가 맞지 않아요.',
  bad_student: '이름·생년월일·비밀번호가 맞지 않아요. 처음 들어올 때 정한 비밀번호를 적어 주세요.',
  weak_password: '비밀번호는 4자 이상으로 정해 주세요.',
  no_class: '반을 찾을 수 없어요. 링크나 입장 코드를 다시 확인해 주세요.',
  closed: '이 반은 모집이 끝났어요. 선생님께 여쭤 보세요.',
  no_taken: '그 번호에는 이미 다른 친구가 들어와 있어요. 번호를 다시 확인해 주세요.',
  need_teacher: '선생님 로그인이 필요해요.',
  need_student: '이 기기에서 들어간 학생이 없어요. 반 링크로 다시 들어와 주세요.',
  not_mine: '이 반은 지금 로그인한 선생님의 반이 아니에요.',
};
const err = (code) => new StoreError(code, MSG[code] || code);

// ───────────── 안전한 저장(사생활 보호 모드 등에서 막히면 메모리로)
const mem = new Map();
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return mem.has(k) ? mem.get(k) : null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } },
  del(k) { try { localStorage.removeItem(k); } catch { mem.delete(k); } },
};
const blank = () => ({ v: 1, teachers: {}, terms: {}, classes: {}, codes: {}, students: {}, members: {} });
function load() { try { const d = JSON.parse(ls.get(K_DB)); return d && d.v === 1 ? { ...blank(), ...d } : blank(); } catch { return blank(); } }
function save(d) { ls.set(K_DB, JSON.stringify(d)); }
function tx(fn) { const d = load(); const out = fn(d); save(d); return out; }

const ALNUM = 'abcdefghijkmnpqrstuvwxyz23456789';
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 0/O, 1/I/L 빼기
function rid(n = 12, set = ALNUM) {
  const a = new Uint32Array(n);
  (globalThis.crypto || {}).getRandomValues ? crypto.getRandomValues(a) : a.forEach((_, i) => { a[i] = Math.floor(Math.random() * 2 ** 32); });
  return Array.from(a, (x) => set[x % set.length]).join('');
}
async function sha(text) {
  try {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
    return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    let h = 2166136261; for (const c of text) { h ^= c.codePointAt(0); h = Math.imul(h, 16777619); } return `f${(h >>> 0).toString(16)}`;
  }
}
const normName = (s) => String(s || '').normalize('NFC').replace(/\s+/g, '').trim();
const normEmail = (s) => String(s || '').trim().toLowerCase();

// ───────────── 세션
function jget(k) { try { return JSON.parse(ls.get(k)); } catch { return null; } }
export function teacher() { const s = jget(K_T); if (!s) return null; const d = load(); return d.teachers[s.id] ? { ...d.teachers[s.id], pwHash: undefined } : null; }
export function student() { const s = jget(K_S); if (!s) return null; const d = load(); const st = d.students[s.id]; return st ? { id: st.id, name: st.name, classId: s.classId || null, hasCard: !!st.card } : null; }
export function signOutTeacher() { ls.del(K_T); }
export function signOutStudent() { ls.del(K_S); }

// ───────────── 선생님
export async function teacherSignUp({ name, school, email, password }) {
  const e = normEmail(email);
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const pwHash = await sha(`modum|t|${e}|${password}`);
  return tx((d) => {
    if (Object.values(d.teachers).some((t) => t.email === e)) throw err('email_used');
    const id = rid();
    d.teachers[id] = { id, name: String(name || '').trim(), school: String(school || '').trim(), email: e, pwHash, createdAt: new Date().toISOString() };
    ls.set(K_T, JSON.stringify({ id }));
    return { id, name: d.teachers[id].name, school: d.teachers[id].school, email: e };
  });
}
export async function teacherLogin({ email, password }) {
  const e = normEmail(email);
  const pwHash = await sha(`modum|t|${e}|${password}`);
  const d = load();
  const t = Object.values(d.teachers).find((x) => x.email === e);
  if (!t || t.pwHash !== pwHash) throw err('bad_login');
  ls.set(K_T, JSON.stringify({ id: t.id }));
  return { id: t.id, name: t.name, school: t.school, email: t.email };
}
function needTeacher(d) { const s = jget(K_T); if (!s || !d.teachers[s.id]) throw err('need_teacher'); return d.teachers[s.id]; }

// ───────────── 학년(묶음)과 반
/**
 * spec: { year, semester, grade, title, perGroup, activity, classes:[{ no, size, mode, sizes }] }
 */
export async function createTerm(spec) {
  return tx((d) => {
    const t = needTeacher(d);
    const id = rid();
    const classIds = [];
    for (const c of spec.classes || []) {
      const cid = rid();
      let code; do { code = rid(6, CODE_CH); } while (d.codes[code]);
      d.codes[code] = cid;
      d.classes[cid] = { id: cid, owner: t.id, termId: id, school: t.school, grade: spec.grade, no: c.no, size: c.size, mode: c.mode, sizes: c.sizes.slice(), code, open: true, plan: null, published: false, rules: { locked: {}, apart: [], together: [] }, createdAt: new Date().toISOString() };
      d.members[cid] = {};
      classIds.push(cid);
    }
    d.terms[id] = { id, owner: t.id, school: t.school, year: spec.year, semester: spec.semester, grade: spec.grade, title: String(spec.title || '').trim(), perGroup: spec.perGroup, activity: spec.activity || 'general', classIds, createdAt: new Date().toISOString() };
    return { ...d.terms[id] };
  });
}
export async function listTerms() {
  const d = load(); const t = needTeacher(d);
  return Object.values(d.terms).filter((x) => x.owner === t.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((x) => ({ ...x, classes: x.classIds.map((cid) => classInfo(d, cid)).filter(Boolean) }));
}
function joinedCount(d, cid) { return Object.keys(d.members[cid] || {}).length; }
function doneCount(d, cid) { return Object.keys(d.members[cid] || {}).filter((pid) => d.students[pid] && d.students[pid].card).length; }
function classInfo(d, cid) {
  const c = d.classes[cid]; if (!c) return null;
  return { ...c, joined: joinedCount(d, cid), done: doneCount(d, cid) };
}
export async function getTerm(id) {
  const d = load(); const t = needTeacher(d);
  const term = d.terms[id];
  if (!term) return null;
  if (term.owner !== t.id) throw err('not_mine');
  return { ...term, classes: term.classIds.map((cid) => classInfo(d, cid)).filter(Boolean) };
}
export async function deleteTerm(id) {
  return tx((d) => {
    const t = needTeacher(d); const term = d.terms[id];
    if (!term || term.owner !== t.id) throw err('not_mine');
    for (const cid of term.classIds) { const c = d.classes[cid]; if (c) delete d.codes[c.code]; delete d.classes[cid]; delete d.members[cid]; }
    delete d.terms[id];
    return true;
  });
}
function ownClass(d, cid) { const t = needTeacher(d); const c = d.classes[cid]; if (!c) throw err('no_class'); if (c.owner !== t.id) throw err('not_mine'); return c; }
export async function getClass(cid) {
  const d = load(); ownClass(d, cid);
  const c = classInfo(d, cid);
  const term = d.terms[c.termId];
  const members = Object.entries(d.members[cid] || {}).map(([pid, m]) => ({ pid, no: m.no, name: m.name, placeholder: !!m.placeholder, card: d.students[pid] ? d.students[pid].card || null : null })).sort((a, b) => a.no - b.no);
  return { ...c, term: term ? { ...term } : null, members };
}
export async function updateClass(cid, patch) {
  return tx((d) => {
    const c = ownClass(d, cid);
    for (const k of ['open', 'published', 'plan', 'sizes', 'mode', 'size', 'rules']) if (k in patch) c[k] = patch[k];
    return { ...c };
  });
}
export async function removeMember(cid, pid) {
  return tx((d) => { ownClass(d, cid); delete (d.members[cid] || {})[pid]; if (d.students[pid] && d.students[pid].placeholder) delete d.students[pid]; return true; });
}
/** 검사를 안 한 학생을 선생님이 번호·이름만 넣어 둠(조 짜기에 '결 없음'으로 들어감) */
export async function addPlaceholder(cid, { no, name }) {
  return tx((d) => {
    const c = ownClass(d, cid);
    const taken = Object.values(d.members[cid] || {}).some((m) => m.no === no);
    if (taken) throw err('no_taken');
    const pid = `x${rid(11)}`;
    d.students[pid] = { id: pid, name: String(name || `${no}번`).trim(), placeholder: true, card: null, createdAt: new Date().toISOString() };
    d.members[c.id][pid] = { no, name: d.students[pid].name, placeholder: true, joinedAt: new Date().toISOString() };
    return pid;
  });
}
export async function studentCardForTeacher(cid, pid) {
  const d = load(); ownClass(d, cid);
  const m = (d.members[cid] || {})[pid]; const s = d.students[pid];
  if (!m || !s) return null;
  return { pid, no: m.no, name: m.name, card: s.card || null };
}

// ───────────── 학생
/** 링크·입장 코드로 반 공개 정보(학교·학년·반·인원·들어온 수) */
export async function classByCode(code) {
  const d = load();
  const cid = d.codes[String(code || '').trim().toUpperCase()];
  if (!cid || !d.classes[cid]) return null;
  const c = d.classes[cid];
  return { id: cid, code: c.code, school: c.school, grade: c.grade, no: c.no, size: c.size, open: c.open, joined: joinedCount(d, cid), published: c.published };
}
/** 들어가기: 처음이면 만들고, 있으면 비밀번호 확인. 반에 번호와 함께 올린다. */
export async function studentEnter({ code, no, name, birthKey, password }) {
  const nm = normName(name);
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const pwHash = await sha(`modum|s|${nm}|${birthKey}|${password}`);
  return tx((d) => {
    const cid = d.codes[String(code || '').trim().toUpperCase()];
    const c = cid && d.classes[cid];
    if (!c) throw err('no_class');
    let st = Object.values(d.students).find((x) => !x.placeholder && x.nameKey === nm && x.birthKey === birthKey);
    if (st && st.pwHash !== pwHash) throw err('bad_student');
    const already = st && d.members[cid] && d.members[cid][st.id];
    if (!c.open && !already) throw err('closed');
    const holder = Object.entries(d.members[cid] || {}).find(([pid, m]) => m.no === no && (!st || pid !== st.id));
    if (holder) {
      const [hp, hm] = holder;
      if (hm.placeholder) { delete d.members[cid][hp]; delete d.students[hp]; }   // 선생님이 넣어 둔 자리는 진짜 학생이 오면 비켜 준다
      else throw err('no_taken');
    }
    if (!st) {
      const id = rid();
      st = d.students[id] = { id, name: String(name).trim(), nameKey: nm, birthKey, pwHash, card: null, raw: null, createdAt: new Date().toISOString() };
    }
    d.members[cid] = d.members[cid] || {};
    d.members[cid][st.id] = { no, name: st.name, joinedAt: (already && already.joinedAt) || new Date().toISOString() };
    ls.set(K_S, JSON.stringify({ id: st.id, classId: cid }));
    return { id: st.id, name: st.name, classId: cid, hasCard: !!st.card };
  });
}
function needStudent(d) { const s = jget(K_S); if (!s || !d.students[s.id]) throw err('need_student'); return { st: d.students[s.id], classId: s.classId }; }
export async function myRaw() { const d = load(); const { st } = needStudent(d); return st.raw || null; }
export async function myBirthKey() { const d = load(); const { st } = needStudent(d); return st.birthKey; }
export async function myCard() { const d = load(); const { st } = needStudent(d); return st.card || null; }
export async function saveResult({ card, raw }) {
  return tx((d) => { const { st } = needStudent(d); st.card = card; st.raw = raw; st.savedAt = new Date().toISOString(); return true; });
}
export async function myClass() {
  const d = load(); const { st, classId } = needStudent(d);
  const c = classId && d.classes[classId];
  if (!c) return null;
  const m = (d.members[classId] || {})[st.id];
  return { id: c.id, school: c.school, grade: c.grade, no: c.no, size: c.size, published: c.published, myNo: m ? m.no : null, joined: joinedCount(d, classId) };
}
/** 공개된 조에서 내 조 친구들 */
export async function myGroup() {
  const d = load(); const { st, classId } = needStudent(d);
  const c = classId && d.classes[classId];
  if (!c || !c.published || !c.plan) return null;
  const gi = c.plan.groups.findIndex((g) => g.includes(st.id));
  if (gi < 0) return { index: -1, members: [] };
  const members = c.plan.groups[gi].map((pid) => {
    const m = (d.members[classId] || {})[pid]; const s = d.students[pid];
    return m ? { pid, no: m.no, name: m.name, card: s ? s.card || null : null, me: pid === st.id } : null;
  }).filter(Boolean);
  return { index: gi, members, total: c.plan.groups.length };
}
export async function friendCard(pid) {
  const g = await myGroup();
  if (!g) return null;
  return g.members.find((m) => m.pid === pid) || null;
}

// ───────────── 미리보기 도우미(로컬 전용): 가상 학생으로 반 채우기
export async function demoFill(cid, makeCard) {
  const d0 = load(); const c0 = ownClass(d0, cid);
  const taken = new Set(Object.values(d0.members[cid] || {}).map((m) => m.no));
  const NAMES = ['김가람', '이서윤', '박지우', '최민서', '정다은', '강예린', '조하윤', '윤서아', '장시우', '임채원', '한지호', '오수아', '서은우', '신다인', '권나연', '황소율', '안시현', '송하람', '전유나', '홍지안', '문가은', '배수빈', '류하린', '남궁별', '유채윤', '노은서', '하예준', '구다온', '방서진', '석가윤', '진아린', '마소연', '변지윤', '연하은', '추예서', '도윤슬', '탁민지', '현서하', '기나래', '선유진'];
  const out = [];
  for (let no = 1; no <= c0.size; no++) {
    if (taken.has(no)) continue;
    const name = NAMES[(no - 1) % NAMES.length];
    out.push({ no, name, card: await makeCard(name, no) });
  }
  return tx((d) => {
    ownClass(d, cid);
    for (const p of out) {
      const id = `demo${rid(8)}`;
      d.students[id] = { id, name: p.name, nameKey: normName(p.name) + id, birthKey: '', pwHash: '', card: p.card, raw: null, demo: true, createdAt: new Date().toISOString() };
      d.members[cid][id] = { no: p.no, name: p.name, joinedAt: new Date().toISOString() };
    }
    return out.length;
  });
}
export function resetLocal() { ls.del(K_DB); ls.del(K_T); ls.del(K_S); }
