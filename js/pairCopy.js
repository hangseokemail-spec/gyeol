// 관계 보고서 문구 고르기 (관계 유형별 문구 + 변형)
// 내보내기: pairCopy(mode, seed), sajuCopy(mode, seed), makeResolver(layers, seedKey),
//           personOrder(cardA, cardB), __setModeCopy({ pair, saju })  ← 테스트용
//
// 문구를 찾는 순서(층):
//   1) 관계 유형 전용 파일   copy/pairModes/<mode>.js, copy/pairModes/saju/<mode>.js  (작가가 쓴 변형)
//   2) 관계 유형별 고정 문장 pairText.MODE_LINES[mode], pairText.SAJU_LINES[mode]
//   3) 공통 원본             pairText / pairChem / pairScenes / sajuPairText 의 기존 상수
// 위 층에 값이 있으면(빈 문자열·빈 배열 제외) 그 값을 쓰고, 없으면 아래 층으로 내려간다.
// 값이 배열이면 쌍마다 시드로 하나를 고른다: hashStr(seedKey|경로). 같은 쌍·같은 유형은 늘 같은 문장.
// {title, text} 같은 객체는 칸마다 아래 층으로 내려갈 수 있고, 배열 칸들은 같은 해시로 고르므로
// 길이가 같으면 같은 번호끼리 짝이 맞는다(제목 변형 i ↔ 본문 변형 i).
import { hashStr } from './util/text.js';
import * as T from './copy/pairText.js';
import { CHEM, TAGLINES_MORE, COMBO_GAP_WHY, COMBO_AMP_LINE, COMBO_MID_LINE, COMBO_CHASE_WHY } from './copy/pairChem.js';
import { SCENES, SCENE_INTRO } from './copy/pairScenes.js';
import { SAJU_BASE } from './copy/sajuPairText.js';
import LOVER from './copy/pairModes/lover.js';
import FAMILY from './copy/pairModes/family.js';
import FRIEND from './copy/pairModes/friend.js';
import WORK from './copy/pairModes/work.js';
import MENTOR from './copy/pairModes/mentor.js';
import S_LOVER from './copy/pairModes/saju/lover.js';
import S_FAMILY from './copy/pairModes/saju/family.js';
import S_FRIEND from './copy/pairModes/saju/friend.js';
import S_WORK from './copy/pairModes/saju/work.js';
import S_MENTOR from './copy/pairModes/saju/mentor.js';

export const MODE_IDS = ['lover', 'family', 'friend', 'work', 'mentor'];
const MODE_LABEL = { lover: '연인·부부', family: '가족', friend: '친구', work: '직장 동료', mentor: '선후배·사제' };
const PAIR_FILES = { lover: LOVER, family: FAMILY, friend: FRIEND, work: WORK, mentor: MENTOR };
const SAJU_FILES = { lover: S_LOVER, family: S_FAMILY, friend: S_FRIEND, work: S_WORK, mentor: S_MENTOR };

let pairOverride = null;
let sajuOverride = null;
/** 테스트용: 관계 유형 파일 대신 쓸 객체를 끼워 넣는다. 인자 없이 부르면 원래대로. */
export function __setModeCopy({ pair = null, saju = null } = {}) {
  pairOverride = pair;
  sajuOverride = saju;
}

const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.filter((x) => x != null && x !== '').length === 0);
function at(o, path) {
  let cur = o;
  for (const k of path) {
    if (cur == null || typeof cur !== 'object') return undefined;
    cur = cur[k];
  }
  return cur;
}

/**
 * 층 목록으로 문구 찾기 도구를 만든다.
 *  str(path, salt?)   문자열 하나 (배열이면 시드로 고름)
 *  obj(path, salt?)   {title, text, ...} — 칸마다 층을 내려가며 찾고, 배열 칸은 같은 해시로 고름
 *  union(path)        모든 층의 값을 이어 붙인 후보 목록 (중복 제거)
 *  pick(list, key)    아무 배열에서 하나 고르기
 *  shuffle(list, key) 시드 순서로 섞은 새 배열
 *  raw(path)          고르기 전 원래 값
 */
export function makeResolver(layers, seedKey, opts = {}) {
  const Ls = layers.filter(Boolean);
  // offset: 모든 고르기를 한 칸씩 옮긴다. 같은 쌍의 요약 탭이 렌즈 탭과 다른 변형을 고를 때 쓴다(변형이 둘 이상이면 늘 다른 번호).
  const base = opts.offset || 0;
  const h = (key) => hashStr(`${seedKey}|${key}`);
  const choose = (v, key, k = 0) => {
    if (!Array.isArray(v)) return v;
    const list = v.filter((x) => x != null && x !== '');
    if (!list.length) return undefined;
    return list[(h(key) + base + k) % list.length];
  };
  const raw = (path) => {
    for (const L of Ls) {
      const v = at(L, path);
      if (!isEmpty(v)) return v;
    }
    return undefined;
  };
  const keyOf = (path, salt) => path.join('.') + (salt == null ? '' : `#${salt}`);
  const pickFields = (o, key) => {
    const out = {};
    for (const [f, v] of Object.entries(o)) out[f] = Array.isArray(v) && v.every((x) => typeof x === 'string') ? choose(v, key) : v;
    return out;
  };
  return {
    raw,
    str(path, salt) {
      const v = raw(path);
      const s = choose(v, keyOf(path, salt));
      return typeof s === 'string' ? s : s == null ? '' : String(s);
    },
    /** k: 같은 칸을 다른 자리(다른 탭)에 또 보여 줄 때 k칸 옆 변형 */
    obj(path, salt, k = 0) {
      const key = keyOf(path, salt);
      let top = raw(path);
      // 객체 자체가 [객체, 객체] 변형 목록일 수도 있다
      if (Array.isArray(top) && top.some(isObj)) return pickFields(choose(top.filter(isObj), key, k) || {}, key);
      const fields = new Set();
      for (const L of Ls) { const o = at(L, path); if (isObj(o)) Object.keys(o).forEach((f) => fields.add(f)); }
      const out = {};
      for (const f of fields) {
        const v = raw([...path, f]);
        out[f] = Array.isArray(v) && v.every((x) => typeof x === 'string') ? choose(v, key, k) : v;
      }
      return out;
    },
    union(path) {
      const out = [];
      for (const L of Ls) {
        const v = at(L, path);
        for (const x of [].concat(v ?? [])) if (typeof x === 'string' && x && !out.includes(x)) out.push(x);
      }
      return out;
    },
    /** 같은 칸을 여러 사람에게 줄 때: k번째 사람은 고른 번호에서 k칸 옆 변형 (변형이 하나면 같은 문장) */
    nth(path, k = 0, salt) {
      const v = raw(path);
      if (!Array.isArray(v)) return typeof v === 'string' ? v : '';
      const list = v.filter((x) => typeof x === 'string' && x);
      if (!list.length) return '';
      return list[(h(keyOf(path, salt)) + base + k) % list.length];
    },
    pick(list, key) { return choose(list, key); },
    shuffle(list, key) {
      return list
        .map((x, i) => ({ x, r: h(`${key}#${i}`) }))
        .sort((a, b) => a.r - b.r)
        .map((o) => o.x);
    },
    pickFields(o, key) { return pickFields(o, key); },
  };
}

// ───────────── 관계(성격) 문구 ─────────────
const CHEM_DESC = Object.fromEntries(Object.values(CHEM).map((c) => [c.id, c.desc]));
const baseCache = {};
function pairBase(mode) {
  if (baseCache[mode]) return baseCache[mode];
  const sceneMap = {};
  for (const [pid, byMode] of Object.entries(SCENES)) if (byMode[mode]) sceneMap[pid] = byMode[mode];
  const promises = {};
  for (const [pid, byMode] of Object.entries(T.PROMISES)) if (byMode[mode]) promises[pid] = byMode[mode];
  const taglines = {};
  for (const c of Object.values(CHEM)) taglines[c.id] = [c.taglines[mode], ...((TAGLINES_MORE[c.id] || {})[mode] || [])].filter(Boolean);
  baseCache[mode] = {
    NOTES: T.NOTES, CARE: T.CARE, GOOD_COMP: T.GOOD_COMP, GOOD_AMP: T.GOOD_AMP, GOOD_CLOSE: T.GOOD_CLOSE,
    GOOD_SECURE: T.GOOD_SECURE, GIFTS: T.GIFTS, GIFT_SAME: T.GIFT_SAME,
    CODE_OVERLAP: T.CODE_OVERLAP, CODE_AXIS: T.CODE_AXIS, CODE_FUZZY: T.CODE_FUZZY, ATTACH_COMBO: T.ATTACH_COMBO,
    CHEM_DESC, COMBO_GAP_WHY, COMBO_AMP_LINE, COMBO_MID_LINE, COMBO_CHASE_WHY,
    TAGLINE: taglines,
    SCENES: sceneMap,
    PROMISES: promises,
    MODE_PROMISES: T.MODE_PROMISES[mode],
    // 관계 유형별로 하나씩만 있던 고정 문장 (MODE_LINES에 변형이 있으면 그쪽이 먼저)
    SCENE_INTRO: SCENE_INTRO[mode],
    GIFT_INTRO: T.GIFT_INTRO[mode],
    CHASE_MODE_LINE: T.CHASE_MODE_LINE[mode],
    ATTACH_MODE_LINE: T.ATTACH_MODE_LINE[mode],
    ATTACH_SHORT: T.ATTACH_SHORT,
    SUMMARY_LINE: `${MODE_LABEL[mode]} 사이로 보면 ${T.SUMMARY_LINE}`,
    MAP_SUMMARY: T.MAP_SUMMARY,
    MAP_SUBTITLE: T.SECTION.map.subtitle,
    PROMISE_INTRO: T.PROMISE_INTRO,
    SAJU_NOTE: T.SAJU_NOTE,
    SAJU_NONE: T.SAJU_NONE,
    SAJU_ONE_MISSING: T.SAJU_ONE_MISSING,
    SAJU_GOOD_TITLE: '사주로 봐도',
    SAJU_CARE_TITLE: '사주로 보면',
    SAJU_LENS_NOTE: '사주는 재미로 읽는 해석의 언어이고, 성격 궁합 계산에는 들어가지 않아요.',
    NAME_SUBTITLE: '한글 소리에 담긴 오행이에요.',
    NAME_NOTE: '한글 소리로만 본, 재미로 읽는 풀이예요. 성격 궁합 계산에는 들어가지 않아요.',
  };
  return baseCache[mode];
}

const safeMode = (mode) => (MODE_IDS.includes(mode) ? mode : 'lover');

/** 관계 보고서(성격 쪽) 문구 찾기 도구 */
export function pairCopy(mode, seed) {
  const md = safeMode(mode);
  const file = (pairOverride || PAIR_FILES)[md] || {};
  const lines = (T.MODE_LINES || {})[md] || {};
  return makeResolver([file, lines, pairBase(md)], `${seed}|${md}`);
}

/** 사주 궁합 문구 찾기 도구. offset 1 = 요약 탭용(렌즈 탭과 다른 변형) */
export function sajuCopy(mode, seed, offset = 0) {
  const md = safeMode(mode);
  const file = (sajuOverride || SAJU_FILES)[md] || {};
  const lines = (T.SAJU_LINES || {})[md] || {};
  return makeResolver([file, lines, SAJU_BASE], `${seed}|${md}|saju`, { offset });
}

/** 두 사람 중 누가 '첫째'인지 (A/B 순서와 상관없이 같은 답). 같은 문구를 둘에게 나눠 줄 때 쓴다. */
export function personOrder(cardA, cardB) {
  const k = (c) => `${(c && c.nickname) || ''}|${(c && c.createdAt) || ''}`;
  return k(cardA) <= k(cardB) ? { A: 0, B: 1 } : { A: 1, B: 0 };
}
