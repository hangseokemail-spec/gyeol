// 저장소: 파이어베이스(원격) 또는 localStorage(로컬 미리보기)
// 두 모드 모두 같은 함수 모양을 가진다. 조회 결과는 메모리에 캐시해서 화면 전환을 빠르게 한다.
import { CONFIG } from './config.js';

// 테스트에서는 globalThis.__GYEOL_CONFIG__ 로 설정을 바꿔 끼울 수 있다(에뮬레이터 주소 등).
const FBCONF = (globalThis.__GYEOL_CONFIG__ && globalThis.__GYEOL_CONFIG__.firebase) || (CONFIG && CONFIG.firebase) || {};
const API_KEY = String(FBCONF.apiKey || '').trim();
const PROJECT = String(FBCONF.projectId || '').trim();
const EMU = FBCONF.emulator || null; // { firestore:'http://127.0.0.1:8080', auth:'http://127.0.0.1:9099' } — 테스트 전용
export const mode = API_KEY && PROJECT ? 'remote' : 'local';

const K_ME = 'gyeol.me';
const K_KEYS = 'gyeol.keys';
const K_DB = 'gyeol.localdb';

export const LIMITS = { nickname: 12, roomName: 30, cardBytes: 65536, rawBytes: 131072 };

export class StoreError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

// ---------- 안전한 localStorage (사생활 보호 모드 등에서 막혀도 메모리로 대체) ----------
const memLS = new Map();
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return memLS.has(k) ? memLS.get(k) : null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { memLS.set(k, v); } },
  del(k) { try { localStorage.removeItem(k); } catch { memLS.delete(k); } },
};
const readJSON = (k, d) => { try { const v = ls.get(k); return v ? JSON.parse(v) : d; } catch { return d; } };

// ---------- 나(열쇠) ----------
/** 이 기기의 현재 나 → {id, secret} | null */
export function me() {
  const v = readJSON(K_ME, null);
  return v && typeof v.id === 'string' && typeof v.secret === 'string' ? { id: v.id, secret: v.secret } : null;
}
/** 나 바꾸기 (이 기기의 열쇠 목록에도 기억) */
export function setMe({ id, secret, nickname }) {
  ls.set(K_ME, JSON.stringify({ id, secret }));
  const keys = knownKeys().filter((k) => k.id !== id);
  const prev = knownKeys().find((k) => k.id === id);
  keys.unshift({ id, secret, nickname: nickname || (prev && prev.nickname) || '' });
  ls.set(K_KEYS, JSON.stringify(keys.slice(0, 12)));
  rawCache = null;
  session = null;
}
/** 이 기기에서 나 내려놓기 (열쇠 목록은 남김 → 나중에 다시 바꿔 들 수 있음) */
export function clearMe() { ls.del(K_ME); rawCache = null; session = null; }
/** 이 기기에서 쓴 적 있는 열쇠들 */
export function knownKeys() {
  const v = readJSON(K_KEYS, []);
  return Array.isArray(v) ? v.filter((k) => k && k.id && k.secret) : [];
}
export function forgetKey(id) {
  ls.set(K_KEYS, JSON.stringify(knownKeys().filter((k) => k.id !== id)));
  const m = me();
  if (m && m.id === id) clearMe();
}
function rememberNickname(id, nickname) {
  const keys = knownKeys();
  const k = keys.find((x) => x.id === id);
  if (k && nickname) { k.nickname = nickname; ls.set(K_KEYS, JSON.stringify(keys)); }
}
function requireMe() {
  const m = me();
  if (!m) throw new StoreError('no_me', '이 기기에 저장된 내 결이 없어요.');
  return m;
}

// ---------- 메모리 캐시 ----------
const profileCache = new Map();     // id → {id, nickname, card}
const roomCache = new Map();        // id → {at, data}
let rawCache = null;                // {id, data}
const ROOM_TTL = 15000;

function cacheProfile(p) { if (p && p.id) profileCache.set(p.id, { id: p.id, nickname: p.nickname, card: p.card }); }
export function clearCache() { profileCache.clear(); roomCache.clear(); rawCache = null; }

// ---------- 검사 ----------
const byteLen = (o) => new Blob([JSON.stringify(o ?? null)]).size;
function checkNickname(n) {
  const s = String(n ?? '').trim();
  if (!s || [...s].length > LIMITS.nickname) throw new StoreError('invalid_nickname', `닉네임은 1~${LIMITS.nickname}자로 지어 주세요.`);
  return s;
}
function checkRoomName(n) {
  const s = String(n ?? '').trim();
  if (!s || [...s].length > LIMITS.roomName) throw new StoreError('invalid_name', `모임 이름은 1~${LIMITS.roomName}자로 지어 주세요.`);
  return s;
}
function checkPayload(card, raw) {
  if (!card || typeof card !== 'object') throw new StoreError('invalid_card', '결과 카드가 비어 있어요.');
  if (byteLen(card) > LIMITS.cardBytes) throw new StoreError('card_too_large', '결과 카드가 너무 커요.');
  if (raw != null && byteLen(raw) > LIMITS.rawBytes) throw new StoreError('raw_too_large', '원자료가 너무 커요.');
}


// ---------- 로컬(localStorage) ----------
function db() {
  const d = readJSON(K_DB, null);
  return d && d.v === 1 ? d : { v: 1, rooms: {}, profiles: {}, secrets: {}, raw: {}, members: [] };
}
function saveDb(d) { ls.set(K_DB, JSON.stringify(d)); }
const ALNUM = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function randId(n = 10) {
  const bytes = new Uint8Array(n);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => ALNUM[b % 62]).join('');
}
const now = () => new Date().toISOString();
const okSecret = (d, id, secret) => !!d.profiles[id] && d.secrets[id] === secret;

const local = {
  create_room({ p_name }) {
    const d = db();
    const name = checkRoomName(p_name);
    let id; do { id = randId(10); } while (d.rooms[id]);
    d.rooms[id] = { id, name, created_at: now() };
    saveDb(d);
    return { id, name };
  },
  get_room({ p_room }) {
    const d = db();
    const r = d.rooms[p_room];
    if (!r) return null;
    const members = d.members.filter((m) => m.room_id === r.id && d.profiles[m.profile_id])
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map((m) => ({ id: m.profile_id, nickname: d.profiles[m.profile_id].nickname, card: d.profiles[m.profile_id].card, joined_at: m.joined_at }));
    return { id: r.id, name: r.name, members };
  },
  create_profile({ p_nickname, p_card, p_raw }) {
    const d = db();
    const nickname = checkNickname(p_nickname);
    checkPayload(p_card, p_raw);
    let id; do { id = randId(10); } while (d.profiles[id]);
    const secret = randId(24);
    d.profiles[id] = { id, nickname, card: p_card, created_at: now(), updated_at: now() };
    d.secrets[id] = secret;
    d.raw[id] = p_raw ?? null;
    saveDb(d);
    return { id, secret };
  },
  update_profile({ p_id, p_secret, p_nickname, p_card, p_raw }) {
    const d = db();
    if (!okSecret(d, p_id, p_secret)) return false;
    const nickname = checkNickname(p_nickname);
    checkPayload(p_card, p_raw);
    Object.assign(d.profiles[p_id], { nickname, card: p_card, updated_at: now() });
    if (p_raw != null) d.raw[p_id] = p_raw;
    saveDb(d);
    return true;
  },
  get_profile({ p_id }) {
    const p = db().profiles[p_id];
    return p ? { id: p.id, nickname: p.nickname, card: p.card } : null;
  },
  get_profiles({ p_ids }) {
    const d = db();
    return (p_ids || []).slice(0, 100).map((id) => d.profiles[id]).filter(Boolean).map((p) => ({ id: p.id, nickname: p.nickname, card: p.card }));
  },
  get_raw({ p_id, p_secret }) {
    const d = db();
    return okSecret(d, p_id, p_secret) ? (d.raw[p_id] ?? null) : null;
  },
  join_room({ p_id, p_secret, p_room }) {
    const d = db();
    if (!okSecret(d, p_id, p_secret) || !d.rooms[p_room]) return false;
    if (!d.members.some((m) => m.room_id === p_room && m.profile_id === p_id)) {
      d.members.push({ room_id: p_room, profile_id: p_id, joined_at: now() });
      saveDb(d);
    }
    return true;
  },
  leave_room({ p_id, p_secret, p_room }) {
    const d = db();
    if (!okSecret(d, p_id, p_secret)) return false;
    d.members = d.members.filter((m) => !(m.room_id === p_room && m.profile_id === p_id));
    saveDb(d);
    return true;
  },
  my_rooms({ p_id, p_secret }) {
    const d = db();
    if (!okSecret(d, p_id, p_secret)) return null;
    return d.members.filter((m) => m.profile_id === p_id && d.rooms[m.room_id])
      .sort((a, b) => b.joined_at.localeCompare(a.joined_at))
      .map((m) => ({ id: m.room_id, name: d.rooms[m.room_id].name }));
  },
  delete_profile({ p_id, p_secret }) {
    const d = db();
    if (!okSecret(d, p_id, p_secret)) return false;
    delete d.profiles[p_id]; delete d.secrets[p_id]; delete d.raw[p_id];
    d.members = d.members.filter((m) => m.profile_id !== p_id);
    saveDb(d);
    return true;
  },
};

// ---------- 원격(파이어베이스) ----------
// 라이브러리 없이 파이어베이스 공개 주소(REST)를 fetch로 직접 부른다 → 화면이 가볍고 빠름.
// 본인 확인: 결마다 '아이디@gyeol.example.com' 계정을 하나 만들고 비밀번호를 '내 열쇠'로 쓴다.
// 실제 메일이 아니라 로그인 이름일 뿐이다. 보안 규칙(firebase/firestore.rules)이 이 계정으로 주인을 가린다.
const EMAIL_DOMAIN = 'gyeol.example.com';
const AUTH_BASE = EMU ? `${String(EMU.auth).replace(/\/+$/, '')}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
const DB_NAME = `projects/${PROJECT}/databases/(default)`;
const FS_BASE = `${EMU ? String(EMU.firestore).replace(/\/+$/, '') : 'https://firestore.googleapis.com'}/v1/${DB_NAME}/documents`;
const emailOf = (id) => `${id}@${EMAIL_DOMAIN}`;
const docName = (path) => `${DB_NAME}/documents/${path}`;
const ID_RE = /^[a-z0-9]{12}$/;
const LOWER = 'abcdefghijklmnopqrstuvwxyz0123456789';
function lowerId(n = 12) {
  const out = [];
  while (out.length < n) {
    const bytes = new Uint8Array(n * 2);
    crypto.getRandomValues(bytes);
    for (const b of bytes) { if (b < 252 && out.length < n) out.push(LOWER[b % 36]); }
  }
  return out.join('');
}

async function http(url, { method = 'GET', body, token } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch (e) {
    throw new StoreError('network', '인터넷 연결을 확인하고 다시 시도해 주세요.');
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}

const withKey = (url) => (API_KEY && !EMU ? `${url}${url.includes('?') ? '&' : '?'}key=${encodeURIComponent(API_KEY)}` : url);
const fsReq = (path, method = 'GET', body, token) => http(withKey(`${FS_BASE}/${path}`), { method, body, token });

function fsError(r) {
  const err = (r.data && r.data.error) || {};
  const status = String(err.status || '');
  const msg = String(err.message || '');
  if (r.status === 404 && /database/i.test(msg)) return new StoreError('not_setup', '파이어베이스에 데이터베이스가 아직 없어요. README 1단계의 데이터베이스 만들기를 확인해 주세요.');
  if (r.status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(msg + status)) return new StoreError('not_setup', '파이어베이스에 데이터베이스가 아직 없어요. README 1단계를 확인해 주세요.');
  if (r.status === 403 || status === 'PERMISSION_DENIED') return new StoreError('denied', '권한이 없어요. 보안 규칙을 붙여 넣었는지(README 1단계), 내 열쇠가 맞는지 확인해 주세요.');
  if (r.status === 429 || status === 'RESOURCE_EXHAUSTED') return new StoreError('quota', '오늘 무료 사용량을 다 썼어요. 내일 다시 시도해 주세요.');
  if (r.status === 400 && /API key/i.test(msg)) return new StoreError('bad_config', 'config.js의 apiKey를 확인해 주세요.');
  return new StoreError('server', '저장소에서 요청을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}

async function commit(writes, token) {
  const r = await http(withKey(`${FS_BASE}:commit`), { method: 'POST', body: { writes }, token });
  if (!r.ok) throw fsError(r);
  return r.data;
}

async function batchGet(paths) {
  if (!paths.length) return [];
  const r = await http(withKey(`${FS_BASE}:batchGet`), { method: 'POST', body: { documents: paths.map(docName) } });
  if (!r.ok) throw fsError(r);
  return (Array.isArray(r.data) ? r.data : []).filter((x) => x && x.found).map((x) => x.found);
}

// 값 바꾸기 (파이어베이스 문서 형식 ↔ 보통 값)
const S = (v) => ({ stringValue: String(v) });
const T = (iso) => ({ timestampValue: iso });
const A = (arr) => (arr.length ? { arrayValue: { values: arr.map(S) } } : { arrayValue: {} });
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
function docData(doc) { const o = {}; for (const [k, v] of Object.entries((doc && doc.fields) || {})) o[k] = val(v); return o; }
const lastId = (name) => String(name).split('/').pop();
const parseJSON = (s) => { try { return JSON.parse(s); } catch { return null; } };

// 로그인 (열쇠 = 비밀번호). 토큰은 메모리에만 두고, 만료 1분 전이면 다시 받는다.
let session = null; // { id, secret, token, exp }
async function authCall(path, body) {
  const r = await http(`${AUTH_BASE}/${path}?key=${encodeURIComponent(API_KEY || 'emulator')}`, { method: 'POST', body });
  if (r.ok) return r.data;
  const msg = String((r.data && r.data.error && r.data.error.message) || '');
  if (/EMAIL_EXISTS/.test(msg)) throw new StoreError('exists', '이미 있는 아이디예요.');
  if (/OPERATION_NOT_ALLOWED|CONFIGURATION_NOT_FOUND|PASSWORD_LOGIN_DISABLED/.test(msg)) throw new StoreError('auth_off', '파이어베이스에서 이메일/비밀번호 로그인을 켜 주세요. README 1단계를 보세요.');
  if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_DISABLED|USER_NOT_FOUND|INVALID_EMAIL/.test(msg)) throw new StoreError('bad_key', '열쇠가 맞지 않아요.');
  if (/API key|API_KEY/.test(msg)) throw new StoreError('bad_config', 'config.js의 apiKey를 확인해 주세요.');
  if (/TOO_MANY_ATTEMPTS/.test(msg)) throw new StoreError('too_many', '잠깐 시도가 너무 많았어요. 몇 분 뒤 다시 해 주세요.');
  throw new StoreError('auth', '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.');
}
function keepSession(id, secret, d) {
  session = { id, secret, token: d.idToken, exp: Date.now() + (Number(d.expiresIn) || 3600) * 1000 };
  return session.token;
}
async function tokenFor(id, secret) {
  if (!ID_RE.test(String(id))) throw new StoreError('bad_key', '열쇠가 맞지 않아요.');
  if (session && session.id === id && session.secret === secret && session.exp > Date.now() + 60000) return session.token;
  const d = await authCall('accounts:signInWithPassword', { email: emailOf(id), password: secret, returnSecureToken: true });
  return keepSession(id, secret, d);
}
/** 열쇠가 틀리면 null (다른 오류는 그대로 던짐) */
async function tokenOrNull(id, secret) {
  try { return await tokenFor(id, secret); } catch (e) { if (e.code === 'bad_key') return null; throw e; }
}

async function readProfileDoc(id) {
  if (!ID_RE.test(String(id))) return null;
  const r = await fsReq(`profiles/${id}`);
  if (r.status === 404) return null;
  if (!r.ok) throw fsError(r);
  return docData(r.data);
}
const toProfile = (id, x) => (x ? { id, nickname: x.nickname, card: parseJSON(x.card) } : null);

const fb = {
  async create_room({ p_name }) {
    const name = checkRoomName(p_name);
    for (let i = 0; i < 4; i++) {
      const id = lowerId();
      const r = await fsReq(`rooms?documentId=${id}`, 'POST', { fields: { name: S(name), createdAt: T(now()) } });
      if (r.ok) return { id, name };
      if (r.status === 409) continue;
      throw fsError(r);
    }
    throw new StoreError('server', '모임을 만들지 못했어요. 다시 시도해 주세요.');
  },

  async get_room({ p_room }) {
    if (!ID_RE.test(String(p_room))) return null;
    const [r, m] = await Promise.all([fsReq(`rooms/${p_room}`), fsReq(`rooms/${p_room}/members?pageSize=300`)]);
    if (r.status === 404) return null;
    if (!r.ok) throw fsError(r);
    if (!m.ok) throw fsError(m);
    const room = docData(r.data);
    const members = ((m.data && m.data.documents) || [])
      .map((d) => { const x = docData(d); return { id: lastId(d.name), nickname: x.nickname, card: parseJSON(x.card), joined_at: x.joinedAt || '' }; })
      .filter((x) => x.card)
      .sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
    return { id: p_room, name: room.name, members };
  },

  async create_profile({ p_nickname, p_card, p_raw }) {
    const nickname = checkNickname(p_nickname);
    checkPayload(p_card, p_raw);
    let id = null, secret = null, auth = null;
    for (let i = 0; i < 4 && !auth; i++) {
      id = lowerId();
      secret = randId(28);
      try { auth = await authCall('accounts:signUp', { email: emailOf(id), password: secret, returnSecureToken: true }); }
      catch (e) { if (e.code !== 'exists') throw e; }
    }
    if (!auth) throw new StoreError('server', '결과를 저장하지 못했어요. 다시 시도해 주세요.');
    const token = keepSession(id, secret, auth);
    const t = now();
    await commit([
      { update: { name: docName(`profiles/${id}`), fields: { nickname: S(nickname), card: S(JSON.stringify(p_card)), rooms: A([]), createdAt: T(t), updatedAt: T(t) } }, currentDocument: { exists: false } },
      { update: { name: docName(`raw/${id}`), fields: { data: S(JSON.stringify(p_raw ?? null)), updatedAt: T(t) } } },
    ], token);
    return { id, secret };
  },

  async update_profile({ p_id, p_secret, p_nickname, p_card, p_raw }) {
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return false;
    const nickname = checkNickname(p_nickname);
    checkPayload(p_card, p_raw);
    const cur = await readProfileDoc(p_id);
    if (!cur) return false;
    const t = now();
    const card = S(JSON.stringify(p_card));
    const writes = [
      { update: { name: docName(`profiles/${p_id}`), fields: { nickname: S(nickname), card, updatedAt: T(t) } }, updateMask: { fieldPaths: ['nickname', 'card', 'updatedAt'] }, currentDocument: { exists: true } },
    ];
    if (p_raw != null) writes.push({ update: { name: docName(`raw/${p_id}`), fields: { data: S(JSON.stringify(p_raw)), updatedAt: T(t) } } });
    // 참여한 모임마다 들어 있는 카드 사본도 함께 바꾼다
    const rooms = Array.isArray(cur.rooms) ? cur.rooms : [];
    const memberDocs = await batchGet(rooms.filter((x) => ID_RE.test(x)).map((rid) => `rooms/${rid}/members/${p_id}`));
    for (const d of memberDocs) {
      writes.push({ update: { name: d.name, fields: { nickname: S(nickname), card } }, updateMask: { fieldPaths: ['nickname', 'card'] }, currentDocument: { exists: true } });
    }
    await commit(writes, token);
    return true;
  },

  async get_profile({ p_id }) {
    return toProfile(p_id, await readProfileDoc(p_id));
  },

  async get_profiles({ p_ids }) {
    const ids = (p_ids || []).filter((x) => ID_RE.test(String(x))).slice(0, 100);
    const docs = await batchGet(ids.map((id) => `profiles/${id}`));
    return docs.map((d) => toProfile(lastId(d.name), docData(d))).filter((p) => p && p.card);
  },

  async get_raw({ p_id, p_secret }) {
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return null;
    const r = await fsReq(`raw/${p_id}`, 'GET', undefined, token);
    if (r.status === 404) return null;
    if (!r.ok) throw fsError(r);
    return parseJSON(docData(r.data).data);
  },

  async join_room({ p_id, p_secret, p_room }) {
    if (!ID_RE.test(String(p_room))) return false;
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return false;
    // 모임·참여 여부는 batchGet으로 한 번에 (없는 문서도 오류 없이 '없음'으로 돌아옴)
    const [cur, found] = await Promise.all([
      readProfileDoc(p_id),
      batchGet([`rooms/${p_room}`, `rooms/${p_room}/members/${p_id}`]),
    ]);
    const names = new Set(found.map((d) => d.name));
    const roomExists = names.has(docName(`rooms/${p_room}`));
    const mem = { ok: names.has(docName(`rooms/${p_room}/members/${p_id}`)) };
    if (!cur || !roomExists) return false;
    const rooms = Array.isArray(cur.rooms) ? cur.rooms : [];
    if (mem.ok && rooms.includes(p_room)) return true; // 이미 참여
    if (!rooms.includes(p_room) && rooms.length >= 50) throw new StoreError('too_many_rooms', '모임은 50개까지 참여할 수 있어요.');
    const t = now();
    const writes = [
      { update: { name: docName(`profiles/${p_id}`), fields: { updatedAt: T(t) } }, updateMask: { fieldPaths: ['updatedAt'] },
        updateTransforms: [{ fieldPath: 'rooms', appendMissingElements: { values: [S(p_room)] } }], currentDocument: { exists: true } },
    ];
    if (!mem.ok) {
      writes.push({ update: { name: docName(`rooms/${p_room}/members/${p_id}`), fields: { nickname: S(cur.nickname), card: S(cur.card), joinedAt: T(t) } }, currentDocument: { exists: false } });
    }
    await commit(writes, token);
    return true;
  },

  async leave_room({ p_id, p_secret, p_room }) {
    if (!ID_RE.test(String(p_room))) return false;
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return false;
    await commit([
      { delete: docName(`rooms/${p_room}/members/${p_id}`) },
      { update: { name: docName(`profiles/${p_id}`), fields: { updatedAt: T(now()) } }, updateMask: { fieldPaths: ['updatedAt'] },
        updateTransforms: [{ fieldPath: 'rooms', removeAllFromArray: { values: [S(p_room)] } }], currentDocument: { exists: true } },
    ], token);
    return true;
  },

  async my_rooms({ p_id, p_secret }) {
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return null;
    const cur = await readProfileDoc(p_id);
    if (!cur) return null;
    const ids = (Array.isArray(cur.rooms) ? cur.rooms : []).filter((x) => ID_RE.test(x));
    const docs = await batchGet(ids.map((rid) => `rooms/${rid}`));
    const byId = new Map(docs.map((d) => [lastId(d.name), docData(d).name]));
    return ids.slice().reverse().filter((rid) => byId.has(rid)).map((rid) => ({ id: rid, name: byId.get(rid) }));
  },

  async delete_profile({ p_id, p_secret }) {
    const token = await tokenOrNull(p_id, p_secret);
    if (!token) return false;
    const cur = await readProfileDoc(p_id);
    const rooms = cur && Array.isArray(cur.rooms) ? cur.rooms.filter((x) => ID_RE.test(x)) : [];
    const writes = rooms.map((rid) => ({ delete: docName(`rooms/${rid}/members/${p_id}`) }));
    writes.push({ delete: docName(`raw/${p_id}`) }, { delete: docName(`profiles/${p_id}`) });
    await commit(writes, token);
    // 로그인 계정도 지운다 (실패해도 결과는 이미 지워졌으니 넘어감)
    try { await authCall('accounts:delete', { idToken: token }); } catch { /* 무시 */ }
    session = null;
    return true;
  },
};

async function verifyRemote({ id, secret }) {
  return !!(await tokenOrNull(id, secret));
}

async function call(fn, args) {
  if (mode === 'remote') return fb[fn](args);
  // 로컬도 비동기처럼 동작 (화면 코드가 같은 흐름을 타도록)
  return local[fn](JSON.parse(JSON.stringify(args)));
}

// ---------- 공개 인터페이스 ----------
export async function createRoom(name) {
  const res = await call('create_room', { p_name: checkRoomName(name) });
  return res;
}

/** 모임 + 참여자 카드 (RPC 한 번). opts.fresh=true면 캐시 무시 */
export async function getRoom(id, opts = {}) {
  if (!id) return null;
  const c = roomCache.get(id);
  if (!opts.fresh && c && Date.now() - c.at < ROOM_TTL) return c.data;
  const data = await call('get_room', { p_room: id });
  if (data) {
    (data.members || []).forEach(cacheProfile);
    roomCache.set(id, { at: Date.now(), data });
  }
  return data;
}

export async function createProfile({ nickname, card, raw }) {
  const nick = checkNickname(nickname);
  checkPayload(card, raw);
  const res = await call('create_profile', { p_nickname: nick, p_card: card, p_raw: raw ?? null });
  if (!res || !res.id || !res.secret) throw new StoreError('server', '결과를 저장하지 못했어요.');
  setMe({ id: res.id, secret: res.secret, nickname: nick });
  cacheProfile({ id: res.id, nickname: nick, card });
  rawCache = { id: res.id, data: raw ?? null };
  return res;
}

export async function updateProfile({ nickname, card, raw }) {
  const m = requireMe();
  const nick = checkNickname(nickname);
  checkPayload(card, raw);
  const ok = await call('update_profile', { p_id: m.id, p_secret: m.secret, p_nickname: nick, p_card: card, p_raw: raw ?? null });
  if (ok) {
    cacheProfile({ id: m.id, nickname: nick, card });
    rawCache = { id: m.id, data: raw ?? null };
    rememberNickname(m.id, nick);
    roomCache.clear();
  }
  return !!ok;
}

export async function getProfile(id) {
  if (!id) return null;
  if (profileCache.has(id)) return profileCache.get(id);
  const p = await call('get_profile', { p_id: id });
  if (p) cacheProfile(p);
  return p ? profileCache.get(id) : null;
}

export async function getProfiles(ids) {
  const want = [...new Set((ids || []).filter(Boolean))];
  const missing = want.filter((id) => !profileCache.has(id));
  if (missing.length) {
    const list = await call('get_profiles', { p_ids: missing });
    (list || []).forEach(cacheProfile);
  }
  return want.map((id) => profileCache.get(id)).filter(Boolean);
}

/** 내 원자료 (열쇠 필요) */
export async function getRaw() {
  const m = requireMe();
  if (rawCache && rawCache.id === m.id) return rawCache.data;
  const data = await call('get_raw', { p_id: m.id, p_secret: m.secret });
  if (data != null) rawCache = { id: m.id, data };
  return data;
}

export async function joinRoom(roomId) {
  const m = requireMe();
  const ok = await call('join_room', { p_id: m.id, p_secret: m.secret, p_room: roomId });
  roomCache.delete(roomId);
  return !!ok;
}

export async function leaveRoom(roomId) {
  const m = requireMe();
  const ok = await call('leave_room', { p_id: m.id, p_secret: m.secret, p_room: roomId });
  roomCache.delete(roomId);
  return !!ok;
}

export async function myRooms() {
  const m = me();
  if (!m) return [];
  const list = await call('my_rooms', { p_id: m.id, p_secret: m.secret });
  return Array.isArray(list) ? list : [];
}

/** 내 결 완전히 지우기 (모임에서도 빠짐) */
export async function deleteMe() {
  const m = requireMe();
  const ok = await call('delete_profile', { p_id: m.id, p_secret: m.secret });
  if (ok) {
    profileCache.delete(m.id);
    roomCache.clear();
    forgetKey(m.id);
  }
  return !!ok;
}

/** 열쇠가 맞는지 확인 (복구 링크용) */
export async function verifyKey({ id, secret }) {
  if (mode === 'remote') return verifyRemote({ id, secret });
  const data = await call('get_raw', { p_id: id, p_secret: secret });
  if (data != null) return true;
  // 원자료가 비어 있는 경우까지 고려해 내 모임 목록으로 한 번 더 확인
  const rooms = await call('my_rooms', { p_id: id, p_secret: secret });
  return Array.isArray(rooms);
}

export default {
  mode, me, setMe, clearMe, knownKeys, forgetKey, createRoom, getRoom, createProfile, updateProfile,
  getProfile, getProfiles, getRaw, joinRoom, leaveRoom, myRooms, deleteMe, verifyKey, clearCache, LIMITS,
};
