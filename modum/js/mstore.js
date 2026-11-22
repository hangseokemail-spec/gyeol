// 모둠결 저장소 — 파이어베이스(원격) 또는 이 브라우저(로컬 미리보기). 두 방식 모두 같은 함수 모양.
// 결과 같은 파이어베이스 프로젝트를 쓰되 컬렉션은 모두 modum_ 로 시작한다(결 자료와 섞이지 않게).
// 결과 같은 사이트 주소라 브라우저 저장 이름은 모두 'modum.'으로 시작한다.
//
// 신원
//  - 선생님: 진짜 이메일 + 비밀번호(잊으면 메일로 다시 정하기)
//  - 학생: 이름 + 생년월일 + 비밀번호 → 가짜 이메일 sha256(이름|생일)@modum.example.com, 비밀번호 'modum!'+입력값
//  - 이 기기 세션: 선생님(modum.teacher)과 학생(modum.student)을 따로 둔다(선생님이 같은 브라우저로 학생 화면을 시험해 볼 수 있게).
// 보이는 범위(보안 규칙 firebase/modum.rules 와 같은 약속)
//  - 선생님: 자기가 만든 학년·반, 그 반 자리(번호·이름·결과 카드). 학생의 생년월일·문항 응답은 못 봄.
//  - 학생: 내 결·원자료·내 자리. 조가 공개되면 같은 조 묶음(이름·결과 카드)만.
import { CONFIG } from './config.js';

const FB = (globalThis.__MODUM_CONFIG__ && globalThis.__MODUM_CONFIG__.firebase) || (CONFIG && CONFIG.firebase) || {};
const API_KEY = String(FB.apiKey || '').trim();
const PROJECT = String(FB.projectId || '').trim();
const EMU = FB.emulator || null;
export const mode = API_KEY && PROJECT ? 'remote' : 'local';
export const remoteReady = mode === 'remote';

const K_DB = 'modum.localdb', K_T = 'modum.teacher', K_S = 'modum.student';
const PW_PREFIX = 'modum!';
const EMAIL_DOMAIN = 'modum.example.com';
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
  need_login: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  not_mine: '이 반은 지금 로그인한 선생님의 반이 아니에요.',
  has_students: '학생이 들어와 있는 반은 뺄 수 없어요. 출석부에서 학생을 먼저 빼 주세요.',
  too_many: '잠깐 시도가 너무 많았어요. 몇 분 뒤 다시 해 주세요.',
  auth_off: '파이어베이스에서 이메일/비밀번호 로그인이 꺼져 있어요.',
  denied: '저장소 규칙이 아직 모둠결을 허락하지 않아요. 파이어베이스 콘솔에서 모둠결 보안 규칙을 게시해 주세요.',
  network: '인터넷 연결을 확인하고 다시 시도해 주세요.',
  server: '저장소에서 오류가 났어요. 잠시 뒤 다시 해 주세요.',
  reset_sent: '비밀번호를 다시 정하는 메일을 보냈어요. 메일함(스팸함도)을 확인해 주세요.',
};
const err = (code, msg) => new StoreError(code, msg || MSG[code] || code);

// ───────────── 브라우저 저장(사생활 보호 모드 등에서 막히면 메모리로)
const mem = new Map();
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return mem.has(k) ? mem.get(k) : null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { mem.set(k, v); } },
  del(k) { try { localStorage.removeItem(k); } catch { mem.delete(k); } },
};
const jget = (k) => { try { return JSON.parse(ls.get(k)); } catch { return null; } };
const jset = (k, v) => ls.set(k, JSON.stringify(v));
const now = () => new Date().toISOString();
const ALNUM = 'abcdefghijkmnpqrstuvwxyz23456789';
const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';   // 0/O, 1/I/L 빼기
function rid(n = 12, set = ALNUM) {
  const a = new Uint32Array(n);
  if (globalThis.crypto && crypto.getRandomValues) crypto.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 2 ** 32);
  return Array.from(a, (x) => set[x % set.length]).join('');
}
async function sha(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}
const normName = (s) => String(s || '').normalize('NFC').replace(/\s+/g, '').trim();
const normEmail = (s) => String(s || '').trim().toLowerCase();
const parse = (s, d = null) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };

// ───────────── 세션(동기)
export function teacher() { const s = jget(K_T); return s && s.id ? { id: s.id, name: s.name, school: s.school, email: s.email } : null; }
export function student() { const s = jget(K_S); return s && s.id ? { id: s.id, name: s.name, classId: s.classId || null, hasCard: !!s.hasCard } : null; }
export function signOutTeacher() { ls.del(K_T); }
export function signOutStudent() { ls.del(K_S); }
function patchStudent(p) { const s = jget(K_S) || {}; jset(K_S, { ...s, ...p }); }

// =====================================================================
// 원격(파이어베이스 공개 주소를 fetch로 직접 부름 — 라이브러리 없음)
// =====================================================================
const trim = (u) => String(u).replace(/\/+$/, '');
const AUTH_BASE = EMU ? `${trim(EMU.auth)}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
const TOKEN_URL = `${EMU ? `${trim(EMU.auth)}/securetoken.googleapis.com` : 'https://securetoken.googleapis.com'}/v1/token`;
const DB = `projects/${PROJECT}/databases/(default)`;
const FS = `${EMU ? trim(EMU.firestore) : 'https://firestore.googleapis.com'}/v1/${DB}/documents`;
const KEYQ = `key=${encodeURIComponent(API_KEY || 'emulator')}`;
const docName = (p) => `${DB}/documents/${p}`;
const lastId = (name) => String(name).split('/').pop();

async function http(url, { method = 'GET', body, form, token } = {}) {
  const headers = {};
  let payload;
  if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try { res = await fetch(url, { method, headers, body: payload }); } catch { throw err('network'); }
  const text = await res.text();
  let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}
const errText = (r) => String((r.data && r.data.error && (r.data.error.message || r.data.error.status)) || '');
function authErr(msg, studentMode) {
  if (/EMAIL_EXISTS/.test(msg)) return err('email_used');
  if (/TOO_MANY_ATTEMPTS/.test(msg)) return err('too_many');
  if (/WEAK_PASSWORD/.test(msg)) return err('weak_password', '비밀번호를 6자 이상으로 정해 주세요.');
  if (/OPERATION_NOT_ALLOWED|CONFIGURATION_NOT_FOUND|PASSWORD_LOGIN_DISABLED/.test(msg)) return err('auth_off');
  if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_NOT_FOUND|USER_DISABLED|INVALID_EMAIL/.test(msg)) return err(studentMode ? 'bad_student' : 'bad_login');
  if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|INVALID_ID_TOKEN/.test(msg)) return err('need_login');
  return err('server', `로그인에서 오류가 났어요. (${msg || '알 수 없음'})`);
}
async function authCall(path, body, studentMode) {
  const r = await http(`${AUTH_BASE}/${path}?${KEYQ}`, { method: 'POST', body });
  if (r.ok) return r.data || {};
  throw authErr(errText(r), studentMode);
}

// 토큰: 메모리에만, 만료 1분 전이면 refreshToken으로 다시 받는다
const tokens = new Map();
async function tokenFor(key) {
  const s = jget(key);
  if (!s || !s.refreshToken) throw err(key === K_T ? 'need_teacher' : 'need_student');
  const t = tokens.get(key);
  if (t && t.uid === s.uid && t.exp - Date.now() > 60000) return t;
  const r = await http(`${TOKEN_URL}?${KEYQ}`, { method: 'POST', form: { grant_type: 'refresh_token', refresh_token: s.refreshToken } });
  if (!r.ok) {
    if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|INVALID_GRANT/.test(errText(r))) { ls.del(key); throw err(key === K_T ? 'need_teacher' : 'need_student'); }
    throw authErr(errText(r));
  }
  const d = r.data || {};
  if (d.refresh_token && d.refresh_token !== s.refreshToken) jset(key, { ...s, refreshToken: d.refresh_token });
  const nt = { uid: s.uid, token: d.id_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
  tokens.set(key, nt);
  return nt;
}
function adopt(key, d) { tokens.set(key, { uid: d.localId, token: d.idToken, exp: Date.now() + (Number(d.expiresIn) || 3600) * 1000 }); }

const withKey = (u) => (API_KEY && !EMU ? `${u}${u.includes('?') ? '&' : '?'}${KEYQ}` : u);
async function fs(url, { method = 'GET', body, who } = {}) {
  const u = withKey(url);
  if (!who) return http(u, { method, body });
  let t = await tokenFor(who);
  let r = await http(u, { method, body, token: t.token });
  if (r.status === 401) { tokens.delete(who); t = await tokenFor(who); r = await http(u, { method, body, token: t.token }); }
  return r;
}
function fsErr(r) {
  const st = String((r.data && r.data.error && r.data.error.status) || '');
  if (r.status === 403 || st === 'PERMISSION_DENIED') return err('denied');
  if (r.status === 401) return err('need_login');
  if (r.status === 409 || st === 'ALREADY_EXISTS' || st === 'FAILED_PRECONDITION' || st === 'ABORTED') return err('conflict', '다른 곳에서 먼저 바뀌었어요. 다시 해 주세요.');
  if (r.status === 404) return err('not_found', '찾는 자료가 없어요.');
  return err('server');
}
// 값 바꾸기
const S = (v) => ({ stringValue: String(v ?? '') });
const I = (v) => ({ integerValue: String(Math.round(+v || 0)) });
const B = (v) => ({ booleanValue: !!v });
const T = (iso) => ({ timestampValue: iso || now() });
const SA = (arr) => ({ arrayValue: arr.length ? { values: arr.map(S) } : {} });
function val(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(val);
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = val(x); return o; }
  return null;
}
const dataOf = (doc) => { const o = {}; for (const [k, v] of Object.entries((doc && doc.fields) || {})) o[k] = val(v); return o; };
async function getDoc(path, who) {
  const r = await fs(`${FS}/${path}`, { who });
  if (r.status === 404) return null;
  if (!r.ok) throw fsErr(r);
  return r.data;
}
async function commit(writes, who) {
  if (!writes.length) return null;
  const r = await fs(`${FS}:commit`, { method: 'POST', body: { writes }, who });
  if (!r.ok) throw fsErr(r);
  return r.data;
}
const put = (path, fields, opt = {}) => ({ update: { name: docName(path), fields }, ...(opt.mask ? { updateMask: { fieldPaths: opt.mask } } : {}), ...(opt.exists != null ? { currentDocument: { exists: opt.exists } } : {}) });
const del = (path) => ({ delete: docName(path) });
async function query(parent, collectionId, filters, who) {
  const where = filters.length === 1 ? { fieldFilter: filters[0] } : { compositeFilter: { op: 'AND', filters: filters.map((f) => ({ fieldFilter: f })) } };
  const url = parent ? `${FS}/${parent}:runQuery` : `${FS}:runQuery`;
  const r = await fs(url, { method: 'POST', body: { structuredQuery: { from: [{ collectionId }], where } }, who });
  if (!r.ok) throw fsErr(r);
  return (Array.isArray(r.data) ? r.data : []).filter((x) => x && x.document).map((x) => x.document);
}
const eq = (field, value) => ({ field: { fieldPath: field }, op: 'EQUAL', value });
async function listSeats(cid, who) {
  const r = await fs(`${FS}/modum_classes/${cid}/seats?pageSize=300`, { who });
  if (!r.ok) throw fsErr(r);
  return ((r.data && r.data.documents) || []).map((d) => ({ no: +lastId(d.name), ...dataOf(d) }));
}

// ── 원격: 선생님
const R = {};
R.teacherSignUp = async ({ name, school, email, password }) => {
  const e = normEmail(email);
  if (String(password || '').length < 6) throw err('weak_password', '선생님 계정 비밀번호는 6자 이상으로 정해 주세요.');
  const d = await authCall('accounts:signUp', { email: e, password, returnSecureToken: true });
  jset(K_T, { id: d.localId, uid: d.localId, email: e, name: String(name).trim(), school: String(school).trim(), refreshToken: d.refreshToken });
  adopt(K_T, d);
  await commit([put(`modum_teachers/${d.localId}`, { name: S(String(name).trim()), school: S(String(school).trim()), email: S(e), createdAt: T() })], K_T);
  return teacher();
};
R.teacherLogin = async ({ email, password }) => {
  const e = normEmail(email);
  const d = await authCall('accounts:signInWithPassword', { email: e, password, returnSecureToken: true });
  jset(K_T, { id: d.localId, uid: d.localId, email: e, name: '', school: '', refreshToken: d.refreshToken });
  adopt(K_T, d);
  const doc = await getDoc(`modum_teachers/${d.localId}`, K_T);
  if (!doc) { ls.del(K_T); throw err('bad_login', '이 이메일은 모둠결 선생님 계정이 아니에요. 선생님 계정 만들기를 해 주세요.'); }
  const t = dataOf(doc);
  jset(K_T, { ...jget(K_T), name: t.name, school: t.school });
  return teacher();
};
R.teacherResetPassword = async (email) => {
  await authCall('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email: normEmail(email) });
  return MSG.reset_sent;
};
function uidT() { const s = jget(K_T); if (!s || !s.uid) throw err('need_teacher'); return s.uid; }
const termOf = (doc) => ({ id: lastId(doc.name), owner: val(doc.fields.owner), createdAt: val(doc.fields.createdAt), ...parse(val(doc.fields.data), {}) });
const classOf = (doc) => { const f = dataOf(doc); return { id: lastId(doc.name), owner: f.owner, termId: f.termId, code: f.code, size: f.size, open: f.open, published: f.published, createdAt: f.createdAt, ...parse(f.data, {}) }; };
function classWrites(c, uid, opts = {}) {
  const { id, owner, termId, code, size, open, published, createdAt, joined, done, members, term, ...rest } = c;
  const info = { school: c.school, grade: c.grade, no: c.no, size, open, published };
  return [
    put(`modum_classes/${id}`, { owner: S(uid), termId: S(termId), code: S(code), size: I(size), open: B(open), published: B(published), data: S(JSON.stringify(rest)), createdAt: T(createdAt), updatedAt: T() }, opts.create ? { exists: false } : {}),
    put(`modum_codes/${code}`, { cid: S(id), owner: S(uid), info: S(JSON.stringify(info)) }, opts.create ? { exists: false } : {}),
  ];
}
const termWrite = (t, uid) => { const { id, owner, createdAt, classes, ...rest } = t; return put(`modum_terms/${id}`, { owner: S(uid), data: S(JSON.stringify(rest)), createdAt: T(createdAt), updatedAt: T() }); };
function newClass(spec, termId, school, grade) {
  return { id: rid(), termId, code: rid(6, CODE_CH), school, grade, no: spec.no, size: spec.size, mode: spec.mode, sizes: spec.sizes.slice(), open: true, published: false, plan: null, rules: { locked: {}, apart: [], together: [] }, activity: null, groupsCount: 0, createdAt: now() };
}
R.createTerm = async (spec) => {
  const uid = uidT(); const T0 = teacher();
  const term = { id: rid(), year: spec.year, semester: spec.semester, grade: spec.grade, title: String(spec.title || '').trim(), perGroup: spec.perGroup, activity: spec.activity || 'general', school: T0.school, notice: null, classIds: [], createdAt: now() };
  const classes = (spec.classes || []).map((c) => newClass(c, term.id, T0.school, spec.grade));
  term.classIds = classes.map((c) => c.id);
  const writes = [termWrite(term, uid)];
  for (const c of classes) writes.push(...classWrites(c, uid, { create: true }));
  await commit(writes, K_T);
  return { ...term, owner: uid };
};
async function countsOf(cid) {
  const seats = await listSeats(cid, K_T);
  return { joined: seats.filter((s) => !s.placeholder).length, done: seats.filter((s) => s.card).length };
}
async function myClasses() { return (await query(null, 'modum_classes', [eq('owner', S(uidT()))], K_T)).map(classOf); }
R.listTerms = async () => {
  const uid = uidT();
  const [terms, cls] = await Promise.all([query(null, 'modum_terms', [eq('owner', S(uid))], K_T), myClasses()]);
  await Promise.all(cls.map(async (c) => Object.assign(c, await countsOf(c.id))));
  const byTerm = new Map();
  for (const c of cls) { if (!byTerm.has(c.termId)) byTerm.set(c.termId, []); byTerm.get(c.termId).push(c); }
  return terms.map(termOf).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
    .map((t) => ({ ...t, classes: (byTerm.get(t.id) || []).sort((a, b) => a.no - b.no) }));
};
R.getTerm = async (id) => {
  uidT();
  const doc = await getDoc(`modum_terms/${id}`, K_T).catch((e) => { if (e.code === 'denied') throw err('not_mine'); throw e; });
  if (!doc) return null;
  const t = termOf(doc);
  const cls = (await myClasses()).filter((c) => c.termId === id).sort((a, b) => a.no - b.no);
  await Promise.all(cls.map(async (c) => Object.assign(c, await countsOf(c.id))));
  return { ...t, classes: cls };
};
R.updateTerm = async (id, patch) => {
  const uid = uidT(); const doc = await getDoc(`modum_terms/${id}`, K_T); if (!doc) throw err('not_found');
  const t = { ...termOf(doc), ...patch };
  await commit([termWrite(t, uid)], K_T); return t;
};
async function rawClass(cid) { const doc = await getDoc(`modum_classes/${cid}`, K_T).catch((e) => { if (e.code === 'denied') throw err('not_mine'); throw e; }); if (!doc) throw err('no_class'); return classOf(doc); }
const seatPid = (s) => s.pid || `seat${s.no}`;
R.getClass = async (cid) => {
  const c = await rawClass(cid);
  const [seats, termDoc] = await Promise.all([listSeats(cid, K_T), getDoc(`modum_terms/${c.termId}`, K_T)]);
  const members = seats.map((s) => ({ pid: seatPid(s), no: s.no, name: s.name, uid: s.uid, placeholder: !!s.placeholder, demo: !!s.demo, card: parse(s.card) })).sort((a, b) => a.no - b.no);
  return { ...c, joined: seats.filter((s) => !s.placeholder).length, done: seats.filter((s) => s.card).length, term: termDoc ? termOf(termDoc) : null, members };
};
R.updateClass = async (cid, patch) => {
  const uid = uidT(); const c = { ...(await rawClass(cid)), ...patch };
  await commit(classWrites(c, uid), K_T); return c;
};
R.addClass = async (termId, spec) => {
  const uid = uidT(); const doc = await getDoc(`modum_terms/${termId}`, K_T); if (!doc) throw err('not_found');
  const t = termOf(doc); const c = newClass(spec, termId, t.school || (teacher() || {}).school, t.grade);
  t.classIds = [...(t.classIds || []), c.id];
  await commit([termWrite(t, uid), ...classWrites(c, uid, { create: true })], K_T); return c;
};
R.deleteClass = async (cid) => {
  const uid = uidT(); const c = await rawClass(cid);
  const seats = await listSeats(cid, K_T);
  if (seats.some((s) => !s.demo && !s.placeholder)) throw err('has_students');
  const doc = await getDoc(`modum_terms/${c.termId}`, K_T); const t = doc ? termOf(doc) : null;
  const writes = seats.map((s) => del(`modum_classes/${cid}/seats/${s.no}`));
  for (let g = 0; g < (c.groupsCount || 0); g++) writes.push(del(`modum_groups/${cid}_${g}`));
  writes.push(del(`modum_codes/${c.code}`), del(`modum_classes/${cid}`));
  if (t) { t.classIds = (t.classIds || []).filter((x) => x !== cid); writes.push(termWrite(t, uid)); }
  await commit(writes, K_T); return true;
};
R.deleteTerm = async (id) => {
  const cls = (await myClasses()).filter((c) => c.termId === id);
  const writes = [];
  for (const c of cls) {
    for (const s of await listSeats(c.id, K_T)) writes.push(del(`modum_classes/${c.id}/seats/${s.no}`));
    for (let g = 0; g < (c.groupsCount || 0); g++) writes.push(del(`modum_groups/${c.id}_${g}`));
    writes.push(del(`modum_codes/${c.code}`), del(`modum_classes/${c.id}`));
  }
  writes.push(del(`modum_terms/${id}`));
  for (let i = 0; i < writes.length; i += 400) await commit(writes.slice(i, i + 400), K_T);
  return true;
};
const seatFields = (s) => ({ uid: S(s.uid || ''), pid: S(s.pid || ''), name: S(s.name), placeholder: B(s.placeholder), demo: B(s.demo), card: S(s.card ? JSON.stringify(s.card) : ''), joinedAt: T(s.joinedAt), updatedAt: T() });
R.removeMember = async (cid, pid) => {
  const seats = await listSeats(cid, K_T); const s = seats.find((x) => seatPid(x) === pid);
  if (s) await commit([del(`modum_classes/${cid}/seats/${s.no}`)], K_T); return true;
};
R.addPlaceholder = async (cid, { no, name }) => {
  await commit([put(`modum_classes/${cid}/seats/${no}`, seatFields({ name: name || `${no}번`, placeholder: true, demo: false, pid: `x${rid(11)}` }), { exists: false })], K_T).catch((e) => { if (e.code === 'conflict') throw err('no_taken'); throw e; });
  return true;
};
R.studentCardForTeacher = async (cid, pid) => {
  const seats = await listSeats(cid, K_T); const s = seats.find((x) => seatPid(x) === pid);
  return s ? { pid, no: s.no, name: s.name, card: parse(s.card) } : null;
};
R.demoFill = async (cid, makeCard) => {
  const c = await rawClass(cid); const seats = await listSeats(cid, K_T); const taken = new Set(seats.map((s) => s.no));
  const writes = [];
  for (let no = 1; no <= c.size; no++) {
    if (taken.has(no)) continue;
    const name = DEMO_NAMES[(no - 1) % DEMO_NAMES.length];
    writes.push(put(`modum_classes/${cid}/seats/${no}`, seatFields({ name, pid: `demo${rid(8)}`, placeholder: false, demo: true, card: await makeCard(name, no) }), { exists: false }));
  }
  await commit(writes, K_T); return writes.length;
};
R.clearDemo = async (cid) => {
  const seats = await listSeats(cid, K_T);
  const writes = seats.filter((s) => s.demo).map((s) => del(`modum_classes/${cid}/seats/${s.no}`));
  await commit(writes, K_T); return writes.length;
};
/** 조 편성 저장. 공개 중이면 학생이 보는 조 묶음도 새로 쓴다. */
R.savePlan = async (cid, plan) => {
  const c = await rawClass(cid);
  c.plan = plan;
  if (c.published) return publishRemote(c, true);
  await commit(classWrites(c, uidT()), K_T); return c;
};
R.setPublished = async (cid, on) => publishRemote(await rawClass(cid), on);
async function publishRemote(c, on) {
  const uid = uidT();
  const writes = [];
  const old = c.groupsCount || 0;
  let count = 0;
  if (on && c.plan) {
    const seats = await listSeats(c.id, K_T);
    const byPid = new Map(seats.map((s) => [seatPid(s), s]));
    c.plan.groups.forEach((g, gi) => {
      const ss = g.map((pid) => byPid.get(pid)).filter(Boolean);
      const members = ss.map((s) => ({ pid: seatPid(s), no: s.no, name: s.name, card: parse(s.card) }));
      writes.push(put(`modum_groups/${c.id}_${gi}`, { owner: S(uid), cid: S(c.id), uids: SA(ss.filter((s) => s.uid).map((s) => s.uid)), data: S(JSON.stringify({ index: gi, total: c.plan.groups.length, members })), updatedAt: T() }));
    });
    count = c.plan.groups.length;
  }
  for (let g = count; g < old; g++) writes.push(del(`modum_groups/${c.id}_${g}`));
  c.published = !!on && !!c.plan; c.groupsCount = count;
  writes.push(...classWrites(c, uid));
  await commit(writes, K_T); return c;
}

// ── 원격: 학생
R.classByCode = async (code) => {
  const k = String(code || '').trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(k)) return null;
  const doc = await getDoc(`modum_codes/${k}`);
  if (!doc) return null;
  const f = dataOf(doc); const info = parse(f.info, {});
  return { id: f.cid, code: k, school: info.school, grade: info.grade, no: info.no, size: info.size, open: info.open, published: info.published, joined: null };
};
R.studentEnter = async ({ code, no, name, birthKey, password }) => {
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const c = await R.classByCode(code); if (!c) throw err('no_class');
  const nm = normName(name);
  const email = `${(await sha(`${nm}|${birthKey}`)).slice(0, 32)}@${EMAIL_DOMAIN}`;
  let d, fresh = false;
  try { d = await authCall('accounts:signInWithPassword', { email, password: PW_PREFIX + password, returnSecureToken: true }, true); }
  catch (e) {
    if (e.code !== 'bad_student') throw e;
    try { d = await authCall('accounts:signUp', { email, password: PW_PREFIX + password, returnSecureToken: true }, true); fresh = true; }
    catch (e2) { if (e2.code === 'email_used') throw err('bad_student'); throw e2; }
  }
  jset(K_S, { id: '', uid: d.localId, name: String(name).trim(), refreshToken: d.refreshToken, classId: c.id, code: c.code, birthKey });
  adopt(K_S, d);
  let pid = null, card = null;
  if (!fresh) { const a = await getDoc(`modum_accounts/${d.localId}`, K_S); pid = a ? val(a.fields.pid) : null; }
  if (pid) { const s = await getDoc(`modum_students/${pid}`, K_S); card = s ? parse(val(s.fields.card)) : null; }
  else {
    pid = rid();
    await commit([put(`modum_students/${pid}`, { owner: S(d.localId), name: S(String(name).trim()), card: S(''), createdAt: T(), updatedAt: T() }, { exists: false }), put(`modum_accounts/${d.localId}`, { pid: S(pid) })], K_S);
  }
  // 자리 잡기: 이 반에서 내 자리(다른 번호)가 있으면 옮기고, 번호 자리가 비었거나 선생님이 넣어 둔 이름 자리면 차지
  const mine = (await query(`modum_classes/${c.id}`, 'seats', [eq('uid', S(d.localId))], K_S)).map((x) => ({ no: +lastId(x.name), ...dataOf(x) }));
  if (!mine.some((s) => s.no === no)) {
    if (!c.open && !mine.length) throw err('closed');
    const writes = [];
    const fields = seatFields({ uid: d.localId, pid, name: String(name).trim(), placeholder: false, demo: false, card });
    // 남의 자리는 읽을 수 없어서(규칙), 먼저 '없을 때만 만들기'를 해 보고 막히면 선생님이 넣어 둔 이름 자리 덮기를 해 본다
    for (const s of mine) writes.push(del(`modum_classes/${c.id}/seats/${s.no}`));
    try { await commit([put(`modum_classes/${c.id}/seats/${no}`, fields, { exists: false }), ...writes], K_S); }
    catch (e) {
      if (e.code !== 'conflict' && e.code !== 'denied') throw e;
      try { await commit([put(`modum_classes/${c.id}/seats/${no}`, fields, { exists: true }), ...writes], K_S); }
      catch { throw err(c.open ? 'no_taken' : 'closed'); }
    }
  }
  patchStudent({ id: pid, seatNo: no, hasCard: !!card });
  return { id: pid, name: String(name).trim(), classId: c.id, hasCard: !!card };
};
function sess() { const s = jget(K_S); if (!s || !s.id) throw err('need_student'); return s; }
R.myBirthKey = async () => sess().birthKey || '';
R.myCard = async () => { const s = sess(); const doc = await getDoc(`modum_students/${s.id}`, K_S); return doc ? parse(val(doc.fields.card)) : null; };
R.myRaw = async () => { const s = sess(); const doc = await getDoc(`modum_raw/${s.id}`, K_S); return doc ? parse(val(doc.fields.data)) : null; };
R.saveResult = async ({ card, raw }) => {
  const s = sess();
  const writes = [
    put(`modum_students/${s.id}`, { card: S(JSON.stringify(card)), updatedAt: T() }, { mask: ['card', 'updatedAt'], exists: true }),
    put(`modum_raw/${s.id}`, { data: S(JSON.stringify(raw)), updatedAt: T() }),
  ];
  if (s.classId && s.seatNo) writes.push(put(`modum_classes/${s.classId}/seats/${s.seatNo}`, { card: S(JSON.stringify(card)), updatedAt: T() }, { mask: ['card', 'updatedAt'], exists: true }));
  await commit(writes, K_S);
  patchStudent({ hasCard: true });
  return true;
};
R.myClass = async () => {
  const s = sess(); const c = s.code ? await R.classByCode(s.code) : null;
  return c ? { ...c, myNo: s.seatNo || null } : null;
};
R.myGroup = async () => {
  const s = sess(); const t = await tokenFor(K_S);
  const docs = await query(null, 'modum_groups', [{ field: { fieldPath: 'uids' }, op: 'ARRAY_CONTAINS', value: S(t.uid) }], K_S);
  const doc = docs.find((x) => val(x.fields.cid) === s.classId);
  if (!doc) return null;
  const g = parse(val(doc.fields.data), {});
  return { index: g.index, total: g.total, members: (g.members || []).map((m) => ({ ...m, me: m.pid === s.id })) };
};
R.friendCard = async (pid) => { const g = await R.myGroup(); return g ? g.members.find((m) => m.pid === pid) || null : null; };

// =====================================================================
// 로컬 미리보기(이 브라우저 localStorage)
// =====================================================================
const blank = () => ({ v: 1, teachers: {}, terms: {}, classes: {}, codes: {}, students: {}, members: {} });
function load() { const d = jget(K_DB); return d && d.v === 1 ? { ...blank(), ...d } : blank(); }
function save(d) { jset(K_DB, d); }
function tx(fn) { const d = load(); const out = fn(d); save(d); return out; }
function needT(d) { const s = jget(K_T); if (!s || !d.teachers[s.id]) throw err('need_teacher'); return d.teachers[s.id]; }
function ownClass(d, cid) { const t = needT(d); const c = d.classes[cid]; if (!c) throw err('no_class'); if (c.owner !== t.id) throw err('not_mine'); return c; }
const joinedCount = (d, cid) => Object.values(d.members[cid] || {}).filter((m) => !m.placeholder).length;
const doneCount = (d, cid) => Object.keys(d.members[cid] || {}).filter((pid) => d.students[pid] && d.students[pid].card).length;
const classInfo = (d, cid) => (d.classes[cid] ? { ...d.classes[cid], joined: joinedCount(d, cid), done: doneCount(d, cid) } : null);
function localNewClass(d, t, termId, grade, c) {
  const cid = rid(); let code; do { code = rid(6, CODE_CH); } while (d.codes[code]);
  d.codes[code] = cid;
  d.classes[cid] = { id: cid, owner: t.id, termId, school: t.school, grade, no: c.no, size: c.size, mode: c.mode, sizes: c.sizes.slice(), code, open: true, plan: null, published: false, rules: { locked: {}, apart: [], together: [] }, activity: null, createdAt: now() };
  d.members[cid] = {};
  return cid;
}
const L = {};
L.teacherSignUp = async ({ name, school, email, password }) => {
  const e = normEmail(email);
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const pwHash = await sha(`modum|t|${e}|${password}`);
  return tx((d) => {
    if (Object.values(d.teachers).some((t) => t.email === e)) throw err('email_used');
    const id = rid();
    d.teachers[id] = { id, name: String(name || '').trim(), school: String(school || '').trim(), email: e, pwHash, createdAt: now() };
    jset(K_T, { id, name: d.teachers[id].name, school: d.teachers[id].school, email: e });
    return teacher();
  });
};
L.teacherLogin = async ({ email, password }) => {
  const e = normEmail(email); const pwHash = await sha(`modum|t|${e}|${password}`);
  const t = Object.values(load().teachers).find((x) => x.email === e);
  if (!t || t.pwHash !== pwHash) throw err('bad_login');
  jset(K_T, { id: t.id, name: t.name, school: t.school, email: t.email });
  return teacher();
};
L.teacherResetPassword = async () => '로컬 미리보기에서는 비밀번호 다시 정하기 메일을 보낼 수 없어요.';
L.createTerm = async (spec) => tx((d) => {
  const t = needT(d); const id = rid();
  const classIds = (spec.classes || []).map((c) => localNewClass(d, t, id, spec.grade, c));
  d.terms[id] = { id, owner: t.id, school: t.school, year: spec.year, semester: spec.semester, grade: spec.grade, title: String(spec.title || '').trim(), perGroup: spec.perGroup, activity: spec.activity || 'general', notice: null, classIds, createdAt: now() };
  return { ...d.terms[id] };
});
L.listTerms = async () => { const d = load(); const t = needT(d); return Object.values(d.terms).filter((x) => x.owner === t.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map((x) => ({ ...x, classes: x.classIds.map((cid) => classInfo(d, cid)).filter(Boolean).sort((a, b) => a.no - b.no) })); };
L.getTerm = async (id) => { const d = load(); const t = needT(d); const term = d.terms[id]; if (!term) return null; if (term.owner !== t.id) throw err('not_mine'); return { ...term, classes: term.classIds.map((cid) => classInfo(d, cid)).filter(Boolean).sort((a, b) => a.no - b.no) }; };
L.updateTerm = async (id, patch) => tx((d) => { const t = needT(d); const term = d.terms[id]; if (!term || term.owner !== t.id) throw err('not_mine'); Object.assign(term, patch); return { ...term }; });
L.addClass = async (termId, spec) => tx((d) => { const t = needT(d); const term = d.terms[termId]; if (!term || term.owner !== t.id) throw err('not_mine'); const cid = localNewClass(d, t, termId, term.grade, spec); term.classIds.push(cid); return { ...d.classes[cid] }; });
L.deleteClass = async (cid) => tx((d) => {
  const c = ownClass(d, cid);
  if (Object.entries(d.members[cid] || {}).some(([pid, m]) => !m.placeholder && !(d.students[pid] || {}).demo)) throw err('has_students');
  const term = d.terms[c.termId]; if (term) term.classIds = term.classIds.filter((x) => x !== cid);
  delete d.codes[c.code]; delete d.classes[cid]; delete d.members[cid]; return true;
});
L.deleteTerm = async (id) => tx((d) => {
  const t = needT(d); const term = d.terms[id];
  if (!term || term.owner !== t.id) throw err('not_mine');
  for (const cid of term.classIds) { const c = d.classes[cid]; if (c) delete d.codes[c.code]; delete d.classes[cid]; delete d.members[cid]; }
  delete d.terms[id]; return true;
});
L.getClass = async (cid) => {
  const d = load(); ownClass(d, cid);
  const c = classInfo(d, cid); const term = d.terms[c.termId];
  const members = Object.entries(d.members[cid] || {}).map(([pid, m]) => ({ pid, no: m.no, name: m.name, placeholder: !!m.placeholder, demo: !!(d.students[pid] || {}).demo, card: d.students[pid] ? d.students[pid].card || null : null })).sort((a, b) => a.no - b.no);
  return { ...c, term: term ? { ...term } : null, members };
};
L.updateClass = async (cid, patch) => tx((d) => { const c = ownClass(d, cid); for (const k of ['open', 'published', 'plan', 'sizes', 'mode', 'size', 'rules', 'activity']) if (k in patch) c[k] = patch[k]; return { ...c }; });
L.savePlan = async (cid, plan) => L.updateClass(cid, { plan });
L.setPublished = async (cid, on) => L.updateClass(cid, { published: !!on });
L.removeMember = async (cid, pid) => tx((d) => { ownClass(d, cid); delete (d.members[cid] || {})[pid]; if (d.students[pid] && (d.students[pid].placeholder || d.students[pid].demo)) delete d.students[pid]; return true; });
L.addPlaceholder = async (cid, { no, name }) => tx((d) => {
  const c = ownClass(d, cid);
  if (Object.values(d.members[cid] || {}).some((m) => m.no === no)) throw err('no_taken');
  const pid = `x${rid(11)}`;
  d.students[pid] = { id: pid, name: String(name || `${no}번`).trim(), placeholder: true, card: null, createdAt: now() };
  d.members[c.id][pid] = { no, name: d.students[pid].name, placeholder: true, joinedAt: now() };
  return pid;
});
L.studentCardForTeacher = async (cid, pid) => { const d = load(); ownClass(d, cid); const m = (d.members[cid] || {})[pid]; const s = d.students[pid]; return m && s ? { pid, no: m.no, name: m.name, card: s.card || null } : null; };
L.classByCode = async (code) => {
  const d = load(); const cid = d.codes[String(code || '').trim().toUpperCase()];
  if (!cid || !d.classes[cid]) return null;
  const c = d.classes[cid];
  return { id: cid, code: c.code, school: c.school, grade: c.grade, no: c.no, size: c.size, open: c.open, joined: joinedCount(d, cid), published: c.published };
};
L.studentEnter = async ({ code, no, name, birthKey, password }) => {
  const nm = normName(name);
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const pwHash = await sha(`modum|s|${nm}|${birthKey}|${password}`);
  return tx((d) => {
    const cid = d.codes[String(code || '').trim().toUpperCase()]; const c = cid && d.classes[cid];
    if (!c) throw err('no_class');
    let st = Object.values(d.students).find((x) => !x.placeholder && x.nameKey === nm && x.birthKey === birthKey);
    if (st && st.pwHash !== pwHash) throw err('bad_student');
    const already = st && d.members[cid] && d.members[cid][st.id];
    if (!c.open && !already) throw err('closed');
    const holder = Object.entries(d.members[cid] || {}).find(([pid, m]) => m.no === no && (!st || pid !== st.id));
    if (holder) { const [hp, hm] = holder; if (hm.placeholder) { delete d.members[cid][hp]; delete d.students[hp]; } else throw err('no_taken'); }
    if (!st) { const id = rid(); st = d.students[id] = { id, name: String(name).trim(), nameKey: nm, birthKey, pwHash, card: null, raw: null, createdAt: now() }; }
    d.members[cid][st.id] = { no, name: st.name, joinedAt: (already && already.joinedAt) || now() };
    jset(K_S, { id: st.id, name: st.name, classId: cid, code: c.code, birthKey, seatNo: no, hasCard: !!st.card });
    return { id: st.id, name: st.name, classId: cid, hasCard: !!st.card };
  });
};
function needS(d) { const s = jget(K_S); if (!s || !d.students[s.id]) throw err('need_student'); return { st: d.students[s.id], classId: s.classId }; }
L.myRaw = async () => needS(load()).st.raw || null;
L.myBirthKey = async () => needS(load()).st.birthKey;
L.myCard = async () => needS(load()).st.card || null;
L.saveResult = async ({ card, raw }) => tx((d) => { const { st } = needS(d); st.card = card; st.raw = raw; st.savedAt = now(); patchStudent({ hasCard: true }); return true; });
L.myClass = async () => {
  const d = load(); const { st, classId } = needS(d); const c = classId && d.classes[classId]; if (!c) return null;
  const m = (d.members[classId] || {})[st.id];
  return { id: c.id, code: c.code, school: c.school, grade: c.grade, no: c.no, size: c.size, open: c.open, published: c.published, myNo: m ? m.no : null, joined: joinedCount(d, classId) };
};
L.myGroup = async () => {
  const d = load(); const { st, classId } = needS(d); const c = classId && d.classes[classId];
  if (!c || !c.published || !c.plan) return null;
  const gi = c.plan.groups.findIndex((g) => g.includes(st.id)); if (gi < 0) return { index: -1, members: [] };
  const members = c.plan.groups[gi].map((pid) => { const m = (d.members[classId] || {})[pid]; const s = d.students[pid]; return m ? { pid, no: m.no, name: m.name, card: s ? s.card || null : null, me: pid === st.id } : null; }).filter(Boolean);
  return { index: gi, members, total: c.plan.groups.length };
};
L.friendCard = async (pid) => { const g = await L.myGroup(); return g ? g.members.find((m) => m.pid === pid) || null : null; };
const DEMO_NAMES = ['김가람', '이서윤', '박지우', '최민서', '정다은', '강예린', '조하윤', '윤서아', '장시우', '임채원', '한지호', '오수아', '서은우', '신다인', '권나연', '황소율', '안시현', '송하람', '전유나', '홍지안', '문가은', '배수빈', '류하린', '남궁별', '유채윤', '노은서', '하예준', '구다온', '방서진', '석가윤', '진아린', '마소연', '변지윤', '연하은', '추예서', '도윤슬', '탁민지', '현서하', '기나래', '선유진'];
L.demoFill = async (cid, makeCard) => {
  const d0 = load(); const c0 = ownClass(d0, cid);
  const taken = new Set(Object.values(d0.members[cid] || {}).map((m) => m.no));
  const out = [];
  for (let no = 1; no <= c0.size; no++) if (!taken.has(no)) { const name = DEMO_NAMES[(no - 1) % DEMO_NAMES.length]; out.push({ no, name, card: await makeCard(name, no) }); }
  return tx((d) => {
    ownClass(d, cid);
    for (const p of out) { const id = `demo${rid(8)}`; d.students[id] = { id, name: p.name, nameKey: `demo${id}`, birthKey: '', pwHash: '', card: p.card, raw: null, demo: true, createdAt: now() }; d.members[cid][id] = { no: p.no, name: p.name, joinedAt: now() }; }
    return out.length;
  });
};
L.clearDemo = async (cid) => tx((d) => { ownClass(d, cid); let n = 0; for (const pid of Object.keys(d.members[cid] || {})) if ((d.students[pid] || {}).demo) { delete d.members[cid][pid]; delete d.students[pid]; n++; } return n; });

// ───────────── 내보내기: 지금 방식에 맞는 쪽으로
const IMPL = mode === 'remote' ? R : L;
export const teacherSignUp = (a) => IMPL.teacherSignUp(a);
export const teacherLogin = (a) => IMPL.teacherLogin(a);
export const teacherResetPassword = (e) => IMPL.teacherResetPassword(e);
export const createTerm = (s) => IMPL.createTerm(s);
export const listTerms = () => IMPL.listTerms();
export const getTerm = (id) => IMPL.getTerm(id);
export const updateTerm = (id, p) => IMPL.updateTerm(id, p);
export const deleteTerm = (id) => IMPL.deleteTerm(id);
export const addClass = (tid, s) => IMPL.addClass(tid, s);
export const deleteClass = (cid) => IMPL.deleteClass(cid);
export const getClass = (cid) => IMPL.getClass(cid);
export const updateClass = (cid, p) => IMPL.updateClass(cid, p);
export const savePlan = (cid, plan) => IMPL.savePlan(cid, plan);
export const setPublished = (cid, on) => IMPL.setPublished(cid, on);
export const removeMember = (cid, pid) => IMPL.removeMember(cid, pid);
export const addPlaceholder = (cid, a) => IMPL.addPlaceholder(cid, a);
export const studentCardForTeacher = (cid, pid) => IMPL.studentCardForTeacher(cid, pid);
export const demoFill = (cid, f) => IMPL.demoFill(cid, f);
export const clearDemo = (cid) => IMPL.clearDemo(cid);
export const classByCode = (c) => IMPL.classByCode(c);
export const studentEnter = (a) => IMPL.studentEnter(a);
export const myRaw = () => IMPL.myRaw();
export const myBirthKey = () => IMPL.myBirthKey();
export const myCard = () => IMPL.myCard();
export const saveResult = (a) => IMPL.saveResult(a);
export const myClass = () => IMPL.myClass();
export const myGroup = () => IMPL.myGroup();
export const friendCard = (pid) => IMPL.friendCard(pid);
export function resetLocal() { ls.del(K_DB); ls.del(K_T); ls.del(K_S); }
