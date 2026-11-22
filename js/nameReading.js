// 이름 풀이 [R3] — 한글 발음오행으로 이름을 읽는다 (획수는 보지 않음)
// nameReading(name, sajuPublic) → { syllables, flow, fills, adds, oneLiner, sections } | null(한글 아님)
// 훈민정음 해례본 초성 오행: ㄱㅋㄲ 목 / ㄴㄷㄹㅌㄸ 화 / ㅇㅎ 토 / ㅅㅈㅊㅆㅉ 금 / ㅁㅂㅍㅃ 수
const CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
const CHO_ELEM = {
  ㄱ: '목', ㅋ: '목', ㄲ: '목',
  ㄴ: '화', ㄷ: '화', ㄹ: '화', ㅌ: '화', ㄸ: '화',
  ㅇ: '토', ㅎ: '토',
  ㅅ: '금', ㅈ: '금', ㅊ: '금', ㅆ: '금', ㅉ: '금',
  ㅁ: '수', ㅂ: '수', ㅍ: '수', ㅃ: '수',
};
const WORD = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' }; // 상생: 낳음
const KE = { 목: '토', 화: '금', 토: '수', 금: '목', 수: '화' }; // 상극: 이김
const isHangulSyll = (ch) => ch.charCodeAt(0) >= 0xac00 && ch.charCodeAt(0) <= 0xd7a3;

function relOf(a, b) {
  if (a === b) return { type: '비화', word: '같은 기운이 나란히', verb: '힘을 보태요' };
  if (GEN[a] === b) return { type: '상생', word: `${WORD[a]}가 ${WORD[b]}를 살리듯`, verb: '부드럽게 이어져요' };
  if (GEN[b] === a) return { type: '상생', word: `${WORD[b]}가 ${WORD[a]}를 살리듯`, verb: '부드럽게 받쳐 줘요' };
  if (KE[a] === b) return { type: '상극', word: `${WORD[a]}가 ${WORD[b]}를 누르듯`, verb: '살짝 부딪혀요' };
  if (KE[b] === a) return { type: '상극', word: `${WORD[b]}가 ${WORD[a]}를 누르듯`, verb: '살짝 당겨요' };
  return { type: '비화', word: '', verb: '이어져요' };
}

const P = (text) => ({ type: 'p', text });

export function nameReading(name, saju) {
  const raw = String(name || '').trim();
  const chars = [...raw].filter((c) => /\S/.test(c));
  const syl = chars.filter(isHangulSyll);
  if (syl.length < 1 || syl.length / Math.max(1, chars.length) < 0.6) return null; // 한글 이름이 아님

  const syllables = syl.map((ch) => {
    const code = ch.charCodeAt(0) - 0xac00;
    const cho = CHO[Math.floor(code / 588)];
    return { ch, cho, element: CHO_ELEM[cho] };
  });
  const flow = [];
  for (let i = 1; i < syllables.length; i++) flow.push({ from: syllables[i - 1].element, to: syllables[i].element, rel: relOf(syllables[i - 1].element, syllables[i].element) });

  // 이름이 담은 기운 집계
  const count = {};
  syllables.forEach((s) => { count[s.element] = (count[s.element] || 0) + 1; });
  const fills = [];
  const adds = [];
  if (saju) {
    const lack = saju.lack || [];
    const exc = saju.excess || [];
    for (const e of Object.keys(count)) {
      if (lack.includes(e)) fills.push(e);
      else if (exc.includes(e)) adds.push(e);
    }
  }

  // 흐름 요약
  const sang = flow.filter((f) => f.rel.type === '상생').length;
  const geuk = flow.filter((f) => f.rel.type === '상극').length;
  let flowLine;
  if (!flow.length) flowLine = `외자 이름이라 발음오행은 **${WORD[syllables[0].element]}(${syllables[0].element})** 하나로 또렷해요.`;
  else if (geuk === 0) flowLine = '글자에서 글자로 기운이 **막힘없이 흐르는** 이름이에요. 부르면 부드럽게 이어지는 소리예요.';
  else if (sang === 0) flowLine = '글자끼리 서로 **밀고 당기는** 이름이에요. 그만큼 야무지고 또렷한 기운을 품고 있어요.';
  else flowLine = '순하게 이어지는 자리와 살짝 부딪히는 자리가 **섞인** 이름이에요. 부드러움과 단단함을 함께 가졌어요.';

  // 한 줄 요약
  const elems = [...new Set(syllables.map((s) => s.element))];
  let oneLiner;
  if (fills.length) oneLiner = `이름이 사주에서 모자랐던 **${fills.map((e) => WORD[e]).join('·')}** 기운을 채워 주는, 잘 받쳐 주는 이름이에요.`;
  else if (adds.length && !fills.length) oneLiner = `이름이 이미 넉넉한 **${adds.map((e) => WORD[e]).join('·')}** 기운에 힘을 더해, 타고난 색을 더 진하게 하는 이름이에요.`;
  else if (elems.length >= 3) oneLiner = '여러 기운이 고루 담겨, 두루 균형 잡힌 이름이에요.';
  else oneLiner = `**${elems.map((e) => WORD[e]).join('·')}** 기운이 또렷하게 담긴 이름이에요.`;

  // 섹션
  const kv = syllables.map((s) => ({ k: s.ch, v: `${s.cho} · ${WORD[s.element]}(${s.element})` }));
  const blocks = [
    { type: 'lead', text: `${raw} — 소리로 읽어 본 이름이에요.` },
    { type: 'kv', items: kv },
    P(flowLine),
  ];
  if (flow.length) {
    const steps = syllables.map((s) => WORD[s.element]).join(' → ');
    blocks.push(P(`기운의 흐름: **${steps}**.`));
  }
  if (saju) {
    if (fills.length) blocks.push(P(`사주에서 조금 모자랐던 **${fills.map((e) => `${WORD[e]}(${e})`).join('·')}** 기운을 이름이 채워 줘요. 이름이 균형추 역할을 하는 셈이에요.`));
    else if (adds.length) blocks.push(P(`이미 넉넉한 **${adds.map((e) => `${WORD[e]}(${e})`).join('·')}** 기운을 이름이 더 북돋아요. 타고난 색이 더 분명해지는 쪽이에요.`));
    else blocks.push(P('이름의 기운이 사주의 균형을 크게 흔들지 않아, 무던하게 어울리는 이름이에요.'));
  }
  blocks.push(
    P(`한 줄로 말하면, ${oneLiner}`),
    { type: 'callout', tone: 'info', text: '한글 소리(발음오행)로만 봤어요. 한자 획수는 보지 않아요. 재미로 읽는 풀이예요.' },
  );

  return {
    syllables, flow, fills, adds, oneLiner,
    sections: [{ id: 'name-reading', title: '이름 풀이', emoji: '✍️', subtitle: '한글 소리에 담긴 오행이에요', blocks }],
  };
}
