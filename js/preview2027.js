// 2027년 미리보기 [R4]
// yearPreview(card, opts) → { id:'y2027', title, emoji, summary:{lead,points}, sections:[...] }
// 2027 = 정미년(丁未). 丁 화·음, 未 토·음(지장간 본기 己 토). 재미로 읽는 한 해 흐름.
import { DIMS } from './integrate.js';
import { tenGodOf } from './saju.js';
import { zhiRelation } from './sajuPair.js';
import { fill, pick, hashStr, level, josa } from './util/text.js';

const YEAR = { num: 2027, gan: '丁', ganKo: '정', ganEl: '화', zhi: '未', zhiKo: '미', zhiEl: '토', hidden: '己', animal: '양' };
const num = (v, d = 50) => (v == null || Number.isNaN(Number(v)) ? d : Number(v));
const band3 = (v) => ({ low: 0, mid: 1, high: 2 }[level(num(v))]);
const DIM = Object.fromEntries(DIMS.map((d) => [d.id, d]));

// 오행 상생·상극으로 본 '그 기운이 나에게 주는 역할'
const GEN = { 목: '화', 화: '토', 토: '금', 금: '수', 수: '목' }; // 내가 낳는 것
const KE = { 목: '토', 화: '금', 토: '수', 금: '목', 수: '화' }; // 내가 이기는 것
function relGroup(day, x) {
  if (!day) return null;
  if (x === day) return '비겁';
  if (GEN[day] === x) return '식상';
  if (GEN[x] === day) return '인성';
  if (KE[day] === x) return '재성';
  if (KE[x] === day) return '관성';
  return null;
}

// 십성 그룹별 한 해 테마
const THEME = {
  비겁: {
    word: '나를 세우고, 또래와 나란히',
    weather: '내 힘으로 밀고 나가기 좋은 해예요. 혼자 서는 연습, 또래와 어깨를 겯는 일이 잘 풀려요.',
    do: ['@몸 체력 다지기|꾸준히 움직일 운동 하나를 정해 두면 한 해를 버티는 힘이 돼요.', '@독립 내 이름으로 해보기|남의 일을 돕기보다, 작게라도 내가 주인인 일을 하나 벌여 봐요.', '@동료 같이 할 사람 찾기|결이 비슷한 사람과 팀을 꾸리면 혼자보다 멀리 가요.'],
    care: ['@경쟁 이기려다 지치기|비교하고 앞서려는 마음이 커질 수 있어요. 내 속도만 봐요.', '@돈 섞인 사이|가까운 사이에 돈이 끼면 탈이 나기 쉬운 해예요. 선은 분명히.'],
  },
  식상: {
    word: '안에 있던 걸 꺼내 놓는',
    weather: '담아 둔 걸 밖으로 꺼내기 좋은 해예요. 말·글·솜씨로 표현하는 일에 바람이 불어요.',
    do: ['@표현 꺼내 보이기|배운 것, 만든 것을 사람들 앞에 내놓아 봐요. 반응이 길을 열어 줘요.', '@창작 취미를 바깥으로|혼자 즐기던 걸 작게라도 공유하거나 기록으로 남겨 봐요.', '@재능 재능 써먹기|잘하는 걸 돈이나 기회로 바꿔 보기 좋은 흐름이에요.'],
    care: ['@말 한마디|말이 앞서다 실수하기 쉬워요. 보내기 전에 한 번만 더 읽어요.', '@과로 다 벌이기|벌이는 일이 많아질수록 몸이 먼저 지쳐요. 쉬는 날을 지켜요.'],
  },
  재성: {
    word: '거두고 꼼꼼히 챙기는',
    weather: '벌여 둔 걸 거두고 실속을 챙기기 좋은 해예요. 돈·결과물·정리에 눈이 밝아져요.',
    do: ['@돈 실속 챙기기|수입과 지출을 한번 싹 정리하면 돈의 흐름이 또렷해져요.', '@결과 끝맺기|벌여 둔 일 중 마무리할 것을 골라 결과로 만들어 봐요.', '@관리 살림 손보기|공간·일정·물건을 정돈하면 한 해가 한결 가벼워져요.'],
    care: ['@욕심 한꺼번에|기회가 많아 보여 손을 많이 뻗치면 다 놓치기 쉬워요.', '@건강 돈 좇다 몸 놓기|바쁠수록 끼니와 잠을 먼저 챙겨요.'],
  },
  관성: {
    word: '책임을 지고 자리를 잡는',
    weather: '맡고 자리 잡기 좋은 해예요. 일·직책·자격처럼 나를 세워 주는 틀이 들어와요.',
    do: ['@일 한 걸음 올라서기|맡은 일에서 한 단계 책임을 더 져 보기 좋은 흐름이에요.', '@자격 틀 만들기|자격·시험·자리처럼 나를 증명할 틀을 하나 준비해 봐요.', '@습관 규칙 세우기|아침 루틴이나 마감 습관을 정해 두면 한 해가 단단해져요.'],
    care: ['@압박 다 짊어지기|책임이 몰리면 번아웃이 와요. 넘길 건 넘겨요.', '@규율 나를 조이기|스스로에게 너무 엄해지지 않게, 틈을 둬요.'],
  },
  인성: {
    word: '배우고 뿌리를 채우는',
    weather: '채우고 배우기 좋은 해예요. 공부·자격·쉼처럼 나를 깊게 하는 일에 힘이 실려요.',
    do: ['@공부 깊게 파기|관심 분야를 제대로 배워 두면 다음 해의 밑천이 돼요.', '@자격 자격 준비|미뤄 둔 공부나 자격에 손대기 좋은 흐름이에요.', '@쉼 뿌리 다지기|잘 쉬고 잘 자는 것만으로도 올해는 충분히 남는 장사예요.'],
    care: ['@미룸 생각만|배우고 재기만 하다 실행이 늦어질 수 있어요. 작게라도 시작해요.', '@의존 기대기|도움을 바라는 마음이 커질 수 있어요. 받되 혼자 설 몫도 남겨요.'],
  },
};
const ELEM_ACT = {
  목: '새로 시작하기·식물·산책·아침 햇빛',
  화: '사람 만나기·표현·운동·밝은 자리',
  토: '정리·살림·먹고 자기·꾸준한 루틴',
  금: '정돈·마무리·규칙·악기나 손일',
  수: '공부·휴식·물가·혼자만의 시간',
};
const SEASON = [
  { k: '봄 (3~5월)', el: '목', zhi: '寅卯辰' },
  { k: '여름 (6~8월)', el: '화', zhi: '巳午未' },
  { k: '가을 (9~11월)', el: '금', zhi: '申酉戌' },
  { k: '겨울 (12~2월)', el: '수', zhi: '亥子丑' },
];
// 널리 알려진 세상 흐름(수치·예언 없이)
const TRENDS = [
  { id: 'ai', t: '인공지능 도구가 일상 깊이 들어와요', hi: '{N}은 새로운 걸 잘 받아들이는 편이라, 올해 나온 도구를 먼저 익혀 두면 남보다 품을 크게 아껴요.', lo: '{N}은 검증된 길을 좋아하는 편이라, 유행을 다 좇기보다 손에 맞는 도구 하나를 깊게 길들이는 쪽이 이득이에요.', dim: 'openness' },
  { id: 'work', t: '일하는 방식이 더 유연해져요', hi: '{N}은 즉흥에 강한 편이라 유연한 흐름이 잘 맞아요. 다만 스스로 리듬 하나는 정해 둬요.', lo: '{N}은 계획이 분명할 때 힘이 나는 편이라, 유연한 환경일수록 나만의 틀을 먼저 세워 두면 편해요.', dim: 'order' },
  { id: 'rest', t: '쉼과 디지털 피로가 화두가 돼요', hi: '{N}은 마음이 섬세하게 움직이는 편이라, 알림을 줄이고 쉬는 시간을 지키는 게 특히 중요해요.', lo: '{N}은 비교적 잔잔한 편이지만, 올해는 의식적으로 화면에서 멀어지는 시간을 만들어 두면 좋아요.', dim: 'emotion' },
  { id: 'tie', t: '느슨하게 이어지는 관계가 늘어요', hi: '{N}은 사람과 함께일 때 충전되는 편이라, 가볍게 이어지는 모임이 올해 활력을 줘요.', lo: '{N}은 혼자 충전하는 편이라, 넓히기보다 깊은 몇 사람에게 공들이는 쪽이 더 남아요.', dim: 'energy' },
];

/* ───────── 블록 도우미 ───────── */
const P = (text) => ({ type: 'p', text });
const head = (text) => P(`**${text}**`);
const list = (style, items) => ({ type: 'list', style, items });
function parseItem(str) {
  let s = String(str).trim();
  let topic = null;
  if (s.startsWith('@')) { const sp = s.indexOf(' '); topic = s.slice(1, sp); s = s.slice(sp + 1).trim(); }
  const bar = s.indexOf('|');
  return bar < 0 ? { topic, text: s } : { topic, title: s.slice(0, bar).trim(), text: s.slice(bar + 1).trim() };
}
const items = (arr) => arr.map(parseItem).map(({ title, text }) => (title ? { title, text } : { text }));
const CALLOUT = { type: 'callout', tone: 'info', text: '사주로 보는 한 해 흐름은 재미로 읽는 해석이에요. 결정은 {N}의 상황과 판단으로 해 주세요.' };

/* ───────── 섹션 ───────── */
function secWeather(card, G) {
  const s = card.saju;
  const points = [];
  const blocks = [];
  if (s && s.dayElement) {
    const gStem = relGroup(s.dayElement, YEAR.ganEl); // 丁 화
    const gBranch = relGroup(s.dayElement, YEAR.zhiEl); // 未 토(본기 己)
    const tStem = THEME[gStem] || THEME['비겁'];
    const tBranch = THEME[gBranch] || tStem;
    const lead = `2027년은 ${YEAR.ganKo}미년, **불(丁)과 흙(未)의 해**예요. ${card.nickname ? '' : ''}{N}에게 올해는 '${tStem.word}' 기운이 가장 크고, 거기에 '${tBranch.word}' 결이 더해져요.`;
    blocks.push({ type: 'lead', text: lead }, P(tStem.weather));
    if (gBranch !== gStem) blocks.push(P(`여기에 ${tBranch.weather}`));
    // 화·토가 모자란 기운을 채우나, 넘치는 기운에 더하나
    const lack = s.lack || [];
    const exc = s.excess || [];
    const fills = [YEAR.ganEl, YEAR.zhiEl].filter((e) => lack.includes(e));
    const adds = [YEAR.ganEl, YEAR.zhiEl].filter((e) => exc.includes(e));
    if (fills.length) blocks.push(P(`원래 사주에서 조금 모자랐던 **${[...new Set(fills)].join('·')}** 기운을 올해가 채워 줘요. 비어 있던 자리가 메워지는 셈이라, 평소 약했던 쪽을 키우기 좋은 해예요.`));
    else if (adds.length) blocks.push(P(`이미 넉넉한 **${[...new Set(adds)].join('·')}** 기운에 올해가 힘을 더 보태요. 세진 기운을 좋은 데 쓰되, 한쪽으로 쏠리지 않게 균형을 챙기면 좋아요.`));
    else blocks.push(P('타고난 균형을 크게 흔들지 않는 해라, 무리 없이 내 리듬대로 한 해를 꾸리기 좋아요.'));
    // 지지 관계
    if (s.dayZhi) {
      const rel = zhiRelation(s.dayZhi, YEAR.zhi);
      if (rel && rel.type === '충') blocks.push(P('올해 흐름(未)이 {N의} 일지와 **부딪히는** 자리예요. 변화·이동·마음의 출렁임이 있을 수 있으니, 큰 결정은 한 박자 늦춰 봐요.'));
      else if (rel && (rel.type === '육합' || rel.type === '반합')) blocks.push(P('올해 흐름(未)이 {N의} 일지와 **잘 맞물리는** 자리예요. 사람·기회가 부드럽게 이어지기 좋아요.'));
    }
    blocks.push({ type: 'tags', items: [`${YEAR.ganKo}미년`, `불·흙의 해`, tStem.word.split(',')[0].trim()] });
    points.push(`${tStem.word}`, fills.length ? `${fills.join('·')} 기운을 채워요` : adds.length ? `${adds.join('·')} 기운이 세져요` : '균형 잡힌 해');
    return { id: 'y-weather', title: '2027년의 기운', emoji: '🌤️', summary: { lead: `${YEAR.ganKo}미년, 불과 흙의 해 — ${tStem.word}`, points: points.slice(0, 3) }, blocks };
  }
  // 사주 없는 카드
  blocks.push(
    { type: 'lead', text: '생년월일을 넣으면 사주로 본 2027년 흐름까지 함께 볼 수 있어요. 지금은 {N의} 성격과 요즘 세상 흐름으로 한 해를 그려 볼게요.' },
    P('다시 검사할 때 태어난 날을 넣으면, 올해 운의 결까지 이 자리에 채워져요.'),
  );
  return { id: 'y-weather', title: '2027년 들여다보기', emoji: '🌤️', summary: { lead: '성격과 세상 흐름으로 그려 본 한 해', points: ['성격 기반 미리보기', '생년월일 넣으면 운세도'] }, blocks };
}

function secDo(card, G) {
  const d = card.dims || {};
  const out = [];
  if (G) { out.push(...(THEME[G.stem].do)); if (G.branch !== G.stem) out.push(THEME[G.branch].do[0]); }
  // 성격 기반 한두 개
  if (band3(d.openness) === 2) out.push('@도전 새 길 내기|새로운 걸 잘 받아들이는 결이라, 안 해 본 일 하나를 올해 버킷리스트에 넣어 봐요.');
  else if (band3(d.order) === 2) out.push('@계획 한 해 설계|계획이 힘이 되는 결이라, 연초에 한 해 지도를 그려 두면 끝까지 밀고 가요.');
  if (band3(d.energy) === 2) out.push('@사람 자리 만들기|함께일 때 충전되는 결이라, 정기적으로 만나는 모임 하나를 만들어 두면 좋아요.');
  const chosen = dedupe(out, 6);
  return {
    id: 'y-do', title: '해 보면 좋은 것', emoji: '🌱',
    summary: { lead: '올해 흐름과 잘 맞아 힘이 덜 드는 일들이에요.', points: chosen.slice(0, 3).map((x) => parseItem(x).topic || parseItem(x).title).filter(Boolean) },
    blocks: [{ type: 'lead', text: '올해 바람이 불어 주는 쪽이에요. 힘을 여기에 실으면 덜 들이고 더 가요.' }, list('good', items(chosen))],
  };
}

function secCare(card, G) {
  const d = card.dims || {};
  const out = [];
  if (G) { out.push(...THEME[G.stem].care); if (G.branch !== G.stem) out.push(THEME[G.branch].care[0]); }
  if (band3(d.emotion) === 2) out.push('@마음 너무 많이 느끼기|올해는 마음이 쉽게 출렁일 수 있어요. 벅차면 잠시 멈추고 숨 고르기.');
  if (band3(d.order) === 0) out.push('@마감 미루기|즉흥이 매력이지만 올해는 작은 마감을 정해 두면 덜 쫓겨요.');
  const chosen = dedupe(out, 5);
  return {
    id: 'y-care', title: '조심할 것', emoji: '⚠️',
    summary: { lead: '겁먹을 일은 아니고, 살짝 신경만 쓰면 되는 것들.', points: chosen.slice(0, 3).map((x) => parseItem(x).topic || parseItem(x).title).filter(Boolean) },
    blocks: [{ type: 'lead', text: '큰일이 아니라, 알면 피해 갈 수 있는 작은 턱들이에요.' }, list('warn', items(chosen))],
  };
}

function secBoost(card, G) {
  const d = card.dims || {};
  const s = card.saju;
  const out = [];
  const lack = (s && s.lack) || [];
  if (lack.length) {
    for (const e of lack.slice(0, 2)) out.push(`@${e} ${e} 기운 채우기|사주에서 모자란 ${e} 기운은 '${ELEM_ACT[e]}' 같은 걸로 채워 줄 수 있어요.`);
  }
  // 약한 차원 보강
  const weak = DIMS.map((dd) => ({ id: dd.id, dev: Math.abs(num(d[dd.id]) - 50) })).sort((a, b) => a.dev - b.dev)[0];
  const BOOST = {
    energy: '혼자와 함께의 균형 — 바쁜 주엔 혼자, 처진 주엔 사람 쪽으로 저울을 옮겨 봐요.',
    emotion: '감정 날씨 적기 — 일주일에 한 번 마음을 짧게 적어 두면 출렁임이 보여요.',
    warmth: '솔직함과 배려 사이 — 거절은 부드럽게, 부탁은 분명하게 연습해 봐요.',
    order: '즉흥과 계획 사이 — 큰 틀만 정하고 안은 자유롭게 두는 절반짜리 계획을 써 봐요.',
    openness: '익숙함과 새로움 사이 — 한 달에 하나만 새로 시도해 균형을 맞춰 봐요.',
    distance: '거리 조절 — 가까워질 사람과 적당히 둘 사람을 스스로 정해 두면 편해요.',
  };
  out.push(`@균형 ${DIM[weak.id].label} 다듬기|${BOOST[weak.id]}`);
  if (band3(d.emotion) === 2) out.push('@회복 쉬는 기술|지치기 전에 쉬는 나만의 방법(산책·음악·낮잠)을 미리 정해 둬요.');
  else out.push('@성장 작은 배움|관심 가던 분야 하나를 올해 가볍게 배워 두면 다음이 열려요.');
  const chosen = dedupe(out, 5);
  return {
    id: 'y-boost', title: '보강할 것', emoji: '🧩',
    summary: { lead: '모자란 쪽을 살짝 채우면 한 해가 더 단단해져요.', points: chosen.slice(0, 3).map((x) => parseItem(x).topic || parseItem(x).title).filter(Boolean) },
    blocks: [{ type: 'lead', text: '넘치는 걸 줄이기보다, 비어 있는 쪽을 조금 채우는 게 올해의 숙제예요.' }, list('tip', items(chosen))],
  };
}

function secPeople(card, G) {
  const d = card.dims || {};
  const s = card.saju;
  const out = [];
  if (s && s.dayZhi) {
    const rel = zhiRelation(s.dayZhi, YEAR.zhi);
    if (rel && rel.type === '충') out.push('@변화 부딪힘|올해는 가까운 사이에서 마찰이 생기기 쉬워요. 욱하기 전에 하루만 묵혀 말해요.');
    else if (rel && (rel.type === '육합' || rel.type === '반합')) out.push('@인연 좋은 만남|사람 복이 붙는 해예요. 새로 이어지는 인연에 조금 더 마음을 열어 봐요.');
    else if (rel && rel.type === '원진') out.push('@거리 애매한 사이|가깝지도 멀지도 않은 관계가 신경 쓰일 수 있어요. 기대를 조금 내려놓아요.');
  }
  if (band3(d.warmth) === 2) out.push('@배려 다 받아주기|정이 많아 떠안기 쉬운 해예요. "지금은 어려워"라고 말하는 연습.');
  else if (band3(d.warmth) === 0) out.push('@표현 무뚝뚝해 보임|속은 따뜻한데 겉이 쿨해 오해받을 수 있어요. 한마디 더 건네 봐요.');
  if (band3(d.distance) === 2) out.push('@거리 혼자가 편해|거리 두는 게 편하지만, 올해는 믿는 사람 한둘에겐 먼저 다가가 봐요.');
  if (num(card.attach && card.attach.ANX) >= 60) out.push('@확인 자꾸 확인하기|불안해서 자주 확인하고 싶어질 수 있어요. 한 박자 늦추면 관계가 편해져요.');
  if (!out.length) out.push('@관계 결이 맞는 사람|올해는 넓히기보다, 결이 맞는 사람에게 공들이는 쪽이 더 남아요.');
  const chosen = dedupe(out, 5);
  return {
    id: 'y-people', title: '인간관계는 이렇게', emoji: '🫶',
    summary: { lead: '올해 사람 사이에서 특히 신경 쓰면 좋은 쪽.', points: chosen.slice(0, 3).map((x) => parseItem(x).topic || parseItem(x).title).filter(Boolean) },
    blocks: [{ type: 'lead', text: '올해 관계에서 조금만 신경 쓰면 한결 편해지는 것들이에요.' }, list('plain', items(chosen))],
  };
}

function secTrend(card) {
  const d = card.dims || {};
  const blocks = [{ type: 'lead', text: '요즘 세상이 가는 큰 방향을 {N의} 결에 맞춰 봤어요. 유행을 다 좇을 필요는 없어요.' }];
  const li = TRENDS.map((tr) => {
    const hi = band3(d[tr.dim]) === 2;
    return { title: tr.t, text: hi ? tr.hi : tr.lo };
  });
  blocks.push(list('plain', li));
  return {
    id: 'y-trend', title: '세상 흐름과 나', emoji: '🌐',
    summary: { lead: '요즘 세상 흐름을 내 성격에 맞춰 읽어요.', points: ['인공지능 도구', '유연한 일', '쉼과 느슨한 연결'] },
    blocks,
  };
}

function secSeason(card) {
  const s = card.saju;
  const el = (s && s.elements) || null;
  const blocks = [{ type: 'lead', text: '계절마다 세상 기운의 결이 달라요. {N의} 기운과 견줘 한 줄씩 적어 봤어요.' }];
  const li = SEASON.map((se) => {
    let text;
    if (el) {
      const mine = num(el[se.el], 20);
      if (mine >= 28) text = `${se.el} 기운이 센 계절이에요. {N}도 ${se.el}이 넉넉한 편이라 기운이 몰릴 수 있어요. 벌이기보다 고르게 쓰는 때.`;
      else if (mine <= 12) text = `${se.el} 기운이 도는 계절이에요. {N}에겐 모자란 쪽이라, 이 계절이 오히려 균형을 맞춰 줘요. 새 일 벌이기 좋아요.`;
      else text = `${se.el} 기운의 계절이에요. {N}에겐 무난한 때라, 무리 없이 내 리듬대로 보내기 좋아요.`;
    } else {
      text = `${se.el}의 계절. 이맘때 결에 맞춰 ${ELEM_ACT[se.el].split('·').slice(0, 2).join('·')} 같은 걸 가볍게 챙겨 봐요.`;
    }
    return { title: se.k, text };
  });
  blocks.push(list('plain', li), CALLOUT);
  return {
    id: 'y-season', title: '계절별 한 줄', emoji: '🍃',
    summary: { lead: '봄·여름·가을·겨울, 계절마다 한 줄 안내.', points: ['봄 목', '여름 화', '가을 금 · 겨울 수'] },
    blocks,
  };
}

/* ───────── 도우미 ───────── */
function dedupe(arr, max) {
  const seen = new Set();
  const out = [];
  for (const s of arr) {
    const it = parseItem(s);
    const key = it.topic || it.title || it.text;
    if (seen.has(key)) continue;
    seen.add(key); out.push(s);
    if (out.length >= max) break;
  }
  return out;
}
function deepFill(x, vars) {
  if (typeof x === 'string') return fill(x, vars);
  if (Array.isArray(x)) return x.map((y) => deepFill(y, vars));
  if (x && typeof x === 'object') { const o = {}; for (const [k, v] of Object.entries(x)) o[k] = deepFill(v, vars); return o; }
  return x;
}

/* ───────── 조립 ───────── */
export function yearPreview(card, opts = {}) {
  const N = `${String(card.nickname || '').trim() || '나'} 님`;
  const s = card.saju;
  let G = null;
  if (s && s.dayElement) G = { stem: relGroup(s.dayElement, YEAR.ganEl) || '비겁', branch: relGroup(s.dayElement, YEAR.zhiEl) || relGroup(s.dayElement, YEAR.ganEl) || '비겁' };
  const sections = [
    secWeather(card, G),
    secDo(card, G),
    secCare(card, G),
    secBoost(card, G),
    secPeople(card, G),
    secTrend(card),
    secSeason(card),
  ].map((sec) => ({ ...sec, blocks: sec.blocks.filter((b) => b && (b.type !== 'list' || (b.items && b.items.length)) && (b.text == null || String(b.text).trim())) }));

  const g = s && G ? THEME[G.stem].word : null;
  const summary = {
    lead: s ? `2027 ${YEAR.ganKo}미년은 {N}에게 '${g}' 기운이 큰 해예요.` : '{N의} 성격과 세상 흐름으로 그려 본 2027년이에요.',
    points: ['해 보면 좋은 것', '조심할 것 · 보강할 것', '인간관계 · 계절별'],
  };
  return deepFill({ id: 'y2027', title: '2027년 미리보기', emoji: '🔮', summary, sections }, { N });
}
