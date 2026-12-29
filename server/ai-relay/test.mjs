/* 중계 서버 시험: 진짜 server.mjs를 띄우고 로그인 인증서, AI 통로, 운영자 컴퓨터 창구만 가짜로 둔다. node server/ai-relay/test.mjs (openssl 필요) */
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import crypto from 'node:crypto';
import assert from 'node:assert/strict'; import { spawn, execFileSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const D = fs.mkdtempSync(path.join(os.tmpdir(), 'gy-')), HERE = path.dirname(fileURLToPath(import.meta.url));
execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', `${D}/k`, '-out', `${D}/c`, '-days', '2', '-subj', '/CN=t'], { stdio: 'ignore' });
const key = fs.readFileSync(`${D}/k`), b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
const token = (sub) => { const n = Math.floor(Date.now() / 1000), h = `${b({ alg: 'RS256', kid: 'a' })}.${b({ aud: 'gyeol-403a4', iss: 'https://securetoken.google.com/gyeol-403a4', sub, iat: n, exp: n + 999 })}`; return `${h}.${crypto.sign('RSA-SHA256', Buffer.from(h), key).toString('base64url')}`; };
const G = { gate: [], api: [], desk: [], deskOk: true, gateCode: 200, wait: 0 };
const body = async (q) => { let s = ''; for await (const c of q) s += c; return s ? JSON.parse(s) : {}; };
const sse = (r, t) => { r.writeHead(200, { 'content-type': 'text/event-stream' }); for (const o of [{ type: 'message_start', message: { model: 'm-api' } }, { type: 'content_block_delta', delta: { type: 'text_delta', text: t } }, { type: 'message_delta', delta: { stop_reason: 'end_turn' } }]) r.write(`data: ${JSON.stringify(o)}\n\n`); r.end(); };
const fake = http.createServer(async (q, r) => { const j = await body(q), J = (c, o) => { r.writeHead(c, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); };
  if (q.url === '/certs') return J(200, { a: fs.readFileSync(`${D}/c`, 'utf8') });
  if (q.url === '/desk') { G.desk.push([j, q.headers.authorization]); await new Promise((x) => setTimeout(x, G.wait)); return G.deskOk ? J(200, { ok: true, text: '구독 답', model: 'claude-opus-5-6' }) : J(503, { ok: false }); }
  if (q.url === '/gate') { G.gate.push([j, q.headers]); return G.gateCode === 200 ? sse(r, '통로 답') : J(G.gateCode, { error: { message: 'usage limit' } }); }
  G.api.push([j, q.headers]); return sse(r, '예전 길 답'); });
await new Promise((x) => fake.listen(0, '127.0.0.1', x)); const F = `http://127.0.0.1:${fake.address().port}`;
fs.mkdirSync(`${D}/data`); fs.writeFileSync(`${D}/data/settings.json`, JSON.stringify({ on: true, model: 'claude-sonnet-5-6' })); fs.writeFileSync(`${D}/data/keys.env`, 'ANTHROPIC_API_KEY=k1\n'); fs.writeFileSync(`${D}/data/desk.token`, 't'.repeat(60));
const run = async (port, env = {}) => { const p = spawn(process.execPath, [`${HERE}/server.mjs`], { env: { ...process.env, PORT: port, DATA_DIR: `${D}/data`, OWNER_UIDS: 'boss', CERT_URL: `${F}/certs`, ANTHROPIC_URL: `${F}/api`, GYEOL_GATE_URL: `${F}/gate`, DESK_URL: `${F}/desk`, ROLES_JSON: '/없음', ...env }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { await fetch(`http://127.0.0.1:${port}/health`); return p; } catch { await new Promise((x) => setTimeout(x, 100)); } } throw new Error('서버가 안 뜸'); };
const ask = async (port, who, o) => { const r = await fetch(`http://127.0.0.1:${port}/api/ask`, { method: 'POST', headers: who ? { authorization: `Bearer ${token(who)}` } : {}, body: JSON.stringify({ system: 's', prompt: `p${Math.random()}`, ...o }) }); return [r.status, await r.text()]; };
const n = () => [G.desk.length, G.gate.length, G.api.length], ps = [];
try {
  ps.push(await run(18821)); const P = 18821, gy = { app: 'gyeol' };
  assert.equal((await ask(P, null, gy))[0], 401); assert.deepEqual(n(), [0, 0, 0], '로그인 없이는 아무 데도 안 감');
  let r = await ask(P, 'boss', gy); assert.match(r[1], /구독 답/); assert.deepEqual(n(), [1, 0, 0], '운영자는 구독만'); assert.equal(G.desk[0][1], `Bearer ${'t'.repeat(60)}`);
  r = await ask(P, 'mom', gy); assert.match(r[1], /통로 답/); assert.deepEqual(n(), [1, 1, 0], '가족은 통로로, 구독은 안 씀'); assert.equal(G.gate[0][0].model, 'claude-opus-5-6'); assert.equal(G.gate[0][1]['x-seoks-app'], 'gyeol'); assert.equal(G.gate[0][1]['x-api-key'], undefined);
  G.deskOk = false; r = await ask(P, 'boss', gy); assert.match(r[1], /통로 답/); assert.deepEqual(n(), [2, 2, 0], '컴퓨터가 꺼지면 통로');
  r = await ask(P, 'boss', {}); assert.match(r[1], /예전 길 답/); assert.deepEqual(n(), [2, 2, 1], '모둠결은 예전 그대로'); assert.equal(G.api[0][0].model, 'claude-sonnet-5-6');
  G.gateCode = 402; r = await ask(P, 'mom', gy); assert.equal(r[0], 503); assert.deepEqual(n(), [2, 3, 1], '몫을 다 쓰면 다른 키로 새지 않음');
  G.deskOk = true; await ask(P, 'boss', { ...gy, prompt: '같은 글' }); const k = n(); r = await ask(P, 'boss', { ...gy, prompt: '같은 글' }); assert.match(r[1], /구독 답/); assert.deepEqual(n(), k, '같은 풀이는 다시 안 부름');
  assert.equal(fs.readdirSync(`${D}/data/cache`).length, 1, '파일로 남는 것은 모둠결 하나뿐');
  G.wait = 10500; G.deskOk = false; r = await ask(P, 'boss', gy); assert.equal(r[0], 200); assert.match(r[1], /^: /); assert.match(r[1], /"type":"error"/, '기다리다 모두 막히면 까닭을 흘려 보냄');
  const st = async (q) => (await fetch(`http://127.0.0.1:${P}/api/status${q}`)).json(); assert.equal((await st('?app=gyeol')).model, 'claude-opus-5-6'); assert.equal((await st('')).model, 'claude-sonnet-5-6');
  G.gateCode = 200; ps.push(await run(18822, { GYEOL_GATE_URL: 'http://127.0.0.1:9/x' })); r = await ask(18822, 'mom', gy); assert.match(r[1], /예전 길 답/, '통로가 아직 없으면 예전 길'); assert.equal(G.api.at(-1)[0].model, 'claude-opus-5-6');
  console.log('중계 서버 시험 통과');
} finally { ps.forEach((p) => p.kill()); fake.close(); fs.rmSync(D, { recursive: true, force: true }); }
