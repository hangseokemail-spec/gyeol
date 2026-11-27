// 모둠결 — AI 풀이 요청(조별 역할 나누기, 학생 개인 결과)
// 학생 이름은 보내지 않는다: 〔A〕〔B〕… 기호로 바꿔 보내고, 받은 글에서 이름으로 되돌린다(조사도 맞춘다).
// 사주는 조 짜기에 쓰지 않으므로 조 풀이에는 보내지 않는다. 학생 개인 풀이는 선생님이 가진 깎은 카드(일간·띠·계절)만.
// 결 공통 부분(cardFacts, selfRequest)은 결 js/aiPrompts.js의 복사본을 쓴다.
import { cardFacts, selfRequest } from '../aiPrompts.js';
import { LENGTHS } from '../ai.js';
import { ACTIVITY, ACTIVITY_ROLES } from '../grouping.js?v=2.0';
import { josa } from '../util/text.js';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const tag = (i) => `〔${LETTERS[i] || `X${i}`}〕`;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 글 속 이름 → 기호 */
function hide(text, names) {
  let s = String(text ?? '');
  // 긴 이름부터, '이름 님'을 먼저
  const order = names.map((n, i) => ({ n: String(n || '').trim(), i })).filter((x) => x.n).sort((a, b) => b.n.length - a.n.length);
  for (const { n, i } of order) s = s.replace(new RegExp(`${esc(n)}\\s?님`, 'g'), tag(i));
  for (const { n, i } of order) if (n.length >= 2) s = s.replace(new RegExp(esc(n), 'g'), tag(i));
  return s;
}

const KIND = { 은: '은', 는: '은', 이: '이', 가: '이', 을: '을', 를: '을', 과: '과', 와: '과', 으로: '으로', 로: '으로', 이랑: '이랑', 랑: '이랑', 이나: '이나', 나: '이나', 이에요: '이에요', 예요: '이에요', 아: '아', 야: '아', 의: '의' };
/** 받은 글의 기호 → 'OO 님' + 알맞은 조사 */
export function unhideFn(names) {
  return (text) => String(text ?? '').replace(/〔([A-Z]|X\d+)〕(\s?님)?(이에요|이랑|이나|으로|예요|은|는|이|가|을|를|과|와|로|랑|나|아|야|의)?/g, (m, L, _n, j) => {
    const i = L.length === 1 ? LETTERS.indexOf(L) : +L.slice(1);
    const name = names[i];
    if (!name) return m;
    const base = `${String(name).trim()} 님`;
    return j ? josa(base, KIND[j] || j) : base;
  });
}

const SCHOOL_RULES = `
지켜 주세요
- 한국어 해요체로, 선생님이 읽는 글로 써요. 학생은 반드시 〔A〕처럼 꺾쇠 기호 그대로만 불러요(이름을 짓거나 '님'·'학생'을 붙이지 않아요).
- 고등학생의 학교생활(수업, 조별 활동, 발표, 실험, 토의) 장면으로만 써요. 직장·연애·술자리 같은 어른 생활 장면은 쓰지 않아요.
- 여학교에서도 쓰니 외모·성별 고정관념 없이 섬세하게, 그러면서도 따뜻하고 위트 있게 써요. "3월" 같은 시기 표현은 쓰지 않아요.
- 학생에게 꼬리표를 붙이지 않아요("문제", "약한 아이", "리더감 아님" 같은 말 금지). 누가 낫다·못하다를 가리지 않고, 점수는 '이럴 때 힘이 나는 편' 같은 경향으로만 말해요.
- 관계 불안·정서 민감성 같은 점수는 숫자나 진단처럼 말하지 말고 "마음을 세심하게 쓰는 편"처럼 조심스럽게 풀어요.
- 사주 이야기는 하지 않아요(조 짜기에 쓰지 않아요). "MBTI"라는 말 대신 "16유형 성향"이라고 해요.
- 주어진 자료에 없는 사실(성적, 가정, 친구 관계, 사건)을 지어내지 않아요.
- 강한 결의 학생 곁에서 받쳐 줄 수 있는 학생을 짚어, 서로 부딪히기보다 살리는 구조로 역할을 나눠요.
- 마크다운으로 써요: 갈래 제목은 "## ", 목록은 "- ", 강조는 **굵게**만. 첫인사·끝인사 없이 바로 본문.`.trim();

/**
 * 한 조의 역할 나누기 풀이
 * @param {object} o
 * @param {Array<{pid,name,card}>} o.members
 * @param {object} o.desc     describePlan 한 조 결과(why, covers, cautions, roleOf)
 * @param {string} o.activity
 * @param {string} [o.length]
 * @returns {{ system, prompt, maxTokens, post }}
 */
export function teamRequest({ members, desc = {}, activity = 'general', length = 'normal', title = '' }) {
  const names = members.map((m) => m.name);
  const act = ACTIVITY[activity] || ACTIVITY.general;
  const roleNames = ACTIVITY_ROLES[activity] || ACTIVITY_ROLES.general;
  const L = LENGTHS[length] || LENGTHS.normal;
  const maxTokens = Math.round(L.tokens * 0.62);
  const lines = members.map((m, i) => {
    if (!m.card) return `### ${tag(i)}\n(아직 결 없음 — 검사를 안 했거나 결과를 가렸어요. 다른 조원 자료로만 역할을 짐작해요.)`;
    const c = { ...m.card, nickname: tag(i), saju: null };
    const roles = (desc.roleOf && desc.roleOf[m.pid]) || [];
    return `### ${tag(i)}\n${cardFacts(c, { label: tag(i) })}${roles.length ? `\n앱이 본 잘 맞는 역할: ${roles.join(', ')}` : ''}`;
  });
  const system = `당신은 학교 조 편성 웹앱 '모둠결'의 풀이 작가예요. 선생님이 짠 한 조의 학생들 성격검사·16유형 성향·조별 활동 자리 점수를 보고, 이 조가 "${act.label}" 활동을 할 때 역할을 어떻게 나누면 서로 살리는지 선생님께 알려 줘요.
${SCHOOL_RULES}
- 분량: ${L.say} 역할 나누기는 학생마다 한 줄씩.`;
  const prompt = `활동: ${act.label} — ${act.desc}
이 활동에서 앱이 쓰는 역할 이름: ${Object.values(roleNames).join(', ')}
${title ? `조 편성: ${hide(title, names)}\n` : ''}조원 ${members.length}명

${lines.join('\n\n')}

[앱이 이미 보여 준 설명]
${[desc.why, ...(desc.covers || []), ...(desc.cautions || [])].filter(Boolean).map((t) => `- ${hide(t, names)}`).join('\n') || '- (없음)'}

[써 줄 것] 아래 갈래 제목을 그대로 "## "로 쓰고 순서대로.
## 이 조의 결
(이 조원들이 모이면 어떤 공기가 되는지 두세 문장)
## 역할 나누기
(조원마다 "- **〔A〕** · 맡으면 좋은 역할 — 그 까닭과 첫 행동 하나" 꼴로 한 줄씩. 역할이 겹치면 나눠 맡는 법도)
## 서로 받쳐 주는 짝
(누가 누구의 어떤 점을 받쳐 줄 수 있는지 한두 쌍)
## 선생님이 살짝 챙길 점
(두세 가지, 구체적인 말 한마디나 장치로)
## 첫 10분은 이렇게
(조가 처음 모였을 때 바로 해 볼 순서 세 단계를 "1. "로)`;
  return { system, prompt, maxTokens, post: unhideFn(names) };
}

/** 학생 한 사람 개인 결과 풀이(선생님 화면) — 이름은 기호로 보낸다 */
export function studentRequest(card, rep, { length = 'normal' } = {}) {
  const name = String(card.nickname || '').trim();
  const names = [name];
  const req = selfRequest({ ...card, nickname: tag(0) }, rep, { length, school: true });
  const note = '\n- 이 글은 선생님이 읽어요. 학생을 꼬리표로 묶지 말고, 이 학생이 수업과 조별 활동에서 힘을 낼 수 있게 돕는 쪽으로 써요. 학생은 〔A〕 기호로만 불러요.';
  return { system: req.system + note, prompt: hide(req.prompt, names), maxTokens: req.maxTokens, post: unhideFn(names) };
}
