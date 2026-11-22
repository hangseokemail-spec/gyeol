// 개인 보고서 [R1]
// gyeolName(card) → 결 이름, selfReport(card) → { hero, sections, lenses }
// 카드만으로 만든다. 같은 카드 → 늘 같은 문장 (시드: 닉네임 + 만든 시각).
import { DIMS, sajuMarks, mirrors as mirrorList, typeCode } from './integrate.js';
import { fill, hashStr, level, josa } from './util/text.js';
import { sajuSnippets, sajuSelfSections } from './saju.js';
import { RULES } from './copy/selfRules.js';
import { VARIANTS } from './copy/selfVariants.js';
import { MORE as MORE_1 } from './copy/selfVariants/part1.js';
import { MORE as MORE_2 } from './copy/selfVariants/part2.js';
import { MORE as MORE_3 } from './copy/selfVariants/part3.js';
import { MORE as MORE_4 } from './copy/selfVariants/part4.js';
import { FIXED } from './copy/selfFixed.js';
import {
  ADJ, ADJ_BALANCED, NOUN_BY_GAN, NOUN_BY_ELEMENT, NOUN_BY_DIM, NOUN_BALANCED,
  TAGLINE, TAGLINE_BALANCED, TAG, INTRO_FRAG, MOOD_FORECAST,
  PLAN_KV, MANUAL_KV, MIRROR_TEXT,
} from './copy/selfWords.js';
import { TYPE16, AXES16 } from './copy/type16.js';
import { BIG5, RELATION } from './copy/lensText.js';
import { nameReading } from './nameReading.js';
import { LEARN, BODY, BODY_ELEM, TRY } from './copy/selfMore.js';

/* ───────────────────────── 공용 계산 ───────────────────────── */

const DIM_BY_ID = Object.fromEntries(DIMS.map((d) => [d.id, d]));
const STRONG = 25; // 50에서 이만큼 떨어지면 '아주 뚜렷'

const num = (v, dflt = 50) => (v == null || Number.isNaN(Number(v)) ? dflt : Number(v));
/** 방향: '+' 오른쪽(높음) / '-' 왼쪽(낮음) / '0' 가운데 — level()과 같은 42·58 경계 */
const dirOf = (v) => ({ high: '+', low: '-', mid: '0' }[level(num(v))]);
const devOf = (v) => Math.abs(num(v) - 50);
/** 0~100 → 5단계 (아주 낮음·낮음·가운데·높음·아주 높음) */
const band5 = (v) => { v = num(v); return v < 25 ? 0 : v < 42 ? 1 : v <= 58 ? 2 : v <= 75 ? 3 : 4; };
/** 0~100 → 3단계 (낮음·가운데·높음) */
const band3 = (v) => ({ low: 0, mid: 1, high: 2 }[level(num(v))]);
const seedOf = (card) => hashStr(`${card.nickname || ''}${card.createdAt || ''}`);
/** 해시 마무리 섞기: hashStr(FNV)의 맨 아래 비트는 글자 홀짝에만 따라 움직여서, 2개짜리 배열 고르기가 한 사람 안에서 다 같이 움직인다 */
function fmix32(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
const mixSeed = (seed, salt) => fmix32(hashStr(`${seed}:${salt}`));
/**
 * 변형 고르기: 문자열이면 그대로, 배열이면(몇 겹이든 펼쳐서) 시드로 하나.
 * { v, not } 모양이면 v에서 고른다. 같은 사람·같은 salt → 늘 같은 문장.
 */
function one(x, seed, salt) {
  if (Array.isArray(x)) {
    const flat = x.flat(Infinity).filter((v) => v != null && v !== '');
    return flat.length ? one(flat[mixSeed(seed, salt) % flat.length], seed, salt) : undefined;
  }
  if (x && typeof x === 'object' && 'v' in x) return one(x.v, seed, salt);
  return x;
}
/** 변형 후보 펼치기: 문자열 → [문자열], 배열 → 펼친 배열, { v } → v 펼친 것 */
function variantsOf(x) {
  if (x == null || x === '') return [];
  if (Array.isArray(x)) return x.flatMap(variantsOf);
  if (typeof x === 'object') return 'v' in x ? variantsOf(x.v) : [];
  return [x];
}
/** 템플릿에 값 끼우기: tpl('{A}와 {B}', { A: '가', B: '나' }) — 이름 토큰({N…})은 남긴다 */
const tpl = (t, vars) => fill(t, vars);
/** 따옴표로 감싼 말 뒤에 조사 붙이기: quoted('낫','이에요') → "'낫'이에요" */
const quoted = (word, kind) => `'${word}'${josa(word, kind).slice(String(word).length)}`;

/** 6차원을 두드러진 순서로 (동점이면 DIMS 순서) */
function rankDims(card) {
  const dims = card.dims || {};
  return DIMS
    .map((d, i) => ({ id: d.id, i, v: num(dims[d.id]), d: devOf(dims[d.id]), dir: dirOf(dims[d.id]) }))
    .sort((a, b) => b.d - a.d || a.i - b.i);
}

function sideName(id, dir) {
  const d = DIM_BY_ID[id];
  return dir === '+' ? d.right : d.left;
}

/* ───────────────────────── 결 이름 ───────────────────────── */

// 결 이름 세분화: [부사(둘째 갈래)] + [형용사(첫째 갈래, 4개)] + [명사(일간/차원)]
const ADJ4 = {
  'energy+': ['어울리는', '북적이는', '활기찬', '들썩이는'],
  'energy-': ['차분한', '고요한', '묵직한', '사색하는'],
  'emotion+': ['섬세한', '일렁이는', '촉촉한', '뭉클한'],
  'emotion-': ['잔잔한', '담담한', '단단한', '흔들림 없는'],
  'warmth+': ['다정한', '포근한', '살가운', '따뜻한'],
  'warmth-': ['쿨한', '담백한', '올곧은', '반듯한'],
  'order+': ['가지런한', '반듯한', '야무진', '꼼꼼한'],
  'order-': ['자유로운', '즉흥적인', '유연한', '거침없는'],
  'openness+': ['호기심 많은', '반짝이는', '엉뚱한', '새뜻한'],
  'openness-': ['듬직한', '한결같은', '믿음직한', '찬찬한'],
  'distance+': ['산뜻한', '독립적인', '느슨한', '홀가분한'],
  'distance-': ['끈끈한', '정겨운', '붙임성 있는', '살가운'],
};
const ADV3 = {
  'energy+': ['어울려', '북적이게', '활기차게'],
  'energy-': ['고요히', '혼자서', '차분히'],
  'emotion+': ['일렁이며', '섬세하게', '뭉클하게'],
  'emotion-': ['잔잔하게', '담담하게', '단단하게'],
  'warmth+': ['다정하게', '포근하게', '살갑게'],
  'warmth-': ['쿨하게', '담백하게', '반듯하게'],
  'order+': ['가지런히', '야무지게', '차곡차곡'],
  'order-': ['자유롭게', '즉흥적으로', '유유히'],
  'openness+': ['호기심 가득', '엉뚱하게', '반짝이며'],
  'openness-': ['묵묵히', '한결같이', '듬직하게'],
  'distance+': ['산뜻하게', '느슨하게', '홀가분히'],
  'distance-': ['끈끈하게', '정답게', '바투'],
};
const SEASON_ADV = { 봄: '봄날', 여름: '한여름', 가을: '늦가을', 겨울: '겨울밤' };
const NEUTRAL_ADV = ['은은히', '가만히', '무던히', '곰곰이'];

export function gyeolName(card) {
  const seed = seedOf(card);
  const ranked = rankDims(card);
  const top = ranked[0];
  // 형용사 (가장 두드러진 갈래). 약하면 앞쪽(순한) 2개, 뚜렷하면 뒤쪽(센) 2개
  const adjSet = top.dir === '0' ? [ADJ_BALANCED] : ADJ4[top.id + top.dir];
  let ai = (top.d >= STRONG ? 2 : 0) + (mixSeed(seed, 'adj') & 1);
  if (ai >= adjSet.length) ai = adjSet.length - 1;
  let adj = adjSet[ai];

  // 명사 (일간 우선, 없으면 차원)
  let noun, emoji, element = null;
  const s = card.saju;
  if (s && (s.dayGanKo || s.dayElement)) {
    let gan = s.dayGanKo;
    if (!NOUN_BY_GAN[gan] && NOUN_BY_ELEMENT[s.dayElement]) gan = NOUN_BY_ELEMENT[s.dayElement][s.dayYin ? 'yin' : 'yang'];
    const n = NOUN_BY_GAN[gan] || NOUN_BALANCED;
    noun = n.noun; emoji = n.emoji; element = s.dayElement || null;
  } else {
    const second = ranked.slice(1).find((x) => x.dir !== '0');
    const src = second || (top.dir !== '0' ? top : null);
    const n = src ? NOUN_BY_DIM[src.id + src.dir] : NOUN_BALANCED;
    noun = n.noun; emoji = n.emoji;
  }
  if (top.dir !== '0' && adj[0] === noun[0]) { ai = (ai + 1) % adjSet.length; adj = adjSet[ai]; }

  // 부사 (둘째로 두드러진 갈래). 둘째가 가운데쯤(≤8)이면 태어난 계절. 둘 다 없으면 두 단어로.
  const second = ranked[1];
  let adv = null;
  if (second && second.d > 8 && second.dir !== '0' && ADV3[second.id + second.dir]) {
    const set = ADV3[second.id + second.dir];
    adv = set[mixSeed(seed, 'adv') % set.length];
    if (adv.slice(0, 2) === adj.slice(0, 2)) adv = set[(mixSeed(seed, 'adv') + 1) % set.length];
  } else if (s && SEASON_ADV[s.season]) {
    adv = SEASON_ADV[s.season];
  }
  const top2 = ranked.slice(0, 2).map((x) => x.id + (x.dir === '0' ? '0' : x.dir));
  return { adv, adj, noun, full: adv ? `${adv} ${adj} ${noun}` : `${adj} ${noun}`, element, emoji, top: top2 };
}

/* ───────────────────────── 규칙 엔진 ───────────────────────── */

/** 규칙의 강도: 해당 없으면 0 */
function ruleStrength(rule, card) {
  if (rule.attach) {
    const ANX = num(card.attach && card.attach.ANX);
    const AVO = num(card.attach && card.attach.AVO);
    if (rule.attach === 'anxHigh') return ANX >= 60 ? ANX - 50 : 0;
    if (rule.attach === 'secure') return ANX < 40 && AVO < 40 ? 50 - Math.max(ANX, AVO) : 0;
    if (rule.attach === 'bothHigh') return ANX >= 58 && AVO >= 58 ? Math.min(ANX, AVO) - 46 : 0;
    return 0;
  }
  const keys = Object.keys(rule.cond || {});
  if (!keys.length) return 0;
  const ds = [];
  for (const k of keys) {
    const v = card.dims ? card.dims[k] : 50;
    if (dirOf(v) !== rule.cond[k]) return 0;
    ds.push(devOf(v));
  }
  if (keys.length === 1) {
    // 가운데형: 50에 가까울수록 조금 더 강하게 (4~8). 뚜렷한 규칙보다는 늘 뒤에 선다.
    return rule.cond[keys[0]] === '0' ? 4 + (8 - ds[0]) / 2 : ds[0];
  }
  // 두 차원 조합: 평균 + 6 (둘 다 뚜렷하면 단일 규칙보다 앞에 선다)
  return ds.reduce((a, b) => a + b, 0) / ds.length + 6;
}

/**
 * 규칙 + 변형 문장 합치기 (불러올 때 한 번)
 * 한 칸의 후보 = [원래 문장(들), selfVariants.js 변형, selfVariants/part1~4.js 변형들]
 * - 원래 칸이 { v, not } 모양(가드)이면 변형도 같은 가드를 물려받는다 (v에 덧붙임)
 * - 원래 칸이 없으면 변형만으로 새 칸을 만든다
 * - 같은 문장은 한 번만
 */
const MORE_PARTS = [VARIANTS, MORE_1, MORE_2, MORE_3, MORE_4];
let TEST_MORE = null;

function mergeSlot(cur, add) {
  const extra = variantsOf(add);
  if (!extra.length) return cur;
  const uniq = (xs) => [...new Set(xs)];
  if (cur == null) {
    if (add && typeof add === 'object' && !Array.isArray(add) && 'v' in add) return { ...add, v: uniq(extra) };
    return extra.length === 1 ? extra[0] : uniq(extra);
  }
  if (typeof cur === 'object' && !Array.isArray(cur)) return { ...cur, v: uniq([...variantsOf(cur.v), ...extra]) };
  return uniq([...variantsOf(cur), ...extra]);
}

function buildRuleset() {
  const sources = TEST_MORE ? [...MORE_PARTS, TEST_MORE] : MORE_PARTS;
  return RULES.map((rule) => {
    const adds = sources.map((src) => src && src[rule.id]).filter(Boolean);
    if (!adds.length) return rule;
    const r = JSON.parse(JSON.stringify(rule));
    for (const extra of adds) {
      for (const [path, v2] of Object.entries(extra)) {
        const keys = path.split('.');
        const parent = keys.slice(0, -1).reduce((o, k) => (o[k] = o[k] || {}), r);
        const last = keys[keys.length - 1];
        parent[last] = mergeSlot(parent[last], v2);
      }
    }
    return r;
  });
}
let RULESET = buildRuleset();

/** (테스트용) 규칙 한 칸의 후보 문장들. raw: true면 합친 값 그대로({ v, not } 모양 포함) */
export function _ruleSlotCandidates(ruleId, path, { raw = false } = {}) {
  const rule = RULESET.find((r) => r.id === ruleId);
  const v = rule ? path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), rule) : undefined;
  return raw ? v : variantsOf(v);
}

/** (테스트용) 가짜 변형 묶음을 잠깐 끼워서 fn을 돌린다. 끝나면 원래대로 */
export function _withMoreForTest(more, fn) {
  TEST_MORE = more;
  RULESET = buildRuleset();
  try { return fn(); } finally { TEST_MORE = null; RULESET = buildRuleset(); }
}

function activeRules(card) {
  return RULESET
    .map((rule, i) => ({ rule, i, s: ruleStrength(rule, card) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || a.i - b.i);
}

const getPath = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

/** '@주제 제목|본문' → { topic, title, text } */
function parseItem(str) {
  let s = String(str).trim();
  let topic = null;
  if (s.startsWith('@')) {
    const sp = s.indexOf(' ');
    topic = s.slice(1, sp);
    s = s.slice(sp + 1).trim();
  }
  const bar = s.indexOf('|');
  if (bar < 0) return { topic, text: s };
  return { topic, title: s.slice(0, bar).trim(), text: s.slice(bar + 1).trim() };
}

/** 규칙이 걸린 차원들 (다양성 계산용) */
const ruleDims = (rule) => (rule.attach ? ['attach'] : Object.keys(rule.cond || {}));

/** 문장 하나에 붙은 조건: { not: { 차원: 방향 } } 이면 그 방향일 때 건너뜀 */
function guardOk(slot, card) {
  if (!slot || typeof slot !== 'object' || Array.isArray(slot)) return true;
  for (const [k, dir] of Object.entries(slot.not || {})) if (dirOf(card.dims[k]) === dir) return false;
  return true;
}

/**
 * 한 목록 고르기
 * - 강한 규칙부터, 같은 주제(@)는 하나만
 * - 이미 고른 문장과 같은 차원을 쓰는 규칙은 0.75배씩 깎아서, 여러 갈래가 골고루 나오게
 * - 3개 + (4번째가 충분히 강하면) 4개
 */
function collect(active, path, seed, card, { min = 3, max = 4, extraAt = 20 } = {}) {
  const cands = [];
  for (const { rule, s } of active) {
    let raw = getPath(rule, path);
    if (!raw || !guardOk(raw, card)) continue;
    if (typeof raw === 'object' && !Array.isArray(raw)) raw = raw.v;
    const str = one(raw, seed, rule.id + path);
    if (!str) continue;
    const it = parseItem(str);
    cands.push({ s, dims: ruleDims(rule), topic: it.topic, item: it.title ? { title: it.title, text: it.text } : { text: it.text } });
  }
  const chosen = [];
  const used = {};
  const topics = new Set();
  while (chosen.length < max) {
    let best = null;
    let bestScore = -1;
    for (const c of cands) {
      if (c.taken || (c.topic && topics.has(c.topic))) continue;
      const overlap = c.dims.reduce((n, d) => n + (used[d] || 0), 0);
      const score = c.s * Math.pow(0.75, overlap);
      if (score > bestScore) { best = c; bestScore = score; }
    }
    if (!best) break;
    if (chosen.length >= min && best.s < extraAt) break;
    best.taken = true;
    if (best.topic) topics.add(best.topic);
    best.dims.forEach((d) => { used[d] = (used[d] || 0) + 1; });
    chosen.push(best);
  }
  return chosen.map((x) => x.item);
}

function leadOf(active, section, seed) {
  for (const { rule } of active) {
    const t = rule.lead && rule.lead[section];
    if (t) return one(t, seed, `${rule.id}lead.${section}`);
  }
  return null;
}

/* ───────────────────────── 문장 도우미 ───────────────────────── */

const P = (text) => ({ type: 'p', text });
const head = (text) => P(`**${text}**`);
const list = (style, items) => ({ type: 'list', style, items });

/** 사주 문장 한 줄: "사주로 보면 …" */
function sajuLine(text) {
  if (!text || typeof text !== 'string') return null;
  const t = text.trim();
  if (!t) return null;
  if (t.startsWith('사주로 보면')) return P(`**사주로 보면**${t.slice('사주로 보면'.length)}`);
  if (t.slice(0, 24).includes('사주')) return P(`**사주 한 스푼** ${t}`);
  return P(`**사주로 보면** ${t}`);
}

const COUNT_WORD = ['', '한', '두', '세', '네', '다섯', '여섯'];

function joinNames(names) {
  if (names.length <= 1) return names[0] || '';
  return `${names.slice(0, -1).map((n) => josa(n, '과')).join(' ')} ${names[names.length - 1]}`;
}

/* ───────────────────────── 히어로 ───────────────────────── */

function buildTagline(card, ranked, active, seed) {
  const top = ranked[0];
  const combo = active.find((x) => x.rule.tagline && x.rule.cond && Object.keys(x.rule.cond).length >= 2);
  // 조합 한 줄은 두 차원이 모두 꽤 뚜렷할 때만 (살짝 기운 사람에게 센 한 줄을 붙이지 않게)
  if (combo && combo.s >= 22 && combo.s > top.d) return one(combo.rule.tagline, seed, `${combo.rule.id}tagline`);
  if (top.dir === '0') return one(TAGLINE_BALANCED, seed, 'tagline');
  return one(TAGLINE[top.id + top.dir], seed, 'tagline');
}

function buildTags(card, ranked) {
  const tags = ranked.slice(0, 3).map((x) => TAG[x.id + x.dir]);
  tags.push(card.code || typeCode(card.axes, card.big5));
  if (card.saju && card.saju.dayGanKo && card.saju.dayElement) {
    const zk = card.saju.dayZhiKo;
    tags.push(zk ? `${card.saju.dayGanKo}${zk}일주` : `${card.saju.dayGanKo}${card.saju.dayElement}일간`);
  }
  return [...new Set(tags.filter(Boolean))].slice(0, 5);
}

/** INTRO_FRAG 조각: 둘 다 배열이면 같은 자리끼리 짝이 맞게 같은 salt로 고른다 */
const frag = (key, form, seed) => one(INTRO_FRAG[key] && INTRO_FRAG[key][form], seed, `frag${key}`);

function measuredSentence(clear, seed) {
  if (clear.length === 0) return one(FIXED.measuredNone, seed, 'measured0');
  const k0 = clear[0].id + clear[0].dir;
  if (clear.length === 1) return tpl(one(FIXED.measuredOne, seed, 'measured1'), { A: frag(k0, 'neun', seed) });
  const k1 = clear[1].id + clear[1].dir;
  return tpl(one(FIXED.measuredTwo, seed, 'measured2'), { A: frag(k0, 'go', seed), B: frag(k1, 'neun', seed) });
}

/** 라벨 따옴표 묶음: LQ "'호기심'", LQN "'호기심'은" */
const labelVars = (label) => ({ L: label, LQ: `'${label}'`, LQN: quoted(label, '은') });

function buildIntro(card, ranked, snip, seed) {
  const clear = ranked.filter((x) => x.dir !== '0');
  const parts = [];
  const s = card.saju;
  if (s && snip) {
    if (snip.image) parts.push(tpl(one(FIXED.sajuImage, seed, 'introImage'), { I: quoted(snip.image, '이에요') }));
    else if (snip.oneLiner) parts.push(one(snip.oneLiner, seed, 'introOne'));
    parts.push(measuredSentence(clear, seed));
    const marks = sajuMarks(s);
    const top = clear[0];
    if (top && marks && marks[top.id] != null) {
      const vars = labelVars(DIM_BY_ID[top.id].label);
      const m = marks[top.id];
      const mdir = m > 55 ? '+' : m < 45 ? '-' : '0';
      const key = mdir === top.dir ? 'markSame' : mdir === '0' ? 'markMid' : 'markOpp';
      parts.push(tpl(one(FIXED[key], seed, key), vars));
    }
  } else {
    parts.push(measuredSentence(clear, seed));
    const least = ranked[ranked.length - 1];
    if (clear.length === 0) parts.push(one(FIXED.noSajuNone, seed, 'noSaju0'));
    else if (least.dir === '0') parts.push(tpl(one(FIXED.noSajuLeastMid, seed, 'noSajuMid'), labelVars(DIM_BY_ID[least.id].label)));
    else parts.push(one(FIXED.noSajuAllTilted, seed, 'noSajuAll'));
  }
  return parts.join(' ');
}

/* ───────────────────────── 통합 섹션 ───────────────────────── */

// 목록 길이: 좋은 점은 넉넉히, 약점·팁은 조금 덜
const MORE = { min: 4, max: 5, extraAt: 12 };
const SOME = { min: 3, max: 4, extraAt: 14 };

/** 이번 주 작은 실험: 가장 두드러진 갈래(없으면 가운데형) 하나 */
function tryBlock(section, ranked, seed, prefer) {
  const T = TRY[section];
  if (!T) return [];
  const pref = prefer && ranked.find((x) => x.id === prefer && x.dir !== '0');
  const top = pref || ranked.find((x) => x.dir !== '0');
  const key = top && T[top.id + top.dir] ? top.id + top.dir : 'mid';
  const text = one(T[key], seed, `try${section}${key}`);
  return text ? [head('이번 주 작은 실험'), P(text)] : [];
}

function secWork(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: leadOf(active, 'work', seed) },
    head('잘하는 것'), list('good', collect(active, 'work.good', seed, card, MORE)),
    head('웃으며 인정하는 약점'), list('warn', collect(active, 'work.warn', seed, card, SOME)),
    head('이것만 조심하면 돼요'), list('tip', collect(active, 'work.tip', seed, card, SOME)),
    ...tryBlock('work', ranked, seed),
  ];
  const sl = snip && sajuLine(snip.work);
  if (sl) blocks.push(sl);
  return { id: 'work', title: '조별 활동할 때', emoji: '🧩', blocks };
}

function secPeople(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: leadOf(active, 'people', seed) },
    head('{N의} 매력'), list('good', collect(active, 'people.good', seed, card, MORE)),
    head('오해받기 쉬운 점'), list('warn', collect(active, 'people.misread', seed, card, SOME)),
    head('관계 팁'), list('tip', collect(active, 'people.tip', seed, card, SOME)),
    ...tryBlock('people', ranked, seed),
  ];
  const sl = snip && sajuLine(snip.relation);
  if (sl) blocks.push(sl);
  return { id: 'people', title: '친구들 사이에서', emoji: '🫂', blocks };
}

function secMood(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: one(MOOD_FORECAST[band5(card.dims.emotion)], seed, 'moodForecast') },
    head('이럴 때 흐려져요'), list('warn', collect(active, 'mood.stress', seed, card, MORE)),
    head('이렇게 개어요'), list('tip', collect(active, 'mood.recover', seed, card, MORE)),
    ...tryBlock('mood', ranked, seed, 'emotion'),
  ];
  const sl = snip && sajuLine(snip.stress);
  if (sl) blocks.push(sl);
  return { id: 'mood', title: '마음 날씨', emoji: '🌦️', blocks };
}

function secFuture(card, active, seed, snip, ranked) {
  const d = card.dims;
  const kvOf = (key, dim) => ({ k: one(PLAN_KV[key].k, seed, `planK${key}`), v: one(PLAN_KV[key].v[band3(d[dim])], seed, `planV${key}`) });
  const kv = [kvOf('unit', 'order'), kvOf('share', 'energy'), kvOf('newness', 'openness'), kvOf('check', 'emotion')];
  const blocks = [
    { type: 'lead', text: leadOf(active, 'future', seed) },
    head('계획 세울 때 유의할 점'), list('warn', collect(active, 'future.care', seed, card, MORE)),
    head('{N}에게 맞는 계획 처방'), { type: 'kv', items: kv },
    ...tryBlock('future', ranked, seed),
  ];
  const sl = snip && sajuLine(snip.future);
  if (sl) blocks.push(sl);
  return { id: 'future', title: '진로와 앞날 계획', emoji: '🧭', blocks };
}

/**
 * 갈래별 표(LEARN·BODY)에서 두드러진 갈래 순으로 문장을 모은다
 * 표의 lead·tip은 문자열이거나 변형 배열, good·warn은 항목 목록(각 항목이 문자열이거나 변형 배열)
 */
function fromTable(T, ranked, seed, salt) {
  const clear = ranked.filter((x) => x.dir !== '0').slice(0, 3).map((x) => x.id + x.dir).filter((k) => T[k]);
  const keys = clear.length >= 2 ? clear : [...clear, 'mid'];
  /** 목록 항목마다 변형을 먼저 고르고, 시작 자리를 시드로 돌린다 */
  const listOf = (arr, k) => {
    const a = (Array.isArray(arr) ? arr : arr == null ? [] : [arr])
      .map((it, j) => one(it, seed, `${salt}${k}#${j}`))
      .filter(Boolean);
    if (a.length < 2) return a;
    const i = mixSeed(seed, salt + k) % a.length;
    return [...a.slice(i), ...a.slice(0, i)];
  };
  const good = [], warn = [], tip = [];
  keys.forEach((k, i) => {
    const e = T[k];
    good.push(...listOf(e.good, `${k}g`).slice(0, i === 0 ? 2 : 1));
    warn.push(...listOf(e.warn, `${k}w`).slice(0, i === 0 ? 2 : 1));
    const t = one(e.tip, seed, `${salt}${k}tip`);
    if (t) tip.push(t);
  });
  const toItem = (str) => { const it = parseItem(str); return it.title ? { title: it.title, text: it.text } : { text: it.text }; };
  const uniq = (xs) => [...new Set(xs)];
  return {
    lead: one(T[keys[0]].lead, seed, `${salt}${keys[0]}lead`),
    good: uniq(good).slice(0, 4).map(toItem),
    warn: uniq(warn).slice(0, 3).map(toItem),
    tip: uniq(tip).slice(0, 3).map(toItem),
  };
}

function secLearn(card, ranked, seed) {
  const L = fromTable(LEARN, ranked, seed, 'learn');
  return {
    id: 'learn', title: '배우고 익힐 때', emoji: '📚',
    blocks: [
      { type: 'lead', text: L.lead },
      head('이렇게 배울 때 잘 들어와요'), list('good', L.good),
      head('공부가 막히는 지점'), list('warn', L.warn),
      head('{N}에게 맞는 공부법'), list('tip', L.tip),
    ],
  };
}

function secBody(card, ranked, seed) {
  const B = fromTable(BODY, ranked, seed, 'body');
  const blocks = [
    { type: 'lead', text: B.lead },
    head('몸이 편한 생활 방식'), list('good', B.good),
    head('이럴 때 몸이 먼저 지쳐요'), list('warn', B.warn),
    head('생활 리듬 처방'), list('tip', B.tip),
  ];
  const s = card.saju;
  if (s) {
    const lack = (s.lack || []).find((e) => BODY_ELEM.lack[e]);
    const excess = (s.excess || []).find((e) => BODY_ELEM.excess[e]);
    const lines = [
      lack && one(BODY_ELEM.lack[lack], seed, `bodyLack${lack}`),
      excess && one(BODY_ELEM.excess[excess], seed, `bodyExcess${excess}`),
    ].filter(Boolean);
    if (lines.length) blocks.push(P(`**사주로 보면** ${lines.join(' ')}`));
  }
  blocks.push({ type: 'callout', tone: 'info', text: one(FIXED.bodyCallout, seed, 'bodyCallout') });
  return { id: 'body', title: '몸과 생활 리듬', emoji: '🌿', blocks };
}

const LENS_LABEL = { test: '성격검사', type: '16유형 성향', saju: '사주' };
const sideKey = (s) => (s === 'left' ? 'low' : s === 'right' ? 'high' : 'mid');
const sideOf = (v) => (v == null ? null : ({ low: 'left', mid: 'mid', high: 'right' }[level(v, 45, 55)]));

/** 종합 결과: 세(두) 렌즈를 다수결로 묶고, 다른 쪽은 '소수 의견'으로 */
function secSynthesis(card, seed) {
  const ms = mirrorList(card);
  const hasSaju = !!card.saju;
  const items = ms.map((m) => {
    const votes = { test: sideOf(m.test), type: sideOf(m.type), saju: sideOf(m.saju) };
    const defs = ['test', 'type', 'saju'].filter((k) => votes[k] && votes[k] !== 'mid');
    let L = 0, R = 0;
    defs.forEach((k) => { if (votes[k] === 'left') L += 1; else R += 1; });
    let side;
    if (L === 0 && R === 0) side = 'mid';
    else if (L > R) side = 'left';
    else if (R > L) side = 'right';
    else side = votes.test && votes.test !== 'mid' ? votes.test : 'right'; // 동률이면 성격검사 쪽
    const T = MIRROR_TEXT[m.id] || {};
    const text = one(T[sideKey(side)], seed, `synth${m.id}${side}`) || '';
    // 소수 의견: 다수와 반대쪽을 가리키는 렌즈
    const dissent = defs.filter((k) => votes[k] !== side);
    let minority = null;
    if (dissent.length && side !== 'mid') {
      const otherSide = votes[dissent[0]];
      const otherLabel = otherSide === 'left' ? m.left : m.right;
      const names = joinNames(dissent.map((k) => LENS_LABEL[k]));
      const tail = dissent.includes('saju') && dissent.length === 1
        ? one(FIXED.minorityTailSaju, seed, `minTail${m.id}`)
        : one(FIXED.minorityTailOther, seed, `minTail${m.id}`);
      minority = `${tpl(one(FIXED.minorityHead, seed, `minHead${m.id}`), { NM: josa(names, '은'), OL: otherLabel })} ${tail}`;
    }
    return { id: m.id, label: m.label, emoji: DIM_BY_ID[m.id] && DIM_BY_ID[m.id].emoji, side, sideLabel: side === 'mid' ? '가운데쯤' : (side === 'left' ? m.left : m.right), votes, text, minority };
  });
  const agree = items.filter((it) => it.side !== 'mid' && !it.minority).length;
  const split = items.filter((it) => it.minority).length;
  const total = COUNT_WORD[items.length] || String(items.length);
  let lead;
  if (split === 0 && agree === 0) lead = one(FIXED.synthLeadMid, seed, 'synthLead');
  else if (split === 0) lead = tpl(one(FIXED.synthLeadAgree, seed, 'synthLead'), { T: total });
  else lead = tpl(one(FIXED.synthLeadSplit, seed, 'synthLead'), { T: total, S: COUNT_WORD[split] || String(split) });
  const intro = one(hasSaju ? FIXED.synthIntro3 : FIXED.synthIntro2, seed, 'synthIntro');
  const blocks = [P(intro), { type: 'lead', text: lead }, { type: 'synth', items }];
  const pts = items.filter((it) => it.side !== 'mid').slice(0, 3).map((it) => `${it.label} · ${it.sideLabel}`);
  return {
    id: 'synthesis', title: '종합 결과', emoji: '🧭',
    summary: { lead: lead.replace(/\{N[^}]*\}/g, '나 님'), points: pts.length ? pts : ['여러 렌즈를 한눈에'] },
    blocks,
  };
}

function secManual(card, active, seed, name) {
  const d = card.dims;
  const kv = [
    { k: '제품명', v: `${name.full} (${card.nickname || '나'})` },
    ...[['charge', 'energy'], ['temp', 'warmth'], ['mode', 'order'], ['contact', 'distance'], ['care', 'emotion']]
      .map(([key, dim]) => ({ k: one(MANUAL_KV[key].k, seed, `manK${key}`), v: one(MANUAL_KV[key].v[band3(d[dim])], seed, `manV${key}`) })),
  ];
  const opt = { min: 3, max: 3 };
  return {
    id: 'manual', title: '{N} 사용 설명서', emoji: '📖',
    subtitle: one(FIXED.manualSubtitle, seed, 'manualSub'),
    blocks: [
      { type: 'kv', items: kv },
      head('이렇게 대해 주세요'), list('good', collect(active, 'manual.do', seed, card, opt)),
      head('이건 피해 주세요'), list('warn', collect(active, 'manual.dont', seed, card, opt)),
      head('이럴 때 감동해요'), list('plain', collect(active, 'manual.moved', seed, card, opt)),
      head('충전 방법'), list('tip', collect(active, 'manual.charge', seed, card, opt)),
    ],
  };
}

/* ───────────────────────── 렌즈 ───────────────────────── */

function lensBig5(card, seed) {
  const b = card.big5 || {};
  const LV = ['낮은 편', '가운데', '높은 편'];
  const sections = [{
    id: 'big5-map', title: '성격 5요인', emoji: '🖐️',
    subtitle: one(FIXED.big5Subtitle, seed, 'big5Sub'),
    blocks: [
      { type: 'meter', items: BIG5.map((f) => ({ label: f.name, left: f.left, right: f.right, value: Math.round(num(b[f.id])) })) },
      { type: 'callout', tone: 'info', text: one(FIXED.big5Callout, seed, 'big5Callout') },
    ],
  }];
  for (const f of BIG5) {
    const v = Math.round(num(b[f.id]));
    const lv = band3(v);
    sections.push({
      id: `big5-${f.id}`, title: f.name, emoji: f.emoji,
      subtitle: `${v}점 · ${LV[lv]}`,
      blocks: [{ type: 'lead', text: one(f.head[lv], seed, `big5H${f.id}`) }, P(one(f.text[lv], seed, `big5T${f.id}`))],
    });
  }
  return { id: 'big5', title: '성격 5요인', emoji: '🖐️', sections };
}

const TYPE_ORDER = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP', 'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];

function lensType16(card, seed) {
  const code = card.code || typeCode(card.axes, card.big5);
  const T = TYPE16[code] || { nick: '16유형 성향', emoji: '🔤', intro: '네 갈래 축의 선호를 아래에서 하나씩 살펴보세요.' };
  const axes = card.axes || {};
  const clarityOf = (id) => {
    const c = card.clarity && card.clarity[id];
    return c != null ? num(c) : Math.abs(num(axes[id]) - 50) * 2;
  };
  const meterItems = [];
  const axisItems = [];
  AXES16.forEach((a, i) => {
    const letter = code[i];
    const isHi = letter === a.hi;
    const cl = clarityOf(a.id);
    const sideName = isHi ? a.hiName : a.loName;
    const noteKey = cl < 20 ? 't16NoteHalf' : cl < 40 ? 't16NoteSlight' : cl < 70 ? 't16NoteClear' : 't16NoteStrong';
    const note = tpl(one(FIXED[noteKey], seed, `t16note${a.id}`), { X: letter, SD: sideName });
    meterItems.push({ label: a.label, left: `${a.lo} · ${a.loName}`, right: `${a.hi} · ${a.hiName}`, value: Math.round(num(axes[a.id])), note });
    let text = one(isHi ? a.hiText : a.loText, seed, `t16axis${a.id}`);
    if (cl < 20) text += one(FIXED.t16HalfTail, seed, `t16half${a.id}`);
    axisItems.push({ title: `${a.label} · ${letter} ${sideName}`, text });
  });
  const sections = [
    {
      id: 'type16-main', title: '16유형 성향', emoji: '🔤',
      blocks: [
        { type: 'lead', text: code },
        P(`**${T.nick}** ${T.emoji}`),
        P(one(T.intro, seed, 't16intro')),
      ],
    },
    {
      id: 'type16-axes', title: '네 갈래 축', emoji: '🎚️',
      subtitle: one(FIXED.t16AxesSubtitle, seed, 't16AxesSub'),
      blocks: [{ type: 'meter', items: meterItems }, list('plain', axisItems)],
    },
    {
      id: 'type16-all', title: '16가지 별명 한눈에', emoji: '🗂️',
      subtitle: one(FIXED.t16AllSubtitle, seed, 't16AllSub'),
      blocks: [
        { type: 'kv', items: TYPE_ORDER.map((c) => ({ k: c, v: c === code ? `**${TYPE16[c].nick}** ← {N}` : TYPE16[c].nick })) },
        { type: 'callout', tone: 'info', text: one(FIXED.t16AllCallout, seed, 't16AllCallout') },
      ],
    },
  ];
  return { id: 'type16', title: '16유형 성향', emoji: '🔤', sections };
}

function lensSaju(card) {
  let nameSecs = [];
  try { const nr = nameReading(card.nickname, card.saju); if (nr) nameSecs = nr.sections; } catch (e) { nameSecs = []; }
  if (!card.saju) {
    const empty = { id: 'saju-empty', title: '사주', emoji: '🌗', blocks: [{ type: 'callout', tone: 'info', text: '생년월일을 넣으면 이 탭이 열려요. 다시 검사할 때 출생 정보를 입력해 보세요.' }] };
    return { id: 'saju', title: '사주', emoji: '🌗', sections: [...nameSecs, empty] };
  }
  let sections = [];
  try { sections = sajuSelfSections(card.saju, card.nickname ? `${String(card.nickname).trim()} 님` : "") || []; } catch (e) { sections = []; }
  if (!sections.length) {
    sections = [{ id: 'saju-empty', title: '사주', emoji: '🌗', blocks: [{ type: 'callout', tone: 'info', text: '사주 풀이를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.' }] }];
  }
  // 일간 이야기(첫 섹션) 다음에 이름 풀이를 끼운다
  const out = sections.length ? [sections[0], ...nameSecs, ...sections.slice(1)] : nameSecs;
  return { id: 'saju', title: '사주', emoji: '🌗', sections: out };
}

function lensRelation(card, seed) {
  const ANX = Math.round(num(card.attach && card.attach.ANX));
  const AVO = Math.round(num(card.attach && card.attach.AVO));
  const key = ANX > 50 ? (AVO > 50 ? 'fearful' : 'anxious') : (AVO > 50 ? 'avoidant' : 'secure');
  const R = RELATION[key];
  const near = (v) => Math.abs(v - 50) <= 5;
  const blocks = [
    { type: 'lead', text: one(R.lead, seed, 'relLead') },
    {
      type: 'meter', items: [
        { label: '확인하고 싶은 마음', left: '느긋하게 믿어요', right: '자주 확인하고 싶어요', value: ANX },
        { label: '혼자 있고 싶은 마음', left: '가까이 기대요', right: '내 공간이 필요해요', value: AVO },
      ],
    },
    P(one(R.desc, seed, 'relDesc')),
  ];
  const bothNear = near(ANX) && near(AVO);
  if (bothNear) {
    blocks.push({ type: 'callout', tone: 'fun', text: one(FIXED.relBothNear, seed, 'relBothNear') });
  } else if (near(ANX) || near(AVO)) {
    const flip = near(ANX)
      ? (ANX > 50 ? (AVO > 50 ? 'avoidant' : 'secure') : (AVO > 50 ? 'fearful' : 'anxious'))
      : (AVO > 50 ? (ANX > 50 ? 'anxious' : 'secure') : (ANX > 50 ? 'fearful' : 'avoidant'));
    const which = near(ANX) ? '확인하고 싶은 마음' : '혼자 있고 싶은 마음';
    blocks.push({ type: 'callout', tone: 'fun', text: tpl(one(FIXED.relOneNear, seed, 'relOneNear'), { W: which, F: RELATION[flip].name }) });
  }
  const order = ['secure', 'anxious', 'avoidant', 'fearful'];
  /** 목록: 항목마다 문자열이거나 변형 배열 */
  const items = (arr, salt) => (arr || []).map((it, j) => parseItem(one(it, seed, `${salt}#${j}`))).map(({ title, text }) => ({ title, text }));
  return {
    id: 'relation', title: '관계 스타일', emoji: '🤝',
    sections: [
      { id: 'rel-type', title: `관계 스타일: ${R.name}`, emoji: R.emoji, subtitle: bothNear ? tpl(one(FIXED.relSubtitleNear, seed, 'relSubNear'), { R: R.name }) : R.short, blocks },
      { id: 'rel-good', title: `${R.name}의 강점`, emoji: '💪', blocks: [list('good', items(R.good, 'relGood'))] },
      { id: 'rel-want', title: '가까운 사람에게 바라는 것', emoji: '💌', blocks: [list('plain', items(R.want, 'relWant'))] },
      { id: 'rel-self', title: '스스로 해 볼 것', emoji: '🌱', blocks: [list('tip', items(R.self, 'relSelf'))] },
      {
        id: 'rel-map', title: '네 가지 관계 스타일', emoji: '🧩',
        blocks: [
          { type: 'kv', items: order.map((k) => ({ k: `${RELATION[k].emoji} ${RELATION[k].name}`, v: k === key ? `**${RELATION[k].short}** ← {N}` : RELATION[k].short })) },
          { type: 'callout', tone: 'info', text: one(FIXED.relMapCallout, seed, 'relMapCallout') },
        ],
      },
    ],
  };
}

/* ───────────────────────── 이름 채우기 ───────────────────────── */

function deepFill(x, vars) {
  if (typeof x === 'string') return fill(x, vars);
  if (Array.isArray(x)) return x.map((y) => deepFill(y, vars));
  if (x && typeof x === 'object') {
    const o = {};
    for (const [k, v] of Object.entries(x)) o[k] = deepFill(v, vars);
    return o;
  }
  return x;
}

/** 빈 블록·빈 목록 걸러내기 */
function tidy(sections) {
  return sections.map((s) => ({
    ...s,
    blocks: s.blocks.filter((b) => b && (b.type !== 'list' || (b.items && b.items.length)) && (b.text == null || String(b.text).trim())),
  })).filter((s) => s.blocks.length);
}

/* ───────────────────────── 보고서 ───────────────────────── */

export function selfReport(card) {
  const N = String(card.nickname || '').trim() || '나';
  const seed = seedOf(card);
  const ranked = rankDims(card);
  const active = activeRules(card);
  let snip = null;
  if (card.saju) { try { snip = sajuSnippets(card.saju); } catch (e) { snip = null; } }
  const name = gyeolName(card);

  const hero = {
    name,
    tagline: buildTagline(card, ranked, active, seed),
    tags: buildTags(card, ranked),
    intro: buildIntro(card, ranked, snip, seed),
  };

  const sections = tidy([
    secWork(card, active, seed, snip, ranked),
    secLearn(card, ranked, seed),
    secPeople(card, active, seed, snip, ranked),
    secMood(card, active, seed, snip, ranked),
    secBody(card, ranked, seed),
    secFuture(card, active, seed, snip, ranked),
    secSynthesis(card, seed),
    secManual(card, active, seed, name),
  ]);

  const lenses = [lensBig5(card, seed), lensType16(card, seed), lensSaju(card), lensRelation(card, seed)]
    .map((l) => ({ ...l, sections: tidy(l.sections) }));

  return deepFill({ hero, sections, lenses }, { N: `${N} 님` });
}
