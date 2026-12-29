// AI 풀이 (선택 기능) — 정해진 문장 위에, 그 사람 점수 조합에 맞춘 풀이를 Claude가 더 써 준다.
// - 쓰지 않으면 앱은 예전과 똑같이 동작한다. 켜는 곳: 결 '내 정보', 모둠결 선생님 첫 화면.
// - API 키는 이 기기 브라우저(localStorage)에만 둔다. 파이어베이스로 올리지 않는다.
// - 브라우저에서 Anthropic API를 바로 부른다(anthropic-dangerous-direct-browser-access 머리말).
// - 같은 자료·같은 모델·같은 분량이면 이 기기에 저장해 둔 풀이를 다시 보여 준다(요금 아끼기).
// 결과 모둠결이 같이 쓴다: 결 js/ai.js → 모둠결 modum/js/ai.js 로 그대로 복사(sync_from_gyeol.py).
// 앱마다 다른 것(저장 이름 앞머리, 버튼 모양, 시트 여는 함수)은 createAI()에 넘긴다.
import { h, rich } from './render.js';
import { hashStr, josa } from './util/text.js';

export const MODELS = [
  { id: 'claude-sonnet-5-6', label: 'Claude Sonnet 5.6', note: '깊이와 속도가 고르게 좋아요 · 추천' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', note: '가장 빠르고 요금이 적어요' },
  { id: 'claude-opus-5-6', label: 'Claude Opus 5.6', note: '가장 섬세하게 써요 · 조금 느리고 요금이 더 들어요' },
  { id: 'claude-fable-5-2', label: 'Claude Fable 5.2', note: '가장 높은 단계 모델 · 요금이 가장 많이 들어요' },
];
export const LENGTHS = {
  short: { label: '짧게', tokens: 1400, say: '핵심만 짧게. 갈래마다 두세 문장.' },
  normal: { label: '보통', tokens: 2800, say: '갈래마다 한두 문단과 짧은 목록.' },
  rich: { label: '풍성하게', tokens: 5000, say: '갈래마다 예시 장면을 넣어 넉넉하게.' },
};
const DEFAULT_MODEL = MODELS[0].id;
const API_URL = 'https://api.anthropic.com/v1/messages';
const CACHE_MAX = 60;

const CSS = `
.ai-panel{margin:30px 0 8px;padding:18px 18px 16px;border:1px solid var(--line-strong);border-radius:12px;background:color-mix(in srgb,var(--paper-2) 55%,transparent)}
.ai-q{width:100%;min-height:84px;resize:vertical;font:inherit;line-height:1.6;margin:4px 0 0}
.ai-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.ai-chip{font:inherit;font-size:13px;padding:5px 10px;border-radius:99px;border:1px solid var(--line-strong);background:transparent;color:var(--ink-2);cursor:pointer;text-align:left}
.ai-qline{font-size:14px;color:var(--ink-3);margin:16px 0 8px}
.ai-ans:empty{display:none}
.ai-panel.ai-compact{margin:12px 0 0;padding:12px 14px;border-radius:10px}
.ai-head{display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin:0 0 6px}
.ai-title{font-family:var(--serif);font-size:19px;margin:0}
.ai-compact .ai-title{font-size:16px}
.ai-badge{font-size:12px;padding:2px 8px;border-radius:99px;border:1px solid var(--line-strong);color:var(--ink-2)}
.ai-intro{font-size:14px;color:var(--ink-2);line-height:1.65;margin:0 0 12px}
.ai-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:10px}
.ai-out{font-size:16px;line-height:1.8;word-break:keep-all;overflow-wrap:anywhere}
.ai-compact .ai-out{font-size:15px;line-height:1.75}
.ai-out h3{font-family:var(--serif);font-size:18px;margin:22px 0 6px;color:var(--accent)}
.ai-out h3:first-child{margin-top:4px}
.ai-out h4{font-size:16px;margin:16px 0 4px}
.ai-out p{margin:0 0 10px}
.ai-out ul,.ai-out ol{margin:0 0 12px;padding-left:1.3em}
.ai-out li{margin:4px 0}
.ai-out blockquote{margin:0 0 12px;padding:6px 12px;border-left:3px solid var(--line-strong);color:var(--ink-2)}
.ai-cursor{display:inline-block;width:.5em;height:1em;vertical-align:-2px;background:var(--ink-3);animation:ai-blink 1s steps(2) infinite;margin-left:2px}
@keyframes ai-blink{50%{opacity:0}}
@media (prefers-reduced-motion:reduce){.ai-cursor{animation:none}}
.ai-meta{font-size:12.5px;color:var(--ink-3);margin-top:10px;line-height:1.6}
.ai-err{color:var(--danger);font-size:14px;margin:8px 0 0;line-height:1.6}
.ai-ok{color:var(--ink-2);font-size:14px;margin:8px 0 0}
.ai-form .label{display:block;margin:16px 0 6px}
.ai-form .ai-keyrow{display:flex;gap:6px}
.ai-form .ai-keyrow .field{flex:1;min-width:0;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}
.ai-form .ai-check{display:flex;gap:8px;align-items:center;margin-top:6px;font-size:15px}
.ai-form .ai-mnote{font-size:13px;color:var(--ink-3);margin:6px 0 0}
.ai-form ul.fine{padding-left:1.2em}
`;
let cssDone = false;
function ensureCss() {
  if (cssDone || typeof document === 'undefined') return;
  cssDone = true;
  document.head.append(h('style', { id: 'ai-style', text: CSS }));
}

/** 마크다운 조금(##, ###, -, 1., >, **굵게**) → DOM. 글자는 모두 텍스트 노드로 넣는다. */
export function mdToDom(text) {
  const root = h('div', { class: 'ai-out' });
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  let para = [], list = null, listTag = '';
  const flushPara = () => { if (para.length) { root.append(h('p', null, rich(para.join(' ')))); para = []; } };
  const flushList = () => { if (list) { root.append(list); list = null; listTag = ''; } };
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || /^(-{3,}|\*{3,}|_{3,})$/.test(line)) { flushPara(); flushList(); continue; }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flushPara(); flushList();
      root.append(h(m[1].length <= 2 ? 'h3' : 'h4', null, rich(m[2].replace(/^\*\*(.*)\*\*$/, '$1'))));
      continue;
    }
    if ((m = line.match(/^(?:[-*•·]|\d+[.)])\s+(.*)$/))) {
      flushPara();
      const tag = /^\d/.test(line) ? 'ol' : 'ul';
      if (!list || listTag !== tag) { flushList(); list = h(tag); listTag = tag; }
      list.append(h('li', null, rich(m[1])));
      continue;
    }
    if ((m = line.match(/^>\s?(.*)$/))) { flushPara(); flushList(); root.append(h('blockquote', null, rich(m[1]))); continue; }
    flushList();
    para.push(line);
  }
  flushPara(); flushList();
  return root;
}

/** Anthropic 콘솔에서 정한 월 사용 한도에 닿았을 때(결 3.11.1). 'regain access on 2027-01-01 at 00:00 UTC'를 한국 시각으로 */
function limitText(msg, owner) {
  const m = /on (\d{4})-(\d{2})-(\d{2}) at (\d{2}):(\d{2}) UTC/.exec(String(msg || ''));
  let when = '';
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) + 9 * 3600e3);
    when = `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일 ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  }
  if (!owner) return `AI 풀이가 이번 달 한도에 닿아 쉬고 있어요${when ? `(${when}에 다시 열려요)` : ''}. 다른 풀이는 그대로 볼 수 있어요.`;
  return `AI 키 계정이 Anthropic 콘솔에 정해 둔 월 사용 한도에 닿았어요. 콘솔 Settings → Limits에서 한도를 올리면 바로 다시 돼요${when ? `(그대로 두면 ${when}에 풀려요)` : ''}.`;
}

function friendlyError(status, body) {
  const msg = (body && body.error && body.error.message) || '';
  const type = (body && body.error && body.error.type) || '';
  if (status === 401 || type === 'authentication_error') return 'API 키가 맞지 않아요. 키를 다시 복사해 넣어 주세요.';
  if (status === 403 || type === 'permission_error') return '이 키로는 이 모델을 쓸 수 없어요. 다른 모델을 고르거나 키 권한을 확인해 주세요.';
  if (status === 404 || type === 'not_found_error') return '모델 이름을 찾지 못했어요. 설정에서 다른 모델을 골라 주세요.';
  if (/credit|balance|billing/i.test(msg)) return '키 계정의 크레딧(잔액)이 부족해요. Anthropic 콘솔에서 충전한 뒤 다시 해 주세요.';
  if (/usage limit/i.test(msg)) return limitText(msg, true);
  if (status === 429 || type === 'rate_limit_error') return '요청이 한꺼번에 몰렸어요. 1분쯤 뒤에 다시 해 주세요.';
  if (status === 529 || type === 'overloaded_error') return 'Claude 쪽이 지금 붐벼요. 잠시 뒤 다시 해 주세요.';
  if (status >= 500) return 'Claude 쪽에서 잠깐 문제가 났어요. 잠시 뒤 다시 해 주세요.';
  if (status === 400) return `요청을 받지 못했어요${msg ? `: ${msg}` : ''}`;
  return msg || `알 수 없는 문제가 생겼어요(${status}).`;
}

/**
 * @param {object} o
 * @param {string} o.prefix       브라우저 저장 이름 앞머리('gyeol' | 'modum')
 * @param {Function} o.openSheet  (label, ...content) → { close }
 * @param {string} [o.mainBtn]    주 버튼 class('btn-ink' | 'btn-board')
 * @param {Function} [o.toast]
 * @param {{url:string, token:Function}} [o.server]  운영자 키 중계 서버(결 3.7). 있으면 사람마다 키를 묻지 않고 서버로 부른다
 */
export function createAI({ prefix, openSheet, mainBtn = 'btn-ink', toast = () => {}, server = null }) {
  const KEY = `${prefix}.ai`;
  const CACHE = `${prefix}.aiCache`;
  const subs = new Set();
  const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };
  const B = (label, onclick, cls = mainBtn, attrs = {}) => h('button', { type: 'button', class: `btn ${cls}`, onclick, ...attrs, text: label });

  function get() {
    if (SRV) return { on: srv.on, key: '', model: srv.model || DEFAULT_MODEL, length: LENGTHS[srv.length] ? srv.length : 'normal' };
    const s = lsGet(KEY) || {};
    return {
      on: s.on !== false && !!s.key,
      key: typeof s.key === 'string' ? s.key : '',
      model: typeof s.model === 'string' && s.model ? s.model : DEFAULT_MODEL,
      length: LENGTHS[s.length] ? s.length : 'normal',
    };
  }
  function save(next) {
    const cur = lsGet(KEY) || {};
    const v = { ...cur, ...next, at: new Date().toISOString() };
    lsSet(KEY, v);
    subs.forEach((f) => { try { f(); } catch { /* 무시 */ } });
  }
  function clearKey() {
    try { localStorage.removeItem(KEY); } catch { /* 무시 */ }
    subs.forEach((f) => { try { f(); } catch { /* 무시 */ } });
  }
  const modelLabel = (id) => (MODELS.find((m) => m.id === id) || { label: id }).label;
  const onChange = (fn) => { subs.add(fn); return () => subs.delete(fn); };
  const notify = () => subs.forEach((f) => { try { f(); } catch { /* 무시 */ } });

  // ── 운영자 키 중계 서버(결 3.7): 켜고 끄기·모델·분량은 운영자가 정하고, 모두 그 설정으로 받는다 ──
  const SRV = !!(server && server.url);
  const SURL = SRV ? String(server.url).replace(/\/+$/, '') : '';
  const APP = (server && server.app) || ''; // 'gyeol'이면 서버가 늘 오퍼스로 답한다. 모둠결은 비워 둔다
  let srv = { on: false, model: DEFAULT_MODEL, length: 'normal', owner: false, limit: 0, used: 0, loaded: false };
  const tokenOr = async () => { try { return (server && server.token) ? await server.token() : null; } catch { return null; } };
  let refreshing = null;
  async function refresh() {
    if (!SRV) return srv;
    if (refreshing) return refreshing;
    refreshing = (async () => {
      try {
        const t = await tokenOr();
        const r = await fetch(`${SURL}/api/status${APP ? `?app=${APP}` : ''}`, { headers: t ? { authorization: `Bearer ${t}` } : {} });
        const j = r.ok ? await r.json() : null;
        srv = j ? { on: !!j.on, model: j.model || DEFAULT_MODEL, length: LENGTHS[j.length] ? j.length : 'normal', owner: !!j.owner, limit: j.limit || 0, used: j.used || 0, loaded: true } : { ...srv, on: false, loaded: true };
      } catch { srv = { ...srv, on: false, loaded: true }; }
      refreshing = null;
      notify();
      return srv;
    })();
    return refreshing;
  }
  const isOwner = () => SRV && srv.owner;
  const ready = () => (SRV ? srv.on : (() => { const s = get(); return s.on && s.key.length > 10; })());
  if (SRV) refresh();

  // ── 저장해 둔 풀이 ──
  const cacheKey = (req, s) => `k${hashStr(`${s.model}|${s.length}|${req.system}|${req.prompt}`).toString(36)}${hashStr(`${req.prompt}|${s.model}`).toString(36)}`;
  function cacheGet(k) { const c = lsGet(CACHE) || {}; return c[k] || null; }
  function cachePut(k, v) {
    const c = lsGet(CACHE) || {};
    c[k] = v;
    const keys = Object.keys(c);
    if (keys.length > CACHE_MAX) keys.sort((a, b) => String(c[a].at).localeCompare(String(c[b].at))).slice(0, keys.length - CACHE_MAX).forEach((x) => delete c[x]);
    if (!lsSet(CACHE, c)) { try { localStorage.removeItem(CACHE); } catch { /* 무시 */ } lsSet(CACHE, { [k]: v }); }
  }
  function cacheClear() { try { localStorage.removeItem(CACHE); } catch { /* 무시 */ } }

  /**
   * Claude 부르기(흘려 받기). onText(지금까지 받은 글 전체)
   * @returns {Promise<{text:string, stop:string, model:string}>}
   */
  async function call({ system, prompt, maxTokens, onText, signal, settings, cache = true }) {
    const s = settings || get();
    if (SRV) return serverCall({ system, prompt, maxTokens, onText, signal, cache, s });
    if (!s.key) { const e = new Error('API 키가 없어요. 설정에서 넣어 주세요.'); e.code = 'nokey'; throw e; }
    let res;
    try {
      res = await fetch(API_URL, {
        method: 'POST',
        signal,
        headers: {
          'content-type': 'application/json',
          'x-api-key': s.key,
          'anthropic-version': '2023-06-01',
          'anthropic-dangerous-direct-browser-access': 'true',
        },
        body: JSON.stringify({
          model: s.model,
          max_tokens: maxTokens || LENGTHS[s.length].tokens,
          system,
          messages: [{ role: 'user', content: prompt }],
          stream: true,
        }),
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      const er = new Error('Claude에 닿지 못했어요. 인터넷 연결을 확인해 주세요. 학교·회사 망에서 막혀 있을 수도 있어요.');
      er.code = 'network'; throw er;
    }
    if (!res.ok) {
      let body = null; try { body = await res.json(); } catch { body = null; }
      const er = new Error(friendlyError(res.status, body)); er.code = `http${res.status}`; throw er;
    }
    let text = '', stop = '', model = s.model, buf = '';
    const handle = (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = ev.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data) continue;
        let j; try { j = JSON.parse(data); } catch { continue; }
        if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') { text += j.delta.text; if (onText) onText(text); }
        else if (j.type === 'message_start' && j.message && j.message.model) model = j.message.model;
        else if (j.type === 'message_delta' && j.delta && j.delta.stop_reason) stop = j.delta.stop_reason;
        else if (j.type === 'error') { const er = new Error(friendlyError(0, j)); er.code = 'stream'; throw er; }
      }
    };
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        handle(dec.decode(value, { stream: true }));
      }
      handle(dec.decode() + '\n\n');
    } else {
      handle(`${await res.text()}\n\n`);
    }
    if (!text.trim()) { const er = new Error('빈 답이 왔어요. 다시 해 주세요.'); er.code = 'empty'; throw er; }
    return { text, stop, model };
  }

  /** 중계 서버가 'Claude 쪽 문제'로만 알려 줄 때 진짜 까닭 찾기(결 3.11.1) — 운영자는 연결 시험으로 원문을 받고, 다른 사람은 쉬운 말로 */
  async function upstreamWhy(t, fallback) {
    if (!isOwner()) return 'AI 풀이가 지금 쉬고 있어요. 다른 풀이는 그대로 볼 수 있어요. 조금 뒤 다시 해 주세요.';
    try {
      const r = await fetch(`${SURL}/api/admin/test`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: '{}' });
      if (r.ok) return fallback;
      const j = await r.json();
      const raw = String((j && j.error && j.error.message) || '').replace(/^연결 실패:\s*/, '');
      if (/usage limit/i.test(raw)) return limitText(raw, true);
      if (/credit|balance|billing/i.test(raw)) return 'AI 키 계정의 크레딧(잔액)이 부족해요. Anthropic 콘솔에서 충전하면 바로 다시 돼요.';
      return raw ? `Claude가 요청을 받지 않았어요: ${raw}` : fallback;
    } catch { return fallback; }
  }

  async function serverCall({ system, prompt, maxTokens, onText, signal, cache, s }) {
    const t = await tokenOr();
    if (!t) { const e = new Error('로그인하면 AI 풀이를 쓸 수 있어요.'); e.code = 'need_login'; throw e; }
    let res;
    try {
      res = await fetch(`${SURL}/api/ask`, {
        method: 'POST', signal,
        headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` },
        body: JSON.stringify({ ...(APP ? { app: APP } : {}), system, prompt, maxTokens: maxTokens || LENGTHS[s.length].tokens, cache }),
      });
    } catch (e) {
      if (e && e.name === 'AbortError') throw e;
      const er = new Error('AI 서버에 닿지 못했어요. 인터넷 연결을 확인해 주세요.'); er.code = 'network'; throw er;
    }
    if (!res.ok) {
      let body = null; try { body = await res.json(); } catch { body = null; }
      const er = new Error((body && body.error && body.error.message) || `AI 풀이를 받지 못했어요(${res.status}).`);
      er.code = (body && body.error && body.error.code) || `http${res.status}`;
      if (er.code === 'off') refresh();
      if (er.code === 'quota') er.message = limitText(body.error.raw || '', isOwner());
      else if (/^up\d/.test(er.code)) er.message = await upstreamWhy(t, er.message);
      throw er;
    }
    let text = '', stop = '', model = s.model, buf = '';
    const handle = (chunk) => {
      buf += chunk;
      let i;
      while ((i = buf.indexOf('\n\n')) >= 0) {
        const ev = buf.slice(0, i); buf = buf.slice(i + 2);
        const data = ev.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5).trim()).join('');
        if (!data) continue;
        let j; try { j = JSON.parse(data); } catch { continue; }
        if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta') { text += j.delta.text; if (onText) onText(text); }
        else if (j.type === 'message_start' && j.message && j.message.model) model = j.message.model;
        else if (j.type === 'message_delta' && j.delta && j.delta.stop_reason) stop = j.delta.stop_reason;
        else if (j.type === 'error') { const er = new Error(friendlyError(0, j)); er.code = 'stream'; throw er; }
      }
    };
    if (res.body && res.body.getReader) {
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      for (;;) { const { value, done } = await reader.read(); if (done) break; handle(dec.decode(value, { stream: true })); }
      handle(dec.decode() + '\n\n');
    } else handle(`${await res.text()}\n\n`);
    if (!text.trim()) { const er = new Error('빈 답이 왔어요. 다시 해 주세요.'); er.code = 'empty'; throw er; }
    srv.used += 1;
    return { text, stop, model };
  }

  // ── 운영자 설정(서버) ──
  async function admin(method, body, path = '/api/admin') {
    const t = await tokenOr();
    if (!t) throw new Error('로그인이 필요해요.');
    const r = await fetch(`${SURL}${path}`, { method, headers: { 'content-type': 'application/json', authorization: `Bearer ${t}` }, body: body ? JSON.stringify(body) : undefined });
    let j = null; try { j = await r.json(); } catch { j = null; }
    if (!r.ok) throw new Error((j && j.error && j.error.message) || `설정을 다루지 못했어요(${r.status}).`);
    return j;
  }
  async function openAdmin({ onSaved } = {}) {
    ensureCss();
    if (!isOwner()) { toast('AI 설정은 운영자만 바꿀 수 있어요'); return null; }
    let cur;
    try { cur = await admin('GET'); } catch (e) { toast(e.message); return null; }
    const known = MODELS.some((m) => m.id === cur.model);
    const on = h('input', { type: 'checkbox', checked: cur.on ? true : null });
    const key = h('input', { class: 'field', type: 'password', value: '', placeholder: cur.keySet ? `저장된 키 ${cur.keyTail} — 바꿀 때만 새로 붙여 넣기` : 'sk-ant-로 시작하는 키', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Anthropic API 키' });
    const eye = B('보기', () => { key.type = key.type === 'password' ? 'text' : 'password'; eye.textContent = key.type === 'password' ? '보기' : '가리기'; }, 'btn-line btn-sm');
    const sel = h('select', { class: 'field', 'aria-label': '모델' },
      MODELS.map((m) => h('option', { value: m.id, selected: m.id === cur.model ? true : null, text: m.label })),
      h('option', { value: '__custom', selected: known ? null : true, text: '직접 입력' }));
    const custom = h('input', { class: 'field', value: known ? '' : cur.model, placeholder: '모델 이름 (예: claude-sonnet-5-6)', spellcheck: 'false', hidden: known ? true : null, 'aria-label': '모델 이름 직접 입력' });
    const mnote = h('p', { class: 'ai-mnote' });
    const syncNote = () => { custom.hidden = sel.value !== '__custom'; const m = MODELS.find((x) => x.id === sel.value); mnote.textContent = m ? m.note : '새로 나온 모델이나 다른 이름을 쓸 때 적어요.'; };
    sel.addEventListener('change', syncNote); syncNote();
    const len = h('select', { class: 'field', 'aria-label': '풀이 분량' }, Object.entries(LENGTHS).map(([id, L]) => h('option', { value: id, selected: id === cur.length ? true : null, text: L.label })));
    const per = h('input', { class: 'field', type: 'number', min: '1', max: '500', value: String(cur.perUserDaily), 'aria-label': '한 사람당 하루 횟수' });
    const all = h('input', { class: 'field', type: 'number', min: '1', max: '20000', value: String(cur.globalDaily), 'aria-label': '하루 전체 횟수' });
    const msg = h('p', { class: 'ai-ok', role: 'status', text: `오늘 ${cur.today.users}명이 ${cur.today.total}번 썼어요. 저장해 둔 풀이를 다시 보여 준 건 세지 않아요.` });
    const err = h('p', { class: 'ai-err', role: 'alert' });
    const read = () => ({ on: on.checked, model: sel.value === '__custom' ? custom.value.trim() : sel.value, length: len.value, perUserDaily: Number(per.value), globalDaily: Number(all.value), ...(key.value.trim() ? { key: key.value.trim() } : {}) });
    let sheet = null;
    const saveBtn = B('저장', async () => {
      const v = read(); err.textContent = '';
      if (v.on && !cur.keySet && !v.key) { err.textContent = 'API 키를 넣어 주세요.'; return; }
      saveBtn.disabled = true;
      try { cur = await admin('POST', v); key.value = ''; key.placeholder = `저장된 키 ${cur.keyTail} — 바꿀 때만 새로 붙여 넣기`; toast(cur.on ? 'AI 풀이를 모두에게 켰어요' : 'AI 풀이를 껐어요'); await refresh(); if (onSaved) onSaved(); if (sheet) sheet.close(); }
      catch (e) { err.textContent = e.message; }
      saveBtn.disabled = false;
    });
    const testBtn = B('연결 확인', async () => {
      err.textContent = ''; testBtn.disabled = true; msg.textContent = '확인하는 중…';
      try {
        const v = read();
        if (v.key || v.model !== cur.model) cur = await admin('POST', { ...v, on: cur.on });
        const r = await admin('POST', null, '/api/admin/test');
        msg.textContent = `연결됐어요 · ${modelLabel(r.model || cur.model)}. 저장을 눌러 마무리해 주세요.`;
      } catch (e) { msg.textContent = ''; err.textContent = e.message; }
      testBtn.disabled = false;
    }, 'btn-line');
    const delBtn = B('키 지우기', async () => {
      try { cur = await admin('POST', { clearKey: true }); on.checked = false; key.placeholder = 'sk-ant-로 시작하는 키'; msg.textContent = '서버에서 키를 지우고 AI 풀이를 껐어요.'; await refresh(); } catch (e) { err.textContent = e.message; }
    }, 'btn-text small');
    sheet = openSheet('AI 풀이 설정(운영자)',
      h('div', { class: 'ai-form' },
        h('p', { class: 'small', text: APP !== 'gyeol' ? '여기서 정한 대로 결·모둠결을 쓰는 모든 사람이 AI 풀이와 "내 상황 물어보기"를 써요. 요금은 이 키의 Anthropic 계정으로 나가요.' : '결은 늘 오퍼스가 답해요. 운영자는 집 컴퓨터의 구독으로, 다른 분은 서버의 AI 몫으로 써요. 아래에서 고르는 모델과 키는 모둠결에 쓰여요.' }),
        h('label', { class: 'ai-check' }, on, h('span', { text: '모두에게 AI 풀이 켜기' })),
        h('span', { class: 'label', text: 'Anthropic API 키' }),
        h('div', { class: 'ai-keyrow' }, key, eye),
        h('p', { class: 'ai-mnote' }, '키는 ', h('a', { href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener', text: 'Anthropic 콘솔 → API Keys' }), '에서 만들어요. 저장하면 결 AI 서버에만 보관되고, 이 화면에도 다시 보이지 않아요(끝 4자리만).'),
        h('span', { class: 'label', text: '모델' }), sel, custom, mnote,
        h('span', { class: 'label', text: '풀이 분량' }), len,
        h('span', { class: 'label', text: '한 사람당 하루 횟수' }), per,
        h('span', { class: 'label', text: '하루 전체 횟수' }), all,
        err, msg,
        h('div', { class: 'btn-row ai-row' }, saveBtn, testBtn, delBtn),
        h('ul', { class: 'fine' },
          h('li', { text: '로그인한 결·모둠결 사용자만 쓸 수 있어요. 운영자 계정은 횟수 제한을 받지 않아요.' }),
          h('li', { text: APP !== 'gyeol' ? '같은 풀이는 서버에 저장해 두고 다시 보여 줘서 요금이 또 들지 않아요. "내 상황 물어보기"는 저장하지 않아요.' : '결의 풀이는 서버에 파일로 남기지 않아요. 같은 풀이를 다시 열 때를 위해 하루만 기억해요. "내 상황 물어보기"는 기억하지도 않아요.' }),
          h('li', { text: '보내는 것은 점수와 풀이 요약, 질문뿐이에요. 생년월일·문항 응답 원본은 보내지 않아요.' }))));
    return sheet;
  }

  // ── 설정 시트 ──
  function openSettings({ onSaved } = {}) {
    if (SRV) return openAdmin({ onSaved });
    ensureCss();
    const s = get();
    const raw = lsGet(KEY) || {};
    const known = MODELS.some((m) => m.id === s.model);
    const on = h('input', { type: 'checkbox', checked: raw.on !== false ? true : null });
    const key = h('input', { class: 'field', type: 'password', value: s.key, placeholder: 'sk-ant-로 시작하는 키', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'Anthropic API 키' });
    const eye = B('보기', () => { key.type = key.type === 'password' ? 'text' : 'password'; eye.textContent = key.type === 'password' ? '보기' : '가리기'; }, 'btn-line btn-sm');
    const sel = h('select', { class: 'field', 'aria-label': '모델' },
      MODELS.map((m) => h('option', { value: m.id, selected: m.id === s.model ? true : null, text: m.label })),
      h('option', { value: '__custom', selected: known ? null : true, text: '직접 입력' }));
    const custom = h('input', { class: 'field', value: known ? '' : s.model, placeholder: '모델 이름 (예: claude-sonnet-5-6)', spellcheck: 'false', hidden: known ? true : null, 'aria-label': '모델 이름 직접 입력' });
    const mnote = h('p', { class: 'ai-mnote' });
    const syncNote = () => {
      custom.hidden = sel.value !== '__custom';
      const m = MODELS.find((x) => x.id === sel.value);
      mnote.textContent = m ? m.note : '새로 나온 모델이나 다른 이름을 쓸 때 적어요.';
    };
    sel.addEventListener('change', syncNote); syncNote();
    const len = h('select', { class: 'field', 'aria-label': '풀이 분량' },
      Object.entries(LENGTHS).map(([id, L]) => h('option', { value: id, selected: id === s.length ? true : null, text: L.label })));
    const msg = h('p', { class: 'ai-ok', role: 'status' });
    const err = h('p', { class: 'ai-err', role: 'alert' });
    const read = () => ({
      on: on.checked,
      key: key.value.trim().replace(/\s+/g, ''),
      model: sel.value === '__custom' ? custom.value.trim() : sel.value,
      length: len.value,
    });
    const check = (v) => {
      err.textContent = ''; msg.textContent = '';
      if (v.on && !v.key) { err.textContent = 'API 키를 넣어 주세요. 끄려면 위 상자의 체크를 빼면 돼요.'; return false; }
      if (v.key && !/^sk-ant-/.test(v.key)) msg.textContent = '키가 보통 sk-ant-로 시작해요. 맞는지 한 번 더 봐 주세요.';
      if (!v.model) { err.textContent = '모델 이름을 적어 주세요.'; return false; }
      return true;
    };
    let sheet = null;
    const saveBtn = B('저장', () => {
      const v = read(); if (!check(v)) return;
      save(v); toast(v.on ? 'AI 풀이를 켰어요' : 'AI 풀이를 껐어요');
      if (sheet) sheet.close();
      if (onSaved) onSaved();
    });
    const testBtn = B('연결 확인', async () => {
      const v = read(); if (!check(v) || !v.key) { if (!v.key) err.textContent = 'API 키를 넣어 주세요.'; return; }
      testBtn.disabled = true; msg.textContent = '확인하는 중…';
      try {
        const r = await call({ system: '한국어로 짧게 답한다.', prompt: '"연결됐어요"라고만 답해 주세요.', maxTokens: 20, settings: { ...v, length: 'short' } });
        msg.textContent = `연결됐어요 · ${modelLabel(r.model || v.model)}. 저장을 눌러 마무리해 주세요.`;
      } catch (e) { msg.textContent = ''; err.textContent = e.message; }
      testBtn.disabled = false;
    }, 'btn-line');
    const delBtn = B('키 지우기', () => {
      clearKey(); cacheClear(); key.value = ''; on.checked = true;
      msg.textContent = '이 기기에서 키와 저장해 둔 풀이를 지웠어요.'; err.textContent = '';
    }, 'btn-text small');
    sheet = openSheet('AI 풀이 설정',
      h('div', { class: 'ai-form' },
        h('p', { class: 'small', text: '켜 두면 결과 화면에 "AI로 더 풀어 보기"가 생겨요. 정해진 문장은 그대로 두고, 그 위에 점수 조합에 맞춘 풀이를 Claude가 더 써 줘요. 쓰지 않아도 앱은 그대로예요.' }),
        h('label', { class: 'ai-check' }, on, h('span', { text: 'AI 풀이 쓰기' })),
        h('span', { class: 'label', text: 'Anthropic API 키' }),
        h('div', { class: 'ai-keyrow' }, key, eye),
        h('p', { class: 'ai-mnote' }, '키는 ', h('a', { href: 'https://console.anthropic.com/settings/keys', target: '_blank', rel: 'noopener', text: 'Anthropic 콘솔 → API Keys' }), '에서 만들어요. 요금은 키 주인 계정에서 나가요.'),
        h('span', { class: 'label', text: '모델' }),
        sel, custom, mnote,
        h('span', { class: 'label', text: '풀이 분량' }),
        len,
        err, msg,
        h('div', { class: 'btn-row ai-row' }, saveBtn, testBtn, delBtn),
        h('ul', { class: 'fine' },
          h('li', { text: '키는 이 기기의 이 브라우저에만 저장돼요. 서버(파이어베이스)에는 올라가지 않아요. 다른 기기에서는 따로 넣어야 해요.' }),
          h('li', { text: '여러 사람이 같이 쓰는 컴퓨터라면 다 쓴 뒤 "키 지우기"를 눌러 주세요.' }),
          h('li', { text: '풀이를 부탁할 때 보내는 것은 점수와 결과 요약뿐이에요. 생년월일·태어난 시각·문항 응답 원본은 보내지 않아요.' }),
          h('li', { text: '한 번 받은 풀이는 이 기기에 저장해 두고 다시 보여 줘요. 같은 결과를 다시 열어도 요금이 또 들지 않아요.' }))));
    setTimeout(() => { try { (s.key ? sel : key).focus(); } catch { /* 무시 */ } }, 50);
    return sheet;
  }

  /** 상태 한 줄 + 설정 버튼 (내 정보·선생님 첫 화면용) */
  function statusBox({ title = 'AI 풀이 (선택)', cls = 'key-card', desc } = {}) {
    ensureCss();
    if (SRV) {
      // 운영자에게만: 지금 상태 한 줄 + 설정. 다른 사람에게는 아무것도 보이지 않는다
      const line = h('p', { class: 'small' });
      const box = h('section', { class: cls, hidden: true }, h('h2', { class: 'mini-title', text: 'AI 풀이 (운영자)' }), line, B('설정 바꾸기', () => openAdmin(), 'btn-line btn-sm'));
      const draw = () => { box.hidden = !isOwner(); line.textContent = srv.on ? `모두에게 켜져 있어요 · ${modelLabel(srv.model)} · 한 사람당 하루 ${srv.limit}번` : '꺼져 있어요. 키를 넣고 켜면 모두가 써요.'; };
      draw(); box.__off = onChange(draw);
      return box;
    }
    const line = h('p', { class: 'small' });
    const b = B('설정하기', () => openSettings(), 'btn-line btn-sm');
    const draw = () => {
      const s = get();
      line.textContent = ready() ? `켜져 있어요 · ${modelLabel(s.model)} · 분량 ${LENGTHS[s.length].label}` : (s.key ? '꺼져 있어요.' : '꺼져 있어요. API 키를 넣으면 켜져요.');
      b.textContent = ready() ? '설정 바꾸기' : 'AI 풀이 켜기';
    };
    draw();
    const off = onChange(draw);
    const box = h('section', { class: cls },
      h('h2', { class: 'mini-title', text: title }),
      h('p', { class: 'muted small', text: desc || '정해진 문장 위에, 점수 조합에 맞춘 풀이를 Claude가 더 써 줘요. 내 Anthropic API 키가 있어야 해요.' }),
      line, b);
    box.__off = off;
    return box;
  }

  /**
   * 풀이 칸.
   * @param {object} o
   * @param {string} o.title
   * @param {string} [o.intro]          켜기 전·풀기 전 안내
   * @param {Function} o.build          () => ({ system, prompt, maxTokens? })
   * @param {Function} [o.post]         받은 글 → 보여 줄 글(이름 되돌리기 등). build()가 post를 돌려주면 그것을 쓴다
   * @param {string} [o.sendNote]       무엇을 보내는지
   * @param {boolean} [o.offHidden]     꺼져 있으면 칸을 아예 숨김
   * @param {boolean} [o.compact]
   * @param {string} [o.runLabel]
   * @param {Function} [o.onLeave]      화면을 떠날 때 부를 정리 함수를 등록
   */
  function panel(o) {
    ensureCss();
    const box = h('section', { class: `ai-panel${o.compact ? ' ai-compact' : ''}`, 'aria-live': 'polite' });
    let ctrl = null, lastErr = '';
    const postOf = (req) => (req && typeof req.post === 'function' ? req.post : (o.post || ((t) => t)));
    const head = (badge) => h('div', { class: 'ai-head' }, h('h3', { class: 'ai-title', text: o.title || 'AI 풀이' }), badge ? h('span', { class: 'ai-badge', text: badge }) : null);
    const reqNow = () => { try { return o.build(); } catch (e) { console.warn('AI 요청을 짜지 못했어요', e); return null; } };
    const fill = (...kids) => { box.replaceChildren(...kids.flat().filter(Boolean)); };
    const settingsBtn = (label = '설정') => (SRV && !isOwner() ? null : B(label, () => openSettings({ onSaved: draw }), 'btn-text small'));
    const draw = () => {
      if (ctrl) return;
      if (!ready()) {
        if (o.offHidden || SRV) { box.hidden = true; fill(); return; }
        box.hidden = false;
        fill(head('선택'), h('p', { class: 'ai-intro', text: o.intro || '점수 조합에 맞춘 풀이를 Claude가 더 써 줘요. Anthropic API 키가 있어야 해요.' }),
          h('div', { class: 'ai-row' }, B('AI 풀이 켜기', () => openSettings({ onSaved: draw }), 'btn-line btn-sm')));
        return;
      }
      box.hidden = false;
      const s = get();
      const req = reqNow();
      if (!req) { fill(head(), h('p', { class: 'ai-err', text: '풀이를 부탁할 자료를 만들지 못했어요.' })); return; }
      const k = cacheKey(req, s);
      const hit = cacheGet(k);
      const post = postOf(req);
      if (hit && hit.text) {
        fill(head(modelLabel(hit.model || s.model)), mdToDom(post(hit.text)),
          h('p', { class: 'ai-meta', text: `${new Date(hit.at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' })}에 받은 풀이 · 이 기기에 저장해 둔 것${hit.stop === 'max_tokens' ? ' · 분량 한도에서 끊겼어요' : ''}` }),
          h('div', { class: 'ai-row' },
            B('다시 풀기', () => run(true), 'btn-line btn-sm'),
            B('글로 복사', () => copy(post(hit.text)), 'btn-text small'),
            settingsBtn()));
        return;
      }
      fill(head(modelLabel(s.model)),
        h('p', { class: 'ai-intro', text: o.intro || '정해진 문장 위에, 점수 조합에 맞춘 풀이를 더 써 줘요.' }),
        lastErr ? h('p', { class: 'ai-err', role: 'alert', text: lastErr }) : null,
        h('div', { class: 'ai-row' }, B(lastErr ? '다시 해 보기' : (o.runLabel || 'AI로 더 풀어 보기'), () => run(false), o.compact ? 'btn-line btn-sm' : mainBtn), settingsBtn('모델·분량 바꾸기')),
        o.sendNote ? h('p', { class: 'ai-meta', text: o.sendNote }) : null);
    };
    async function copy(t) {
      try { await navigator.clipboard.writeText(t); toast('풀이를 복사했어요'); }
      catch { toast('복사하지 못했어요. 글을 길게 눌러 복사해 주세요.'); }
    }
    async function run(fresh) {
      if (ctrl) return;
      const s = get();
      const req = reqNow();
      if (!req) return;
      const post = postOf(req);
      const k = cacheKey(req, s);
      if (!fresh) { const hit = cacheGet(k); if (hit) { draw(); return; } }
      lastErr = '';
      ctrl = new AbortController();
      const out = h('div');
      const cursor = h('span', { class: 'ai-cursor', 'aria-hidden': 'true' });
      const status = h('p', { class: 'ai-meta', text: `${josa(modelLabel(s.model), '이')} 쓰는 중이에요…` });
      fill(head(modelLabel(s.model)), out, status, h('div', { class: 'ai-row' }, B('멈추기', () => ctrl && ctrl.abort(), 'btn-line btn-sm')));
      let shown = 0;
      const paint = (t) => {
        if (t.length - shown < 24 && shown) return; // 너무 자주 다시 그리지 않게
        shown = t.length;
        const d = mdToDom(post(t));
        const last = d.lastElementChild || d;
        last.append(cursor);
        out.replaceChildren(d);
      };
      try {
        const r = await call({ ...req, onText: paint, signal: ctrl.signal, settings: s });
        cachePut(k, { text: r.text, model: r.model || s.model, stop: r.stop, at: new Date().toISOString() });
        ctrl = null; draw();
      } catch (e) {
        ctrl = null;
        lastErr = e && e.name === 'AbortError' ? '멈췄어요. 다시 누르면 처음부터 써요.' : ((e && e.message) || '풀이를 받지 못했어요.');
        draw();
      }
    }
    draw();
    const off = onChange(() => { if (!ctrl) draw(); });
    if (o.onLeave) o.onLeave(() => { off(); if (ctrl) { try { ctrl.abort(); } catch { /* 무시 */ } } });
    box.run = run;
    box.redraw = draw;
    return box;
  }

  /**
   * 내 상황 물어보기 칸(결 3.6). 받은 답은 이 화면에만 두고 저장하지 않는다.
   * @param {{title:string, intro?:string, examples?:string[], build:(q:string)=>object, sendNote?:string, offHidden?:boolean, onLeave?:Function}} o
   */
  function ask(o) {
    ensureCss();
    const box = h('section', { class: 'ai-panel ai-ask', 'aria-live': 'polite' });
    let ctrl = null, lastQ = '', lastErr = '';
    const ta = h('textarea', { class: 'field ai-q', rows: '3', maxlength: '300', placeholder: '예: 요즘 일이 손에 안 잡혀요. 어떻게 다시 힘을 낼까요?' });
    const out = h('div', { class: 'ai-ans' });
    const head = (badge) => h('div', { class: 'ai-head' }, h('h3', { class: 'ai-title', text: o.title || '내 상황 물어보기' }), badge ? h('span', { class: 'ai-badge', text: badge }) : null);
    const chips = (o.examples || []).length ? h('div', { class: 'ai-chips' }, o.examples.map((t) => h('button', { type: 'button', class: 'ai-chip', text: t, onclick: () => { ta.value = t; ta.focus(); } }))) : null;
    const draw = () => {
      if (ctrl) return;
      if (!ready()) {
        if (o.offHidden || SRV) { box.hidden = true; box.replaceChildren(); return; }
        box.hidden = false;
        box.replaceChildren(head('선택'), h('p', { class: 'ai-intro', text: o.intro || '지금 고민을 적으면 내 결을 바탕으로 Claude가 답해 줘요. Anthropic API 키가 있어야 해요.' }),
          h('div', { class: 'ai-row' }, B('AI 풀이 켜기', () => openSettings({ onSaved: draw }), 'btn-line btn-sm')));
        return;
      }
      box.hidden = false;
      const s = get();
      box.replaceChildren(...[head(modelLabel(s.model)),
        h('p', { class: 'ai-intro', text: o.intro || '지금 고민을 적으면 내 결을 바탕으로 답해 줘요.' }),
        chips, ta,
        lastErr ? h('p', { class: 'ai-err', role: 'alert', text: lastErr }) : null,
        h('div', { class: 'ai-row' }, B('물어보기', () => run(), mainBtn), SRV && !isOwner() ? null : B('설정', () => openSettings({ onSaved: draw }), 'btn-text small')),
        out,
        o.sendNote ? h('p', { class: 'ai-meta', text: o.sendNote }) : null].filter(Boolean));
    };
    async function run() {
      if (ctrl) return;
      const q = String(ta.value || '').trim();
      if (q.length < 4) { toast('궁금한 걸 조금 더 적어 주세요'); ta.focus(); return; }
      let req = null;
      try { req = o.build(q); } catch (e) { console.warn('질문을 짜지 못했어요', e); }
      if (!req) return;
      const s = get();
      lastErr = ''; lastQ = q;
      ctrl = new AbortController();
      const ansBody = h('div');
      const status = h('p', { class: 'ai-meta', text: `${josa(modelLabel(s.model), '이')} 답을 쓰는 중이에요…` });
      out.replaceChildren(h('p', { class: 'ai-qline', text: `물은 것: ${q}` }), ansBody, status, h('div', { class: 'ai-row' }, B('멈추기', () => ctrl && ctrl.abort(), 'btn-line btn-sm')));
      let shown = 0;
      const paint = (t) => { if (t.length - shown < 24 && shown) return; shown = t.length; ansBody.replaceChildren(mdToDom(t)); };
      try {
        const r = await call({ ...req, onText: paint, signal: ctrl.signal, settings: s, cache: false });
        ctrl = null;
        out.replaceChildren(h('p', { class: 'ai-qline', text: `물은 것: ${lastQ}` }), mdToDom(r.text),
          h('div', { class: 'ai-row' }, B('글로 복사', async () => { try { await navigator.clipboard.writeText(r.text); toast('답을 복사했어요'); } catch { toast('복사하지 못했어요'); } }, 'btn-text small')));
        ta.value = '';
      } catch (e) {
        ctrl = null;
        lastErr = e && e.name === 'AbortError' ? '멈췄어요.' : ((e && e.message) || '답을 받지 못했어요.');
        out.replaceChildren();
        draw();
      }
    }
    draw();
    const off = onChange(() => { if (!ctrl) draw(); });
    if (o.onLeave) o.onLeave(() => { off(); if (ctrl) { try { ctrl.abort(); } catch { /* 무시 */ } } });
    return box;
  }

  return { get, save, clearKey, ready, modelLabel, onChange, call, openSettings, statusBox, panel, ask, cacheClear, refresh, isOwner, serverMode: SRV, MODELS, LENGTHS };
}
