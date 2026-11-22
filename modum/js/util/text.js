// 한국어 조사 처리와 문구 템플릿 채우기
// 사용법: fill('{A은} 계획을, {B은} 즉흥을 좋아해요.', { A: '민수', B: '지훈' })
//  → '민수는 계획을, 지훈은 즉흥을 좋아해요.'
// 지원 토큰: {X} {X은} {X이} {X을} {X과} {X으로} {X아} {X이랑} {X이에요} {X의}
//  (X는 vars의 키. 한 글자 이상, 한글·영문 모두 가능)

const DIGIT_FINAL = { '0': true, '1': true, '2': false, '3': true, '4': false, '5': false, '6': true, '7': true, '8': true, '9': false };
const DIGIT_RIEUL = { '1': true, '7': true, '8': true };

function lastInfo(word) {
  // 끝에 붙은 괄호 설명은 읽지 않는다: '사람(3)' → '사람'
  const s = String(word ?? '').trim().replace(/\s*\([^()]*\)$/, '') || String(word ?? '').trim();
  if (!s) return { final: false, rieul: false };
  const ch = s[s.length - 1];
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    const jong = (code - 0xac00) % 28;
    return { final: jong !== 0, rieul: jong === 8 };
  }
  if (ch in DIGIT_FINAL) return { final: DIGIT_FINAL[ch], rieul: !!DIGIT_RIEUL[ch] };
  if (/[a-z]/i.test(ch)) {
    // 영문 이름은 대략적인 발음 규칙으로 판단
    const finalLetters = /[lmnr]$/i; // 받침처럼 들리는 끝소리
    const fin = finalLetters.test(s);
    return { final: fin, rieul: /[lr]$/i.test(s) };
  }
  return { final: false, rieul: false };
}

const JOSA = {
  '은': ['은', '는'],
  '이': ['이', '가'],
  '을': ['을', '를'],
  '과': ['과', '와'],
  '아': ['아', '야'],
  '이랑': ['이랑', '랑'],
  '이에요': ['이에요', '예요'],
  '이나': ['이나', '나'],
  '이라': ['이라', '라'],
};

/** 단어 뒤에 알맞은 조사를 붙인다. josa('민수','은') → '민수는' */
export function josa(word, kind) {
  const info = lastInfo(word);
  if (kind === '의') return `${word}의`;
  if (kind === '으로') return `${word}${info.final && !info.rieul ? '으로' : '로'}`;
  const pair = JOSA[kind];
  if (!pair) return `${word}${kind}`;
  return `${word}${info.final ? pair[0] : pair[1]}`;
}

const TOKEN = /\{([A-Za-z가-힣_]+?)(은|이에요|이랑|이나|이라|이|을|과|으로|아|의)?\}/g;

/** 템플릿 문자열의 토큰을 이름과 조사로 바꾼다. 모르는 토큰은 그대로 둔다. */
export function fill(template, vars = {}) {
  if (typeof template !== 'string') return template;
  return template.replace(TOKEN, (m, key, kind) => {
    if (!(key in vars)) return m;
    const word = vars[key];
    return kind ? josa(word, kind) : String(word);
  });
}

/** 배열에서 시드 기반으로 하나 고르기 (같은 사람에게는 늘 같은 문장) */
export function pick(arr, seed = 0) {
  if (!Array.isArray(arr) || arr.length === 0) return undefined;
  const i = Math.abs(Math.floor(seed)) % arr.length;
  return arr[i];
}

/** 문자열 → 32비트 해시 (시드용) */
export function hashStr(str) {
  let h = 2166136261 >>> 0;
  const s = String(str ?? '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** 0~100 점수를 구간으로 */
export function level(v, lo = 42, hi = 58) {
  if (v == null || Number.isNaN(v)) return 'mid';
  if (v < lo) return 'low';
  if (v > hi) return 'high';
  return 'mid';
}

export const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
