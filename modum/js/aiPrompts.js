// 결 — AI 풀이에 보낼 요청 만들기(개인 결과, 두 사람 관계)
// 보내는 것: 이름, 점수, 16유형 성향 코드, 사주 공개값 요약, 앱이 이미 보여 준 풀이의 요약.
// 보내지 않는 것: 생년월일·태어난 시각·네 기둥 전체·문항 응답 원본.
// 문장 원칙은 결 문장 작업 지침을 따른다(사람마다 다른 비유, 없는 말 지어내지 않기, 'MBTI'·'단톡방' 쓰지 않기).
import { DIMS } from './integrate.js';
import { LENGTHS } from './ai.js';

const clean = (t) => String(t ?? '').replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const cut = (t, n) => { const s = clean(t); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const num = (v) => (Number.isFinite(+v) ? Math.round(+v) : '-');

/** 섹션 하나를 몇 줄 요약으로 (앱이 이미 한 말과 어긋나지 않게 하려는 바탕) */
export function digest(sec, max = 420) {
  if (!sec) return '';
  const bits = [];
  if (sec.summary && sec.summary.lead) bits.push(sec.summary.lead);
  for (const b of sec.blocks || []) {
    if (['lead', 'p', 'callout'].includes(b.type) && b.text) bits.push(b.text);
    if (b.type === 'list') for (const it of b.items || []) bits.push(typeof it === 'string' ? it : [it.title, it.text].filter(Boolean).join(': '));
    if (b.type === 'scene') bits.push([b.title, b.text].filter(Boolean).join(': '));
    if (bits.join(' ').length > max) break;
  }
  return cut(bits.join(' / '), max);
}

function objLine(o) {
  if (!o || typeof o !== 'object') return '';
  return Object.entries(o).filter(([, v]) => v != null && typeof v !== 'object').map(([k, v]) => `${k} ${typeof v === 'number' ? Math.round(v * 10) / 10 : v}`).join(', ');
}

/** 결 카드 → 사람이 읽는 자료 줄 */
export function cardFacts(card, { label } = {}) {
  if (!card) return '(결과 없음)';
  const L = [];
  const who = label || `${clean(card.nickname) || '이 사람'} 님`;
  L.push(`이름: ${who}`);
  if (card.code) L.push(`16유형 성향 코드: ${card.code}`);
  if (card.dims) {
    L.push('통합 여섯 차원(0~100, 왼쪽 끝 0 ↔ 오른쪽 끝 100):');
    for (const d of DIMS) if (card.dims[d.id] != null) L.push(`- ${d.label} ${num(card.dims[d.id])} (${d.left} ↔ ${d.right}) — ${d.hint}`);
  }
  const b = card.big5 || {};
  if (Object.keys(b).length) L.push(`성격 5요인(0~100): 개방성 ${num(b.O)}, 성실성 ${num(b.C)}, 외향성 ${num(b.E)}, 친화성 ${num(b.A)}, 정서 민감성 ${num(b.N)}`);
  const a = card.axes || {};
  if (Object.keys(a).length) L.push(`16유형 네 축(0~100): 에너지 방향 ${num(a.EI)}(높을수록 E·바깥), 정보 보기 ${num(a.SN)}(높을수록 N·가능성), 판단 ${num(a.TF)}(높을수록 F·사람 마음), 생활 방식 ${num(a.JP)}(높을수록 P·유연함)`);
  const at = card.attach || {};
  if (Object.keys(at).length) L.push(`관계 스타일(0~100): 관계 불안 ${num(at.ANX)}, 거리 두기(회피) ${num(at.AVO)}`);
  if (card.team) L.push(`조별 활동 자리 점수(0~100): 첫발 떼기 ${num(card.team.starter)}, 길 그리기(계획) ${num(card.team.planner)}, 새 길 열기(아이디어) ${num(card.team.idea)}, 목소리 잇기 ${num(card.team.warm)}, 끝 여미기(마무리) ${num(card.team.calm)}`);
  const s = card.saju;
  if (s && s.dayGanKo) {
    const parts = [`일간 ${s.dayGanKo}${s.dayElement ? `(${s.dayElement}${s.dayYin != null ? (s.dayYin ? '·음' : '·양') : ''})` : ''}`];
    if (s.dayZhiKo) parts.push(`일지 ${s.dayZhiKo}${s.dayZhiElement ? `(${s.dayZhiElement})` : ''}`);
    if (s.zodiac) parts.push(`${s.zodiac}띠`);
    if (s.season) parts.push(`${s.season}에 태어남`);
    if (s.strength) parts.push(`힘 ${s.strength}`);
    if (Array.isArray(s.excess) && s.excess.length) parts.push(`많은 기운 ${s.excess.join('·')}`);
    if (Array.isArray(s.lack) && s.lack.length) parts.push(`적은 기운 ${s.lack.join('·')}`);
    L.push(`사주(참고 렌즈): ${parts.join(', ')}`);
    if (s.elements) L.push(`- 오행 비율(%): ${objLine(s.elements)}`);
    if (s.tenGods) L.push(`- 십신 무리(%): ${objLine(s.tenGods)}`);
    if (s.daewoon && s.daewoon.ko) L.push(`- 지금 대운: ${s.daewoon.ko}${s.daewoon.element ? `(${s.daewoon.element})` : ''}`);
    if (s.hasTime === false) L.push('- 태어난 시각은 몰라서 시주 없이 봤음');
  }
  return L.join('\n');
}

const RULES_COMMON = `
지켜 주세요
- 한국어 해요체로 써요. 사람은 "OO 님"으로 불러요.
- "MBTI"라는 말은 쓰지 말고 "16유형 성향"이라고 해요. "단톡방"이라는 말도 쓰지 않아요.
- 점수 하나씩 따로 읽지 말고, 점수끼리의 **조합**이 만드는 모습을 읽어요. 예: 바깥 에너지가 높은데 거리 두기도 높으면 "사람 속에서 힘이 나지만 끝나면 혼자만의 방이 꼭 필요한" 식으로.
- 50 근처(42~58)는 양쪽을 오가는 중간으로 읽고, 한쪽으로 단정하지 않아요.
- 주어진 자료와 앱 풀이에 없는 사실(직업, 가족, 사건, 나이, 사는 곳 등)을 지어내지 않아요. 예시 장면은 "이런 때가 있을 수 있어요"처럼 가능성으로 써요.
- 앱이 이미 한 풀이와 방향이 어긋나지 않게 하되, 같은 문장을 되풀이하지 말고 더 구체적인 장면·이유·방법을 보태요.
- 비유와 예시는 이 사람의 점수 조합에서 나온 것으로, 흔한 틀("마감 사흘 전", "판을 깐다" 같은 상투 표현)은 피하고 새롭게 써요.
- 사주는 참고 렌즈로 가볍게 덧붙이고, 운세처럼 앞날을 단정하거나 겁주지 않아요. 진단·치료·투자 같은 조언은 하지 않아요.
- 약점은 탓하지 말고 "이럴 때 이렇게 하면 덜 지쳐요"처럼 다룰 수 있는 모양으로 써요.
- 마크다운으로 써요: 갈래 제목은 "## ", 목록은 "- ", 강조는 **굵게**만. 표·코드·이모지 남발은 쓰지 않아요.
- 첫머리 인사, 끝맺음 요약, "도움이 되었길" 같은 말은 빼고 바로 본문으로 들어가요.`.trim();

/** 개인 결과 풀이 요청 */
export function selfRequest(card, rep, { length = 'normal', school = false } = {}) {
  const name = `${clean(card.nickname) || '이 사람'} 님`;
  const hero = (rep && rep.hero) || {};
  const secs = ((rep && rep.sections) || []).filter(Boolean);
  const pick = (id) => secs.find((x) => x.id === id);
  const six = ['work', 'learn', 'people', 'mood', 'body', 'future'].map(pick).filter(Boolean);
  const L = LENGTHS[length] || LENGTHS.normal;
  const system = `당신은 웹앱 '결'의 풀이 작가예요. '결'은 성격검사(5요인), 16유형 성향, 사주를 한데 읽어 한 사람의 결을 보여 줘요.
앱은 정해진 문장 조각을 골라 풀이를 보여 주는데, 점수 조합이 많아질수록 그 사람만의 결이 덜 드러나요. 당신은 같은 결과를 그 사람의 점수 조합에 꼭 맞게 더 세세하고 풍성하게 풀어 줘요.
${school ? '읽는 사람은 고등학생이에요. 학교생활(수업, 조별 활동, 친구, 시험, 진로) 장면으로 쓰고, 직장·연애·결혼·술자리 같은 어른 생활 장면은 쓰지 않아요. 여학교에서도 읽으니 외모·성별 고정관념 표현 없이 섬세하게, 그러면서도 위트 있게 써요. "3월" 같은 시기 표현은 쓰지 않아요.\n' : ''}
${RULES_COMMON}
- 분량: ${L.say}`;
  const prompt = `${name}의 결과예요.

[자료]
${cardFacts(card)}

[앱이 이미 보여 준 풀이 요약]
결 이름: ${clean(hero.name && hero.name.full)}
한 줄: ${clean(hero.tagline)}
태그: ${(hero.tags || []).map(clean).join(', ')}
${six.map((s) => `- ${s.title}: ${digest(s)}`).join('\n')}

[써 줄 것] 아래 갈래 제목을 그대로 "## "로 쓰고 순서대로 풀어 주세요.
## 점수 조합이 그리는 ${name}
(가장 두드러진 조합 두세 개가 서로 어떻게 맞물리는지. 겉으로 보이는 모습과 속마음이 다를 수 있는 지점)
## ${school ? '공부하고 조별 활동할 때' : '일하고 배울 때'}
(강점, 걸려 넘어지기 쉬운 곳, 주의할 점 — 장면 하나씩)
## 사람들 사이에서
(대인관계에서 빛나는 점과 오해받기 쉬운 점, 가까운 사람에게 이렇게 말해 두면 좋은 한마디)
## 마음 날씨와 몸의 리듬
(지칠 때의 신호, 다시 힘이 나는 방법)
## ${school ? '진로와 앞날 계획 세울 때' : '앞날 계획 세울 때'}
(계획을 세우는 이 사람만의 방식, 유의할 점)
## 이번 주에 해 볼 작은 실험
(바로 해 볼 수 있는 것 세 가지를 "- "로)`;
  return { system, prompt, maxTokens: L.tokens };
}

/** 두 사람 관계 풀이 요청 */
export function pairRequest(cardA, cardB, rep, mode, { length = 'normal' } = {}) {
  const nA = `${clean(cardA.nickname) || '나'} 님`, nB = `${clean(cardB.nickname) || '상대'} 님`;
  const L = LENGTHS[length] || LENGTHS.normal;
  const secs = ((rep && rep.sections) || []).filter(Boolean);
  const modeLabel = (mode && mode.label) || '친구';
  const system = `당신은 웹앱 '결'의 관계 풀이 작가예요. 두 사람의 성격검사·16유형 성향·사주 결과를 맞대어, 고른 관계(${modeLabel}) 안에서 둘이 어떻게 맞물리는지 풀어 줘요.
같은 궁합이라도 관계마다 장면·표현·예시가 달라야 해요. 지금은 "${modeLabel}" 사이예요${mode && mode.desc ? ` (${mode.desc})` : ''}. 이 관계에 어울리는 장면만 써요.
누가 낫다·못하다를 가리지 않고, 둘의 결이 만나는 모양을 읽어요. 한쪽을 탓하지 않아요.
${RULES_COMMON}
- 분량: ${L.say}`;
  const prompt = `관계: ${modeLabel}

[${nA} 자료]
${cardFacts(cardA)}

[${nB} 자료]
${cardFacts(cardB)}

[앱이 이미 보여 준 관계 풀이 요약]
둘의 결 이름: ${clean(rep && rep.comboName)}${rep && rep.chem && rep.chem.name ? ` · ${clean(rep.chem.name)}` : ''}
한 줄: ${clean(rep && rep.tagline)}
${secs.slice(0, 8).map((s) => `- ${s.title}: ${digest(s, 300)}`).join('\n')}

[써 줄 것] 아래 갈래 제목을 그대로 "## "로 쓰고 순서대로 풀어 주세요.
## 두 결이 만나는 모양
(점수 차이와 닮은 점이 만드는 둘만의 리듬)
## 잘 맞물리는 순간
(${modeLabel} 사이에서 서로를 살리는 장면 두세 개)
## 어긋나기 쉬운 지점
(무엇이 왜 엇갈리는지, 그때 각자 마음속에서 일어나는 일)
## ${nA}에게 · ${nB}에게
(각자 상대를 대할 때 해 보면 좋은 것 한두 가지씩)
## 둘이 함께 정해 두면 좋은 약속
(구체적인 약속 세 가지를 "- "로)`;
  return { system, prompt, maxTokens: L.tokens };
}

/** 깊은 풀이(본인만) → 자료 줄. 문장으로 이미 풀린 요약만 보낸다(간지·생년월일 없음) */
export function deepFacts(deepRep, max = 1600) {
  if (!deepRep || !(deepRep.sections || []).length) return '';
  return cut(deepRep.sections.map((s) => `- ${s.title}: ${digest(s, 360)}`).join('\n'), max);
}

/** 내 상황 물어보기(결 3.6) — 내 결을 바탕으로 지금 고민에 답하기 */
export function askRequest(card, rep, deepRep, question, { school = false } = {}) {
  const name = `${clean(card.nickname) || '이 사람'} 님`;
  const q = cut(question, 400);
  const secs = ((rep && rep.sections) || []).filter(Boolean);
  const six = ['work', 'learn', 'people', 'mood', 'body', 'future'].map((id) => secs.find((x) => x.id === id)).filter(Boolean);
  const system = `당신은 웹앱 '결'의 상담 작가예요. '결'은 성격검사(5요인), 16유형 성향, 사주를 한데 읽어 한 사람의 결을 보여 줘요.
지금은 ${name}이 자기 상황을 직접 물어요. 그 사람의 결(자료와 풀이)을 바탕으로, 이 질문에 꼭 맞는 답을 써요.
${school ? '읽는 사람은 고등학생이에요. 학교생활(수업, 조별 활동, 친구, 시험, 진로) 장면으로 쓰고, 어른 생활 장면은 쓰지 않아요. 외모·성별 고정관념 표현 없이 섬세하게 써요.\n' : ''}${RULES_COMMON}
- 첫 문단에서 질문에 바로 답해요. 그다음 "결로 보면" 왜 그런지(자료에서 근거 한두 개), 그리고 해 볼 것 두세 가지를 "- "로.
- 자료에 없는 사실(나이·직업·가족·건강 상태)은 지어내지 않아요. 상황이 애매하면 두 경우로 나눠 답해요.
- 사주는 재미로 읽는 해석이에요. 결정을 대신하지 말고, 고를 수 있게 돕는 말로 써요. 운명처럼 단정하거나 겁주는 말은 쓰지 않아요.
- 건강·법·돈 문제는 일반적인 이야기까지만 하고, 중요한 결정은 의사·전문가와 상의하라고 한 줄 덧붙여요.
- 질문에 많이 힘들거나 스스로를 해치고 싶은 마음이 보이면, 사주 풀이는 하지 말고 따뜻하게 마음을 받아 준 뒤 믿을 만한 사람이나 상담 전화(자살예방상담전화 109${school ? ', 청소년상담 1388' : ''})에 이야기해 보라고 권해요.
- 분량: 400~900자.`;
  const prompt = `${name}의 질문: "${q}"

[${name}의 자료]
${cardFacts(card)}

[앱이 보여 준 풀이 요약]
${six.map((s) => `- ${s.title}: ${digest(s, 260)}`).join('\n')}
${deepRep ? `\n[깊은 풀이 요약(본인만 보는 사주 해석)]\n${deepFacts(deepRep)}` : ''}`;
  return { system, prompt, maxTokens: 1800 };
}

