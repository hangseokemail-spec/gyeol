// 저장소: 파이어베이스(원격) 또는 localStorage(로컬 미리보기)
// 두 모드 모두 같은 함수 모양을 가진다. 조회 결과는 메모리에 캐시해서 화면 전환을 빠르게 한다.
//
// 신원 (SPEC2 A) — 이름 + 생년월일 + 비밀번호
//  - 로그인 이메일 = sha256hex(normName + '|' + birthKey).slice(0, 32) + '@gyeol.example.com' (실제 메일 아님)
//  - 로그인 비밀번호 = 'gyeol!' + 사용자 비밀번호. 사용자 비밀번호는 어디에도 저장하지 않는다.
//  - 결 아이디(pid) = 12자 소문자·숫자 랜덤(이름·생일과 무관). 주인: profiles/{pid}.owner = uid, accounts/{uid} = { pid }
//  - 이 기기 세션: localStorage 'gyeol.accounts' = [{ id, uid, name, refreshToken }], 'gyeol.current' = id
//    아이디 토큰은 메모리에만 두고, 만료 1분 전이면 refreshToken으로 다시 받는다.
import { CONFIG } from './config.js';

// 테스트에서는 globalThis.__GYEOL_CONFIG__ 로 설정을 바꿔 끼울 수 있다(에뮬레이터 주소 등).
const FBCONF = (globalThis.__GYEOL_CONFIG__ && globalThis.__GYEOL_CONFIG__.firebase) || (CONFIG && CONFIG.firebase) || {};
const API_KEY = String(FBCONF.apiKey || '').trim();
const PROJECT = String(FBCONF.projectId || '').trim();
const EMU = FBCONF.emulator || null; // { firestore:'http://127.0.0.1:8080', auth:'http://127.0.0.1:9099' } — 테스트 전용
export const mode = API_KEY && PROJECT ? 'remote' : 'local';

const K_ACCOUNTS = 'gyeol.accounts';
const K_CURRENT = 'gyeol.current';
const K_DB = 'gyeol.localdb';
const MAX_ACCOUNTS = 12;
const PW_PREFIX = 'gyeol!';
const EMAIL_DOMAIN = 'gyeol.example.com';
const RECENT_LOGIN_MS = 4 * 60 * 1000; // 파이어베이스는 비밀번호·이메일 바꾸기, 계정 지우기에 '최근 5분 안 로그인'을 요구한다
const CHUNK = 10;                       // 한 commit에 넣는 모임 사본 수 (규칙의 문서 조회 한도 20 안쪽)

export const LIMITS = { name: 12, nickname: 12, roomName: 30, cardBytes: 65536, rawBytes: 131072, passwordMin: 4, passwordMax: 64, rooms: 50 };

export class StoreError extends Error {
  constructor(code, message) { super(message || code); this.code = code; }
}

const MSG = {
  exists: '이미 이 이름과 생년월일로 만든 결이 있어요. 불러오기를 해 주세요.',
  exists_other: '이 이름과 생년월일로 만든 다른 결이 이미 있어요.',
  exists_moved: '이 이름과 생년월일로 만든 새 결이 이미 있어요. 불러오기로 들어가 주세요. 예전 결은 그대로 둘게요.',
  legacy_gone: '예전 결을 열지 못했어요. 이미 옮겼거나 지운 결일 수 있어요.',
  legacy_empty: '예전 결에 응답이나 생년월일이 남아 있지 않아요. 새로 검사해 주세요.',
  bad_login: '이름·생년월일·비밀번호가 맞지 않아요.',
  bad_password: '비밀번호가 맞지 않아요.',
  too_many: '잠깐 시도가 너무 많았어요. 몇 분 뒤 다시 해 주세요.',
  weak_password: `비밀번호는 ${LIMITS.passwordMin}자 이상으로 정해 주세요.`,
  invalid_password: `비밀번호는 ${LIMITS.passwordMax}자까지 쓸 수 있어요.`,
  invalid_name: `이름은 1~${LIMITS.name}자로 적어 주세요.`,
  invalid_birth: '생년월일을 다시 확인해 주세요.',
  need_birth: '이름을 바꾸려면 생년월일도 함께 넣어 주세요.',
  invalid_room_name: `모임 이름은 1~${LIMITS.roomName}자로 지어 주세요.`,
  invalid_card: '결과 카드가 비어 있어요.',
  card_too_large: '결과 카드가 너무 커요.',
  raw_too_large: '원자료가 너무 커요.',
  too_many_rooms: `모임은 ${LIMITS.rooms}개까지 참여할 수 있어요.`,
  no_me: '이 기기에 불러온 결이 없어요. 불러오기를 해 주세요.',
  not_found: '이 이름·생년월일로 저장된 결과가 없어요. 검사를 새로 해 주세요.',
  need_login: '이 기기의 로그인이 풀렸어요. 이름·생년월일·비밀번호로 다시 불러와 주세요.',
  need_password: '안전을 위해 지금 비밀번호를 한 번 더 넣어 주세요.',
  email_locked: '이름·생년월일 바꾸기가 막혀 있어요. 파이어베이스 Authentication 설정에서 이메일 열거 보호를 꺼 주세요(README).',
  auth_off: '파이어베이스에서 이메일/비밀번호 로그인을 켜 주세요. README 1단계를 보세요.',
  bad_config: 'config.js의 apiKey를 확인해 주세요.',
  network: '인터넷 연결을 확인하고 다시 시도해 주세요.',
  auth: '로그인하지 못했어요. 잠시 뒤 다시 시도해 주세요.',
  unauth: '로그인이 풀렸어요. 다시 불러와 주세요.',
  denied: '권한이 없어요. 다시 불러오기를 해 보거나, 보안 규칙을 붙여 넣었는지(README 1단계) 확인해 주세요.',
  quota: '오늘 무료 사용량을 다 썼어요. 내일 다시 시도해 주세요.',
  not_setup: '파이어베이스에 데이터베이스가 아직 없어요. README 1단계의 데이터베이스 만들기를 확인해 주세요.',
  conflict: '잠깐 겹쳤어요. 다시 시도해 주세요.',
  server: '저장소에서 요청을 받지 못했어요. 잠시 뒤 다시 시도해 주세요.',
};
const fail = (code, message) => new StoreError(code, message || MSG[code] || code);

// ---------- 안전한 localStorage (사생활 보호 모드 등에서 막혀도 메모리로 대체) ----------
const memLS = new Map();
const ls = {
  get(k) { try { return localStorage.getItem(k); } catch { return memLS.has(k) ? memLS.get(k) : null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { memLS.set(k, v); } },
  del(k) { try { localStorage.removeItem(k); } catch { memLS.delete(k); } },
};
const readJSON = (k, d) => { try { const v = ls.get(k); return v ? JSON.parse(v) : d; } catch { return d; } };

// ---------- SHA-256 (crypto.subtle, 없으면 순수 JS — http로 연 미리보기 등) ----------
const ror = (x, n) => (x >>> n) | (x << (32 - n));
let K256 = null;
function k256() {
  if (K256) return K256;
  const primes = [];
  for (let n = 2; primes.length < 64; n++) if (primes.every((p) => n % p)) primes.push(n);
  const frac = (x) => ((x - Math.floor(x)) * 0x100000000) >>> 0;
  K256 = { k: primes.map((p) => frac(Math.cbrt(p))), h: primes.slice(0, 8).map((p) => frac(Math.sqrt(p))) };
  return K256;
}
function sha256Soft(msg) {
  const { k, h: h0 } = k256();
  const h = h0.slice();
  const l = msg.length;
  const buf = new Uint8Array(((l + 9 + 63) >> 6) << 6);
  buf.set(msg);
  buf[l] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, Math.floor(l / 0x20000000));
  dv.setUint32(buf.length - 4, (l * 8) >>> 0);
  const w = new Uint32Array(64);
  for (let off = 0; off < buf.length; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = dv.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const a = w[i - 15], b = w[i - 2];
      w[i] = (w[i - 16] + (ror(a, 7) ^ ror(a, 18) ^ (a >>> 3)) + w[i - 7] + (ror(b, 17) ^ ror(b, 19) ^ (b >>> 10))) >>> 0;
    }
    let [A, B, C, D, E, F, G, H] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (H + (ror(E, 6) ^ ror(E, 11) ^ ror(E, 25)) + ((E & F) ^ (~E & G)) + k[i] + w[i]) >>> 0;
      const t2 = ((ror(A, 2) ^ ror(A, 13) ^ ror(A, 22)) + ((A & B) ^ (A & C) ^ (B & C))) >>> 0;
      H = G; G = F; F = E; E = (D + t1) >>> 0; D = C; C = B; B = A; A = (t1 + t2) >>> 0;
    }
    [A, B, C, D, E, F, G, H].forEach((v, i) => { h[i] = (h[i] + v) >>> 0; });
  }
  const out = new Uint8Array(32);
  const ov = new DataView(out.buffer);
  h.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}
async function sha256hex(text) {
  const bytes = new TextEncoder().encode(String(text));
  const subtle = globalThis.crypto && globalThis.crypto.subtle;
  const out = subtle ? new Uint8Array(await subtle.digest('SHA-256', bytes)) : sha256Soft(bytes);
  return Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
}

// ---------- 신원 값 다듬기 ----------
const pad2 = (n) => String(n).padStart(2, '0');
/** 로그인용 이름: 앞뒤 공백 제거 + NFC + 모든 공백 제거 */
const normName = (name) => String(name ?? '').normalize('NFC').trim().replace(/\s+/g, '');
function cleanName(name) {
  const s = String(name ?? '').normalize('NFC').trim().replace(/\s+/g, ' ');
  if (!s || [...s].length > LIMITS.name) throw fail('invalid_name');
  return s;
}
function cleanBirthKey(b) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(b ?? '').trim());
  if (!m || +m[1] < 1800 || +m[1] > 2200 || +m[2] < 1 || +m[2] > 12 || +m[3] < 1 || +m[3] > 31) throw fail('invalid_birth');
  return `${m[1]}-${m[2]}-${m[3]}`;
}
/** 출생 정보(SPEC 3-3)에서 birthKey 'YYYY-MM-DD' 만들기 (입력한 숫자 그대로, 양력/음력 구분 없음). 없으면 null */
export function birthKeyOf(birth) {
  if (!birth || !birth.year || !birth.month || !birth.day) return null;
  return `${String(birth.year).padStart(4, '0')}-${pad2(birth.month)}-${pad2(birth.day)}`;
}
function cleanPassword(p) {
  const s = String(p ?? '').normalize('NFC');
  if ([...s].length < LIMITS.passwordMin) throw fail('weak_password');
  if (s.length > LIMITS.passwordMax) throw fail('invalid_password');
  return s;
}
const optPassword = (p) => (p == null || p === '' ? null : String(p).normalize('NFC'));
/** 이름+생년월일 → 로그인 열쇠(32자 16진수). 이메일 앞부분 */
const loginKey = async (name, birthKey) => (await sha256hex(`${normName(name)}|${birthKey}`)).slice(0, 32);

// ---------- 이 기기의 사람들 (세션) ----------
const isId = (x) => typeof x === 'string' && /^[a-z0-9]{12}$/.test(x);
function readAccounts() {
  const v = readJSON(K_ACCOUNTS, []);
  if (!Array.isArray(v)) return [];
  return v.filter((a) => a && isId(a.id) && typeof a.uid === 'string' && a.uid
    && (mode === 'local' || (typeof a.refreshToken === 'string' && a.refreshToken)));
}
const writeAccounts = (list) => ls.set(K_ACCOUNTS, JSON.stringify(list.slice(0, MAX_ACCOUNTS)));
function currentAccount() {
  const id = ls.get(K_CURRENT);
  return id ? readAccounts().find((a) => a.id === id) || null : null;
}
function rememberAccount(entry) {
  const e = { id: entry.id, uid: entry.uid, name: entry.name || '' };
  if (entry.refreshToken) e.refreshToken = entry.refreshToken;
  writeAccounts([e, ...readAccounts().filter((a) => a.id !== e.id && a.uid !== e.uid)]);
  ls.set(K_CURRENT, e.id);
  rawCache = null;
}
function patchAccount(uid, patch) {
  const list = readAccounts();
  const a = list.find((x) => x.uid === uid);
  if (a) { Object.assign(a, patch); writeAccounts(list); }
}
function requireAccount() {
  const a = currentAccount();
  if (!a) throw fail('no_me');
  return a;
}
const pubMe = (a) => (a ? { id: a.id, name: a.name || '' } : null);

/** 이 기기의 현재 사람 → { id, name } | null */
export function me() { return pubMe(currentAccount()); }
/** AI 중계 서버에 보낼 로그인 토큰(결 3.7). 로그인 안 했거나 미리보기 모드면 null */
export async function aiToken() {
  if (mode !== 'remote') return null;
  const acc = currentAccount();
  if (!acc) return null;
  try { return (await tokenOf(acc)).token; } catch { return null; }
}
/** 이 기기에서 불러온 적 있는 사람들 → [{ id, name }] (최근 순) */
export function knownAccounts() { return readAccounts().map(pubMe); }
/** 이 기기에서 불러온 적 있는 다른 사람으로 바꾸기 → { id, name } | null */
export function switchTo(id) {
  const a = readAccounts().find((x) => x.id === id);
  if (!a) return null;
  ls.set(K_CURRENT, a.id);
  rawCache = null;
  return pubMe(a);
}
/** 이 기기에서 현재 사람 내려놓기 (목록에는 남아서 switchTo로 다시 들 수 있음) */
export function signOut() { ls.del(K_CURRENT); rawCache = null; }
/** 이 기기에서 그 사람을 완전히 잊기 (refreshToken까지 지움) */
export function forgetAccount(id) {
  const list = readAccounts();
  const a = list.find((x) => x.id === id);
  writeAccounts(list.filter((x) => x.id !== id));
  if (ls.get(K_CURRENT) === id) ls.del(K_CURRENT);
  if (a) tokens.delete(a.uid);
  if (rawCache && rawCache.id === id) rawCache = null;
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
function checkRoomName(n) {
  const s = String(n ?? '').trim();
  if (!s || [...s].length > LIMITS.roomName) throw fail('invalid_room_name');
  return s;
}
function withName(card, name) {
  if (!card || typeof card !== 'object' || Array.isArray(card)) throw fail('invalid_card');
  return { ...card, nickname: name }; // 이름은 카드 표시 이름이기도 하다
}
function checkPayload(card, raw) {
  if (byteLen(card) > LIMITS.cardBytes) throw fail('card_too_large');
  if (raw != null && byteLen(raw) > LIMITS.rawBytes) throw fail('raw_too_large');
}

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
const now = () => new Date().toISOString();
const parseJSON = (s) => { try { return JSON.parse(s); } catch { return null; } };

// =====================================================================
// 로컬(localStorage) — 이 기기 브라우저 안에서만. 비밀번호는 SHA-256 해시로만 둔다.
// =====================================================================
function db() {
  const d = readJSON(K_DB, null);
  return d && d.v === 2 ? d : { v: 2, rooms: {}, profiles: {}, users: {}, raw: {}, members: [] };
}
const saveDb = (d) => ls.set(K_DB, JSON.stringify(d));
const pwHash = (pw, uid) => sha256hex(`${PW_PREFIX}${pw}|${uid}`);
const userOf = (d, uid) => Object.entries(d.users).find(([, u]) => u.uid === uid) || null; // [key, user]
const pubLocal = (p) => ({ id: p.id, nickname: p.nickname, card: p.card });
function ownedLocal(d, acc) {
  const p = d.profiles[acc.id];
  const u = userOf(d, acc.uid);
  if (!p || !u || p.owner !== acc.uid) throw fail('need_login');
  return { p, key: u[0], user: u[1] };
}

const local = {
  async createRoom(name) {
    const d = db();
    let id; do { id = lowerId(); } while (d.rooms[id]);
    d.rooms[id] = { id, name, created_at: now() };
    saveDb(d);
    return { id, name };
  },
  async getRoom(rid) {
    const d = db();
    const r = d.rooms[rid];
    if (!r) return null;
    const members = d.members.filter((m) => m.room_id === r.id && d.profiles[m.profile_id])
      .sort((a, b) => a.joined_at.localeCompare(b.joined_at))
      .map((m) => ({ ...pubLocal(d.profiles[m.profile_id]), joined_at: m.joined_at }));
    return { id: r.id, name: r.name, members };
  },
  async getProfiles(ids) {
    const d = db();
    return ids.map((id) => d.profiles[id]).filter(Boolean).map(pubLocal);
  },
  async createProfile({ name, key, pw, card, raw }) {
    const uid = lowerId(28);
    const hash = await pwHash(pw, uid);
    const d = db();
    if (d.users[key]) throw fail('exists');
    let id; do { id = lowerId(); } while (d.profiles[id]);
    const t = now();
    d.users[key] = { uid, pid: id, pw: hash };
    d.profiles[id] = { id, owner: uid, nickname: name, card, created_at: t, updated_at: t };
    d.raw[id] = raw ?? null;
    saveDb(d);
    return { entry: { id, uid, name }, profile: pubLocal(d.profiles[id]) };
  },
  async login({ key, pw }) {
    const u0 = db().users[key];
    const hash = await pwHash(pw, u0 ? u0.uid : 'none');
    const d = db();
    const u = d.users[key];
    if (!u || u.pw !== hash) throw fail('bad_login');
    const p = d.profiles[u.pid];
    if (!p) throw fail('not_found');
    return { entry: { id: p.id, uid: u.uid, name: p.nickname }, profile: pubLocal(p) };
  },
  async updateProfile(acc, { name, key, card, raw, password }) {
    const hash = password != null ? await pwHash(password, acc.uid) : null;
    const d = db();
    const { p, key: curKey, user } = ownedLocal(d, acc);
    if (hash && user.pw !== hash) throw fail('bad_login', MSG.bad_password);
    if (key && key !== curKey) {
      if (d.users[key]) throw fail('exists', MSG.exists_other);
      d.users[key] = user;
      delete d.users[curKey];
    }
    Object.assign(p, { nickname: name, card, updated_at: now() });
    if (raw != null) d.raw[acc.id] = raw;
    saveDb(d);
    return true;
  },
  async changePassword(acc, newPw, curPw) {
    const h1 = curPw != null ? await pwHash(curPw, acc.uid) : null;
    const h2 = await pwHash(newPw, acc.uid);
    const d = db();
    const { user } = ownedLocal(d, acc);
    if (h1 && user.pw !== h1) throw fail('bad_login', MSG.bad_password);
    user.pw = h2;
    saveDb(d);
    return true;
  },
  async getRaw(acc) {
    const d = db();
    ownedLocal(d, acc);
    return d.raw[acc.id] ?? null;
  },
  async putRaw(acc, raw) {
    const d = db();
    ownedLocal(d, acc);
    d.raw[acc.id] = raw;
    saveDb(d);
    return true;
  },
  async joinRoom(acc, rid) {
    const d = db();
    ownedLocal(d, acc);
    if (!d.rooms[rid]) return false;
    if (d.members.some((m) => m.room_id === rid && m.profile_id === acc.id)) return true;
    if (d.members.filter((m) => m.profile_id === acc.id).length >= LIMITS.rooms) throw fail('too_many_rooms');
    d.members.push({ room_id: rid, profile_id: acc.id, joined_at: now() });
    saveDb(d);
    return true;
  },
  async leaveRoom(acc, rid) {
    const d = db();
    ownedLocal(d, acc);
    d.members = d.members.filter((m) => !(m.room_id === rid && m.profile_id === acc.id));
    saveDb(d);
    return true;
  },
  async myRooms(acc) {
    const d = db();
    return d.members.filter((m) => m.profile_id === acc.id && d.rooms[m.room_id])
      .sort((a, b) => b.joined_at.localeCompare(a.joined_at))
      .map((m) => ({ id: m.room_id, name: d.rooms[m.room_id].name }));
  },
  async deleteMe(acc, password) {
    const hash = password != null ? await pwHash(password, acc.uid) : null;
    const d = db();
    const { key, user } = ownedLocal(d, acc);
    if (hash && user.pw !== hash) throw fail('bad_login', MSG.bad_password);
    delete d.profiles[acc.id];
    delete d.raw[acc.id];
    delete d.users[key];
    d.members = d.members.filter((m) => m.profile_id !== acc.id);
    saveDb(d);
    return true;
  },
};

// =====================================================================
// 원격(파이어베이스) — 라이브러리 없이 공개 주소(REST)를 fetch로 직접 부른다 → 화면이 가볍고 빠름.
// =====================================================================
const trimSlash = (u) => String(u).replace(/\/+$/, '');
const AUTH_BASE = EMU ? `${trimSlash(EMU.auth)}/identitytoolkit.googleapis.com/v1` : 'https://identitytoolkit.googleapis.com/v1';
const TOKEN_URL = `${EMU ? `${trimSlash(EMU.auth)}/securetoken.googleapis.com` : 'https://securetoken.googleapis.com'}/v1/token`;
const DB_NAME = `projects/${PROJECT}/databases/(default)`;
const FS_BASE = `${EMU ? trimSlash(EMU.firestore) : 'https://firestore.googleapis.com'}/v1/${DB_NAME}/documents`;
const KEY_Q = `key=${encodeURIComponent(API_KEY || 'emulator')}`;
const docName = (path) => `${DB_NAME}/documents/${path}`;
const relPath = (name) => { const s = String(name); const i = s.indexOf('/documents/'); return i < 0 ? s : s.slice(i + 11); };
const lastId = (name) => String(name).split('/').pop();
const emailOf = (key) => `${key}@${EMAIL_DOMAIN}`;

async function http(url, { method = 'GET', body, form, token } = {}) {
  const headers = {};
  let payload;
  if (form) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; payload = new URLSearchParams(form).toString(); }
  else if (body !== undefined) { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(url, { method, headers, body: payload });
  } catch {
    throw fail('network');
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { ok: res.ok, status: res.status, data };
}
const errMsg = (r) => String((r.data && r.data.error && (r.data.error.message || r.data.error)) || '');

// ---------- 로그인 토큰 (메모리) ----------
const tokens = new Map();     // uid → { token, exp, email, authAt }
const refreshing = new Map(); // uid → Promise (동시에 여러 번 교환하지 않게)
function jwtClaims(t) {
  try {
    const part = String(t).split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(part + '='.repeat((4 - (part.length % 4)) % 4));
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
  } catch { return {}; }
}
function keepToken(uid, idToken, expiresIn) {
  const c = jwtClaims(idToken);
  const at = Date.now();
  // 마지막 로그인 시각은 서버 시계 차이(iat - auth_time)로 계산 → 기기 시계가 틀려도 맞다
  const age = Number(c.iat) && Number(c.auth_time) ? Math.max(0, Number(c.iat) - Number(c.auth_time)) * 1000 : 0;
  const t = { token: idToken, exp: at + (Number(expiresIn) || 3600) * 1000, email: String(c.email || '').toLowerCase(), authAt: at - age };
  tokens.set(uid, t);
  return t;
}
function dropSession(acc) {
  tokens.delete(acc.uid);
  if (acc.id) forgetAccount(acc.id);
}
function authErr(msg) {
  if (/EMAIL_EXISTS/.test(msg)) return fail('exists');
  if (/TOO_MANY_ATTEMPTS/.test(msg)) return fail('too_many');
  if (/WEAK_PASSWORD/.test(msg)) return fail('weak_password');
  if (/CREDENTIAL_TOO_OLD/.test(msg)) return fail('need_password');
  if (/OPERATION_NOT_ALLOWED/.test(msg) && /verify/i.test(msg)) return fail('email_locked');
  if (/OPERATION_NOT_ALLOWED|CONFIGURATION_NOT_FOUND|PASSWORD_LOGIN_DISABLED/.test(msg)) return fail('auth_off');
  if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD|EMAIL_NOT_FOUND|USER_NOT_FOUND|USER_DISABLED|INVALID_EMAIL/.test(msg)) return fail('bad_login');
  if (/INVALID_ID_TOKEN|TOKEN_EXPIRED|INVALID_REFRESH_TOKEN/.test(msg)) return fail('need_login');
  if (/API key|API_KEY/.test(msg)) return fail('bad_config');
  return fail('auth');
}
/** identitytoolkit 호출. acc를 주면 '내 계정' 작업: 토큰이 죽었으면 이 기기에서 그 사람을 잊고 need_login */
async function authCall(path, body, acc) {
  const r = await http(`${AUTH_BASE}/${path}?${KEY_Q}`, { method: 'POST', body });
  if (r.ok) return r.data || {};
  const e = authErr(errMsg(r));
  if (acc && (e.code === 'need_login' || (e.code === 'bad_login' && !('password' in body && 'email' in body && !body.idToken)))) {
    dropSession(acc);
    throw fail('need_login');
  }
  throw e;
}
async function tokenOf(acc, force = false) {
  const t = tokens.get(acc.uid);
  if (!force && t && t.exp - Date.now() > 60000) return t;
  if (!acc.refreshToken) throw fail('need_login');
  let p = refreshing.get(acc.uid);
  if (!p) {
    p = (async () => {
      const r = await http(`${TOKEN_URL}?${KEY_Q}`, { method: 'POST', form: { grant_type: 'refresh_token', refresh_token: acc.refreshToken } });
      if (!r.ok) {
        const msg = errMsg(r);
        if (/TOKEN_EXPIRED|INVALID_REFRESH_TOKEN|USER_NOT_FOUND|USER_DISABLED|MISSING_REFRESH_TOKEN|INVALID_GRANT/.test(msg)) {
          dropSession(acc);
          throw fail('need_login');
        }
        throw authErr(msg);
      }
      const d = r.data || {};
      if (d.user_id && d.user_id !== acc.uid) { dropSession(acc); throw fail('need_login'); }
      if (d.refresh_token && d.refresh_token !== acc.refreshToken) {
        acc.refreshToken = d.refresh_token;
        patchAccount(acc.uid, { refreshToken: d.refresh_token });
      }
      return keepToken(acc.uid, d.id_token, d.expires_in);
    })();
    refreshing.set(acc.uid, p);
    p.then(() => refreshing.delete(acc.uid), () => refreshing.delete(acc.uid));
  }
  return p;
}
/** 로그인 응답(signIn/signUp/update)의 새 토큰을 받아 둔다 */
function adoptAuth(acc, d) {
  if (d.refreshToken && d.refreshToken !== acc.refreshToken) {
    acc.refreshToken = d.refreshToken;
    patchAccount(acc.uid, { refreshToken: d.refreshToken });
  }
  return d.idToken ? keepToken(acc.uid, d.idToken, d.expiresIn) : tokens.get(acc.uid);
}
/** 비밀번호·이메일 바꾸기, 계정 지우기용 '방금 로그인한' 토큰. 비밀번호를 주면 다시 로그인해서 받는다 */
async function freshToken(acc, password) {
  const t = await tokenOf(acc);
  if (password != null) {
    if (!t.email) throw fail('need_login');
    let d;
    try { d = await authCall('accounts:signInWithPassword', { email: t.email, password: PW_PREFIX + password, returnSecureToken: true }); }
    catch (e) { throw e.code === 'bad_login' ? fail('bad_login', MSG.bad_password) : e; }
    if (d.localId !== acc.uid) throw fail('bad_login', MSG.bad_password);
    return adoptAuth(acc, d);
  }
  if (Date.now() - t.authAt > RECENT_LOGIN_MS) throw fail('need_password');
  return t;
}

// ---------- 파이어스토어 ----------
const withKey = (url) => (API_KEY && !EMU ? `${url}${url.includes('?') ? '&' : '?'}${KEY_Q}` : url);
/** acc를 주면 그 사람 토큰을 붙인다. 401이면 토큰을 새로 받아 한 번 더 */
async function fsCall(url, { method = 'GET', body, acc } = {}) {
  const u = withKey(url);
  if (!acc) return http(u, { method, body });
  let t = await tokenOf(acc);
  let r = await http(u, { method, body, token: t.token });
  if (r.status === 401) {
    t = await tokenOf(acc, true);
    r = await http(u, { method, body, token: t.token });
  }
  return r;
}
function fsError(r) {
  const err = (r.data && r.data.error) || {};
  const status = String(err.status || '');
  const msg = String(err.message || '');
  if (r.status === 404 && /database/i.test(msg)) return fail('not_setup');
  if (r.status === 403 && /has not been used|is disabled|SERVICE_DISABLED/i.test(msg + status)) return fail('not_setup');
  if (r.status === 401 || status === 'UNAUTHENTICATED') return fail('unauth');
  if (r.status === 403 || status === 'PERMISSION_DENIED') return fail('denied');
  if (r.status === 429 || status === 'RESOURCE_EXHAUSTED') return fail('quota');
  if (r.status === 409 || status === 'ALREADY_EXISTS' || status === 'ABORTED' || status === 'FAILED_PRECONDITION') return fail('conflict');
  if (r.status === 404 || status === 'NOT_FOUND') return fail('not_found', '저장된 결을 찾지 못했어요.');
  if (r.status === 400 && /API key/i.test(msg)) return fail('bad_config');
  return fail('server');
}
async function commit(writes, acc) {
  if (!writes.length) return null;
  const r = await fsCall(`${FS_BASE}:commit`, { method: 'POST', body: { writes }, acc });
  if (!r.ok) throw fsError(r);
  return r.data;
}
/** 여러 문서를 한 번에 → Map(상대경로 → 문서). 없는 문서는 오류 없이 빠진다(브라우저 404 소음 없음) */
async function batchGet(paths, acc) {
  const out = new Map();
  if (!paths.length) return out;
  const r = await fsCall(`${FS_BASE}:batchGet`, { method: 'POST', body: { documents: paths.map(docName) }, acc });
  if (!r.ok) throw fsError(r);
  for (const x of Array.isArray(r.data) ? r.data : []) if (x && x.found) out.set(relPath(x.found.name), x.found);
  return out;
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
/** 프로필 문서 → { id, owner, nickname, card(문자열), rooms[] } */
function profileOf(doc) {
  const x = docData(doc);
  return { id: lastId(doc.name), owner: x.owner || '', nickname: x.nickname || '', card: typeof x.card === 'string' ? x.card : '', rooms: (Array.isArray(x.rooms) ? x.rooms : []).filter(isId) };
}
const pubRemote = (p) => ({ id: p.id, nickname: p.nickname, card: parseJSON(p.card) });
async function readProfile(pid, acc) {
  if (!isId(pid)) return null;
  const d = (await batchGet([`profiles/${pid}`], acc)).get(`profiles/${pid}`);
  return d ? profileOf(d) : null;
}
/** 로그인 계정에 이어진 결 (accounts/{uid} → profiles/{pid}, 주인 확인까지) */
async function linkedProfile(acc) {
  const a = (await batchGet([`accounts/${acc.uid}`], acc)).get(`accounts/${acc.uid}`);
  const pid = a ? docData(a).pid : null;
  if (!isId(pid)) return null;
  const p = await readProfile(pid);
  return p && p.owner === acc.uid ? p : null;
}
const memberPath = (rid, pid) => `rooms/${rid}/members/${pid}`;

const fb = {
  async createRoom(name) {
    for (let i = 0; i < 4; i++) {
      const id = lowerId();
      const r = await fsCall(`${FS_BASE}/rooms?documentId=${id}`, { method: 'POST', body: { fields: { name: S(name), createdAt: T(now()) } } });
      if (r.ok) return { id, name };
      if (r.status === 409) continue;
      throw fsError(r);
    }
    throw fail('server', '모임을 만들지 못했어요. 다시 시도해 주세요.');
  },

  async getRoom(rid) {
    if (!isId(rid)) return null;
    const [found, m] = await Promise.all([batchGet([`rooms/${rid}`]), fsCall(`${FS_BASE}/rooms/${rid}/members?pageSize=300`)]);
    const room = found.get(`rooms/${rid}`);
    if (!room) return null;
    if (!m.ok) throw fsError(m);
    const members = ((m.data && m.data.documents) || [])
      .map((d) => { const x = docData(d); return { id: lastId(d.name), nickname: x.nickname, card: parseJSON(x.card), joined_at: x.joinedAt || '' }; })
      .filter((x) => x.card)
      .sort((a, b) => String(a.joined_at).localeCompare(String(b.joined_at)));
    return { id: rid, name: docData(room).name, members };
  },

  async getProfiles(ids) {
    const docs = await batchGet(ids.filter(isId).slice(0, 100).map((id) => `profiles/${id}`));
    return [...docs.values()].map((d) => pubRemote(profileOf(d))).filter((p) => p.card);
  },

  async createProfile({ name, key, pw, card, raw }) {
    const email = emailOf(key);
    let d;
    try {
      d = await authCall('accounts:signUp', { email, password: PW_PREFIX + pw, returnSecureToken: true });
    } catch (e) {
      if (e.code !== 'exists') throw e;
      // 이 이름+생년월일 계정이 이미 있다. 저장이 중간에 끊겨 결이 이어지지 않은 계정이면(같은 비밀번호일 때만) 이어서 만든다.
      try { d = await authCall('accounts:signInWithPassword', { email, password: PW_PREFIX + pw, returnSecureToken: true }); }
      catch (e2) { throw e2.code === 'bad_login' ? e : e2; }
      const probe = { id: '', uid: d.localId, refreshToken: d.refreshToken };
      keepToken(probe.uid, d.idToken, d.expiresIn);
      if (await linkedProfile(probe)) throw e;
    }
    const acc = { id: '', uid: d.localId, name, refreshToken: d.refreshToken };
    keepToken(acc.uid, d.idToken, d.expiresIn);
    const cardS = JSON.stringify(card);
    for (let i = 0; i < 4; i++) {
      const pid = lowerId();
      const t = now();
      try {
        await commit([
          { update: { name: docName(`profiles/${pid}`), fields: { owner: S(acc.uid), nickname: S(name), card: S(cardS), rooms: A([]), createdAt: T(t), updatedAt: T(t) } }, currentDocument: { exists: false } },
          { update: { name: docName(`raw/${pid}`), fields: { data: S(JSON.stringify(raw ?? null)), updatedAt: T(t) } } },
          { update: { name: docName(`accounts/${acc.uid}`), fields: { pid: S(pid) } } },
        ], acc);
        acc.id = pid;
        return { entry: acc, profile: { id: pid, nickname: name, card } };
      } catch (e) {
        if (e.code !== 'conflict' || i === 3) throw e;
      }
    }
    throw fail('server');
  },

  async login({ key, pw }) {
    const d = await authCall('accounts:signInWithPassword', { email: emailOf(key), password: PW_PREFIX + pw, returnSecureToken: true });
    const acc = { id: '', uid: d.localId, name: '', refreshToken: d.refreshToken };
    keepToken(acc.uid, d.idToken, d.expiresIn);
    const p = await linkedProfile(acc);
    if (!p) throw fail('not_found');
    acc.id = p.id;
    acc.name = p.nickname;
    return { entry: acc, profile: pubRemote(p) };
  },

  async updateProfile(acc, { name, key, card, raw, password }) {
    const cur = await readProfile(acc.id);
    if (!cur || cur.owner !== acc.uid) throw fail('not_found', '저장된 결을 찾지 못했어요.');
    // 1) 이름·생년월일이 바뀌었으면 로그인 이메일부터 바꾼다 (충돌하면 아무것도 안 바뀐 채로 'exists')
    if (key) {
      const email = emailOf(key);
      let t = await tokenOf(acc);
      if (email !== t.email) {
        t = await freshToken(acc, password);
        let d;
        try { d = await authCall('accounts:update', { idToken: t.token, email, returnSecureToken: true }, acc); }
        catch (e) { throw e.code === 'exists' ? fail('exists', MSG.exists_other) : e; }
        adoptAuth(acc, d);
      }
    }
    // 2) 프로필·원자료 + 참여한 모임마다 들어 있는 카드 사본을 함께 바꾼다
    const t = now();
    const cardS = S(JSON.stringify(card));
    const writes = [
      { update: { name: docName(`profiles/${acc.id}`), fields: { nickname: S(name), card: cardS, updatedAt: T(t) } }, updateMask: { fieldPaths: ['nickname', 'card', 'updatedAt'] }, currentDocument: { exists: true } },
    ];
    if (raw != null) writes.push({ update: { name: docName(`raw/${acc.id}`), fields: { data: S(JSON.stringify(raw)), updatedAt: T(t) } } });
    const members = await batchGet(cur.rooms.map((rid) => memberPath(rid, acc.id)));
    const copies = [...members.values()].map((m) => ({ update: { name: m.name, fields: { nickname: S(name), card: cardS } }, updateMask: { fieldPaths: ['nickname', 'card'] }, currentDocument: { exists: true } }));
    const first = CHUNK - writes.length;
    await commit([...writes, ...copies.slice(0, first)], acc);
    for (let i = first; i < copies.length; i += CHUNK) await commit(copies.slice(i, i + CHUNK), acc);
    return true;
  },

  async changePassword(acc, newPw, curPw) {
    const t = await freshToken(acc, curPw);
    const d = await authCall('accounts:update', { idToken: t.token, password: PW_PREFIX + newPw, returnSecureToken: true }, acc);
    adoptAuth(acc, d);
    return true;
  },

  async getRaw(acc) {
    const d = (await batchGet([`raw/${acc.id}`], acc)).get(`raw/${acc.id}`);
    return d ? parseJSON(docData(d).data) : null;
  },

  async putRaw(acc, raw) {
    await commit([{ update: { name: docName(`raw/${acc.id}`), fields: { data: S(JSON.stringify(raw)), updatedAt: T(now()) } } }], acc);
    return true;
  },

  async joinRoom(acc, rid) {
    if (!isId(rid)) return false;
    // 모임·참여 여부·내 프로필을 batchGet 한 번에
    const docs = await batchGet([`rooms/${rid}`, memberPath(rid, acc.id), `profiles/${acc.id}`]);
    if (!docs.has(`rooms/${rid}`)) return false;
    const pd = docs.get(`profiles/${acc.id}`);
    const cur = pd ? profileOf(pd) : null;
    if (!cur || cur.owner !== acc.uid) throw fail('not_found', '저장된 결을 찾지 못했어요.');
    const joined = docs.has(memberPath(rid, acc.id));
    if (joined && cur.rooms.includes(rid)) return true; // 이미 참여
    if (!cur.rooms.includes(rid) && cur.rooms.length >= LIMITS.rooms) throw fail('too_many_rooms');
    const t = now();
    const writes = [
      { update: { name: docName(`profiles/${acc.id}`), fields: { updatedAt: T(t) } }, updateMask: { fieldPaths: ['updatedAt'] },
        updateTransforms: [{ fieldPath: 'rooms', appendMissingElements: { values: [S(rid)] } }], currentDocument: { exists: true } },
      joined
        ? { update: { name: docName(memberPath(rid, acc.id)), fields: { nickname: S(cur.nickname), card: S(cur.card) } }, updateMask: { fieldPaths: ['nickname', 'card'] }, currentDocument: { exists: true } }
        : { update: { name: docName(memberPath(rid, acc.id)), fields: { nickname: S(cur.nickname), card: S(cur.card), joinedAt: T(t) } }, currentDocument: { exists: false } },
    ];
    await commit(writes, acc);
    return true;
  },

  async leaveRoom(acc, rid) {
    if (!isId(rid)) return false;
    await commit([
      { delete: docName(memberPath(rid, acc.id)) },
      { update: { name: docName(`profiles/${acc.id}`), fields: { updatedAt: T(now()) } }, updateMask: { fieldPaths: ['updatedAt'] },
        updateTransforms: [{ fieldPath: 'rooms', removeAllFromArray: { values: [S(rid)] } }], currentDocument: { exists: true } },
    ], acc);
    return true;
  },

  async myRooms(acc) {
    const cur = await readProfile(acc.id);
    if (!cur) return [];
    const docs = await batchGet(cur.rooms.map((rid) => `rooms/${rid}`));
    return cur.rooms.slice().reverse().filter((rid) => docs.has(`rooms/${rid}`)).map((rid) => ({ id: rid, name: docData(docs.get(`rooms/${rid}`)).name }));
  },

  async deleteMe(acc, password) {
    // 로그인 계정 지우기는 '방금 로그인'이 필요하다 → 데이터를 지우기 전에 먼저 확인 (계정만 남는 일 막기)
    const t = await freshToken(acc, password);
    const docs = await batchGet([`profiles/${acc.id}`, `accounts/${acc.uid}`], acc);
    const pd = docs.get(`profiles/${acc.id}`);
    const cur = pd ? profileOf(pd) : null;
    const tail = docs.has(`accounts/${acc.uid}`) ? [{ delete: docName(`accounts/${acc.uid}`) }] : [];
    if (cur && cur.owner === acc.uid) {
      const dels = cur.rooms.map((rid) => ({ delete: docName(memberPath(rid, acc.id)) }));
      for (let i = 0; i < dels.length; i += CHUNK) await commit(dels.slice(i, i + CHUNK), acc);
      await commit([{ delete: docName(`raw/${acc.id}`) }, { delete: docName(`profiles/${acc.id}`) }, ...tail], acc);
    } else {
      await commit(tail, acc);
    }
    try { await authCall('accounts:delete', { idToken: t.token }); } catch { /* 결과는 이미 지워짐. 남은 계정은 같은 비밀번호로 다시 만들 때 이어 쓴다 */ }
    tokens.delete(acc.uid);
    return true;
  },
};

const backend = mode === 'remote' ? fb : local;

// =====================================================================
// 예전 결(v1: '내 열쇠' 방식) 옮기기 — 응답을 그대로 가져와서 다시 검사하지 않게
//  - v1 기기에는 localStorage 'gyeol.me' / 'gyeol.keys' 에 {id, secret} 가 남아 있다. 복구 링크(#/restore/아이디.열쇠)도 같은 값.
//  - v1 로그인 = '아이디@gyeol.example.com' + 열쇠. 이 로그인으로 예전 원자료를 읽고(규칙의 legacyOwner),
//    새 결(이름+생년월일+비밀번호)을 만든 뒤, 예전 문서와 예전 로그인 계정을 지운다.
// =====================================================================
const K_LEGACY_ME = 'gyeol.me';
const K_LEGACY_KEYS = 'gyeol.keys';
const legacyEmail = (id) => `${id}@${EMAIL_DOMAIN}`;
const okLegacy = (k) => k && isId(k.id) && typeof k.secret === 'string' && k.secret.length >= 8;

/** 이 기기에 남은 예전 열쇠들 → [{ id, secret, nickname }] (원격 모드에서만) */
export function legacyKeys() {
  if (mode !== 'remote') return [];
  const out = new Map();
  const keys = readJSON(K_LEGACY_KEYS, []);
  for (const k of [readJSON(K_LEGACY_ME, null), ...(Array.isArray(keys) ? keys : [])]) {
    if (okLegacy(k) && !out.has(k.id)) out.set(k.id, { id: k.id, secret: k.secret, nickname: typeof k.nickname === 'string' ? k.nickname : '' });
  }
  return [...out.values()];
}
/** 복구 링크로 받은 예전 열쇠를 이 기기에 적어 둔다 */
export function addLegacyKey({ id, secret, nickname = '' }) {
  if (!okLegacy({ id, secret })) return false;
  const keys = readJSON(K_LEGACY_KEYS, []);
  const list = (Array.isArray(keys) ? keys : []).filter((k) => k && k.id !== id);
  ls.set(K_LEGACY_KEYS, JSON.stringify([{ id, secret, nickname }, ...list].slice(0, 12)));
  return true;
}
export function forgetLegacyKey(id) {
  const keys = readJSON(K_LEGACY_KEYS, []);
  ls.set(K_LEGACY_KEYS, JSON.stringify((Array.isArray(keys) ? keys : []).filter((k) => k && k.id !== id)));
  const me = readJSON(K_LEGACY_ME, null);
  if (me && me.id === id) ls.del(K_LEGACY_ME);
}

async function legacyOpen(key) {
  if (mode !== 'remote') throw fail('legacy_gone');
  let d;
  try { d = await authCall('accounts:signInWithPassword', { email: legacyEmail(key.id), password: key.secret, returnSecureToken: true }); }
  catch (e) { throw e.code === 'bad_login' ? fail('legacy_gone') : e; }
  const r = await http(withKey(`${FS_BASE}:batchGet`), { method: 'POST', token: d.idToken, body: { documents: [docName(`profiles/${key.id}`), docName(`raw/${key.id}`)] } });
  if (!r.ok) throw fsError(r);
  const docs = new Map();
  for (const x of Array.isArray(r.data) ? r.data : []) if (x && x.found) docs.set(relPath(x.found.name), x.found);
  const pd = docs.get(`profiles/${key.id}`);
  const rd = docs.get(`raw/${key.id}`);
  const prof = pd ? profileOf(pd) : null;
  const raw = rd ? parseJSON(docData(rd).data) : null;
  return { token: d.idToken, prof, card: prof ? parseJSON(prof.card) : null, raw };
}

/** 예전 결 미리 보기 → { id, nickname, birth, birthKey, rooms, ready } */
export async function legacyPeek(key) {
  const o = await legacyOpen(key);
  if (!o.prof) throw fail('legacy_gone');
  const birth = o.raw && o.raw.birth ? o.raw.birth : null;
  return {
    id: key.id,
    nickname: o.prof.nickname || key.nickname || '',
    birth,
    birthKey: birthKeyOf(birth),
    rooms: o.prof.rooms.length,
    ready: !!(o.raw && o.raw.answers && Object.keys(o.raw.answers).length && birth),
  };
}

/**
 * 예전 결을 새 결로 옮긴다 → { id }
 * rebuild(raw, nickname, createdAt) → { card, raw } : 응답으로 카드를 새로 계산하는 함수(app이 넘겨준다)
 */
export async function moveLegacy({ key, password, rebuild }) {
  const pw = cleanPassword(password);
  const o = await legacyOpen(key);
  if (!o.prof) throw fail('legacy_gone');
  if (!o.raw || !o.raw.answers || !o.raw.birth) throw fail('legacy_empty');
  const name = cleanName(o.prof.nickname || key.nickname);
  const built = rebuild(o.raw, name, o.card && o.card.createdAt);
  if (!built || !built.card) throw fail('legacy_empty');
  let made;
  try { made = await createProfile({ name, birthKey: birthKeyOf(o.raw.birth), password: pw, card: built.card, raw: built.raw }); }
  catch (e) { throw e.code === 'exists' ? fail('exists', MSG.exists_moved) : e; }
  // 예전에 들어가 있던 모임에 새 결로 다시 참여
  for (const rid of o.prof.rooms) { try { await joinRoom(rid); } catch (e) { console.warn('모임 다시 참여 실패', rid, e); } }
  // 예전 문서·예전 로그인 지우기 (실패해도 새 결은 이미 만들어졌으니 넘어간다)
  try {
    const dels = [...o.prof.rooms.map((rid) => ({ delete: docName(memberPath(rid, key.id)) })), { delete: docName(`raw/${key.id}`) }, { delete: docName(`profiles/${key.id}`) }];
    for (let i = 0; i < dels.length; i += CHUNK) {
      const r = await http(withKey(`${FS_BASE}:commit`), { method: 'POST', token: o.token, body: { writes: dels.slice(i, i + CHUNK) } });
      if (!r.ok) throw fsError(r);
    }
    await authCall('accounts:delete', { idToken: o.token });
  } catch (e) { console.warn('예전 결 정리 실패', e); }
  forgetLegacyKey(key.id);
  profileCache.delete(key.id);
  roomCache.clear();
  return { id: made.id };
}

// =====================================================================
// 공개 인터페이스
// =====================================================================
export async function createRoom(name) {
  return backend.createRoom(checkRoomName(name));
}

/** 모임 + 참여자 카드. opts.fresh=true면 캐시 무시 */
export async function getRoom(id, opts = {}) {
  if (!id) return null;
  const c = roomCache.get(id);
  if (!opts.fresh && c && Date.now() - c.at < ROOM_TTL) return c.data;
  const data = await backend.getRoom(id);
  if (data) {
    (data.members || []).forEach(cacheProfile);
    roomCache.set(id, { at: Date.now(), data });
  }
  return data;
}

/** 새 결 만들기 → { id }. 같은 이름+생년월일이 이미 있으면 StoreError('exists') */
export async function createProfile({ name, birthKey, password, card, raw } = {}) {
  const nm = cleanName(name);
  const bk = cleanBirthKey(birthKey);
  const pw = cleanPassword(password);
  const c = withName(card, nm);
  checkPayload(c, raw);
  const key = await loginKey(nm, bk);
  const { entry, profile } = await backend.createProfile({ name: nm, key, pw, card: c, raw: raw ?? null });
  rememberAccount(entry);
  cacheProfile(profile);
  rawCache = { id: entry.id, data: raw ?? null };
  return { id: entry.id };
}

/** 불러오기 (이름 + 생년월일 + 비밀번호) → { id, name }. 실패: 'bad_login' | 'too_many' | 'not_found' */
export async function login({ name, birthKey, password } = {}) {
  const nm = cleanName(name);
  const bk = cleanBirthKey(birthKey);
  const pw = String(password ?? '').normalize('NFC');
  if ([...pw].length < LIMITS.passwordMin || pw.length > LIMITS.passwordMax) throw fail('bad_login');
  const key = await loginKey(nm, bk);
  const { entry, profile } = await backend.login({ key, pw });
  rememberAccount(entry);
  cacheProfile(profile);
  return { id: entry.id, name: entry.name };
}

/**
 * 내 결 고치기 → true. 이름·생년월일이 바뀌면 로그인 이메일도 바꾼다(충돌 시 'exists').
 * birthKey를 안 주면 raw.birth에서 만든다. password(지금 비밀번호, 선택)를 주면 로그인 이메일을 바꾸기 전에
 * 다시 로그인한다 — 마지막 로그인이 몇 분 지났으면 이게 없을 때 'need_password'.
 */
export async function updateProfile({ name, birthKey, card, raw, password } = {}) {
  const acc = requireAccount();
  const nm = cleanName(name ?? acc.name);
  const c = withName(card, nm);
  checkPayload(c, raw);
  const bk = birthKey != null && birthKey !== '' ? cleanBirthKey(birthKey) : birthKeyOf(raw && raw.birth);
  if (!bk && normName(nm) !== normName(acc.name)) throw fail('invalid_birth', MSG.need_birth);
  const key = bk ? await loginKey(nm, bk) : null;
  await backend.updateProfile(acc, { name: nm, key, card: c, raw: raw ?? null, password: optPassword(password) });
  patchAccount(acc.uid, { name: nm });
  cacheProfile({ id: acc.id, nickname: nm, card: c });
  if (raw != null) rawCache = { id: acc.id, data: raw };
  roomCache.clear();
  return true;
}

/** 비밀번호 바꾸기 → true. currentPassword(선택): 마지막 로그인이 몇 분 지났으면 필요('need_password') */
export async function changePassword(newPassword, currentPassword) {
  const acc = requireAccount();
  const pw = cleanPassword(newPassword);
  await backend.changePassword(acc, pw, optPassword(currentPassword));
  return true;
}

export async function getProfile(id) {
  if (!id) return null;
  if (profileCache.has(id)) return profileCache.get(id);
  const [p] = await backend.getProfiles([id]);
  if (p) cacheProfile(p);
  return p ? profileCache.get(id) : null;
}

export async function getProfiles(ids) {
  const want = [...new Set((ids || []).filter(Boolean))];
  const missing = want.filter((id) => !profileCache.has(id));
  if (missing.length) (await backend.getProfiles(missing)).forEach(cacheProfile);
  return want.map((id) => profileCache.get(id)).filter(Boolean);
}

/** 내 원자료 (본인만) */
export async function getRaw() {
  const acc = requireAccount();
  if (rawCache && rawCache.id === acc.id) return rawCache.data;
  const data = await backend.getRaw(acc);
  if (data != null) rawCache = { id: acc.id, data };
  return data;
}

/** 원자료에 한 덩어리 붙이기(예: 미래 엿보기 맞춤 질문 답 raw.future). 본인만 */
export async function patchRaw(patch) {
  const acc = requireAccount();
  const cur = (await getRaw()) || {};
  const next = { ...cur, ...patch };
  if (byteLen(next) > LIMITS.rawBytes) throw fail('raw_too_large');
  await backend.putRaw(acc, next);
  rawCache = { id: acc.id, data: next };
  return next;
}

export async function joinRoom(roomId) {
  const acc = requireAccount();
  const ok = await backend.joinRoom(acc, roomId);
  roomCache.delete(roomId);
  return !!ok;
}

export async function leaveRoom(roomId) {
  const acc = requireAccount();
  const ok = await backend.leaveRoom(acc, roomId);
  roomCache.delete(roomId);
  return !!ok;
}

export async function myRooms() {
  const acc = currentAccount();
  if (!acc) return [];
  const list = await backend.myRooms(acc);
  return Array.isArray(list) ? list : [];
}

/** 내 결 완전히 지우기 (모임에서도 빠지고 로그인 계정도 지움) → true. password(선택): 'need_password'일 때 */
export async function deleteMe(password) {
  const acc = requireAccount();
  await backend.deleteMe(acc, optPassword(password));
  profileCache.delete(acc.id);
  roomCache.clear();
  forgetAccount(acc.id);
  return true;
}

export default {
  mode, LIMITS, StoreError, clearCache, me, knownAccounts, switchTo, signOut, forgetAccount, birthKeyOf,
  createProfile, login, updateProfile, changePassword, getProfile, getProfiles, getRaw, patchRaw,
  createRoom, getRoom, joinRoom, leaveRoom, myRooms, deleteMe,
  legacyKeys, addLegacyKey, forgetLegacyKey, legacyPeek, moveLegacy,
};
