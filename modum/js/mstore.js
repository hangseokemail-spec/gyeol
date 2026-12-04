// 모둠결 2.0 저장소 — 파이어베이스(원격) 또는 이 브라우저(로컬 미리보기).
// 아래쪽 '공통 논리'는 한 벌이고, 그 밑의 '백엔드'만 둘(원격 REST / 로컬 흉내)이라 두 방식의 함수 모양이 늘 같다.
// 결과 같은 파이어베이스 프로젝트를 쓰되 컬렉션은 모두 modum_ 로 시작한다(결 자료와 섞이지 않게).
//
// 자료(보안 규칙 firebase/modum.rules 와 같은 약속)
//  modum_teachers/{tuid}        선생님(이름·학교·data: 같은 조 금지 짝, 안내문 틀, 마지막 값)
//  modum_doors/{CODE}           링크(문). 모임마다 하나. 코드를 알면 누구나 하나씩 읽음
//  modum_roster/{tuid}_{pid}    선생님 명부 한 줄 = 학생 한 명. 깎은 카드 사본(학생 앱이 맞춤)
//  modum_gatherings/{gid}       모임(학생 묶음 + 조 편성 여럿). 선생님만
//  modum_teams/{gid}_{plid}_{n} 공개된 조 하나. 그 조 학생만 읽음. 카드 칸은 학생 uid마다(학생은 자기 칸만)
//  modum_students/{pid}         학생 결 원본(주인만), modum_raw/{pid} 응답·생년월일(주인만), modum_accounts/{uid} → pid
// 신원
//  - 선생님: 진짜 이메일 + 비밀번호. '이 기기에서 로그인 유지'를 끄면 브라우저 창을 닫을 때 로그아웃(sessionStorage)
//  - 학생: 이름 + 생년월일 + 비밀번호 → 가짜 이메일 sha256(이름|생일)[-n]@modum.example.com, 비밀번호 'modum!'+입력값
//    비밀번호를 잊으면 '새로 시작하기'(순번 n=2~5로 새 계정 + 다시 검사) → 선생님이 명부에서 [이어 붙이기]
// 카드 사본은 school/slim.js 의 slimCard 하나만 거쳐 명부 줄·조 칸에 쓴다(생일 짐작 막기).
import { CONFIG } from './config.js';
import { slimCard } from './school/slim.js';

const FB = (globalThis.__MODUM_CONFIG__ && globalThis.__MODUM_CONFIG__.firebase) || (CONFIG && CONFIG.firebase) || {};
const API_KEY = String(FB.apiKey || '').trim();
const PROJECT = String(FB.projectId || '').trim();
const EMU = FB.emulator || null;
export const mode = API_KEY && PROJECT ? 'remote' : 'local';
export const remoteReady = mode === 'remote';

const K_DB = 'modum.localdb2', K_T = 'modum.teacher', K_S = 'modum.student', K_SB = 'modum.birth', K_SN = 'modum.sn';
const PW_PREFIX = 'modum!';
const EMAIL_DOMAIN = 'modum.example.com';
export const LIMITS = { name: 12, passwordMin: 4, classes: 15, classSize: 40, gatheringMax: 200, perGroupMin: 2, perGroupMax: 8, restartMax: 5 };

export class StoreError extends Error { constructor(code, message) { super(message || code); this.code = code; } }
const MSG = {
  email_used: '이미 이 이메일로 만든 선생님 계정이 있어요. 로그인해 주세요.',
  bad_login: '이메일 또는 비밀번호가 맞지 않아요.',
  bad_student: '이름·생년월일·비밀번호 중 하나가 달라요. 처음 들어올 때 적은 그대로 적어 주세요. 처음이라면 \'처음이에요\'로 들어와 주세요.',
  student_exists: '이 이름과 생년월일로 만든 결이 이미 있어요. 예전에 검사했다면 \'결이 있어요\'로 들어와 주세요.',
  restart_full: '새로 시작하기를 더 할 수 없어요. 선생님께 말씀해 주세요.',
  weak_password: '비밀번호는 4자 이상으로 정해 주세요.',
  no_door: '링크를 찾을 수 없어요. 선생님께 새 링크를 받아 주세요. 예전에 만든 결은 그대로 있어요.',
  closed: '이 링크는 모집이 끝났어요. 선생님께 여쭤 보세요.',
  need_teacher: '선생님 로그인이 필요해요.',
  need_student: '이 기기에서 들어간 학생이 없어요. 선생님 링크로 다시 들어와 주세요.',
  need_login: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  not_mine: '지금 로그인한 선생님의 자료가 아니에요.',
  not_found: '찾는 자료가 없어요.',
  stale: '다른 기기에서 바뀌었어요. 새로 불러왔어요. 한 번 더 해 주세요.',
  conflict: '다른 곳에서 먼저 바뀌었어요. 다시 해 주세요.',
  too_many: '잠깐 시도가 너무 많았어요. 휴대폰 데이터로 바꾸거나 몇 분 뒤 다시 해 주세요.',
  auth_off: '파이어베이스에서 이메일/비밀번호 로그인이 꺼져 있어요.',
  denied: '저장소 규칙이 아직 모둠결 2.0을 허락하지 않아요. 파이어베이스 콘솔에서 모둠결 보안 규칙을 게시해 주세요.',
  index: '저장소 색인이 아직 없어요. 잠시 뒤 다시 해 주세요.',
  network: '인터넷 연결을 확인하고 다시 시도해 주세요.',
  server: '저장소에서 오류가 났어요. 잠시 뒤 다시 해 주세요.',
  reset_sent: '비밀번호를 다시 정하는 메일을 보냈어요. 메일함(스팸함도)을 확인해 주세요.',
};
const err = (code, msg) => new StoreError(code, msg || MSG[code] || code);

// ───────────── 브라우저 저장(사생활 보호 모드 등에서 막히면 메모리로)
const mem = new Map();
const store = (kind) => ({
  get(k) { try { return globalThis[kind].getItem(k); } catch { return mem.has(kind + k) ? mem.get(kind + k) : null; } },
  set(k, v) { try { globalThis[kind].setItem(k, v); } catch { mem.set(kind + k, v); } },
  del(k) { try { globalThis[kind].removeItem(k); } catch { mem.delete(kind + k); } },
});
const ls = store('localStorage'), ss = store('sessionStorage');
const jparse = (s) => { try { return JSON.parse(s); } catch { return null; } };
const jget = (k, st = ls) => jparse(st.get(k));
const jset = (k, v, st = ls) => st.set(k, JSON.stringify(v));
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
export const normName = (s) => String(s || '').normalize('NFC').replace(/\s+/g, '').trim();
const normEmail = (s) => String(s || '').trim().toLowerCase();
const parse = (s, d = null) => { try { return s ? JSON.parse(s) : d; } catch { return d; } };
const uniq = (a) => [...new Set(a)];

// ───────────── 세션(동기)
function tSess() { return jget(K_T) || jget(K_T, ss); }
function tSave(s) { if (s.keep === false) { ls.del(K_T); jset(K_T, s, ss); } else { ss.del(K_T); jset(K_T, s); } }
export function teacher() { const s = tSess(); return s && s.uid ? { id: s.uid, name: s.name, school: s.school, email: s.email } : null; }
export function student() { const s = jget(K_S); return s && s.id ? { id: s.id, uid: s.uid, name: s.name, hasCard: !!s.hasCard } : null; }
export function signOutTeacher() { ls.del(K_T); ss.del(K_T); rosterCache = null; tCache = null; tokens.delete('T'); }
export function signOutStudent() { ls.del(K_S); ss.del(K_SB); tokens.delete('S'); homeCache = null; }
function sSess() { const s = jget(K_S); if (!s || !s.id) throw err('need_student'); return s; }
function sPatch(p) { const s = jget(K_S) || {}; jset(K_S, { ...s, ...p }); }
export const myBirthKey = () => ss.get(K_SB) || '';
export function forgetBirthKey() { ss.del(K_SB); }

// =====================================================================
// 백엔드 1: 원격(파이어베이스 공개 주소를 fetch로 직접 부름 — 라이브러리 없음)
// =====================================================================
const trim = (u) => String(u).replace(/\/+$/, '');
const AUTH_BASE = EMU ? `${trim(EMU.auth)}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
const TOKEN_URL = `${EMU ? `${trim(EMU.auth)}/securetoken.googleapis.com` : 'https://securetoken.googleapis.com'}/v1/token`;
const DB = `projects/${PROJECT}/databases/(default)`;
const FSB = `${EMU ? trim(EMU.firestore) : 'https://firestore.googleapis.com'}/v1/${DB}/documents`;
const KEYQ = `key=${encodeURIComponent(API_KEY || 'emulator')}`;
const docName = (p) => `${DB}/documents/${p}`;
const pathOf = (name) => String(name).split('/documents/')[1];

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
  if (/EMAIL_EXISTS/.test(msg)) return err(studentMode ? 'student_exists' : 'email_used');
  if (/TOO_MANY_ATTEMPTS/.test(msg)) return err('too_many');
  if (/WEAK_PASSWORD/.test(msg)) return err('weak_password', '비밀번호를 6자 이상으로 정해 주세요.');
  if (/OPERATION_NOT_ALLOWED|CONFIGURATION_NOT_FOUND|PASSWORD_LOGIN_DISABLED/.test(msg)) return err('auth_off');
  if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_NOT_FOUND|USER_DISABLED|INVALID_EMAIL/.test(msg)) return err(studentMode ? 'bad_student' : 'bad_login');
  if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|INVALID_ID_TOKEN|CREDENTIAL_TOO_OLD/.test(msg)) return err('need_login');
  return err('server', `로그인에서 오류가 났어요. (${msg || '알 수 없음'})`);
}
async function authCall(path, body, studentMode) {
  const r = await http(`${AUTH_BASE}/${path}?${KEYQ}`, { method: 'POST', body });
  if (r.ok) return r.data || {};
  throw authErr(errText(r), studentMode);
}
// 토큰: 메모리에만, 만료 1분 전이면 refreshToken으로 다시 받는다
const tokens = new Map();
const sessFor = (who) => (who === 'T' ? tSess() : jget(K_S));
function saveSess(who, s) { if (who === 'T') tSave(s); else jset(K_S, s); }
/** AI 중계 서버에 보낼 로그인 토큰(모둠결 2.4): 선생님 → 학생 순서로 로그인된 쪽 */
export async function aiToken(prefer) {
  if (mode !== 'remote') return null;
  for (const w of prefer === 'S' ? ['S', 'T'] : ['T', 'S']) {
    const sx = sessFor(w);
    if (sx && sx.refreshToken) { try { return (await tokenFor(w)).token; } catch { /* 다음 */ } }
  }
  return null;
}
async function tokenFor(who) {
  const s = sessFor(who);
  if (!s || !s.refreshToken) throw err(who === 'T' ? 'need_teacher' : 'need_student');
  const t = tokens.get(who);
  if (t && t.uid === s.uid && t.exp - Date.now() > 60000) return t;
  const r = await http(`${TOKEN_URL}?${KEYQ}`, { method: 'POST', form: { grant_type: 'refresh_token', refresh_token: s.refreshToken } });
  if (!r.ok) {
    if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|INVALID_GRANT/.test(errText(r))) { if (who === 'T') signOutTeacher(); else signOutStudent(); throw err(who === 'T' ? 'need_teacher' : 'need_student'); }
    throw authErr(errText(r));
  }
  const d = r.data || {};
  if (d.refresh_token && d.refresh_token !== s.refreshToken) saveSess(who, { ...s, refreshToken: d.refresh_token });
  const nt = { uid: s.uid, token: d.id_token, exp: Date.now() + (Number(d.expires_in) || 3600) * 1000 };
  tokens.set(who, nt);
  return nt;
}
const withKey = (u) => (API_KEY && !EMU ? `${u}${u.includes('?') ? '&' : '?'}${KEYQ}` : u);
async function fsCall(url, { method = 'GET', body, who } = {}) {
  const u = withKey(url);
  if (!who) return http(u, { method, body });
  let t = await tokenFor(who);
  let r = await http(u, { method, body, token: t.token });
  if (r.status === 401) { tokens.delete(who); t = await tokenFor(who); r = await http(u, { method, body, token: t.token }); }
  return r;
}
function fsErr(r, ctx) {
  const st = String((r.data && r.data.error && r.data.error.status) || '');
  const msg = errText(r);
  if (r.status === 403 || st === 'PERMISSION_DENIED') return err('denied');
  if (r.status === 401) return err('need_login');
  if (r.status === 409 || st === 'ALREADY_EXISTS' || st === 'ABORTED') return err('conflict');
  if (r.status === 404 || st === 'NOT_FOUND') return err('not_found');
  if (st === 'FAILED_PRECONDITION') return ctx === 'query' || /index/i.test(msg) ? err('index') : err('stale');
  if (r.status === 429 || st === 'RESOURCE_EXHAUSTED') return err('too_many', '오늘 저장소 사용량이 많아요. 잠시 뒤 다시 해 주세요.');
  return err('server');
}
// 값 바꾸기: 이름이 ~At 이거나 until 이면 시각
const isTsKey = (k) => /At$/.test(k || '') || k === 'until';
function enc(v, key) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'string') return isTsKey(key) ? { timestampValue: v } : { stringValue: v };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return { integerValue: String(Math.round(v)) };
  if (Array.isArray(v)) return { arrayValue: v.length ? { values: v.map((x) => enc(x)) } : {} };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
function dec(v) {
  if (!v || typeof v !== 'object') return null;
  if ('stringValue' in v) return v.stringValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) { const o = {}; for (const [k, x] of Object.entries(v.mapValue.fields || {})) o[k] = dec(x); return o; }
  return null;
}
const fieldsOf = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined).map(([k, v]) => [k, enc(v, k)]));
const docOut = (d) => ({ id: d.name.split('/').pop(), path: pathOf(d.name), data: Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, dec(v)])), ut: d.updateTime });
const maskPath = (m) => m.split('.').map((p) => (/^[A-Za-z_][A-Za-z_0-9]*$/.test(p) ? p : `\`${p}\``)).join('.');
const OPS = { '==': 'EQUAL', 'array-contains': 'ARRAY_CONTAINS', in: 'IN' };

const remote = {
  async signUp(email, password, studentMode) { const d = await authCall('accounts:signUp', { email, password, returnSecureToken: true }, studentMode); return { uid: d.localId, refreshToken: d.refreshToken, idToken: d.idToken, exp: d.expiresIn }; },
  async signIn(email, password, studentMode) { const d = await authCall('accounts:signInWithPassword', { email, password, returnSecureToken: true }, studentMode); return { uid: d.localId, refreshToken: d.refreshToken, idToken: d.idToken, exp: d.expiresIn }; },
  adopt(who, a) { tokens.set(who, { uid: a.uid, token: a.idToken, exp: Date.now() + (Number(a.exp) || 3600) * 1000 }); },
  async sendReset(email) { await authCall('accounts:sendOobCode', { requestType: 'PASSWORD_RESET', email }); },
  async deleteAccount(who) { const t = await tokenFor(who); await authCall('accounts:delete', { idToken: t.token }, who === 'S'); },
  async get(path, who) {
    const r = await fsCall(`${FSB}/${path}`, { who });
    if (r.status === 404) return null;
    if (!r.ok) throw fsErr(r);
    return docOut(r.data);
  },
  async list(path, who) {
    const r = await fsCall(`${FSB}/${path}?pageSize=300`, { who });
    if (r.status === 404) return [];
    if (!r.ok) throw fsErr(r);
    return ((r.data && r.data.documents) || []).map(docOut);
  },
  async query(coll, filters, who) {
    const ff = filters.map(([f, op, v]) => ({ fieldFilter: { field: { fieldPath: f }, op: OPS[op], value: enc(v) } }));
    const where = ff.length === 1 ? ff[0] : { compositeFilter: { op: 'AND', filters: ff } };
    const r = await fsCall(`${FSB}:runQuery`, { method: 'POST', body: { structuredQuery: { from: [{ collectionId: coll }], where } }, who });
    if (!r.ok) throw fsErr(r, 'query');
    return (Array.isArray(r.data) ? r.data : []).filter((x) => x && x.document).map((x) => docOut(x.document));
  },
  async commit(writes, who) {
    if (!writes.length) return [];
    const body = { writes: writes.map((w) => {
      if (w.del) return { delete: docName(w.del) };
      const o = { update: { name: docName(w.set), fields: fieldsOf(w.data) } };
      if (w.mask) o.updateMask = { fieldPaths: w.mask.map(maskPath) };
      if (w.ut) o.currentDocument = { updateTime: w.ut };
      else if (w.exists != null) o.currentDocument = { exists: w.exists };
      return o;
    }) };
    const r = await fsCall(`${FSB}:commit`, { method: 'POST', body, who });
    if (!r.ok) throw fsErr(r);
    return ((r.data && r.data.writeResults) || []).map((x) => x.updateTime || null);
  },
};

// =====================================================================
// 백엔드 2: 로컬 미리보기(이 브라우저 localStorage에 같은 모양의 문서를 흉내) — 규칙 검사는 하지 않음
// =====================================================================
function ldb() { const d = jget(K_DB); return d && d.v === 2 ? d : { v: 2, n: 0, docs: {}, users: {} }; }
function lsave(d) { jset(K_DB, d); }
const lut = (d) => `local-${String(++d.n).padStart(8, '0')}`;
function luid(who) { const s = sessFor(who); if (!s || !s.uid) throw err(who === 'T' ? 'need_teacher' : 'need_student'); return s.uid; }
function setPath(obj, dotted, v) { const ks = dotted.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) { o[ks[i]] = o[ks[i]] && typeof o[ks[i]] === 'object' ? o[ks[i]] : {}; o = o[ks[i]]; } if (v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v; }
function getPath(obj, dotted) { return dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj); }
const local = {
  async signUp(email, password, studentMode) {
    const d = ldb(); if (d.users[email]) throw err(studentMode ? 'student_exists' : 'email_used');
    const uid = rid(28, ALNUM + 'ABCDEFGHJKLMNPQRSTUVWXYZ'); d.users[email] = { uid, pw: await sha(password) }; lsave(d);
    return { uid, refreshToken: `local-${uid}` };
  },
  async signIn(email, password, studentMode) {
    const d = ldb(); const u = d.users[email];
    if (!u || u.pw !== await sha(password)) throw err(studentMode ? 'bad_student' : 'bad_login');
    return { uid: u.uid, refreshToken: `local-${u.uid}` };
  },
  adopt() {},
  async sendReset() {},
  async deleteAccount(who) { const uid = luid(who); const d = ldb(); for (const [e, u] of Object.entries(d.users)) if (u.uid === uid) delete d.users[e]; lsave(d); },
  async get(path, who) { if (who) luid(who); const x = ldb().docs[path]; return x ? { id: path.split('/').pop(), path, data: JSON.parse(JSON.stringify(x.data)), ut: x.ut } : null; },
  async list(path, who) { if (who) luid(who); const pre = `${path}/`; return Object.entries(ldb().docs).filter(([p]) => p.startsWith(pre) && !p.slice(pre.length).includes('/')).map(([p, x]) => ({ id: p.split('/').pop(), path: p, data: JSON.parse(JSON.stringify(x.data)), ut: x.ut })); },
  async query(coll, filters, who) {
    if (who) luid(who);
    const pre = `${coll}/`;
    return Object.entries(ldb().docs).filter(([p, x]) => p.startsWith(pre) && !p.slice(pre.length).includes('/') && filters.every(([f, op, v]) => {
      const a = x.data[f];
      if (op === '==') return a === v;
      if (op === 'array-contains') return Array.isArray(a) && a.includes(v);
      if (op === 'in') return v.includes(a);
      return false;
    })).map(([p, x]) => ({ id: p.split('/').pop(), path: p, data: JSON.parse(JSON.stringify(x.data)), ut: x.ut }));
  },
  async commit(writes, who) {
    if (who) luid(who);
    const d = ldb();
    for (const w of writes) {
      if (w.del) continue;
      const cur = d.docs[w.set];
      if (w.ut && (!cur || cur.ut !== w.ut)) throw err('stale');
      if (w.exists === false && cur) throw err('conflict');
      if (w.exists === true && !cur) throw err('not_found');
    }
    const out = [];
    for (const w of writes) {
      if (w.del) { delete d.docs[w.del]; out.push(null); continue; }
      const cur = d.docs[w.set];
      let data;
      if (w.mask) { data = cur ? JSON.parse(JSON.stringify(cur.data)) : {}; for (const m of w.mask) setPath(data, m, JSON.parse(JSON.stringify(getPath(w.data, m) ?? null)) ?? undefined); }
      else data = JSON.parse(JSON.stringify(w.data));
      const ut = lut(d); d.docs[w.set] = { data, ut }; out.push(ut);
    }
    lsave(d);
    return out;
  },
};
const BE = mode === 'remote' ? remote : local;
async function commitAll(writes, who, size = 400) { const out = []; for (let i = 0; i < writes.length; i += size) out.push(...await BE.commit(writes.slice(i, i + size), who)); return out; }

// =====================================================================
// 공통 논리 — 선생님
// =====================================================================
function tuid() { const s = tSess(); if (!s || !s.uid) throw err('need_teacher'); return s.uid; }
const isStudentEmail = (e) => String(e || '').endsWith(`@${EMAIL_DOMAIN}`);

export async function teacherSignUp({ name, school, email, password, keep = true }) {
  const e = normEmail(email);
  if (isStudentEmail(e)) throw err('bad_login', '선생님 계정은 실제 이메일로 만들어 주세요.');
  if (String(password || '').length < 6) throw err('weak_password', '선생님 계정 비밀번호는 6자 이상으로 정해 주세요.');
  const a = await BE.signUp(e, password);
  tSave({ uid: a.uid, email: e, name: String(name).trim(), school: String(school).trim(), refreshToken: a.refreshToken, keep });
  BE.adopt('T', a);
  const data = { apart: [], noticeTpl: null, last: {} };
  await BE.commit([{ set: `modum_teachers/${a.uid}`, data: { name: String(name).trim(), school: String(school).trim(), email: e, v: 2, data: JSON.stringify(data), createdAt: now(), updatedAt: now() } }], 'T');
  tCache = null;
  return teacher();
}
export async function teacherLogin({ email, password, keep = true }) {
  const e = normEmail(email);
  const a = await BE.signIn(e, password);
  tSave({ uid: a.uid, email: e, name: '', school: '', refreshToken: a.refreshToken, keep });
  BE.adopt('T', a);
  const doc = await BE.get(`modum_teachers/${a.uid}`, 'T').catch(() => null);
  if (!doc) { signOutTeacher(); throw err('bad_login', '이 이메일은 모둠결 선생님 계정이 아니에요. 선생님 계정 만들기를 해 주세요.'); }
  tSave({ ...tSess(), name: doc.data.name, school: doc.data.school });
  tCache = null;
  return teacher();
}
export async function teacherResetPassword(email) {
  if (mode === 'local') return '로컬 미리보기에서는 비밀번호 다시 정하기 메일을 보낼 수 없어요.';
  await BE.sendReset(normEmail(email));
  return MSG.reset_sent;
}

// 선생님 문서(data: 같은 조 금지 짝, 안내문 틀, 마지막 값)
let tCache = null;
async function readTeacher() {
  const doc = await BE.get(`modum_teachers/${tuid()}`, 'T');
  if (!doc) throw err('need_teacher');
  tCache = { ut: doc.ut, v: doc.data.v || 1, name: doc.data.name, school: doc.data.school, data: { apart: [], noticeTpl: null, last: {}, ...parse(doc.data.data, {}) } };
  return tCache;
}
export async function teacherInfo(fresh = false) { if (!tCache || fresh) await readTeacher(); return JSON.parse(JSON.stringify(tCache)); }
/** 선생님 data 고치기: 다른 기기에서 바뀌었으면 새로 읽고 한 번 더 */
export async function saveTeacherData(fn) {
  for (let tries = 0; tries < 2; tries++) {
    const cur = tCache || await readTeacher();
    const data = JSON.parse(JSON.stringify(cur.data));
    fn(data);
    try {
      const [ut] = await BE.commit([{ set: `modum_teachers/${tuid()}`, data: { data: JSON.stringify(data), v: 2, updatedAt: now() }, mask: ['data', 'v', 'updatedAt'], ut: cur.ut }], 'T');
      tCache = { ...cur, ut, v: 2, data };
      return JSON.parse(JSON.stringify(data));
    } catch (e) { if (e.code !== 'stale') throw e; await readTeacher(); }
  }
  throw err('stale');
}

// ───────────── 명부
let merging = 0;         // 이어 붙이는 중(명부 새로 읽기에서 자동 잇기를 다시 부르지 않게)
let rosterCache = null;   // { at, lines } — 메모리에만(공용 PC에 학생 카드가 남지 않게)
const ROSTER_TTL = 10 * 60 * 1000;
function lineOf(doc) {
  const d = doc.data;
  return {
    pid: d.pid, uid: d.uid || '', kind: d.kind, name: d.name, tname: d.tname || '', year: d.year || 0, grade: d.grade || 0, ban: d.ban || 0, no: d.no || 0,
    door: d.door || '', doors: d.doors || [], card: parse(d.card), share: d.share !== false, left: !!d.left,
    askAt: d.askAt || null, replyAt: d.replyAt || null, hidden: !!d.hidden, joinedAt: d.joinedAt, updatedAt: d.updatedAt,
  };
}
export function statusOf(l) {
  if (l.kind === 'hold') return 'hold';
  if (l.left) return 'left';
  if (!l.card) return 'none';
  const made = l.card.createdAt || '';
  if (l.askAt) {
    if (made > l.askAt) return 'redone';
    if (l.replyAt && l.replyAt > l.askAt) return 'kept';
    return 'asked';
  }
  return 'done';
}
export const STATUS_LABEL = { hold: '이름만', left: '명부에서 나감', none: '검사 전', done: '결 있음', asked: '다시 검사 부탁함', redone: '새로 함', kept: '그대로 둠' };
export const labelOf = (l, oneClass) => (oneClass ? (l.no ? `${l.no}` : '-') : (l.grade ? `${l.grade}-${l.ban}-${l.no || '?'}` : '-'));
export const gradYearOf = (l) => (l.year && l.grade ? l.year + 3 - l.grade : 9999);
const lineSort = (a, b) => (a.grade - b.grade) || (a.ban - b.ban) || (a.no - b.no) || String(a.name).localeCompare(String(b.name), 'ko');

export async function getRoster({ fresh = false } = {}) {
  if (!fresh && rosterCache && Date.now() - rosterCache.at < ROSTER_TTL) return rosterCache.lines.map((x) => ({ ...x }));
  const docs = await BE.query('modum_roster', [['teacher', '==', tuid()]], 'T');
  let lines = docs.map(lineOf).sort(lineSort);
  // 이름만 넣어 둔 줄과 학번·이름이 같은 학생이 들어오면 저절로 잇기
  const holds = lines.filter((l) => l.kind === 'hold');
  const merges = [];
  for (const h of holds) {
    const s = lines.find((l) => l.kind === 'student' && !l.left && l.grade === h.grade && l.ban === h.ban && l.no === h.no && h.no && normName(l.name) === normName(h.name));
    if (s) merges.push([h.pid, s.pid]);
  }
  rosterCache = { at: Date.now(), lines };
  if (merges.length && !merging) {
    for (const [a, b] of merges) await mergeStudent(a, b, { quiet: true });
    lines = lines.filter((l) => !merges.some(([a]) => a === l.pid));
    rosterCache = { at: Date.now(), lines };
  }
  return lines.map((x) => ({ ...x }));
}
function cachePatch(pids, fn) { if (!rosterCache) return; rosterCache.lines = rosterCache.lines.map((l) => (pids.includes(l.pid) ? fn({ ...l }) : l)).filter(Boolean); }
const lineId = (pid) => `modum_roster/${tuid()}_${pid}`;

/** 링크 화면이 열린 동안 그 링크로 들어온 학생만 다시 읽기 */
export async function doorLines(code) {
  try {
    const docs = await BE.query('modum_roster', [['teacher', '==', tuid()], ['doors', 'array-contains', code]], 'T');
    const lines = docs.map(lineOf);
    if (rosterCache) { const m = new Map(lines.map((l) => [l.pid, l])); rosterCache.lines = rosterCache.lines.map((l) => m.get(l.pid) || l); for (const l of lines) if (!rosterCache.lines.some((x) => x.pid === l.pid)) rosterCache.lines.push(l); rosterCache.lines.sort(lineSort); }
    return lines.sort(lineSort);
  } catch (e) {
    if (e.code !== 'index') throw e;
    return (await getRoster({ fresh: true })).filter((l) => l.doors.includes(code));
  }
}

const DEMO_NAMES = ['김가람', '이서윤', '박지우', '최민서', '정다은', '강예린', '조하윤', '윤서아', '장시우', '임채원', '한지호', '오수아', '서은우', '신다인', '권나연', '황소율', '안시현', '송하람', '전유나', '홍지안', '문가은', '배수빈', '류하린', '남궁별', '유채윤', '노은서', '하예준', '구다온', '방서진', '석가윤', '진아린', '마소연', '변지윤', '연하은', '추예서', '도윤슬', '탁민지', '현서하', '기나래', '선유진'];
function holdData(o) {
  return { teacher: tuid(), pid: o.pid, uid: '', kind: o.kind, name: String(o.name).trim().slice(0, LIMITS.name), year: o.year | 0, grade: o.grade | 0, ban: o.ban | 0, no: o.no | 0,
    door: o.door || '', doors: o.doors || [], card: o.card ? JSON.stringify(slimCard(o.card)) : '', share: true, left: false, joinedAt: now(), updatedAt: now() };
}
/** 이름만 넣어 두기(링크로 들어오면 학번·이름이 같을 때 저절로 이어짐) */
export async function addHolds(rows) {
  const out = []; const writes = [];
  for (const r of rows) { const pid = `x${rid(11)}`; out.push(pid); writes.push({ set: lineId(pid), data: holdData({ ...r, pid, kind: 'hold' }), exists: false }); }
  await commitAll(writes, 'T');
  rosterCache = null;
  return out;
}
/** 붙여 넣은 명단(학번+이름)을 명부와 맞추기: 같은 학번+이름 → 그 학생, 이름이 하나뿐 → 그 학생, 없으면 이름만 줄 */
export function parseRows(text, { year, grade, ban } = {}) {
  const rows = [];
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const name = (line.match(/[가-힣]{2,6}/g) || []).pop(); if (!name) continue;
    const nums = (line.replace(name, ' ').match(/\d+/g) || []).map(Number);
    let g = grade || 0, b = ban || 0, n = 0;
    if (nums.length >= 3) [g, b, n] = nums;
    else if (nums.length === 1 && nums[0] >= 10000) { g = Math.floor(nums[0] / 10000); b = Math.floor((nums[0] % 10000) / 100); n = nums[0] % 100; }
    else if (nums.length === 1 && nums[0] >= 1000) { g = Math.floor(nums[0] / 1000); b = Math.floor((nums[0] % 1000) / 100); n = nums[0] % 100; }
    else if (nums.length === 2) [b, n] = nums;
    else if (nums.length === 1) n = nums[0];
    rows.push({ year: year || 0, grade: g, ban: b, no: n, name });
  }
  return rows;
}
export async function matchRows(rows) {
  const lines = (await getRoster({ fresh: true })).filter((l) => !l.left && l.kind !== 'demo');
  const found = [], missing = [];
  for (const r of rows) {
    const nm = normName(r.name);
    const same = lines.filter((l) => normName(l.name) === nm);
    const exact = same.find((l) => l.grade === r.grade && l.ban === r.ban && l.no === r.no);
    const pick = exact || (same.length === 1 ? same[0] : null);
    if (pick) found.push(pick.pid); else missing.push(r);
  }
  const created = missing.length ? await addHolds(missing) : [];
  return { pids: uniq([...found, ...created]), found: found.length, created: created.length };
}
export async function fillDemo(g, makeCard) {
  const members = await membersOf(g);
  const room = Math.max(0, (g.size || 0) - members.length);
  const used = new Set(members.map((m) => `${m.grade}-${m.ban}-${m.no}`));
  const writes = []; let made = 0;
  for (let no = 1; made < room && no <= 60; no++) {
    const grade = g.grade || 1, ban = g.ban || 1 + (no % 3);
    if (used.has(`${grade}-${ban}-${no}`)) continue;
    const name = DEMO_NAMES[(no - 1) % DEMO_NAMES.length];
    const pid = `demo${rid(8)}`;
    writes.push({ set: lineId(pid), data: holdData({ pid, kind: 'demo', name, year: g.year, grade, ban, no, door: g.door, doors: [g.door], card: await makeCard(name, no) }), exists: false });
    made++;
  }
  await commitAll(writes, 'T');
  rosterCache = null;
  return made;
}
export async function clearDemo() {
  const demo = (await getRoster({ fresh: true })).filter((l) => l.kind === 'demo').map((l) => l.pid);
  if (!demo.length) return 0;
  await dropFromGatherings(demo);
  await commitAll(demo.map((pid) => ({ del: lineId(pid) })), 'T');
  rosterCache = null;
  return demo.length;
}
/** 학번 고치기(학생 줄) / 이름도(이름만·가상 줄) */
export async function editStudent(pid, patch) {
  const l = (await getRoster()).find((x) => x.pid === pid); if (!l) throw err('not_found');
  const data = { updatedAt: now() }; const mask = ['updatedAt'];
  for (const k of ['year', 'grade', 'ban', 'no']) if (patch[k] != null) { data[k] = patch[k] | 0; mask.push(k); }
  if (patch.name && l.kind !== 'student') { data.name = String(patch.name).trim().slice(0, LIMITS.name); mask.push('name'); }
  await BE.commit([{ set: lineId(pid), data, mask, exists: true }], 'T');
  cachePatch([pid], (x) => ({ ...x, ...data }));
  return true;
}
export async function hideStudents(pids, on) {
  await commitAll(pids.map((pid) => ({ set: lineId(pid), data: { hidden: on ? true : undefined, updatedAt: now() }, mask: ['hidden', 'updatedAt'], exists: true })), 'T');
  cachePatch(pids, (x) => ({ ...x, hidden: !!on }));
  return pids.length;
}
/** 명부에서 완전히 지우기(모임에서도 빠짐, 지난 조 편성에는 이름만 남음) */
export async function removeStudents(pids) {
  await dropFromGatherings(pids);
  await commitAll(pids.map((pid) => ({ del: lineId(pid) })), 'T');
  cachePatch(pids, () => null);
  return pids.length;
}
export async function askRetest(pids, on) {
  const lines = (await getRoster()).filter((l) => pids.includes(l.pid) && l.kind === 'student');
  await commitAll(lines.map((l) => ({ set: lineId(l.pid), data: { askAt: on ? now() : undefined, updatedAt: now() }, mask: ['askAt', 'updatedAt'], exists: true })), 'T');
  rosterCache = null;
  return lines.length;
}

// ───────────── 모임
const SEM_END = (year, semester) => (semester === '1' ? `${year}-08-31T15:00:00.000Z` : `${year + 1}-02-28T15:00:00.000Z`);
function gOf(doc) {
  const d = doc.data;
  return { ...parse(d.data, {}), id: doc.id, ut: doc.ut, title: d.title, published: d.published || 0, createdAt: d.createdAt, updatedAt: d.updatedAt };
}
function gWrite(g, opt = {}) {
  const { id, ut, title, published, createdAt, updatedAt, members, ...rest } = g;
  const live = (rest.plans || []).filter((p) => p.state === 'live').length;
  return { set: `modum_gatherings/${id}`, data: { teacher: tuid(), title: String(title).trim().slice(0, 40) || '모임', published: live, data: JSON.stringify(rest), createdAt: createdAt || now(), updatedAt: now() }, ...(opt.create ? { exists: false } : { ut }) };
}
function doorData(g, T0, open = true) {
  return { teacher: tuid(), tname: String(T0.name || '선생님').slice(0, 20), school: String(T0.school || '학교').slice(0, 40), gid: g.id, title: String(g.title).slice(0, 40), year: g.year | 0, grade: g.grade | 0, ban: g.kind === 'one' ? g.ban | 0 : 0, size: Math.max(1, Math.min(60, g.size | 0 || 40)), open, createdAt: now(), updatedAt: now() };
}
function newGathering(spec) {
  const year = spec.year | 0, semester = String(spec.semester || '1');
  return {
    id: spec.id || rid(), title: String(spec.title || '').trim() || '모임', year, semester, kind: spec.kind === 'mixed' ? 'mixed' : 'one',
    grade: spec.grade | 0, ban: spec.ban | 0, size: spec.size | 0 || 30, perGroup: spec.perGroup || 4, mode: spec.mode || 'more', sizes: spec.sizes || null,
    activity: spec.activity || 'general', set: spec.set || null, door: spec.door || '', open: true, pids: uniq(spec.pids || []), out: [], together: spec.together || [],
    plans: [], from: spec.from || null, until: SEM_END(year, semester), createdAt: now(),
  };
}
/** 모임 하나 만들기(링크 함께) */
export async function createGathering(spec) {
  const T0 = await teacherInfo();
  for (let tries = 0; tries < 4; tries++) {
    const g = newGathering(spec); g.door = rid(6, CODE_CH);
    try {
      const [, ut] = await BE.commit([{ set: `modum_doors/${g.door}`, data: doorData(g, T0), exists: false }, gWrite(g, { create: true })], 'T');
      g.ut = ut; return g;
    } catch (e) { if (e.code !== 'conflict') throw e; }
  }
  throw err('conflict');
}
/** 여러 반 한꺼번에: 반마다 모임 + 링크, 묶음 이름표 */
export async function createSet(spec) {
  const T0 = await teacherInfo();
  const set = { id: spec.setId || rid(), title: String(spec.title || '').trim() || `${spec.grade}학년` };
  for (let tries = 0; tries < 4; tries++) {
    const gs = (spec.classes || []).map((c) => { const g = newGathering({ ...spec, title: `${spec.grade}학년 ${c.no}반${spec.title ? ` · ${String(spec.title).trim()}` : ''}`, kind: 'one', ban: c.no, size: c.size, mode: c.mode, sizes: c.sizes, set }); g.door = rid(6, CODE_CH); return g; });
    const writes = []; for (const g of gs) writes.push({ set: `modum_doors/${g.door}`, data: doorData(g, T0), exists: false }, gWrite(g, { create: true }));
    try { await commitAll(writes, 'T', 30); return { set, gatherings: gs }; } catch (e) { if (e.code !== 'conflict') throw e; }
  }
  throw err('conflict');
}
async function rawGathering(id) {
  const doc = await BE.get(`modum_gatherings/${id}`, 'T').catch((e) => { if (e.code === 'denied') throw err('not_mine'); throw e; });
  if (!doc) throw err('not_found', '모임을 찾을 수 없어요.');
  if (doc.data.teacher !== tuid()) throw err('not_mine');
  return gOf(doc);
}
/** 모임에 든 학생: 고른 학생 + 이 모임 링크로 들어온 학생(뺀 학생 빼고). 지워진 학생은 이름만 */
export async function membersOf(g, lines = null) {
  lines = lines || await getRoster();
  const byPid = new Map(lines.map((l) => [l.pid, l]));
  const pids = uniq([...(g.pids || []), ...lines.filter((l) => g.door && l.doors.includes(g.door) && !(g.out || []).includes(l.pid)).map((l) => l.pid)]);
  const names = {}; for (const p of g.plans || []) Object.assign(names, p.names || {});
  return pids.map((pid) => byPid.get(pid) || { pid, name: names[pid] || '(빠진 학생)', kind: 'gone', missing: true, grade: 0, ban: 0, no: 0, doors: [], card: null, left: true }).sort(lineSort);
}
export async function listGatherings({ fresh = false } = {}) {
  const docs = await BE.query('modum_gatherings', [['teacher', '==', tuid()]], 'T');
  const gs = docs.map(gOf);
  // 학기가 끝난 공개 편성은 저절로 내림
  const t = now();
  for (const g of gs) for (const p of g.plans || []) if (p.state === 'live' && p.until && p.until < t) {
    try { const ng = await publishPlan(g, p.plid, false); Object.assign(g, ng); } catch { /* 다음에 */ }
  }
  const lines = await getRoster({ fresh });
  for (const g of gs) g.members = await membersOf(g, lines);
  return gs.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}
/** 모임 하나(학생 합침). 링크로 새로 들어온 학생은 pids에 적어 둔다 */
export async function getGathering(id, { fresh = false } = {}) {
  const g = await rawGathering(id);
  const lines = await getRoster({ fresh });
  g.members = await membersOf(g, lines);
  const add = g.members.filter((m) => !m.missing && !g.pids.includes(m.pid)).map((m) => m.pid);
  if (add.length) { g.pids = uniq([...g.pids, ...add]); try { await saveGathering(g); } catch { /* 다음에 */ } }
  return g;
}
/** 모임 저장(다른 기기에서 바뀌었으면 stale) */
export async function saveGathering(g) {
  try { const [ut] = await BE.commit([gWrite(g)], 'T'); g.ut = ut; return g; }
  catch (e) { if (e.code === 'stale' || e.code === 'not_found') throw err('stale'); throw e; }
}
export async function setDoorOpen(g, open) {
  const T0 = await teacherInfo();
  g.open = !!open;
  const [, ut] = await BE.commit([{ set: `modum_doors/${g.door}`, data: { ...doorData(g, T0, !!open) }, exists: true }, gWrite(g)], 'T').catch((e) => { throw e.code === 'stale' ? err('stale') : e; });
  g.ut = ut; return g;
}
export async function updateDoorInfo(g) {
  const T0 = await teacherInfo();
  await BE.commit([{ set: `modum_doors/${g.door}`, data: doorData(g, T0, g.open !== false), exists: true }], 'T');
  return g;
}
export async function deleteGathering(g) {
  const writes = [];
  for (const p of g.plans || []) for (let n = 0; n < (p.teams || 0); n++) writes.push({ del: `modum_teams/${g.id}_${p.plid}_${n}` });
  writes.push({ del: `modum_doors/${g.door}` }, { del: `modum_gatherings/${g.id}` });
  await commitAll(writes, 'T');
  return true;
}
async function dropFromGatherings(pids) {
  const gs = (await BE.query('modum_gatherings', [['teacher', '==', tuid()]], 'T')).map(gOf);
  for (const g of gs) {
    if (!(g.pids || []).some((p) => pids.includes(p))) continue;
    g.pids = g.pids.filter((p) => !pids.includes(p));
    g.out = uniq([...(g.out || []), ...pids]);
    await saveGathering(g).catch(() => {});
  }
}
/** 같은 학생 두 줄을 하나로(이름만→실제 학생, 새로 시작한 학생 → 새 계정) */
export async function mergeStudent(oldPid, newPid, { quiet = false } = {}) {
  merging++;
  try { return await mergeInner(oldPid, newPid, quiet); } finally { merging--; }
}
async function mergeInner(oldPid, newPid, quiet) {
  const swap = (p) => (p === oldPid ? newPid : p);
  const gs = (await BE.query('modum_gatherings', [['teacher', '==', tuid()]], 'T')).map(gOf);
  for (const g of gs) {
    const s = JSON.stringify(g);
    if (!s.includes(oldPid)) continue;
    const liveChanged = (g.plans || []).filter((p) => p.state === 'live' && (p.groups || []).some((gr) => gr.includes(oldPid))).map((p) => p.plid);
    g.pids = uniq((g.pids || []).map(swap)); g.out = uniq((g.out || []).map(swap)).filter((p) => p !== newPid || !g.pids.includes(p));
    g.together = (g.together || []).map((pr) => pr.map(swap));
    for (const p of g.plans || []) {
      if (p.groups) p.groups = p.groups.map((gr) => uniq(gr.map(swap)));
      if (p.locked && oldPid in p.locked) { p.locked[newPid] = p.locked[oldPid]; delete p.locked[oldPid]; }
      p.away = uniq((p.away || []).map(swap));
      if (p.names && p.names[oldPid]) { p.names[newPid] = p.names[newPid] || p.names[oldPid]; delete p.names[oldPid]; }
    }
    // 공개 중인 조에 있던 학생이면 학생이 보는 조 문서도 새 줄로 다시 쓴다(그래야 '지금 내 조'에 보임)
    if (liveChanged.length) await savePlans(g, { liveChanged });
    else await saveGathering(g);
  }
  if (tCache && JSON.stringify(tCache.data.apart || []).includes(oldPid)) await saveTeacherData((d) => { d.apart = (d.apart || []).map((pr) => pr.map(swap)); });
  await BE.commit([{ del: lineId(oldPid) }], 'T');
  if (!quiet) rosterCache = null;
  return true;
}

// ───────────── 조 편성 공개
const teamTitle = (g, p) => `${g.title} · ${p.title}`.slice(0, 80);
async function teamWrites(g, p, lines, T0) {
  const byPid = new Map(lines.map((l) => [l.pid, l]));
  const writes = [];
  const groups = (p.groups || []).filter((x) => x.length);
  groups.forEach((gr, n) => {
    const ls_ = gr.map((pid) => byPid.get(pid)).filter(Boolean);
    const members = gr.map((pid) => { const l = byPid.get(pid); return { k: l && l.uid ? l.uid : pid, pid, name: (l && l.name) || (p.names || {})[pid] || '' }; }).filter((m) => m.name);
    const real = ls_.filter((l) => l.kind === 'student' && l.uid && !l.left);
    const cards = {};
    for (const l of real) cards[l.uid] = l.share && l.card ? JSON.stringify(slimCard(l.card)) : '';
    for (const l of ls_.filter((x) => x.kind === 'demo' && x.card)) cards[l.pid] = JSON.stringify(slimCard(l.card));
    writes.push({ set: `modum_teams/${g.id}_${p.plid}_${n}`, data: { teacher: tuid(), gid: g.id, plid: p.plid, n, total: groups.length, title: teamTitle(g, p), tname: String(T0.name || '').slice(0, 20), until: p.until || g.until || SEM_END(g.year, g.semester), uids: real.map((l) => l.uid), members: JSON.stringify(members), cards, updatedAt: now() } });
  });
  for (let n = groups.length; n < (p.teams || 0); n++) writes.push({ del: `modum_teams/${g.id}_${p.plid}_${n}` });
  return { writes, count: groups.length };
}
/** 공개하기/내리기. replace면 같은 모임에서 공개 중인 다른 편성은 내림. 조 문서를 쓰기 직전에 명부를 새로 읽는다 */
export async function publishPlan(g, plid, on, { replace = false } = {}) {
  const T0 = await teacherInfo();
  const lines = on ? await getRoster({ fresh: true }) : [];
  const writes = [];
  for (const p of g.plans || []) {
    const target = p.plid === plid;
    if (target && on) {
      const r = await teamWrites(g, p, lines, T0); writes.push(...r.writes); p.teams = r.count; p.state = 'live'; p.liveAt = now();
      const names = {}; for (const l of lines) if ((p.groups || []).some((x) => x.includes(l.pid))) names[l.pid] = l.name; p.names = { ...(p.names || {}), ...names };
    } else if ((target && !on) || (replace && on && p.state === 'live')) {
      for (let n = 0; n < (p.teams || 0); n++) writes.push({ del: `modum_teams/${g.id}_${p.plid}_${n}` });
      p.teams = 0; p.state = p.groups ? 'set' : 'draft';
    }
  }
  writes.push(gWrite(g));
  const res = await commitAll(writes, 'T', 450).catch((e) => { throw e.code === 'stale' ? err('stale') : e; });
  g.ut = res[res.length - 1];
  return g;
}
/** 조 편성들 저장. 공개 중인 편성은 학생이 보는 조 문서도 다시 쓴다(새로 읽은 명부로) */
export async function savePlans(g, { liveChanged = [] } = {}) {
  const T0 = await teacherInfo();
  const writes = [];
  if (liveChanged.length) {
    const lines = await getRoster({ fresh: true });
    for (const p of g.plans || []) if (p.state === 'live' && liveChanged.includes(p.plid)) { const r = await teamWrites(g, p, lines, T0); writes.push(...r.writes); p.teams = r.count; }
  }
  writes.push(gWrite(g));
  const res = await commitAll(writes, 'T', 450).catch((e) => { throw e.code === 'stale' ? err('stale') : e; });
  g.ut = res[res.length - 1];
  return g;
}

// ───────────── 1.2 자료 옮기기(한 번, 여러 번 돌려도 같은 결과)
export async function migrateV1() {
  const info = await teacherInfo(true);
  if (info.v >= 2) return null;
  const me = tuid(); const T0 = info;
  const [terms, classes] = await Promise.all([
    BE.query('modum_terms', [['owner', '==', me]], 'T'),
    BE.query('modum_classes', [['owner', '==', me]], 'T'),
  ]);   // 조회가 실패하면 그대로 던진다 → v:2로 넘어가지 않고 다음 로그인 때 다시 옮긴다
  const termById = new Map(terms.map((t) => [t.id, { id: t.id, ...parse(t.data.data, {}) }]));
  const moved = [];
  // ① 모임·문(모임 아이디 = 옛 반 아이디, 묶음 아이디 = 옛 학년 아이디)
  for (const c of classes) {
    const cd = { ...parse(c.data.data, {}), code: c.data.code, size: c.data.size };
    const t = termById.get(c.data.termId) || {};
    const exists = await BE.get(`modum_gatherings/${c.id}`, 'T').catch(() => null);
    const title = `${cd.grade || t.grade || 1}학년 ${cd.no || 1}반${t.title ? ` · ${t.title}` : ''}`;
    if (!exists) {
      const g = newGathering({ id: c.id, title, year: t.year || new Date().getFullYear(), semester: String(t.semester || 1), kind: 'one', grade: cd.grade || t.grade || 1, ban: cd.no || 1, size: cd.size || 30, perGroup: t.perGroup || 4, mode: cd.mode || 'more', sizes: cd.sizes || null, activity: cd.activity || t.activity || 'general', set: t.id ? { id: t.id, title: t.title || `${t.grade}학년` } : null });
      let code = cd.code;
      const door = code ? await BE.get(`modum_doors/${code}`).catch(() => null) : null;
      if (door && door.data.teacher !== me) code = rid(6, CODE_CH);
      g.door = code || rid(6, CODE_CH);
      const writes = [];
      if (!door || door.data.teacher !== me) writes.push({ set: `modum_doors/${g.door}`, data: doorData(g, T0, c.data.open !== false), exists: false });
      writes.push(gWrite(g, { create: true }));
      await BE.commit(writes, 'T');
    }
    moved.push(title);
  }
  // ② 옛 자리 ③ 옛 반·코드·조·학년
  for (const c of classes) {
    const seats = await BE.list(`modum_classes/${c.id}/seats`, 'T');
    await commitAll(seats.map((s) => ({ del: s.path })), 'T');
  }
  const tail = [];
  for (const c of classes) {
    const cd = parse(c.data.data, {});
    for (let n = 0; n < (cd.groupsCount || 0); n++) tail.push({ del: `modum_groups/${c.id}_${n}` });
    if (c.data.code) tail.push({ del: `modum_codes/${c.data.code}` });
    tail.push({ del: `modum_classes/${c.id}` });
  }
  for (const t of terms) tail.push({ del: `modum_terms/${t.id}` });
  for (const w of tail) await BE.commit([w], 'T').catch(() => {});
  // ④ 끝
  await saveTeacherData(() => {});
  return { moved, sets: uniq(terms.map((t) => parse(t.data.data, {}).title || '')).filter(Boolean) };
}

// =====================================================================
// 공통 논리 — 학생
// =====================================================================
export async function doorByCode(code) {
  const k = String(code || '').trim().toUpperCase();
  if (!/^[A-Z2-9]{6}$/.test(k)) return null;
  const d = await BE.get(`modum_doors/${k}`).catch((e) => { if (e.code === 'denied') return null; throw e; });
  if (!d) return null;
  return { code: k, ...d.data };
}
async function emailFor(name, birthKey, n) { const base = (await sha(`${normName(name)}|${birthKey}`)).slice(0, 32); return { base, email: `${base}${n >= 2 ? `-${n}` : ''}@${EMAIL_DOMAIN}` }; }
/**
 * 학생 들어오기. how: 'new'(처음이에요) | 'back'(결이 있어요) | 'restart'(비밀번호를 잊어 새로 시작하기)
 */
export async function studentAuth({ how, name, birthKey, password }) {
  if (String(password || '').length < LIMITS.passwordMin) throw err('weak_password');
  const nm = String(name).trim().slice(0, LIMITS.name);
  if (!nm || !birthKey) throw err('bad_student');
  const { base } = await emailFor(nm, birthKey, 0);
  const seq = jget(K_SN) || {};
  let a = null, n = 0, fresh = false;
  if (how === 'back') {
    const tryN = seq[base] != null ? [seq[base]] : [0, 2, 3, 4, 5];
    let last = null;
    for (const k of tryN) {
      try { a = await BE.signIn((await emailFor(nm, birthKey, k)).email, PW_PREFIX + password, true); n = k; break; }
      catch (e) { last = e; if (e.code !== 'bad_student') throw e; }
    }
    if (!a) throw last || err('bad_student');
  } else {
    const tryN = how === 'restart' ? [2, 3, 4, 5] : [0];
    for (const k of tryN) {
      try { a = await BE.signUp((await emailFor(nm, birthKey, k)).email, PW_PREFIX + password, true); n = k; fresh = true; break; }
      catch (e) { if (e.code !== 'student_exists') throw e; }
    }
    if (!a) throw err(how === 'restart' ? 'restart_full' : 'student_exists');
  }
  seq[base] = n; jset(K_SN, seq);
  jset(K_S, { id: '', uid: a.uid, name: nm, refreshToken: a.refreshToken, n });
  BE.adopt('S', a);
  ss.set(K_SB, birthKey);
  let pid = null, card = null;
  if (!fresh) { const acc = await BE.get(`modum_accounts/${a.uid}`, 'S'); pid = acc ? acc.data.pid : null; }
  if (pid) { const s = await BE.get(`modum_students/${pid}`, 'S'); card = s ? parse(s.data.card) : null; if (s) sPatch({ name: s.data.name }); }
  else {
    pid = rid();
    await BE.commit([{ set: `modum_students/${pid}`, data: { owner: a.uid, name: nm, card: '', share: true, createdAt: now(), updatedAt: now() }, exists: false }, { set: `modum_accounts/${a.uid}`, data: { pid } }], 'S');
  }
  sPatch({ id: pid, hasCard: !!card });
  homeCache = null;
  return { id: pid, name: (jget(K_S) || {}).name || nm, hasCard: !!card, fresh };
}
async function myDoc() { const s = sSess(); const d = await BE.get(`modum_students/${s.id}`, 'S'); if (!d) throw err('need_student'); return d; }
async function myLines() { const s = sSess(); return (await BE.query('modum_roster', [['uid', '==', s.uid]], 'S')).map((d) => ({ id: d.id, ...lineOf(d), teacher: d.data.teacher, school: d.data.school || '' })); }
async function myTeams() { const s = sSess(); return (await BE.query('modum_teams', [['uids', 'array-contains', s.uid]], 'S')).map((d) => ({ id: d.id, ...d.data, members: parse(d.data.members, []), cards: d.data.cards || {} })); }

/** 링크로 선생님 명부에 들어가기(이미 있으면 학번·문만 고침, 나갔던 명부면 다시 들어감). 검사는 하지 않는다 */
export async function joinDoor(code, { grade, ban, no } = {}) {
  const s = sSess();
  const door = await doorByCode(code); if (!door) throw err('no_door');
  const me = await myDoc();
  const g = door.grade || grade | 0, b = door.ban || ban | 0, n = no | 0;
  if (!g || !b || !n || n > door.size) throw err('bad_no', '반과 번호를 다시 확인해 주세요.');
  const card = parse(me.data.card); const share = me.data.share !== false;
  const lines = await myLines();
  const cur = lines.find((l) => l.teacher === door.teacher);
  const base = { name: me.data.name, tname: String(door.tname || '').slice(0, 20), school: String(door.school || '').slice(0, 40), year: door.year, grade: g, ban: b, no: n, door: code, card: card ? JSON.stringify(slimCard(card)) : '', share, left: false, updatedAt: now() };
  if (!cur) {
    if (!door.open) throw err('closed');
    await BE.commit([{ set: `modum_roster/${door.teacher}_${s.id}`, data: { teacher: door.teacher, pid: s.id, uid: s.uid, kind: 'student', ...base, doors: [code], joinedAt: now() }, exists: false }], 'S');
    homeCache = null;
    return { joined: 'new', door };
  }
  const sameSeat = cur.year === door.year && cur.grade === g && cur.ban === b && cur.no === n && cur.doors.includes(code) && !cur.left;
  if (sameSeat) return { joined: 'same', door };
  if (!door.open) throw err('closed');
  const doors = cur.doors.includes(code) ? cur.doors : [...cur.doors, code];
  await BE.commit([{ set: `modum_roster/${door.teacher}_${s.id}`, data: { ...base, doors }, mask: [...Object.keys(base), 'doors'], exists: true }], 'S');
  homeCache = null;
  return { joined: cur.left ? 'back' : 'moved', door };
}
/** 사본 맞추기: 명부 줄(나가지 않은 곳) = 깎은 카드, 공개 조 내 칸 = 보이기 켬이면 깎은 카드 아니면 빈 값 */
async function syncCopies(card, share, lines, teams, { skipTeachers = [] } = {}) {
  const s = sSess();
  const slim = card ? JSON.stringify(slimCard(card)) : '';
  const writes = [];
  for (const l of lines) {
    if (l.left || skipTeachers.includes(l.teacher)) continue;
    if (JSON.stringify(l.card ? slimCard(l.card) : null) === JSON.stringify(card ? slimCard(card) : null) && l.share === share) continue;
    writes.push({ set: `modum_roster/${l.id}`, data: { card: slim, share, updatedAt: now() }, mask: ['card', 'share', 'updatedAt'], exists: true });
  }
  const leftTeachers = lines.filter((l) => l.left).map((l) => l.teacher);
  for (const t of teams) {
    const want = share && card && !leftTeachers.includes(t.teacher) && !skipTeachers.includes(t.teacher) ? slim : '';
    if ((t.cards || {})[s.uid] === want) continue;
    writes.push({ set: `modum_teams/${t.id}`, data: { cards: { [s.uid]: want } }, mask: [`cards.${s.uid}`], exists: true });
  }
  for (const w of writes) await BE.commit([w], 'S').catch(() => {});
  return writes.length;
}
let homeCache = null;
/** 학생 첫 화면: 내 결, 내가 든 선생님 명부, 지금 내 조(학기 안). 사본이 어긋났으면 그 자리에서 맞춘다 */
export async function studentHome({ fresh = false } = {}) {
  if (!fresh && homeCache && Date.now() - homeCache.at < 30000) return homeCache.data;
  const me = await myDoc();
  const card = parse(me.data.card); const share = me.data.share !== false;
  const [lines, teams] = await Promise.all([myLines(), myTeams()]);
  await syncCopies(card, share, lines, teams);
  const t = now();
  const data = {
    me: { pid: me.id, name: me.data.name, card, share, createdAt: me.data.createdAt },
    lines: lines.map((l) => ({ teacher: l.teacher, tname: l.tname, school: l.school, year: l.year, grade: l.grade, ban: l.ban, no: l.no, left: l.left, askAt: l.askAt, replyAt: l.replyAt, joinedAt: l.joinedAt })),
    teams: teams.filter((x) => !x.until || x.until > t).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))),
  };
  sPatch({ name: me.data.name, hasCard: !!card });
  homeCache = { at: Date.now(), data };
  return data;
}
export async function myCard() { const d = await myDoc(); return parse(d.data.card); }
export async function myRaw() { const s = sSess(); const d = await BE.get(`modum_raw/${s.id}`, 'S'); return d ? parse(d.data.data) : null; }
/** 검사 결과 저장(처음·다시 검사·다시 읽기) + 사본 맞추기 */
export async function saveResult({ card, raw }) {
  const s = sSess();
  await BE.commit([
    { set: `modum_students/${s.id}`, data: { card: JSON.stringify(card), updatedAt: now() }, mask: ['card', 'updatedAt'], exists: true },
    { set: `modum_raw/${s.id}`, data: { data: JSON.stringify(raw), updatedAt: now() } },
  ], 'S');
  sPatch({ hasCard: true });
  const me = await myDoc();
  const [lines, teams] = await Promise.all([myLines(), myTeams()]);
  const n = await syncCopies(card, me.data.share !== false, lines, teams);
  homeCache = null;
  return { copies: n, teachers: lines.filter((l) => !l.left).length };
}
/** 다시 검사 부탁에 '지금 결 그대로' */
export async function replyAsk() {
  const lines = (await myLines()).filter((l) => l.askAt && !(l.replyAt && l.replyAt > l.askAt) && !l.left);
  for (const l of lines) await BE.commit([{ set: `modum_roster/${l.id}`, data: { replyAt: now(), updatedAt: now() }, mask: ['replyAt', 'updatedAt'], exists: true }], 'S');
  homeCache = null;
  return lines.length;
}
export async function setShare(on) {
  const s = sSess();
  await BE.commit([{ set: `modum_students/${s.id}`, data: { share: !!on, updatedAt: now() }, mask: ['share', 'updatedAt'], exists: true }], 'S');
  const me = await myDoc();
  const [lines, teams] = await Promise.all([myLines(), myTeams()]);
  await syncCopies(parse(me.data.card), !!on, lines, teams);
  homeCache = null;
  return true;
}
/** 이 선생님 명부에서 나가기: 줄은 이름·학번만 남고 카드는 비움, 그 선생님 조의 내 칸도 비움 */
export async function leaveTeacher(teacherUid) {
  const s = sSess();
  const lines = await myLines(); const l = lines.find((x) => x.teacher === teacherUid); if (!l) return false;
  await BE.commit([{ set: `modum_roster/${l.id}`, data: { left: true, card: '', updatedAt: now() }, mask: ['left', 'card', 'updatedAt'], exists: true }], 'S');
  const teams = (await myTeams()).filter((t) => t.teacher === teacherUid && (t.cards || {})[s.uid]);
  for (const t of teams) await BE.commit([{ set: `modum_teams/${t.id}`, data: { cards: { [s.uid]: '' } }, mask: [`cards.${s.uid}`], exists: true }], 'S').catch(() => {});
  homeCache = null;
  return true;
}
export async function myTeam(tid) {
  const s = sSess();
  const d = await BE.get(`modum_teams/${tid}`, 'S').catch(() => null);
  if (!d || !(d.data.uids || []).includes(s.uid)) return null;
  const cards = d.data.cards || {};
  const members = parse(d.data.members, []).map((m) => ({ ...m, me: m.k === s.uid, card: parse(cards[m.k]) }));
  return { id: d.id, title: d.data.title, tname: d.data.tname, n: d.data.n, total: d.data.total, until: d.data.until, members };
}
/** 내 자료 모두 지우기(먼저 checkStudentPassword): 명부 줄은 이름·학번만 남기고(지우기는 선생님만 함),
 *  조 칸 → 원자료·계정 문서 → 결 → 로그인 계정. 도중에 끊겨도 다시 누르면 이어진다 */
export async function deleteMe() {
  const s = sSess();
  const lines = await myLines().catch(() => []);
  for (const l of lines) if (!l.left || l.card) await BE.commit([{ set: `modum_roster/${l.id}`, data: { left: true, card: '', updatedAt: now() }, mask: ['left', 'card', 'updatedAt'], exists: true }], 'S').catch(() => {});
  const teams = await myTeams().catch(() => []);
  for (const t of teams) if ((t.cards || {})[s.uid]) await BE.commit([{ set: `modum_teams/${t.id}`, data: { cards: { [s.uid]: '' } }, mask: [`cards.${s.uid}`], exists: true }], 'S').catch(() => {});
  await BE.commit([{ del: `modum_raw/${s.id}` }], 'S').catch(() => {});
  await BE.commit([{ del: `modum_students/${s.id}` }], 'S').catch(() => {});
  await BE.commit([{ del: `modum_accounts/${s.uid}` }], 'S').catch(() => {});
  await BE.deleteAccount('S').catch(() => {});
  signOutStudent();
  return true;
}
/** 비밀번호를 한 번 더 확인(내 자료 지우기 전에) — 이 기기에 생년월일이 없으면 다시 적어 받음 */
export async function checkStudentPassword({ birthKey, password }) {
  const s = sSess(); const me = await myDoc();
  const { email } = await emailFor(me.data.name, birthKey, s.n || 0);
  await BE.signIn(email, PW_PREFIX + password, true).catch(() => { throw err('bad_student', '생년월일이나 비밀번호가 맞지 않아요.'); });
  ss.set(K_SB, birthKey);
  return true;
}

export function resetLocal() { ls.del(K_DB); ls.del(K_T); ss.del(K_T); ls.del(K_S); ss.del(K_SB); rosterCache = null; tCache = null; homeCache = null; }
