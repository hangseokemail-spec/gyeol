// 이름 소리 분석 (공용) — 개인 이름 풀이·관계·모임에서 함께 쓴다
// 한글 음절만 본다. 한자 획수는 보지 않는다.
//  - 초성 발음오행 (현대 성명학에서 흔히 쓰는 『훈민정음운해』 계열 배당. 『훈민정음』 해례본은 ㅁㅂㅍ 토, ㅇㅎ 수로 반대): ㄱㅋㄲ 목 / ㄴㄷㄹㅌㄸ 화 / ㅇㅎ 토 / ㅅㅈㅊㅆㅉ 금 / ㅁㅂㅍㅃ 수
//  - 모음 밝기 (국어의 양성·음성 모음): 양성 ㅏㅐㅑㅒㅗㅘㅙㅚㅛ / 음성 ㅓㅔㅕㅖㅜㅝㅞㅟㅠㅡㅢ / 중성 ㅣ
//  - 받침 유무: 받침 있는 글자는 소리가 닫히며 끝나고, 없는 글자는 열린 채 끝난다
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
const JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
export const CHO_ELEM = {
  ㄱ: '목', ㅋ: '목', ㄲ: '목',
  ㄴ: '화', ㄷ: '화', ㄹ: '화', ㅌ: '화', ㄸ: '화',
  ㅇ: '토', ㅎ: '토',
  ㅅ: '금', ㅈ: '금', ㅊ: '금', ㅆ: '금', ㅉ: '금',
  ㅁ: '수', ㅂ: '수', ㅍ: '수', ㅃ: '수',
};
const YANG = new Set(['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ']);
const MID = new Set(['ㅣ']);
export const ELEM_WORD = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
export const ELEMS = ['목', '화', '토', '금', '수'];
const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' }; // a가 GEN[a]를 낳음
const KE = { 목: '토', 화: '금', 토: '수', 금: '목', 수: '화' }; // a가 KE[a]를 누름

const isHangulSyll = (ch) => { const c = ch.charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3; };

/** 두 오행의 관계: 'same' | 'aGenB'(a가 b를 살림) | 'bGenA' | 'aKeB'(a가 b를 누름) | 'bKeA' */
export function elemRel(a, b) {
  if (!a || !b) return null;
  if (a === b) return 'same';
  if (GEN[a] === b) return 'aGenB';
  if (GEN[b] === a) return 'bGenA';
  if (KE[a] === b) return 'aKeB';
  if (KE[b] === a) return 'bKeA';
  return null;
}

/**
 * nameSound('김하늘') →
 * { raw, chars:[{ch, cho, jung, jong, element, tone:'양'|'음'|'중', closed}], count:{목:1,…}, main, elements:[…순서대로 중복 없이],
 *   tone:{양,음,중}, toneLean:'양'|'음'|'고루', closed, open } | null (한글 이름이 아니면)
 * main: 가장 많은 오행. 같으면 이름 뒤쪽 글자의 오행.
 */
export function nameSound(name) {
  const raw = String(name || '').trim();
  const all = [...raw].filter((c) => /\S/.test(c));
  const syl = all.filter(isHangulSyll);
  if (syl.length < 1 || syl.length / Math.max(1, all.length) < 0.6) return null;
  const chars = syl.map((ch) => {
    const code = ch.charCodeAt(0) - 0xac00;
    const cho = CHO[Math.floor(code / 588)];
    const jung = JUNG[Math.floor((code % 588) / 28)];
    const jong = JONG[code % 28];
    return { ch, cho, jung, jong, element: CHO_ELEM[cho], tone: YANG.has(jung) ? '양' : MID.has(jung) ? '중' : '음', closed: !!jong };
  });
  const count = {};
  chars.forEach((c) => { count[c.element] = (count[c.element] || 0) + 1; });
  let main = null;
  let best = -1;
  chars.forEach((c) => { if (count[c.element] >= best) { best = count[c.element]; main = c.element; } });
  const tone = { 양: 0, 음: 0, 중: 0 };
  chars.forEach((c) => { tone[c.tone]++; });
  const toneLean = tone.양 > tone.음 ? '양' : tone.음 > tone.양 ? '음' : '고루';
  const closed = chars.filter((c) => c.closed).length;
  return { raw, chars, count, main, elements: [...new Set(chars.map((c) => c.element))], tone, toneLean, closed, open: chars.length - closed };
}
