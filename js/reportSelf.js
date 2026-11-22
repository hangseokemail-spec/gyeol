// 개인 보고서 [R1]
// gyeolName(card) → 결 이름, selfReport(card) → { hero, sections, lenses }
// 카드만으로 만든다. 같은 카드 → 늘 같은 문장 (시드: 닉네임 + 만든 시각).
import { DIMS, sajuMarks, mirrors as mirrorList, typeCode } from './integrate.js';
import { fill, pick, hashStr, level, josa } from './util/text.js';
import { sajuSnippets, sajuSelfSections } from './saju.js';
import { RULES } from './copy/selfRules.js';
import { VARIANTS } from './copy/selfVariants.js';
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

/** 규칙 + 변형 문장 합치기 (불러올 때 한 번) */
const RULESET = RULES.map((rule) => {
  const extra = VARIANTS[rule.id];
  if (!extra) return rule;
  const r = JSON.parse(JSON.stringify(rule));
  for (const [path, v2] of Object.entries(extra)) {
    const keys = path.split('.');
    const parent = keys.slice(0, -1).reduce((o, k) => (o[k] = o[k] || {}), r);
    const last = keys[keys.length - 1];
    const cur = parent[last];
    if (cur == null) parent[last] = v2;
    else if (typeof cur === 'object' && !Array.isArray(cur)) cur.v = [].concat(cur.v, v2);
    else parent[last] = [].concat(cur, v2);
  }
  return r;
});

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
    const str = Array.isArray(raw) ? pick(raw, mixSeed(seed, rule.id + path)) : raw;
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

function leadOf(active, section) {
  for (const { rule } of active) {
    const t = rule.lead && rule.lead[section];
    if (t) return t;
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
  if (combo && combo.s >= 22 && combo.s > top.d) return combo.rule.tagline;
  if (top.dir === '0') return pick(TAGLINE_BALANCED, mixSeed(seed, 'tagline'));
  return pick(TAGLINE[top.id + top.dir], mixSeed(seed, 'tagline'));
}

function buildTags(card, ranked) {
  const tags = ranked.slice(0, 3).map((x) => TAG[x.id + x.dir]);
  tags.push(card.code || typeCode(card.axes, card.big5));
  if (card.saju && card.saju.dayGanKo && card.saju.dayElement) tags.push(`${card.saju.dayGanKo}${card.saju.dayElement}일간`);
  return [...new Set(tags.filter(Boolean))].slice(0, 5);
}

function measuredSentence(clear) {
  if (clear.length === 0) {
    return '검사에서는 여섯 갈래 결이 모두 가운데 가까이 모여 있어서, 상황마다 모양을 바꿔 맞추는 사람으로 나왔어요.';
  }
  if (clear.length === 1) return `검사에서는 ${INTRO_FRAG[clear[0].id + clear[0].dir].neun} 모습이 가장 또렷했어요.`;
  return `검사에서는 ${INTRO_FRAG[clear[0].id + clear[0].dir].go} ${INTRO_FRAG[clear[1].id + clear[1].dir].neun} 모습이 가장 또렷했어요.`;
}

function buildIntro(card, ranked, snip) {
  const clear = ranked.filter((x) => x.dir !== '0');
  const parts = [];
  const s = card.saju;
  if (s && snip) {
    if (snip.image) parts.push(`사주가 그린 {N의} 모습은 ${quoted(snip.image, '이에요')}.`);
    else if (snip.oneLiner) parts.push(snip.oneLiner);
    parts.push(measuredSentence(clear));
    const marks = sajuMarks(s);
    const top = clear[0];
    if (top && marks && marks[top.id] != null) {
      const label = DIM_BY_ID[top.id].label;
      const m = marks[top.id];
      const mdir = m > 55 ? '+' : m < 45 ? '-' : '0';
      if (mdir === top.dir) parts.push(`사주가 본 '${label}'도 같은 쪽을 가리켜서, 타고난 바탕과 지금의 모습이 꽤 닮았어요.`);
      else if (mdir === '0') parts.push(`사주가 본 ${quoted(label, '은')} 가운데쯤이라, 이 결은 살면서 더 짙어진 쪽에 가까워요.`);
      else parts.push(`재밌게도 사주가 본 ${quoted(label, '은')} 반대쪽이라, 타고난 바탕과 지금의 모습이 서로 다른 결을 내고 있어요.`);
    }
  } else {
    parts.push(measuredSentence(clear));
    const least = ranked[ranked.length - 1];
    if (clear.length === 0) parts.push('그래서 누구와 함께 있느냐에 따라 꽤 다른 매력이 나와요.');
    else if (least.dir === '0') parts.push(`반대로 ${quoted(DIM_BY_ID[least.id].label, '은')} 가운데쯤이라, 상황 따라 쓰는 쪽이 바뀌어요.`);
    else parts.push('여섯 갈래 결이 모두 어느 한쪽으로 기울어 있어서, 첫인상부터 개성이 또렷하게 보이는 편이에요.');
  }
  return parts.join(' ');
}

/* ───────────────────────── 통합 섹션 ───────────────────────── */

// 목록 길이: 좋은 점은 넉넉히, 약점·팁은 조금 덜
const MORE = { min: 4, max: 5, extraAt: 12 };
const SOME = { min: 3, max: 4, extraAt: 14 };

/** 이번 주 작은 실험: 가장 두드러진 갈래(없으면 가운데형) 하나 */
function tryBlock(section, ranked, prefer) {
  const T = TRY[section];
  if (!T) return [];
  const pref = prefer && ranked.find((x) => x.id === prefer && x.dir !== '0');
  const top = pref || ranked.find((x) => x.dir !== '0');
  const text = (top && T[top.id + top.dir]) || T.mid;
  return text ? [head('이번 주 작은 실험'), P(text)] : [];
}

function secWork(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: leadOf(active, 'work') },
    head('잘하는 것'), list('good', collect(active, 'work.good', seed, card, MORE)),
    head('웃으며 인정하는 약점'), list('warn', collect(active, 'work.warn', seed, card, SOME)),
    head('이것만 조심하면 돼요'), list('tip', collect(active, 'work.tip', seed, card, SOME)),
    ...tryBlock('work', ranked),
  ];
  const sl = snip && sajuLine(snip.work);
  if (sl) blocks.push(sl);
  return { id: 'work', title: '일할 때', emoji: '💼', blocks };
}

function secPeople(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: leadOf(active, 'people') },
    head('{N의} 매력'), list('good', collect(active, 'people.good', seed, card, MORE)),
    head('오해받기 쉬운 점'), list('warn', collect(active, 'people.misread', seed, card, SOME)),
    head('관계 팁'), list('tip', collect(active, 'people.tip', seed, card, SOME)),
    ...tryBlock('people', ranked),
  ];
  const sl = snip && sajuLine(snip.relation);
  if (sl) blocks.push(sl);
  return { id: 'people', title: '사람들 사이에서', emoji: '🫂', blocks };
}

function secMood(card, active, seed, snip, ranked) {
  const blocks = [
    { type: 'lead', text: MOOD_FORECAST[band5(card.dims.emotion)] },
    head('이럴 때 흐려져요'), list('warn', collect(active, 'mood.stress', seed, card, MORE)),
    head('이렇게 개어요'), list('tip', collect(active, 'mood.recover', seed, card, MORE)),
    ...tryBlock('mood', ranked, 'emotion'),
  ];
  const sl = snip && sajuLine(snip.stress);
  if (sl) blocks.push(sl);
  return { id: 'mood', title: '마음 날씨', emoji: '🌦️', blocks };
}

function secFuture(card, active, seed, snip, ranked) {
  const d = card.dims;
  const kv = [
    { k: PLAN_KV.unit.k, v: PLAN_KV.unit.v[band3(d.order)] },
    { k: PLAN_KV.share.k, v: PLAN_KV.share.v[band3(d.energy)] },
    { k: PLAN_KV.newness.k, v: PLAN_KV.newness.v[band3(d.openness)] },
    { k: PLAN_KV.check.k, v: PLAN_KV.check.v[band3(d.emotion)] },
  ];
  const blocks = [
    { type: 'lead', text: leadOf(active, 'future') },
    head('계획 세울 때 유의할 점'), list('warn', collect(active, 'future.care', seed, card, MORE)),
    head('{N}에게 맞는 계획 처방'), { type: 'kv', items: kv },
    ...tryBlock('future', ranked),
  ];
  const sl = snip && sajuLine(snip.future);
  if (sl) blocks.push(sl);
  return { id: 'future', title: '앞날 계획 세울 때', emoji: '🧭', blocks };
}

/** 갈래별 표(LEARN·BODY)에서 두드러진 갈래 순으로 문장을 모은다 */
function fromTable(T, ranked, seed, salt) {
  const clear = ranked.filter((x) => x.dir !== '0').slice(0, 3).map((x) => x.id + x.dir).filter((k) => T[k]);
  const keys = clear.length >= 2 ? clear : [...clear, 'mid'];
  const rot = (arr, k) => {
    const a = [].concat(arr || []);
    if (a.length < 2) return a;
    const i = mixSeed(seed, salt + k) % a.length;
    return [...a.slice(i), ...a.slice(0, i)];
  };
  const good = [], warn = [], tip = [];
  keys.forEach((k, i) => {
    const e = T[k];
    good.push(...rot(e.good, `${k}g`).slice(0, i === 0 ? 2 : 1));
    warn.push(...rot(e.warn, `${k}w`).slice(0, i === 0 ? 2 : 1));
    if (e.tip) tip.push(e.tip);
  });
  const toItem = (str) => { const it = parseItem(str); return it.title ? { title: it.title, text: it.text } : { text: it.text }; };
  const uniq = (xs) => [...new Map(xs.map((x) => [x, x])).values()];
  return {
    lead: T[keys[0]].lead,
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
    const lines = [lack && BODY_ELEM.lack[lack], excess && BODY_ELEM.excess[excess]].filter(Boolean);
    if (lines.length) blocks.push(P(`**사주로 보면** ${lines.join(' ')}`));
  }
  blocks.push({ type: 'callout', tone: 'info', text: '생활 습관을 재미로 읽어 본 이야기예요. 몸이 불편하면 꼭 전문가와 상의해 주세요.' });
  return { id: 'body', title: '몸과 생활 리듬', emoji: '🌿', blocks };
}

const MIRROR_NAME = { test: '성격검사', type: '16유형', saju: '사주' };

function mirrorText(m) {
  const side = (v) => (v == null ? null : level(v, 45, 55));
  const avail = ['test', 'type', 'saju'].filter((k) => m[k] != null).map((k) => ({ k, name: MIRROR_NAME[k], side: side(m[k]) }));
  const pointing = avail.filter((a) => a.side !== 'mid');
  const mids = avail.filter((a) => a.side === 'mid');
  const T = MIRROR_TEXT[m.id];
  const many = avail.length >= 3 ? '세 거울' : '두 거울';
  const lbl = (s) => (s === 'high' ? m.right : m.left);

  if (m.verdict === '일치' && pointing.length) {
    const s = pointing[0].side;
    const headTxt = pointing.length === avail.length
      ? `${many}이 모두 '${lbl(s)}' 쪽을 가리켜요.`
      : `${josa(joinNames(pointing.map((p) => p.name)), '이')} '${lbl(s)}' 쪽을 가리키고, ${josa(joinNames(mids.map((p) => p.name)), '은')} 가운데쯤이에요.`;
    return `${headTxt} ${s === 'high' ? T.high : T.low}`;
  }
  if (avail.length === 1) {
    const only = avail[0];
    const body = only.side === 'mid' ? T.mid : (only.side === 'high' ? T.high : T.low);
    return `이 갈래는 ${josa(only.name, '이')} 혼자 비춰요. ${only.side === 'mid' ? '가운데쯤이에요.' : `'${lbl(only.side)}' 쪽이에요.`} ${body}`;
  }
  if (m.verdict !== '어긋남') {
    const headTxt = pointing.length === 0
      ? `${many} 모두 가운데 근처를 비춰요.`
      : `${josa(pointing[0].name, '은')} '${lbl(pointing[0].side)}' 쪽으로 살짝 기울었지만, 나머지는 가운데쯤이에요.`;
    return `${headTxt} ${T.mid}`;
  }
  // 어긋남
  const hi = pointing.filter((p) => p.side === 'high').map((p) => p.name);
  const lo = pointing.filter((p) => p.side === 'low').map((p) => p.name);
  let headTxt = `${josa(joinNames(hi), '은')} '${m.right}' 쪽, ${josa(joinNames(lo), '은')} '${m.left}' 쪽을 가리켜요.`;
  const sajuSide = avail.find((a) => a.k === 'saju');
  const testSide = avail.find((a) => a.k === 'test');
  const typeSide = avail.find((a) => a.k === 'type');
  let why = '';
  if (sajuSide && testSide && typeSide && testSide.side === typeSide.side && sajuSide.side !== testSide.side) {
    why = '검사 두 개는 같은 말을 하는데 사주만 다른 쪽이에요. 타고난 바탕보다 살면서 다듬어진 모습이 더 커졌을 수도 있어요.';
  } else if (testSide && typeSide && testSide.side !== 'mid' && typeSide.side !== 'mid' && testSide.side !== typeSide.side) {
    why = '같은 검사 안에서도 묻는 방식에 따라 답이 갈렸어요. 상황마다 다른 쪽을 꺼내 쓰고 있을 가능성이 커요.';
  } else if (sajuSide && testSide && !typeSide) {
    why = '응답과 사주가 서로 반대쪽을 비추고 있어요.';
  }
  if (mids.length) headTxt += ` ${josa(joinNames(mids.map((p) => p.name)), '은')} 가운데쯤이고요.`;
  return [headTxt, why, T.ask].filter(Boolean).join(' ');
}

function secMirrors(card) {
  const ms = mirrorList(card);
  const hasSaju = !!card.saju;
  const items = ms.map((m) => ({ ...m, text: mirrorText(m) }));
  const same = ms.filter((m) => m.verdict === '일치').length;
  const diff = ms.filter((m) => m.verdict === '어긋남').length;
  const total = COUNT_WORD[ms.length] || String(ms.length);
  let lead;
  if (diff === 0 && same === 0) lead = '거울들이 대부분 가운데쯤을 비춰요. 상황에 따라 모양을 바꾸는 결이라는 뜻이에요.';
  else if (diff === 0 && same === ms.length) lead = `${total} 갈래 모두에서 거울들이 같은 말을 해요. 보기 드물게 한결같은 결이에요.`;
  else if (diff === 0) lead = `엇갈리는 곳 없이, ${total} 갈래 중 ${COUNT_WORD[same]} 곳에서 거울들이 같은 말을 해요.`;
  else if (same === 0) lead = `${total} 갈래 중 ${COUNT_WORD[diff]} 곳에서 거울들이 엇갈려요. 엇갈리는 곳일수록 생각해 볼 거리가 많아요.`;
  else lead = `${total} 갈래 중 ${COUNT_WORD[same]} 곳은 거울들이 같은 말을 하고, ${COUNT_WORD[diff]} 곳은 엇갈려요.`;
  const intro = hasSaju
    ? '같은 질문을 세 개의 거울에 비춰 봤어요. **성격검사**, **16유형 성향**, 그리고 **사주**예요. 거울끼리 같은 말을 하면 그만큼 또렷한 결이고, 다른 말을 하면 생각해 볼 거리가 생긴 거예요.'
    : '같은 질문을 두 개의 거울에 비춰 봤어요. **성격검사**와 **16유형 성향**이에요. 거울끼리 같은 말을 하면 그만큼 또렷한 결이고, 다른 말을 하면 생각해 볼 거리가 생긴 거예요.';
  const blocks = [P(intro), { type: 'lead', text: lead }, { type: 'mirrors', items }];
  if (!hasSaju) blocks.push({ type: 'callout', tone: 'info', text: '생년월일을 넣으면 사주 거울이 하나 더 생겨요.' });
  return { id: 'mirrors', title: hasSaju ? '세 거울 비교' : '두 거울 비교', emoji: '🪞', blocks };
}

const LENS_LABEL = { test: '성격검사', type: '16유형 성향', saju: '사주' };
const sideKey = (s) => (s === 'left' ? 'low' : s === 'right' ? 'high' : 'mid');
const sideOf = (v) => (v == null ? null : ({ low: 'left', mid: 'mid', high: 'right' }[level(v, 45, 55)]));

/** 종합 결과: 세(두) 렌즈를 다수결로 묶고, 다른 쪽은 '소수 의견'으로 */
function secSynthesis(card) {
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
    const text = T[sideKey(side)] || '';
    // 소수 의견: 다수와 반대쪽을 가리키는 렌즈
    const dissent = defs.filter((k) => votes[k] !== side);
    let minority = null;
    if (dissent.length && side !== 'mid') {
      const otherSide = votes[dissent[0]];
      const otherLabel = otherSide === 'left' ? m.left : m.right;
      const names = joinNames(dissent.map((k) => LENS_LABEL[k]));
      const tail = dissent.includes('saju') && dissent.length === 1
        ? '타고난 바탕은 그쪽에 더 가까울 수 있어요.'
        : '상황에 따라 그 모습도 꽤 자주 나와요.';
      minority = `${josa(names, '은')} '${otherLabel}' 쪽으로 봐요. ${tail}`;
    }
    return { id: m.id, label: m.label, emoji: DIM_BY_ID[m.id] && DIM_BY_ID[m.id].emoji, side, sideLabel: side === 'mid' ? '가운데쯤' : (side === 'left' ? m.left : m.right), votes, text, minority };
  });
  const agree = items.filter((it) => it.side !== 'mid' && !it.minority).length;
  const split = items.filter((it) => it.minority).length;
  const total = COUNT_WORD[items.length] || String(items.length);
  let lead;
  if (split === 0 && agree === 0) lead = '여러 렌즈가 대부분 가운데쯤을 가리켜요. 상황에 따라 모양을 바꾸는 결이라는 뜻이에요.';
  else if (split === 0) lead = `${total} 갈래에서 렌즈들이 큰 엇갈림 없이 같은 쪽을 가리켜요. 그만큼 또렷한 결이에요.`;
  else lead = `${total} 갈래 중 ${COUNT_WORD[split] || split} 곳은 렌즈끼리 보는 쪽이 갈려요. 그런 곳엔 '소수 의견'으로 다른 해석도 같이 담았어요.`;
  const intro = hasSaju
    ? '**성격검사**, **16유형 성향**, **사주** 세 렌즈를 한자리에 모아, 더 많은 쪽으로 해석을 정리했어요. 다르게 보는 렌즈가 있으면 ‘소수 의견’으로 함께 적어 뒀어요.'
    : '**성격검사**와 **16유형 성향** 두 렌즈를 모아, 더 많은 쪽으로 해석을 정리했어요. 생년월일을 넣으면 **사주** 렌즈가 하나 더 생겨요.';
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
    { k: MANUAL_KV.charge.k, v: MANUAL_KV.charge.v[band3(d.energy)] },
    { k: MANUAL_KV.temp.k, v: MANUAL_KV.temp.v[band3(d.warmth)] },
    { k: MANUAL_KV.mode.k, v: MANUAL_KV.mode.v[band3(d.order)] },
    { k: MANUAL_KV.contact.k, v: MANUAL_KV.contact.v[band3(d.distance)] },
    { k: MANUAL_KV.care.k, v: MANUAL_KV.care.v[band3(d.emotion)] },
  ];
  const opt = { min: 3, max: 3 };
  return {
    id: 'manual', title: '{N} 사용 설명서', emoji: '📖',
    subtitle: '모임에 공유해서 미리 알려 주세요. 다들 고마워할 거예요.',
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

function lensBig5(card) {
  const b = card.big5 || {};
  const LV = ['낮은 편', '가운데', '높은 편'];
  const sections = [{
    id: 'big5-map', title: '성격 5요인', emoji: '🖐️',
    subtitle: '심리학에서 가장 널리 쓰는 성격 지도예요. 높고 낮음에 좋고 나쁨은 없어요.',
    blocks: [
      { type: 'meter', items: BIG5.map((f) => ({ label: f.name, left: f.left, right: f.right, value: Math.round(num(b[f.id])) })) },
      { type: 'callout', tone: 'info', text: '**정서 반응성**은 마음이 얼마나 쉽게 출렁이는지를 봐요. 높으면 섬세하게 느끼고, 낮으면 잔잔하게 넘겨요.' },
    ],
  }];
  for (const f of BIG5) {
    const v = Math.round(num(b[f.id]));
    const lv = band3(v);
    sections.push({
      id: `big5-${f.id}`, title: f.name, emoji: f.emoji,
      subtitle: `${v}점 · ${LV[lv]}`,
      blocks: [{ type: 'lead', text: f.head[lv] }, P(f.text[lv])],
    });
  }
  return { id: 'big5', title: '성격 5요인', emoji: '🖐️', sections };
}

const TYPE_ORDER = ['ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP', 'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ'];

function lensType16(card) {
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
    let note;
    if (cl < 20) note = '이 축은 거의 반반이라 상황 따라 바뀌어요.';
    else if (cl < 40) note = `${letter}(${sideName}) 쪽으로 살짝 기울었어요.`;
    else if (cl < 70) note = `${letter}(${sideName}) 쪽이 뚜렷해요.`;
    else note = `${letter}(${sideName}) 쪽이 아주 뚜렷해요.`;
    meterItems.push({ label: a.label, left: `${a.lo} · ${a.loName}`, right: `${a.hi} · ${a.hiName}`, value: Math.round(num(axes[a.id])), note });
    let text = isHi ? a.hiText : a.loText;
    if (cl < 20) text += ' 다만 이 축은 반반에 가까워서, 반대쪽 모습도 자주 나와요.';
    axisItems.push({ title: `${a.label} · ${letter} ${sideName}`, text });
  });
  const sections = [
    {
      id: 'type16-main', title: '16유형 성향', emoji: '🔤',
      blocks: [
        { type: 'lead', text: code },
        P(`**${T.nick}** ${T.emoji}`),
        P(T.intro),
      ],
    },
    {
      id: 'type16-axes', title: '네 갈래 축', emoji: '🎚️',
      subtitle: '막대가 가운데에 가까울수록 그 축은 상황 따라 바뀌어요.',
      blocks: [{ type: 'meter', items: meterItems }, list('plain', axisItems)],
    },
    {
      id: 'type16-all', title: '16가지 별명 한눈에', emoji: '🗂️',
      subtitle: '모임 친구들 코드도 찾아보세요.',
      blocks: [
        { type: 'kv', items: TYPE_ORDER.map((c) => ({ k: c, v: c === code ? `**${TYPE16[c].nick}** ← {N}` : TYPE16[c].nick })) },
        { type: 'callout', tone: 'info', text: '16유형은 네 갈래 선호를 묶은 이름표예요. 같은 코드라도 축마다 얼마나 뚜렷한지에 따라 꽤 다른 사람이 돼요.' },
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
  try { sections = sajuSelfSections(card.saju, card.nickname) || []; } catch (e) { sections = []; }
  if (!sections.length) {
    sections = [{ id: 'saju-empty', title: '사주', emoji: '🌗', blocks: [{ type: 'callout', tone: 'info', text: '사주 풀이를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.' }] }];
  }
  // 일간 이야기(첫 섹션) 다음에 이름 풀이를 끼운다
  const out = sections.length ? [sections[0], ...nameSecs, ...sections.slice(1)] : nameSecs;
  return { id: 'saju', title: '사주', emoji: '🌗', sections: out };
}

function lensRelation(card) {
  const ANX = Math.round(num(card.attach && card.attach.ANX));
  const AVO = Math.round(num(card.attach && card.attach.AVO));
  const key = ANX > 50 ? (AVO > 50 ? 'fearful' : 'anxious') : (AVO > 50 ? 'avoidant' : 'secure');
  const R = RELATION[key];
  const near = (v) => Math.abs(v - 50) <= 5;
  const blocks = [
    { type: 'lead', text: R.lead },
    {
      type: 'meter', items: [
        { label: '확인하고 싶은 마음', left: '느긋하게 믿어요', right: '자주 확인하고 싶어요', value: ANX },
        { label: '혼자 있고 싶은 마음', left: '가까이 기대요', right: '내 공간이 필요해요', value: AVO },
      ],
    },
    P(R.desc),
  ];
  const bothNear = near(ANX) && near(AVO);
  if (bothNear) {
    blocks.push({ type: 'callout', tone: 'fun', text: '두 점수가 모두 경계선 근처라, 상대나 상황에 따라 네 가지 스타일이 골고루 나올 수 있어요. 아래 네 가지를 다 읽어 보고 가장 "나" 같은 걸 골라 보세요.' });
  } else if (near(ANX) || near(AVO)) {
    const flip = near(ANX)
      ? (ANX > 50 ? (AVO > 50 ? 'avoidant' : 'secure') : (AVO > 50 ? 'fearful' : 'anxious'))
      : (AVO > 50 ? (ANX > 50 ? 'anxious' : 'secure') : (ANX > 50 ? 'fearful' : 'avoidant'));
    const which = near(ANX) ? '확인하고 싶은 마음' : '혼자 있고 싶은 마음';
    blocks.push({ type: 'callout', tone: 'fun', text: `${which}이 경계선 근처라, ${RELATION[flip].name} 모습도 꽤 섞여 있어요.` });
  }
  const order = ['secure', 'anxious', 'avoidant', 'fearful'];
  return {
    id: 'relation', title: '관계 스타일', emoji: '🤝',
    sections: [
      { id: 'rel-type', title: `관계 스타일: ${R.name}`, emoji: R.emoji, subtitle: bothNear ? `두 마음이 모두 가운데쯤이라, 굳이 고르면 ${R.name}에 가까워요` : R.short, blocks },
      { id: 'rel-good', title: `${R.name}의 강점`, emoji: '💪', blocks: [list('good', R.good.map(parseItem).map(({ title, text }) => ({ title, text })))] },
      { id: 'rel-want', title: '가까운 사람에게 바라는 것', emoji: '💌', blocks: [list('plain', R.want.map(parseItem).map(({ title, text }) => ({ title, text })))] },
      { id: 'rel-self', title: '스스로 해 볼 것', emoji: '🌱', blocks: [list('tip', R.self.map(parseItem).map(({ title, text }) => ({ title, text })))] },
      {
        id: 'rel-map', title: '네 가지 관계 스타일', emoji: '🧩',
        blocks: [
          { type: 'kv', items: order.map((k) => ({ k: `${RELATION[k].emoji} ${RELATION[k].name}`, v: k === key ? `**${RELATION[k].short}** ← {N}` : RELATION[k].short })) },
          { type: 'callout', tone: 'info', text: '관계 스타일은 타고난 성격이라기보다 지금까지의 관계 경험이 만든 습관에 가까워요. 그래서 누구와 어떤 관계를 맺느냐에 따라 조금씩 바뀌어요.' },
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
    intro: buildIntro(card, ranked, snip),
  };

  const sections = tidy([
    secWork(card, active, seed, snip, ranked),
    secLearn(card, ranked, seed),
    secPeople(card, active, seed, snip, ranked),
    secMood(card, active, seed, snip, ranked),
    secBody(card, ranked, seed),
    secFuture(card, active, seed, snip, ranked),
    secSynthesis(card),
    secManual(card, active, seed, name),
  ]);

  const lenses = [lensBig5(card), lensType16(card), lensSaju(card), lensRelation(card)]
    .map((l) => ({ ...l, sections: tidy(l.sections) }));

  return deepFill({ hero, sections, lenses }, { N: `${N} 님` });
}
