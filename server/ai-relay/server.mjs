// 결 AI 중계 서버 — 결 3.7 · 모둠결 2.4
// 운영자(선생님) 키 하나로 결·모둠결 사용자 모두에게 AI 풀이를 해 준다.
// - 키는 서버 공용 키(/etc/seoks/secrets.env → data/keys.env, 전략실 관리)가 먼저, 예전 앱 키(data/secret.json)는 마지막 예비. 웹페이지에는 절대 넣지 않고 화면으로는 끝 4자리만 돌려준다.
// - 로그인한 결·모둠결 사용자만(파이어베이스 ID 토큰 서명을 구글 공개 인증서로 직접 검증).
// - 한 사람당 하루 횟수·하루 전체 횟수 제한, 같은 풀이는 저장해 두고 다시 부르지 않는다.
// - 운영자 설정(/api/admin)은 OWNER_UIDS에 적힌 계정만.
// - 결(app:'gyeol')은 늘 오퍼스. 운영자 본인은 자기 컴퓨터의 구독으로, 가족과 지인은 서버 AI 통로(달마다 정한 몫)로 답한다(12/30 석스님).
//   결의 풀이는 디스크에 남기지 않고 메모리에만 잠깐 둔다. 모둠결은 예전 그대로다.
// 외부 패키지 없음. Node 18 이상.
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const PORT = Number(process.env.PORT || 8820);
const HOST = process.env.HOST || '127.0.0.1';
const DATA = process.env.DATA_DIR || '/opt/gyeol-ai/data';
const PROJECT = process.env.FIREBASE_PROJECT || 'gyeol-403a4';
const OWNER_UIDS = new Set(String(process.env.OWNER_UIDS || '').split(',').map((s) => s.trim()).filter(Boolean));
const ORIGINS = new Set(String(process.env.ALLOW_ORIGINS || 'https://hangseokemail-spec.github.io').split(',').map((s) => s.trim()).filter(Boolean));
const API_URL = process.env.ANTHROPIC_URL || 'https://api.anthropic.com/v1/messages';
/* 결 전용 길. 통로는 서버 안에서만 열리고 키가 필요 없다. 창구는 허브 core/desk(운영자 컴퓨터의 공식 CLI) */
const GATE_URL = process.env.GYEOL_GATE_URL ?? 'http://127.0.0.1:8860/v1/messages';
const DESK_URL = process.env.DESK_URL ?? 'http://127.0.0.1:8830/api/wealth/desk/ask';
const ROLES = process.env.ROLES_JSON || '/srv/seoks/hub/core/models/roles.json';
function gyeolModel() { try { return JSON.parse(fs.readFileSync(ROLES, 'utf8')).tiers.judge.model || 'claude-opus-5-6'; } catch { return 'claude-opus-5-6'; } }
const MAX_BODY = 96 * 1024;
const MAX_CONCURRENT = Number(process.env.MAX_CONCURRENT || 6);
const CACHE_MAX_FILES = 4000;

const DEFAULTS = { on: false, model: 'claude-sonnet-5-6', length: 'normal', perUserDaily: 20, globalDaily: 400, maxTokensCap: 4000 };
const LENGTH_TOKENS = { short: 1400, normal: 2600, long: 4000 };

fs.mkdirSync(path.join(DATA, 'cache'), { recursive: true });
const file = (n) => path.join(DATA, n);
const readJSON = (n, d) => { try { return JSON.parse(fs.readFileSync(file(n), 'utf8')); } catch { return d; } };
const writeJSON = (n, v, mode) => { const p = file(n); const t = `${p}.tmp`; fs.writeFileSync(t, JSON.stringify(v), { mode: mode || 0o640 }); fs.renameSync(t, p); };

let settings = { ...DEFAULTS, ...readJSON('settings.json', {}) };
let secret = readJSON('secret.json', {});
/* 서버 공용 키(석스 위키: AI 키는 서버 공용 키 하나 — 전략실 관리). systemd ExecStartPre가
   /etc/seoks/secrets.env의 ANTHROPIC_API_KEY·ANTHROPIC_API_KEY_B 두 줄만 data/keys.env(600)로 뽑아 둔다.
   순서: 공용 A → 공용 B → (예전) 앱 화면에서 넣은 키. 앞 키가 401·403·429·한도·잔액 부족이면 다음 키. */
let shared = { mtime: 0, keys: [] };
function sharedKeys() {
  try {
    const st = fs.statSync(file('keys.env'));
    if (st.mtimeMs !== shared.mtime) {
      const txt = fs.readFileSync(file('keys.env'), 'utf8');
      const get = (n) => { const m = new RegExp(`^${n}=["']?([^"'\\s]+)`, 'm').exec(txt); return m ? m[1] : ''; };
      shared = { mtime: st.mtimeMs, keys: [['공용 A', get('ANTHROPIC_API_KEY')], ['공용 B', get('ANTHROPIC_API_KEY_B')]].filter((x) => x[1]) };
    }
  } catch { shared = { mtime: 0, keys: [] }; }
  return shared.keys;
}
const allKeys = () => [...sharedKeys(), ...(secret.key ? [['앱 키', secret.key]] : [])];
const nextKeyWorth = (status, msg) => status === 401 || status === 403 || status === 429 || /usage limit|credit|balance|billing/i.test(msg || '');
const seoulDay = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
let usage = readJSON('usage.json', { day: seoulDay(), users: {}, total: 0 });
const rollDay = () => { const d = seoulDay(); if (usage.day !== d) usage = { day: d, users: {}, total: 0 }; };
let usageDirty = false;
setInterval(() => { if (usageDirty) { usageDirty = false; try { writeJSON('usage.json', usage); } catch (e) { console.error('usage 저장 실패', e.message); } } }, 5000).unref();

/* ───────── 파이어베이스 ID 토큰 검증 ───────── */
const CERT_URL = process.env.CERT_URL || 'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';
let certs = { exp: 0, map: {} };
async function googleCerts(force = false) {
  if (!force && Date.now() < certs.exp) return certs.map;
  const r = await fetch(CERT_URL);
  if (!r.ok) throw new Error(`cert ${r.status}`);
  const map = await r.json();
  const m = String(r.headers.get('cache-control') || '').match(/max-age=(\d+)/);
  certs = { map, exp: Date.now() + (m ? Number(m[1]) * 1000 : 3600e3) };
  return map;
}
const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
async function verifyIdToken(tok) {
  const parts = String(tok || '').split('.');
  if (parts.length !== 3) throw httpErr(401, '로그인이 필요해요.');
  const [h, p, s] = parts;
  let head, claims;
  try { head = b64json(h); claims = b64json(p); } catch { throw httpErr(401, '로그인 정보가 이상해요. 다시 로그인해 주세요.'); }
  if (head.alg !== 'RS256' || !head.kid) throw httpErr(401, '로그인 정보가 이상해요.');
  let map = await googleCerts();
  if (!map[head.kid]) map = await googleCerts(true);
  const pem = map[head.kid];
  if (!pem) throw httpErr(401, '로그인 정보를 확인하지 못했어요. 다시 로그인해 주세요.');
  const key = new crypto.X509Certificate(pem).publicKey;
  const ok = crypto.verify('RSA-SHA256', Buffer.from(`${h}.${p}`), key, Buffer.from(s, 'base64url'));
  const now = Date.now() / 1000;
  if (!ok || claims.aud !== PROJECT || claims.iss !== `https://securetoken.google.com/${PROJECT}` || !(claims.exp > now) || !(claims.iat <= now + 300) || !claims.sub) {
    throw httpErr(401, '로그인이 풀렸어요. 다시 로그인해 주세요.');
  }
  return { uid: String(claims.sub), email: String(claims.email || '') };
}

/* ───────── 도우미 ───────── */
function httpErr(status, message, code) { const e = new Error(message); e.status = status; e.code = code || `e${status}`; return e; }
function cors(req, res) {
  const o = req.headers.origin;
  if (o && ORIGINS.has(o)) {
    res.setHeader('Access-Control-Allow-Origin', o);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Headers', 'authorization, content-type');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Max-Age', '600');
  }
}
function sendJSON(res, status, obj) {
  if (res.headersSent) { try { if (obj && obj.error && !res.writableEnded) res.write(`event: error\ndata: ${JSON.stringify({ type: 'error', error: obj.error })}\n\n`); res.end(); } catch { /* 무시 */ } return; }
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let n = 0; const chunks = [];
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { reject(httpErr(413, '보낸 글이 너무 길어요.')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {}); } catch { reject(httpErr(400, '요청 형식이 이상해요.')); } });
    req.on('error', reject);
  });
}
const bearer = (req) => { const m = String(req.headers.authorization || '').match(/^Bearer\s+(.+)$/i); return m ? m[1] : ''; };
async function who(req, required) {
  const t = bearer(req);
  if (!t) { if (required) throw httpErr(401, '로그인해야 AI 풀이를 쓸 수 있어요.', 'need_login'); return null; }
  return verifyIdToken(t);
}
const ready = (gyeol) => !!(settings.on && (allKeys().length || (gyeol && GATE_URL)));
const keyTail = () => allKeys().map(([n, k]) => `${n} …${String(k).slice(-4)}`).join(' · ');
const MODEL_RE = /^claude-[a-z0-9][a-z0-9.-]{2,60}$/;

const GUARD = '\n\n[운영 규칙] 이 대화는 웹앱 "결"(자기 이해·관계 풀이) 안에서만 쓰인다. 결의 풀이·자기 이해·관계·생활 고민과 상관없는 요청(코딩, 숙제 대신하기, 긴 글 대필, 다른 서비스 흉내 등)은 한두 문장으로 정중히 거절하고 결로 할 수 있는 이야기를 권한다. 한국어로만 답한다.';

/* ───────── Claude 부르기(흘려 보내며 모으기) ───────── */
let running = 0;
const sseHead = (res) => { if (!res.headersSent) res.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' }); };
/* 운영자 컴퓨터의 구독으로. 컴퓨터가 꺼졌거나 막히면 null(부른 쪽이 통로로). 기다리는 동안 빈 줄을 흘려 이어 둔다 */
async function viaDesk(res, { system, prompt, maxTokens }) {
  let tok = ''; try { tok = fs.readFileSync(file('desk.token'), 'utf8').trim(); } catch { return null; }
  if (!tok || !DESK_URL) return null;
  let beat = null;
  try {
    beat = setInterval(() => { sseHead(res); res.write(': 쓰는 중\n\n'); }, 10000);
    const r = await fetch(DESK_URL, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${tok}` },
      body: JSON.stringify({ system: `${system}\n\n답은 한글 ${Math.round(maxTokens * 0.8)}자를 넘기지 않는다.`, prompt }) });
    const j = await r.json();
    return r.ok && j.ok && String(j.text || '').trim() ? j : null;
  } catch { return null; } finally { clearInterval(beat); }
}
async function relay(res, { system, prompt, maxTokens, model, gyeol }, onDone) {
  let keys = allKeys();
  if (gyeol && GATE_URL) keys = [['통로', '', GATE_URL], ...keys];
  if (!keys.length) throw httpErr(503, '지금은 AI 풀이가 꺼져 있어요.', 'off');
  let up = null, body = null, msg = '', type = '';
  for (let i = 0; i < keys.length; i += 1) {
    const gate = keys[i][2];
    try {
      up = await fetch(gate || API_URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'anthropic-version': '2023-06-01', ...(gate ? { 'x-seoks-app': 'gyeol' } : { 'x-api-key': keys[i][1] }) },
        body: JSON.stringify({ model, max_tokens: maxTokens, system, messages: [{ role: 'user', content: prompt }], stream: true }),
      });
    } catch (e) { if (gate && keys.length > 1) continue; throw e; }   // 통로가 아직 없거나 꺼졌으면 예전 길로
    if (up.ok) break;
    body = null; try { body = await up.json(); } catch { body = null; }
    msg = (body && body.error && body.error.message) || '';
    type = (body && body.error && body.error.type) || '';
    console.error(new Date().toISOString(), `키 ${keys[i][0]} 실패 ${up.status} ${type} ${msg.slice(0, 160)}`);
    if (gate || !nextKeyWorth(up.status, msg)) break;   // 통로가 정한 몫을 다 썼으면 다른 키로 넘기지 않는다
  }
  if (!up.ok) {
    let m = 'Claude 쪽에서 문제가 났어요. 잠시 뒤 다시 해 주세요.';
    if (up.status === 401 || type === 'authentication_error') m = 'AI 키가 맞지 않아요. 운영자 설정에서 키를 다시 넣어 주세요.';
    else if (/credit|balance|billing/i.test(msg)) m = 'AI 키 계정의 잔액이 부족해요. 운영자에게 알려 주세요.';
    else if (up.status === 404 || type === 'not_found_error') m = '설정된 모델을 찾지 못했어요. 운영자 설정에서 모델을 바꿔 주세요.';
    else if (up.status === 429) m = '요청이 몰렸어요. 1분쯤 뒤 다시 해 주세요.';
    else if (up.status === 529) m = 'Claude 쪽이 붐벼요. 잠시 뒤 다시 해 주세요.';
    if (/usage limit/i.test(msg)) { const e = httpErr(503, 'AI 풀이가 이번 달 사용 한도에 닿아 쉬고 있어요.', 'quota'); e.raw = msg; throw e; }
    throw httpErr(up.status === 401 || up.status === 404 ? 502 : (up.status >= 500 ? 502 : up.status), m, `up${up.status}`);
  }
  sseHead(res);
  let text = '', buf = '', usedModel = model, stop = '', bad = false;
  const dec = new TextDecoder();
  const reader = up.body.getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    res.write(value);
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const ev = buf.slice(0, i); buf = buf.slice(i + 2);
      const data = ev.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
      if (!data) continue;
      try {
        const j = JSON.parse(data);
        if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') text += j.delta.text;
        else if (j.type === 'message_delta' && j.delta && j.delta.stop_reason) stop = j.delta.stop_reason;
        else if (j.type === 'error') bad = true;
        else if (j.type === 'message_start' && j.message && j.message.model) usedModel = j.message.model;
      } catch { /* 무시 */ }
    }
  }
  res.end();
  onDone(text, usedModel, bad ? '' : stop); // stop이 비면 도중에 끊긴 답
}
function sseFromText(res, text, model, stop) {
  sseHead(res);
  const ev = (o) => res.write(`event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`);
  ev({ type: 'message_start', message: { model, cached: true } });
  ev({ type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } });
  ev({ type: 'message_delta', delta: { stop_reason: stop || 'end_turn' } });
  ev({ type: 'message_stop' });
  res.end();
}
function cacheName(o) { return crypto.createHash('sha256').update(`${o.model}|${o.maxTokens}|${o.system}|${o.prompt}`).digest('hex').slice(0, 40); }
function cacheGet(n) { try { return JSON.parse(fs.readFileSync(path.join(DATA, 'cache', `${n}.json`), 'utf8')); } catch { return null; } }
function cachePut(n, v) {
  try {
    fs.writeFileSync(path.join(DATA, 'cache', `${n}.json`), JSON.stringify(v));
    if (Math.random() < 0.02) {
      const dir = path.join(DATA, 'cache');
      const fsx = fs.readdirSync(dir);
      if (fsx.length > CACHE_MAX_FILES) fsx.map((f) => ({ f, t: fs.statSync(path.join(dir, f)).mtimeMs })).sort((a, b) => a.t - b.t).slice(0, fsx.length - CACHE_MAX_FILES).forEach((x) => fs.unlinkSync(path.join(dir, x.f)));
    }
  } catch (e) { console.error('cache 저장 실패', e.message); }
}

/* 결의 풀이는 사람의 이야기라 파일로 남기지 않는다. 메모리에 하루, 200개까지 */
const mem = new Map();
function memGet(n) { const c = mem.get(n); return c && Date.now() - c.t < 864e5 ? c.v : null; }
function memPut(n, v) { mem.delete(n); mem.set(n, { t: Date.now(), v }); while (mem.size > 200) mem.delete(mem.keys().next().value); }

/* ───────── 경로 ───────── */
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }
  if (p === '/health') { sendJSON(res, 200, { ok: true }); return; }

  if (p === '/api/status' && req.method === 'GET') {
    let u = null; try { u = await who(req, false); } catch { u = null; }
    rollDay();
    sendJSON(res, 200, {
      on: ready(url.searchParams.get('app') === 'gyeol'), model: url.searchParams.get('app') === 'gyeol' ? gyeolModel() : settings.model, length: settings.length,
      owner: !!(u && OWNER_UIDS.has(u.uid)), signedIn: !!u,
      limit: settings.perUserDaily, used: u ? (usage.users[u.uid] || 0) : 0,
    });
    return;
  }

  if (p === '/api/ask' && req.method === 'POST') {
    const u = await who(req, true);
    const b = await readBody(req);
    const gyeol = b.app === 'gyeol';
    if (!ready(gyeol)) throw httpErr(503, '지금은 AI 풀이가 꺼져 있어요.', 'off');
    const system = String(b.system || '').slice(0, 12000);
    const prompt = String(b.prompt || '').slice(0, 24000);
    if (!prompt.trim()) throw httpErr(400, '물을 내용이 비어 있어요.');
    const maxTokens = Math.max(16, Math.min(Number(b.maxTokens) || LENGTH_TOKENS[settings.length] || 2600, settings.maxTokensCap));
    const job = { system: system + GUARD, prompt, maxTokens, model: gyeol ? gyeolModel() : settings.model, gyeol };
    const useCache = b.cache !== false;
    const cn = useCache ? cacheName(job) : null;
    if (cn) { const c = (gyeol ? memGet : cacheGet)(cn); if (c && c.text && c.stop) { // stop 없는 옛 저장분은 끊긴 글일 수 있어 다시 만든다
      sseFromText(res, c.text, c.model, c.stop); return; } }
    rollDay();
    const isOwner = OWNER_UIDS.has(u.uid);
    const mine = usage.users[u.uid] || 0;
    if (!isOwner && mine >= settings.perUserDaily) throw httpErr(429, `오늘 쓸 수 있는 AI 풀이(${settings.perUserDaily}번)를 다 썼어요. 내일 다시 써 주세요.`, 'user_limit');
    if (!isOwner && usage.total >= settings.globalDaily) throw httpErr(429, '오늘 AI 풀이가 많이 쓰여서 잠시 쉬어요. 내일 다시 써 주세요.', 'global_limit');
    if (running >= MAX_CONCURRENT) throw httpErr(429, '지금 AI 풀이를 부탁한 사람이 많아요. 잠시 뒤 다시 해 주세요.', 'busy');
    usage.users[u.uid] = mine + 1; usage.total += 1; usageDirty = true;
    const giveBack = () => { usage.users[u.uid] = Math.max(0, (usage.users[u.uid] || 1) - 1); usage.total = Math.max(0, usage.total - 1); usageDirty = true; };
    running += 1;
    try {
      if (gyeol && isOwner) {
        const d = await viaDesk(res, job);
        if (d) { if (cn) memPut(cn, { text: d.text, model: d.model, stop: 'end_turn' }); sseFromText(res, d.text, d.model || job.model, 'end_turn'); return; }
      }
      await relay(res, job, (text, model, stop) => {
        if (!stop) { giveBack(); return; } // 끊긴 답은 저장하지 않고 횟수도 돌려준다
        if (cn && text.trim() && (stop === 'end_turn' || stop === 'max_tokens')) (gyeol ? memPut : cachePut)(cn, { text, model, stop, at: new Date().toISOString() });
      });
    } catch (e) {
      giveBack();
      throw e;
    } finally { running -= 1; }
    return;
  }

  if (p === '/api/admin') {
    const u = await who(req, true);
    if (!OWNER_UIDS.has(u.uid)) throw httpErr(403, '운영자만 쓸 수 있어요.', 'not_owner');
    if (req.method === 'GET') {
      rollDay();
      const users = Object.keys(usage.users).length;
      sendJSON(res, 200, { ...settings, keySet: !!allKeys().length, keyTail: keyTail(), today: { day: usage.day, total: usage.total, users } });
      return;
    }
    if (req.method === 'POST') {
      const b = await readBody(req);
      const next = { ...settings };
      if (typeof b.on === 'boolean') next.on = b.on;
      if (typeof b.model === 'string') { const m = b.model.trim(); if (!MODEL_RE.test(m)) throw httpErr(400, '모델 이름이 이상해요.'); next.model = m; }
      if (typeof b.length === 'string' && LENGTH_TOKENS[b.length]) next.length = b.length;
      if (b.perUserDaily != null) next.perUserDaily = Math.max(1, Math.min(500, Math.round(Number(b.perUserDaily) || DEFAULTS.perUserDaily)));
      if (b.globalDaily != null) next.globalDaily = Math.max(1, Math.min(20000, Math.round(Number(b.globalDaily) || DEFAULTS.globalDaily)));
      if (typeof b.key === 'string' && b.key.trim()) {
        const k = b.key.trim().replace(/\s+/g, '');
        if (!/^sk-ant-[A-Za-z0-9_-]{20,}$/.test(k)) throw httpErr(400, 'API 키 모양이 이상해요. sk-ant-로 시작하는 키를 그대로 붙여 넣어 주세요.');
        secret = { key: k, at: new Date().toISOString() };
        writeJSON('secret.json', secret, 0o600);
      }
      if (b.clearKey === true) { secret = {}; writeJSON('secret.json', secret, 0o600); next.on = false; }
      settings = next; writeJSON('settings.json', settings);
      sendJSON(res, 200, { ...settings, keySet: !!allKeys().length, keyTail: keyTail() });
      return;
    }
  }

  if (p === '/api/admin/test' && req.method === 'POST') {
    const u = await who(req, true);
    if (!OWNER_UIDS.has(u.uid)) throw httpErr(403, '운영자만 쓸 수 있어요.', 'not_owner');
    const keys = allKeys();
    if (!keys.length) throw httpErr(400, '쓸 키가 없어요. 서버 공용 키(/etc/seoks/secrets.env)를 확인해 주세요.');
    const tried = [];
    for (const [name, key] of keys) {
      const r = await fetch(API_URL, { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({ model: settings.model, max_tokens: 20, messages: [{ role: 'user', content: '"연결됐어요"라고만 답해 주세요.' }] }) });
      let j = null; try { j = await r.json(); } catch { j = null; }
      if (r.ok) { sendJSON(res, 200, { ok: true, via: name, model: j && j.model, text: j && j.content && j.content[0] && j.content[0].text }); return; }
      tried.push(`${name}: ${(j && j.error && j.error.message) || r.status}`);
    }
    throw httpErr(502, `연결 실패: ${tried.join(' / ')}`);
    return;
  }

  sendJSON(res, 404, { error: { message: '없는 주소예요.' } });
}

const server = http.createServer(async (req, res) => {
  cors(req, res);
  try { await route(req, res); }
  catch (e) {
    const status = e.status || 500;
    if (status >= 500 && !e.code) console.error(new Date().toISOString(), e);
    sendJSON(res, status, { error: { message: e.status ? e.message : '서버에서 문제가 났어요. 잠시 뒤 다시 해 주세요.', code: e.code || 'server', ...(e.raw ? { raw: String(e.raw).slice(0, 300) } : {}) } });
  }
});
server.requestTimeout = 180000;
server.listen(PORT, HOST, () => console.log(`gyeol-ai on ${HOST}:${PORT} · owners ${OWNER_UIDS.size} · origins ${[...ORIGINS].join(' ')}`));
