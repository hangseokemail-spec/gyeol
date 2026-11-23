// 모둠결 전용 — 조별 활동 역할을 알아보는 문항(학교판 검사에만).
// 결 문항 54개 가운데 조 짜기와 거리가 먼 10개(전시·그림 취향, 정리 습관, 첫인상 믿음, 관계 불안, 시선 받기 문항 일부)를 빼고
// 조 역할을 간접으로 보는 심리 문항 10개를 넣는다 → 검사 길이는 54문항 그대로(약 7분).
// 결 파일(questions.js)은 고치지 않는다: 이 파일이 '학교판 검사 순서(TEST_ITEMS)'를 따로 만든다.
// 문항 아이디: 결 문항은 q01~q54 그대로(뺀 것은 비어 있을 뿐), 새 문항은 m01~m10. 채점(scoring.js)은 모르는 키(T_…)를 건너뛰므로
// 성격·성향 점수는 남은 문항 평균으로, 역할 점수는 teamScores()로 따로 낸다. 역할도 조별 활동 장면도 묻지 않고, 평소 마음의 움직임으로 묻는다.
import { ITEMS } from '../questions.js';

// 역할: starter(첫마디·발표) planner(나누기·순서) idea(새 방향) warm(목소리 잇기·조율) calm(차분히 정리·마무리 점검)
export const TEAM_KEYS = { T_START: 'starter', T_PLAN: 'planner', T_IDEA: 'idea', T_LINK: 'warm', T_FINISH: 'calm' };

export const TEAM_ITEMS = [
  // 모둠·발표·과제 같은 말을 쓰지 않고, 평소 생각하고 움직이는 방식(주도성·구조화·확산적 사고·조망 수용·압박 속 침착함)으로 묻는다.
  // 역할마다 바로 문항 하나 + 거꾸로 문항 하나(다 '그렇다'로 고르는 경향을 상쇄).
  { id: 'm01', key: 'T_START', sign: 1, text: '아무도 먼저 움직이지 않으면 답답해서 결국 내가 먼저 움직이게 돼요.' },
  { id: 'm02', key: 'T_PLAN', sign: 1, text: '복잡한 일은 작은 단계로 쪼개 놓아야 덜 막막해요.' },
  { id: 'm03', key: 'T_IDEA', sign: 1, text: '평범한 물건을 보다가 원래 쓰임과 전혀 다른 쓸모를 떠올려 볼 때가 있어요.' },
  { id: 'm04', key: 'T_LINK', sign: 1, text: '누가 말을 하다 멈추면, 원래 하려던 말이 뭐였는지 마음에 걸려요.' },
  { id: 'm05', key: 'T_FINISH', sign: 1, text: '주변이 들떠 있을 때 오히려 머리가 차분해지면서 빠진 게 없나 살피게 돼요.' },
  { id: 'm06', key: 'T_START', sign: -1, text: '틀릴까 봐 확실해질 때까지 생각을 속으로만 굴릴 때가 많아요.' },
  { id: 'm07', key: 'T_PLAN', sign: -1, text: '일이 어떻게 흘러갈지는 미리 그려 보기보다 해 나가면서 알게 되는 편이에요.' },
  { id: 'm08', key: 'T_IDEA', sign: -1, text: '답 하나를 찾으면 다른 방법은 더 찾아보지 않게 돼요.' },
  { id: 'm09', key: 'T_LINK', sign: -1, text: '나와 생각이 많이 다른 사람은 왜 그렇게 생각하는지 짐작이 잘 안 돼요.' },
  { id: 'm10', key: 'T_FINISH', sign: -1, text: '일이 끝나 갈수록 마음이 급해져서 마지막을 서두르게 돼요.' },
];

// 학교판 검사에서 빼는 결 문항(본문으로 찾음 — 결 쪽 아이디가 바뀌어도 알아채게)
const DROP_TEXTS = [
  '전시회나 공연을 일부러 찾아다니는 편이에요.',          // O+
  '그림을 봐도 어디가 좋은 건지 잘 모르겠어요.',          // O-
  '처음 만난 사람도 일단 좋은 사람이라고 믿어요.',        // A+
  '지나친 친절을 보면 무슨 속셈인지 먼저 따져 봐요.',     // A-
  '쓴 물건은 바로 제자리에 돌려놓아요.',                  // C+
  '방이 어질러져 있어도 크게 신경 쓰이지 않아요.',        // C-
  '소중한 사람의 마음을 자꾸 확인하고 싶어져요.',         // ANX+
  '내가 아끼는 사람이 나를 그만큼 아끼는지 신경 쓰여요.', // ANX+
  '사람들의 시선이 나에게 모이면 은근히 신나요.',        // E+ (조 문항 m01·m06이 첫마디·나서기를 따로 봄)
  '눈에 띄지 않는 자리가 더 마음 편해요.',               // E-
];
const found = DROP_TEXTS.map((t) => ITEMS.find((it) => it.text === t)).filter(Boolean);
export const DROP_IDS = found.map((it) => it.id);

// 학교판 검사 순서: 결 문항 순서를 지키고, 새 문항은 다섯 문항마다 하나씩 고르게 끼운다
function build() {
  const base = ITEMS.filter((it) => !DROP_IDS.includes(it.id));
  const out = [];
  let ti = 0;
  base.forEach((it, i) => { out.push(it); if ((i + 1) % 5 === 3 && ti < TEAM_ITEMS.length) out.push(TEAM_ITEMS[ti++]); });
  while (ti < TEAM_ITEMS.length) out.push(TEAM_ITEMS[ti++]);
  return out;
}
export const TEST_ITEMS = build();

/** 역할 점수 0~100(문항에 답하지 않았으면 null) */
export function teamScores(answers) {
  const src = answers || {};
  const sum = {}, cnt = {};
  for (const it of TEAM_ITEMS) {
    const v = Number(src[it.id]);
    if (!Number.isInteger(v) || v < 1 || v > 5) continue;
    const r = TEAM_KEYS[it.key];
    sum[r] = (sum[r] || 0) + (it.sign === -1 ? 6 - v : v);
    cnt[r] = (cnt[r] || 0) + 1;
  }
  const out = {};
  for (const r of Object.values(TEAM_KEYS)) out[r] = cnt[r] ? Math.round(((sum[r] / cnt[r] - 1) / 4) * 100) : null;
  return Object.values(out).some((v) => v != null) ? out : null;
}

/** 점검용: 빼려던 문항을 못 찾았으면 알림(결 문항이 바뀐 것) */
export function check() {
  return { dropped: DROP_IDS.length, missing: DROP_TEXTS.filter((t) => !ITEMS.some((it) => it.text === t)), total: TEST_ITEMS.length };
}

// ───────────── 학생 결과에 붙이는 '조별 활동에서 잘 맞는 자리'(학생 본인·선생님만 봄)
const SEAT = {
  starter: { name: '첫발 떼는 자리', line: '모둠이 머뭇거릴 때 첫마디로 물꼬를 트는 힘이 있어요.', tip: '첫 시간에 "오늘은 여기까지 해 보자"를 먼저 말해 주면 모둠이 빨리 굴러가요.' },
  planner: { name: '길을 그리는 자리', line: '할 일을 나누고 순서를 세워서 모둠이 헤매지 않게 해요.', tip: '맡은 일을 한 줄로 적어 모둠에 나눠 주면 모두가 편해져요.' },
  idea: { name: '새 길을 여는 자리', line: '뻔한 답 옆에 다른 길을 하나 더 놓아 주는 힘이 있어요.', tip: '떠오른 생각은 다듬기 전에 일단 꺼내 보세요. 거친 생각이 모둠의 재료가 돼요.' },
  warm: { name: '목소리를 잇는 자리', line: '조용한 목소리도 들리게 하고, 갈린 의견을 한데 엮어요.', tip: '의견이 갈릴 때 "둘 다 좋은 점이 있네" 한마디가 모둠의 공기를 바꿔요.' },
  calm: { name: '끝을 여미는 자리', line: '들뜬 순간에 중심을 잡고, 마지막 점검으로 완성도를 끌어올려요.', tip: '마무리 점검은 시간이 드는 일이에요. 모둠에 미리 "마지막 10분은 내가 볼게"라고 말해 두세요.' },
};
export function teamSeats(card) {
  const t = card && card.team; if (!t) return null;
  const ranked = Object.entries(t).filter(([, v]) => v != null).sort((a, b) => b[1] - a[1]);
  if (!ranked.length) return null;
  return ranked.slice(0, 2).map(([r, v]) => ({ role: r, score: v, ...SEAT[r] }));
}
/** 결과 화면용 섹션(Section/Block 형식) */
export function teamSection(card, name) {
  const seats = teamSeats(card);
  if (!seats) return null;
  const who = `${String(name || '').trim()} 님`;
  const [a, b] = seats;
  const lead = b && a.score - b.score < 12
    ? `${who}은 조별 활동에서 **${a.name}**와 **${b.name}** 두 곳에 고루 잘 맞아요. 모둠 사정에 따라 어느 쪽이든 맡아도 좋아요.`
    : `${who}이 조별 활동에서 가장 편하게 힘을 내는 곳은 **${a.name}**예요.`;
  return {
    id: 'team', title: '조별 활동에서 잘 맞는 자리', emoji: '🧩',
    summary: { lead: a.name, points: seats.map((s) => s.name) },
    blocks: [
      { type: 'lead', text: lead },
      { type: 'list', style: 'good', items: seats.map((s) => ({ title: s.name, text: s.line })) },
      { type: 'list', style: 'tip', items: seats.slice(0, 1).map((s) => ({ title: '해 보면 좋은 것', text: s.tip })) },
      { type: 'p', text: '검사 속 몇몇 문항에서 드러난, 평소 생각하고 움직이는 방식을 조별 활동에 옮겨 본 거예요. 자리는 정해진 게 아니라, 그때그때 모둠에 필요한 자리를 골라 앉으면 돼요.' },
    ],
  };
}
