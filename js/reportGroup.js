// 모임 총평 [R5]
// groupReport(members) → { id:'group', title, emoji, summary, headline, tags, sections }
// members = [{ id, nickname, card }] (2명 이상). 모임 전체를 하나의 결로 본다.
// 같은 모임(같은 사람들)에는 늘 같은 문장, 사람이 바뀌면 문장도 바뀐다 (시드: 참여자 아이디).
import { DIMS } from './integrate.js';
import { pairSummary } from './reportPair.js';
import { josa, hashStr } from './util/text.js';

const num = (v, d = 50) => (v == null || Number.isNaN(Number(v)) ? d : Number(v));
const nim = (n) => `${String(n || '').trim()} 님`;
const ELEMS = ['목', '화', '토', '금', '수'];
const ELEM_WORD = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };

const P = (text) => ({ type: 'p', text });
const list = (style, items) => ({ type: 'list', style, items });
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** 시드로 고르기: 같은 모임에는 늘 같은 문장 */
function mix(h) {
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}
const chooser = (seed) => (arr, salt) => (Array.isArray(arr) ? arr[mix(hashStr(`${seed}:${salt}`)) % arr.length] : arr);
/** 같은 시드로 섞기 (앞쪽 우선순위는 조금 남긴다) */
function shuffle(arr, seed, salt) {
  return arr.map((x, i) => ({ x, k: i * 0.6 + (mix(hashStr(`${seed}:${salt}:${i}`)) % 1000) / 1000 * 3 }))
    .sort((a, b) => a.k - b.k).map((o) => o.x);
}
const joinAnd = (words) => (words.length <= 1 ? (words[0] || '') : `${words.slice(0, -1).map((w) => josa(w, '과')).join(' ')} ${words[words.length - 1]}`);

function stats(members) {
  const dims = {};
  for (const d of DIMS) {
    const vals = members.map((m) => num(m.card.dims && m.card.dims[d.id]));
    const mean = avg(vals);
    const spread = Math.sqrt(avg(vals.map((v) => (v - mean) ** 2)));
    dims[d.id] = { mean, spread, vals };
  }
  // 16유형 글자 비율
  const letters = { E: 0, I: 0, N: 0, S: 0, F: 0, T: 0, J: 0, P: 0 };
  for (const m of members) {
    const code = m.card.code || '';
    [['E', 'I'], ['N', 'S'], ['F', 'T'], ['P', 'J']].forEach(([a, b], i) => {
      if (code[i] === a) letters[a] += 1; else if (code[i] === b) letters[b] += 1;
    });
  }
  // 일간 오행 분포
  const elem = {};
  let withSaju = 0;
  for (const m of members) {
    const e = m.card.saju && m.card.saju.dayElement;
    if (e) { elem[e] = (elem[e] || 0) + 1; withSaju += 1; }
  }
  // 모든 쌍
  const pairs = [];
  for (let i = 0; i < members.length; i++) for (let j = i + 1; j < members.length; j++) {
    try { pairs.push({ a: members[i], b: members[j], s: pairSummary(members[i].card, members[j].card) }); } catch { /* skip */ }
  }
  const chem = {};
  for (const p of pairs) chem[p.s.chem.name] = (chem[p.s.chem.name] || 0) + 1;
  return {
    n: members.length, dims, letters, elem, withSaju, pairs,
    sim: avg(pairs.map((p) => p.s.similarity)),
    comp: avg(pairs.map((p) => p.s.complement)),
    fric: avg(pairs.map((p) => p.s.friction)),
    spark: avg(pairs.map((p) => p.s.spark)),
    spreadAvg: avg(DIMS.map((d) => dims[d.id].spread)),
    chem,
  };
}

// 모임을 빗댄 한마디 (조건이 맞는 것 중 첫 번째 묶음에서 시드로 하나)
const METAPHORS = [
  { when: (st) => st.spreadAvg > 20, lines: [
    ['🎚️', '장르가 제각각인 플레이리스트 같은 모임이에요. 결이 다 달라서, 어떤 자리든 누군가는 꼭 어울려요.'],
    ['🎨', '색이 제각각인 물감 팔레트 같은 모임이에요. 섞기에 따라 어떤 색이든 만들어 낼 수 있어요.'],
    ['🍱', '칸마다 반찬이 다른 도시락 같은 모임이에요. 골고루 들어 있어서 한 끼가 든든해요.'],
  ] },
  { when: (st) => st.dims.energy.mean > 60 && st.dims.openness.mean > 58, lines: [
    ['🎉', '즉흥 연주가 끊이지 않는 밴드 같은 모임이에요. 모이면 에너지가 올라가고 새 아이디어가 튀어나와요.'],
    ['🎆', '불꽃놀이 같은 모임이에요. 모이기만 하면 새 계획이 하나씩 터져 나와요.'],
  ] },
  { when: (st) => st.dims.order.mean > 60 && st.dims.energy.mean < 48, lines: [
    ['🛠️', '조용한 공방 같은 모임이에요. 각자 제 몫을 야무지게 해내고, 벌인 일은 끝을 봐요.'],
    ['⏱️', '잘 맞춘 시계 같은 모임이에요. 요란하진 않아도 톱니가 맞물려 정확하게 굴러가요.'],
  ] },
  { when: (st) => st.dims.order.mean > 60, lines: [
    ['🗓️', '잘 짜인 여행 일정표 같은 모임이에요. 누가 말하지 않아도 준비물과 시간이 착착 맞아요.'],
    ['🧱', '반듯하게 쌓은 돌담 같은 모임이에요. 하나하나 제자리를 지켜서 쉽게 무너지지 않아요.'],
  ] },
  { when: (st) => st.dims.warmth.mean > 60, lines: [
    ['🍲', '따뜻한 식탁 같은 모임이에요. 서로 챙기는 정이 많아, 함께 있으면 마음이 놓여요.'],
    ['🔥', '난로 옆자리 같은 모임이에요. 누가 지쳐서 와도 금방 몸과 마음이 녹아요.'],
  ] },
  { when: (st) => st.dims.distance.mean < 40, lines: [
    ['⛺', '한 텐트에서 자는 캠핑 같은 모임이에요. 금방 가까워지고, 서로의 일을 내 일처럼 여겨요.'],
  ] },
  { when: (st) => st.dims.distance.mean > 60, lines: [
    ['🏠', '각자 방이 있는 셰어하우스 같은 모임이에요. 서로의 공간을 지켜 주면서도 필요할 땐 거실에 모여요.'],
  ] },
  { when: (st) => st.dims.openness.mean > 60, lines: [
    ['🗺️', '처음 가 보는 골목 같은 모임이에요. 모일 때마다 새 이야깃거리가 하나씩 생겨요.'],
  ] },
  { when: (st) => st.dims.energy.mean < 45, lines: [
    ['📚', '조용한 독서실 같은 모임이에요. 왁자하진 않아도 깊이 있는 대화가 오가요.'],
    ['🌫️', '새벽 호숫가 같은 모임이에요. 말수는 적어도 한마디 한마디에 무게가 있어요.'],
  ] },
  { when: () => true, lines: [
    ['🧺', '성격이 고루 섞인 잡화점 같은 모임이에요. 모난 데 없이 두루 어울려요.'],
    ['🥗', '잘 섞인 비빔밥 같은 모임이에요. 재료가 고루 어우러져서 누구와 짝지어도 맛이 나요.'],
    ['☕', '동네 단골 가게 같은 모임이에요. 튀지 않아도 편해서 자꾸 다시 모이게 돼요.'],
  ] },
];
function metaphor(st, pk) {
  const g = METAPHORS.find((m) => m.when(st));
  const [emoji, line] = pk(g.lines, 'metaphor');
  return { emoji, line };
}

function secOverview(members, st, pk) {
  const mp = metaphor(st, pk);
  const ps = [];
  ps.push(P(pk([`${st.n}명이 모인 이 모임은 ${mp.line}`, `한마디로, ${mp.line}`, `${st.n}명의 결을 겹쳐 보면 ${mp.line}`], 'ov1')));
  const leaned = DIMS.map((d) => ({ d, dev: st.dims[d.id].mean - 50, spread: st.dims[d.id].spread }))
    .sort((a, b) => Math.abs(b.dev) - Math.abs(a.dev));
  const top = leaned[0];
  const side = top.dev >= 0 ? top.d.right : top.d.left;
  const wide = leaned.filter((x) => x.spread > 18).map((x) => x.d.label);
  let p2 = pk([
    `전체로 보면 **${top.d.label}**${josa(top.d.label, '이').slice(top.d.label.length)} ‘${side}’ 쪽으로 가장 또렷하게 기울어요.`,
    `모임 전체를 하나로 보면 **${top.d.label}**에서 ‘${side}’ 쪽 색이 가장 진해요.`,
    `여섯 갈래 중 모임 색이 가장 진한 곳은 **${top.d.label}**, 그중에서도 ‘${side}’ 쪽이에요.`,
  ], 'ov2');
  if (wide.length) {
    const w = joinAnd(wide.slice(0, 2));
    p2 += ' ' + pk([
      `반대로 ${w} 쪽은 사람마다 폭이 넓어서, 그 자리에선 서로 다른 모습이 고루 나와요.`,
      `대신 ${josa(w, '은')} 사람마다 차이가 커서, 그 이야기를 꺼내면 의견이 갈리기 쉬워요. 그게 이 모임의 재미이기도 해요.`,
    ], 'ov2w');
  } else {
    p2 += ' ' + pk([
      '전체적으로 결이 비슷한 편이라, 함께 있으면 손발이 잘 맞아요.',
      '사람 사이 차이가 크지 않아서, 처음 만난 사이여도 금방 편해져요.',
    ], 'ov2n');
  }
  ps.push(P(p2));
  const L = st.letters;
  const eI = L.E >= L.I ? `밖으로 꺼내는 사람(${L.E})` : `안으로 모으는 사람(${L.I})`;
  const jP = L.J >= L.P ? `계획파(${L.J})` : `즉흥파(${L.P})`;
  let p3 = pk([
    `유형으로 보면 ${josa(eI, '이')} 좀 더 많고, ${josa(jP, '가')} 조금 앞서요.`,
    `16유형 글자로 세어 보면 ${josa(eI, '이')} 많은 편이고, ${josa(jP, '이')} 우세해요.`,
  ], 'ov3');
  const topChem = Object.entries(st.chem).sort((a, b) => b[1] - a[1])[0];
  if (topChem) p3 += ' ' + pk([`둘씩 묶어 보면 '${topChem[0]}' 결의 짝이 가장 자주 나와요.`, `두 사람씩 짝지으면 '${topChem[0]}' 조합이 가장 흔해요.`], 'ov3c');
  if (st.comp > st.sim) p3 += ' ' + pk(['전반적으로 닮음보다 서로 **채워 주는** 조합이 많은 모임이에요.', '비슷해서 편하기보다, 달라서 **서로 메워 주는** 쪽이 더 큰 모임이에요.'], 'ov3a');
  else p3 += ' ' + pk(['전반적으로 결이 **비슷해 편안한** 조합이 많은 모임이에요.', '서로 닮은 데가 많아서 **말하지 않아도 통하는** 순간이 잦은 모임이에요.'], 'ov3b');
  ps.push(P(p3));
  return {
    id: 'g-overview', title: '모임 총평', emoji: mp.emoji,
    summary: { lead: mp.line, points: [`${top.d.label} ‘${side}’ 쪽`, st.comp > st.sim ? '채워 주는 조합' : '비슷해 편한 조합'] },
    blocks: ps,
  };
}

// 강점 후보: 조건 + 제목 + 본문 두 가지
const STRENGTHS = [
  { when: (st) => st.spreadAvg > 15, title: '빈틈을 서로 메워요', text: ['결이 제각각이라, 한 사람이 약한 자리를 다른 사람이 자연스레 채워 줘요.', '잘하는 게 서로 달라서, 일을 나누면 빈자리가 거의 안 생겨요.'] },
  { when: (st) => st.dims.order.mean > 58, title: '계획이 탄탄해요', text: ['챙기고 정리하는 사람이 많아, 벌인 일이 흐지부지되지 않고 끝까지 가요.', '날짜 잡고 준비하는 데 강해서, 모임 약속이 한 번 정해지면 거의 깨지지 않아요.'] },
  { when: (st) => st.dims.warmth.mean > 58, title: '서로 챙기는 정이 깊어요', text: ['다정한 결이 많아, 누가 처지면 먼저 알아채고 손을 내밀어요.', '생일이나 힘든 일을 그냥 넘기지 않아요. 작은 일에도 안부를 묻는 사람이 꼭 있어요.'] },
  { when: (st) => st.dims.openness.mean > 58, title: '아이디어가 마르지 않아요', text: ['새로운 걸 좋아하는 사람이 많아, 뭘 하든 신선한 제안이 끊이지 않아요.', '"이거 해 보자"는 말이 자주 나와서, 같이 있으면 심심할 틈이 적어요.'] },
  { when: (st) => st.letters.E > st.letters.I && st.letters.I > 0, title: '말할 사람과 들어 줄 사람이 고루 있어요', text: ['말이 넘치는 사람과 가만히 들어 주는 사람이 섞여 있어, 대화가 한쪽으로 쏠리지 않아요.', '먼저 말을 꺼내는 사람과 끝까지 들어 주는 사람이 같이 있어서 대화가 편해요.'] },
  { when: (st) => st.dims.energy.mean > 58, title: '모이면 활기가 올라요', text: ['함께 충전되는 사람이 많아, 만남 자체가 에너지를 줘요.', '얼굴만 봐도 분위기가 살아나는 사람이 많아요. 피곤한 날 모여도 헤어질 땐 기운이 나 있어요.'] },
  { when: (st) => st.comp > 0.55, title: '서로 보완이 잘 돼요', text: ['다른 결끼리 맞물리는 짝이 많아, 혼자서는 못 할 일을 같이 해내요.', '한 사람이 놓친 걸 다른 사람이 줍는 일이 잦아요.'] },
  { when: (st) => st.dims.emotion.mean > 55, title: '마음을 세심하게 읽어요', text: ['감정에 민감한 사람이 있어, 분위기가 가라앉으면 금세 알아채고 보듬어요.', '말하지 않아도 표정을 읽는 사람이 있어서, 속상한 일을 혼자 삭이지 않게 돼요.'] },
  { when: (st) => st.dims.emotion.mean < 45, title: '흔들리지 않는 중심이 있어요', text: ['일이 꼬여도 모임 전체가 차분해서 같이 해결책을 찾아요.', '급한 일이 생겨도 누군가 "일단 정리해 보자"며 중심을 잡아요.'] },
  { when: (st) => st.dims.order.mean < 45, title: '분위기가 자유로워요', text: ['틀에 매이지 않는 사람이 많아, 함께 있으면 편하고 즉흥적인 즐거움이 있어요.', '계획이 틀어져도 "그럼 이거 하자"로 금방 바꿔 타요.'] },
  { when: (st) => st.dims.distance.mean > 58, title: '서로의 시간을 존중해요', text: ['각자 공간을 지켜 줘서, 오래 봐도 질리지 않아요.', '연락이 뜸해도 서운해하지 않아서, 오랜만에 만나도 어제 본 것처럼 편해요.'] },
  { when: (st) => st.dims.distance.mean < 42, title: '금방 가까워져요', text: ['새 사람이 들어와도 금방 한 식구처럼 챙겨요.', '처음 온 사람도 두 번째 모임쯤이면 오래 본 사이처럼 대해요.'] },
  { when: (st) => st.dims.openness.mean < 45, title: '맡기면 믿음이 가요', text: ['검증된 방법을 좋아하는 사람이 많아, 맡긴 일이 엉뚱하게 흘러가지 않아요.', '해 본 방식으로 차근차근 해서, 실수가 적고 결과가 예측돼요.'] },
  { when: (st) => st.dims.energy.mean < 45 && st.n >= 3, title: '깊은 대화가 가능해요', text: ['조용한 결이 많아, 한 주제를 오래 깊게 이야기할 수 있어요.', '수다보다 진지한 이야기에 강해서, 고민 상담 자리로 딱 좋아요.'] },
];
const STRENGTH_FILL = [
  { title: '두루 어울리는 결이에요', text: ['모난 데가 적어, 어떤 자리에서도 큰 마찰 없이 섞여요.', '누구와 짝지어도 무난하게 어울려서 자리 배치 걱정이 없어요.'] },
  { title: '각자 색이 분명해요', text: ['한 사람 한 사람 개성이 또렷해, 함께 있으면 이야깃거리가 많아요.', '서로 다른 이야기를 들고 와서, 모일 때마다 배우는 게 생겨요.'] },
  { title: '오래 볼수록 편해요', text: ['튀지 않아도 꾸준한 결이라, 시간이 지날수록 믿음이 쌓여요.', '처음엔 잔잔해 보여도, 만날수록 손발이 맞아 가는 모임이에요.'] },
];
function secStrength(members, st, pk, seed) {
  const hit = STRENGTHS.filter((x) => x.when(st));
  let chosen = hit.slice(0, 7);
  for (const f of STRENGTH_FILL) { if (chosen.length >= 5) break; chosen.push(f); }
  chosen = chosen.map((x) => ({ title: x.title, text: pk(x.text, x.title) }));
  // 앞의 두 개는 가장 뚜렷한 것으로 두고 나머지 순서는 모임마다 조금씩
  chosen = [...chosen.slice(0, 2), ...shuffle(chosen.slice(2), seed, 'st')];
  return {
    id: 'g-strength', title: '이 모임의 강점', emoji: '💪',
    summary: { lead: pk(['이 모임이 잘하는 것들을 넉넉히 꼽아 봤어요.', '여럿이 모였을 때 특히 빛나는 점들이에요.'], 'sts'), points: chosen.slice(0, 3).map((x) => x.title.slice(0, 16)) },
    blocks: [{ type: 'lead', text: pk(['여럿이 모였을 때 특히 빛나는 점들이에요.', '이 사람들이 모였기 때문에 생기는 힘이에요.', '하나씩 보면 안 보이고, 모여야 보이는 장점들이에요.'], 'stl') }, list('good', chosen)],
  };
}

const CARES = [
  { when: (st) => st.fric > 0.5, title: '부딪히는 결도 있어요', text: ['성향 차가 큰 짝이 있어 가끔 삐걱일 수 있어요. 다르다는 걸 미리 알아 두면 오해가 줄어요.', '정반대 결끼리 만나는 자리가 있어요. 한쪽이 틀린 게 아니라 방식이 다르다는 걸 기억해 두면 편해요.'] },
  { when: (st) => st.dims.order.mean < 45, title: '마감 챙길 사람이 적어요', text: ['즉흥파가 많아 일이 늘어질 수 있어요. 모일 때마다 ‘오늘의 총무’를 한 명 정해 두면 좋아요.', '약속 날짜가 "언제 한번"으로 끝나기 쉬워요. 헤어질 때 다음 날짜를 바로 잡아 두세요.'] },
  { when: (st) => st.letters.E > 0 && st.letters.I === 0, title: '다 같이 떠들면 정리가 안 돼요', text: ['말이 넘치는 사람이 많아요. 가끔 한 명이 흐름을 잡아 주면 대화가 길을 잃지 않아요.', '정할 게 있을 땐 "한 사람씩 한마디"로 돌아가며 말하면 결론이 빨리 나요.'] },
  { when: (st) => st.letters.I > 0 && st.letters.E === 0, title: '먼저 말 꺼내는 사람이 적어요', text: ['조용한 사람이 많아, 다들 눈치만 보다가 시간이 갈 수 있어요. 정할 일이 있으면 순서대로 한마디씩 하는 규칙이 도움이 돼요.', '"아무거나 좋아"가 이어지기 쉬워요. 선택지를 두세 개로 좁혀서 물어보면 금방 정해져요.'] },
  { when: (st) => st.dims.warmth.mean > 62, title: '서로 눈치 보다 할 말을 못 할 수 있어요', text: ['배려가 깊은 만큼 속말을 삼킬 수 있어요. ‘솔직해도 괜찮다’는 분위기를 만들어 둬요.', '다들 상대 기분을 먼저 생각해서, 불편한 이야기가 뒤로 밀려요. 작은 서운함은 작을 때 꺼내요.'] },
  { when: (st) => st.dims.warmth.mean < 42, title: '말이 세게 들릴 수 있어요', text: ['솔직한 사람이 많아, 의도와 달리 말이 날카롭게 전해질 때가 있어요. 농담에도 한 번씩 표정을 살펴요.', '결론부터 말하는 사람이 많아요. 듣는 사람이 서운해 보이면 "그런 뜻 아니야" 한마디를 덧붙여요.'] },
  { when: (st) => st.dims.emotion.mean > 60, title: '분위기가 같이 출렁일 수 있어요', text: ['마음이 섬세한 사람이 많아, 한 사람의 기분이 모임 전체로 번지기 쉬워요. 무거운 이야기 뒤엔 가벼운 화제로 쉬어 가요.', '걱정이 걱정을 부르기 쉬워요. 고민 이야기가 길어지면 "그럼 우리가 할 수 있는 건?"으로 방향을 돌려 봐요.'] },
  { when: (st) => st.dims.distance.mean > 60, title: '연락이 뜸해지기 쉬워요', text: ['각자 공간을 아끼는 사람이 많아, 누가 먼저 부르지 않으면 한참 못 볼 수 있어요. 정기 모임 날짜를 하나 박아 두세요.', '다들 "누가 연락하겠지" 하다가 몇 달이 갈 수 있어요. 연락 담당을 돌아가며 맡아 보세요.'] },
  { when: (st) => st.dims.openness.mean > 62 && st.dims.order.mean < 48, title: '벌인 일이 많아요', text: ['새 제안은 넘치는데 끝까지 가는 일이 적을 수 있어요. 한 번에 하나씩만 고르기로 정해 둬요.', '"다음엔 이거 하자"가 쌓여만 가기 쉬워요. 목록에서 이번 달에 할 것 하나만 골라요.'] },
  { when: (st) => st.sim > 0.6 && st.comp < 0.45, title: '비슷해서 자극이 적을 수 있어요', text: ['결이 닮아 편한 대신 새 바람이 적어요. 가끔 낯선 활동을 끼워 넣으면 활기가 돌아요.', '같은 생각을 하는 사람이 많아서, 놓치는 것도 같이 놓칠 수 있어요. 바깥 사람 의견을 한 번씩 들어 봐요.'] },
];
function secCare(members, st, pk) {
  let chosen = CARES.filter((x) => x.when(st)).slice(0, 4).map((x) => ({ title: x.title, text: pk(x.text, x.title) }));
  if (!chosen.length) chosen = [{ title: '큰 걸림돌은 안 보여요', text: pk(['눈에 띄게 조심할 조합은 없어요. 그래도 다름이 보이면 서로 한 번씩 물어봐 주세요.', '크게 부딪힐 조합은 안 보여요. 지금처럼 서로 묻고 듣는 습관만 지키면 돼요.'], 'care0') }];
  return {
    id: 'g-care', title: '조금 조심할 점', emoji: '🪧',
    summary: { lead: pk(['크진 않지만 알아 두면 좋은 것 몇 가지.', '미리 알면 한결 매끄러워지는 것들이에요.'], 'cas'), points: chosen.map((x) => x.title.slice(0, 16)) },
    blocks: [{ type: 'lead', text: pk(['겁낼 일은 아니고, 알아 두면 한결 매끄러워지는 것들이에요.', '모임이 오래 가려면 이 정도만 신경 써 주면 돼요.'], 'cal') }, list('warn', chosen)],
  };
}

const ROLE = {
  'energy+': { name: '분위기 메이커', why: ['자리를 환하게 데워요', '어색한 공기를 가장 먼저 깨요'] },
  'energy-': { name: '조용한 관찰자', why: ['한발 물러서 흐름을 읽어요', '말없이 보고 있다가 꼭 필요한 한마디를 해요'] },
  'warmth+': { name: '다정한 통역사', why: ['서로의 마음을 이어 줘요', '말 못 한 서운함을 먼저 알아채고 풀어 줘요'] },
  'warmth-': { name: '솔직한 돌직구', why: ['할 말을 분명히 해 줘요', '다들 망설일 때 결론을 꺼내요'] },
  'order+': { name: '든든한 닻', why: ['벌인 일을 끝까지 챙겨요', '날짜와 준비물을 빠짐없이 챙겨요'] },
  'order-': { name: '아이디어 공장', why: ['즉흥으로 판을 벌여요', '막힌 계획에 다른 길을 내요'] },
  'openness+': { name: '길잡이 탐험가', why: ['안 가 본 길을 먼저 내요', '새로 해 볼 거리를 가장 많이 들고 와요'] },
  'openness-': { name: '믿음직한 기준점', why: ['검증된 길을 지켜 줘요', '무리한 계획에 브레이크를 걸어 줘요'] },
  'emotion+': { name: '섬세한 감지기', why: ['분위기 변화를 먼저 느껴요', '누가 힘든지 가장 먼저 알아봐요'] },
  'emotion-': { name: '흔들림 없는 바위', why: ['어떤 일에도 차분해요', '다들 동요할 때 중심을 잡아요'] },
  'distance+': { name: '쿨한 자유인', why: ['적당한 거리로 숨통을 틔워요', '모임이 답답해지지 않게 바람을 넣어요'] },
  'distance-': { name: '끈끈한 연결고리', why: ['사람들을 가깝게 묶어요', '흩어진 사람들을 다시 불러 모아요'] },
};
const ALL_ROUNDER = { name: '올라운더', why: ['어느 자리에나 무던히 녹아들어요', '빈자리가 생기면 어디든 채워요'] };

/** 사람마다 어울리는 역할 후보(두드러진 순) */
function roleCands(card) {
  return DIMS.map((d) => ({ key: d.id + ((num(card.dims && card.dims[d.id]) - 50) >= 0 ? '+' : '-'), dev: Math.abs(num(card.dims && card.dims[d.id]) - 50) }))
    .sort((a, b) => b.dev - a.dev);
}
/** 역할 나눠 주기: 같은 역할이 몰리지 않게, 첫째 역할이 겹치면 둘째로 */
function assignRoles(members) {
  const used = {};
  const order = members.map((m, i) => ({ m, i, c: roleCands(m.card) })).sort((a, b) => b.c[0].dev - a.c[0].dev);
  const out = new Array(members.length);
  for (const o of order) {
    let role = null;
    if (o.c[0].dev < 6) role = ALL_ROUNDER;
    else {
      const free = o.c.find((x) => x.dev >= 8 && !used[x.key]);
      const pickKey = free ? free.key : o.c[0].key;
      role = ROLE[pickKey] || ALL_ROUNDER;
      used[pickKey] = (used[pickKey] || 0) + 1;
    }
    out[o.i] = role;
  }
  return out;
}

function secRoles(members, st, pk) {
  const roles = assignRoles(members);
  const assigned = members.map((m, i) => ({ m, role: roles[i] }));
  if (members.length <= 10) {
    const li = assigned.map(({ m, role }) => ({ title: `${nim(m.nickname)} — ${role.name}`, text: `${pk(role.why, m.id + role.name)}.` }));
    return {
      id: 'g-roles', title: '모임 안의 역할', emoji: '🎭',
      summary: { lead: '한 사람씩, 이 모임에서 맡으면 어울릴 자리예요.', points: assigned.slice(0, 3).map(({ role }) => role.name) },
      blocks: [{ type: 'lead', text: pk(['정해진 자리는 아니지만, 결을 보면 이런 역할이 어울려요.', '각자의 결이 이 모임에서 가장 빛나는 자리예요.'], 'rl') }, list('plain', li)],
    };
  }
  // 10명 초과: 역할별로 묶기
  const byRole = {};
  for (const { m, role } of assigned) (byRole[role.name] = byRole[role.name] || { why: pk(role.why, role.name), names: [] }).names.push(nim(m.nickname));
  const li = Object.entries(byRole).sort((a, b) => b[1].names.length - a[1].names.length)
    .map(([name, v]) => ({ title: `${name} (${v.names.length}명)`, text: `${v.why}. ${v.names.slice(0, 6).join(', ')}${v.names.length > 6 ? ' 외' : ''}` }));
  return {
    id: 'g-roles', title: '모임 안의 역할', emoji: '🎭',
    summary: { lead: '사람이 많아 역할별로 묶어 봤어요.', points: Object.keys(byRole).slice(0, 3) },
    blocks: [{ type: 'lead', text: '비슷한 역할끼리 묶어 봤어요.' }, list('plain', li)],
  };
}

const TOGETHER = [
  { when: (st) => st.dims.energy.mean > 56 && st.dims.openness.mean > 54, title: '낯선 데로 떠나는 당일치기', text: ['활기와 호기심이 많은 모임이라, 안 가 본 동네 탐방이 특히 즐거워요.', '기차 타고 한 시간 거리, 아무도 안 가 본 동네를 골라 보세요. 이 모임엔 그게 제일 신나요.'] },
  { when: (st) => st.dims.order.mean > 56, title: '목표 있는 프로젝트', text: ['계획을 잘 세우는 모임이라, 함께 뭔가를 끝까지 만들어 내는 일이 잘 맞아요.', '같이 마라톤 완주나 책 한 권 함께 읽기처럼 끝이 분명한 목표를 정해 보세요.'] },
  { when: (st) => st.dims.warmth.mean > 56, title: '둘러앉는 밥상', text: ['정이 많은 모임이라, 같이 요리하고 나눠 먹는 자리에서 가장 빛나요.', '각자 한 가지씩 음식을 들고 오는 집들이가 이 모임엔 딱이에요.'] },
  { when: (st) => st.dims.emotion.mean > 55 || st.dims.openness.mean > 56, title: '이야기 나누는 모임', text: ['깊이 느끼고 생각하는 사람이 많아, 책·영화 한 편 두고 나누는 대화가 오래 남아요.', '같은 영화를 보고 각자 느낀 장면 하나씩 말해 보세요. 생각보다 오래 이야기하게 돼요.'] },
  { when: (st) => st.spreadAvg > 18, title: '역할 나눠 맡는 활동', text: ['결이 다양하니, 각자 잘하는 몫을 나눠 맡는 활동이 효율도 재미도 좋아요.', '캠핑처럼 할 일이 여러 갈래인 활동에서 이 모임의 다양함이 빛나요.'] },
  { when: (st) => st.dims.energy.mean > 56, title: '몸 쓰는 활동', text: ['걷기 모임이나 가벼운 운동처럼 같이 움직이는 날 분위기가 가장 좋아요.', '볼링이나 배드민턴처럼 편 나눠 하는 놀이에서 웃음이 가장 많이 터져요.'] },
  { when: (st) => st.dims.energy.mean < 46, title: '조용히 머리 쓰는 놀이', text: ['시끌벅적한 술자리보다 둘러앉아 하는 보드게임이 편하고 즐거워요.', '조용한 찻집에서 퍼즐이나 보드게임 하나 펼쳐 두면 시간 가는 줄 몰라요.'] },
  { when: (st) => st.dims.openness.mean > 56, title: '다 같이 처음 배워 보기', text: ['도자기나 요리 원데이 클래스처럼 다 같이 처음 해 보는 걸 배우면 이야깃거리가 금방 쌓여요.', '아무도 안 해 본 취미 하나를 같이 시작해 보세요. 서툰 모습끼리 금방 가까워져요.'] },
  { when: (st) => st.dims.order.mean > 56 && st.dims.warmth.mean > 52, title: '함께하는 나눔', text: ['계획도 잘 세우고 정도 많아서, 누군가를 돕는 일을 같이 하면 보람이 커요.', '봉사 활동처럼 준비가 필요한 좋은 일을 같이 하면 이 모임의 장점이 다 나와요.'] },
  { when: (st) => st.dims.distance.mean > 58, title: '각자 하고 모여서 나누기', text: ['같은 책을 각자 읽고 모여 이야기하는 식이 부담 없고 오래 가요.', '각자 찍은 사진이나 써 본 글을 들고 와 보여 주는 모임이 잘 맞아요.'] },
];
function secTogether(members, st, pk, seed) {
  const hit = shuffle(TOGETHER.filter((x) => x.when(st)), seed, 'tg').slice(0, 4).map((x) => ({ title: x.title, text: pk(x.text, x.title) }));
  hit.push({ title: '가볍게 자주 보기', text: pk(['거창한 모임보다, 짧아도 자주 얼굴 보는 쪽이 이 모임엔 더 잘 맞아요.', '한 달에 한 번 긴 만남보다, 짧은 점심 약속을 자주 잡는 편이 오래 가요.'], 'tgx') });
  return {
    id: 'g-together', title: '함께하면 좋은 것', emoji: '🧭',
    summary: { lead: pk(['이 모임의 결에 맞는 활동을 골라 봤어요.', '이 사람들이라면 이런 걸 같이 해 보세요.'], 'tgs'), points: hit.slice(0, 3).map((x) => x.title.slice(0, 14)) },
    blocks: [{ type: 'lead', text: pk(['이 모임이라면 특히 즐거울 만한 것들이에요.', '모임의 결에 맞춰 골라 본 활동이에요.'], 'tgl') }, list('tip', hit)],
  };
}

const ELEM_HINT = {
  목: ['쭉쭉 뻗는', '새싹처럼 자라는'],
  화: ['환하고 뜨거운', '밝게 타오르는'],
  토: ['듬직한', '넉넉하게 받쳐 주는'],
  금: ['단단하고 깔끔한', '맺고 끊음이 분명한'],
  수: ['유연하고 깊은', '조용히 스며드는'],
};
function secSaju(members, st, pk) {
  if (st.withSaju < 2) return null;
  const counts = ELEMS.map((e) => ({ e, n: st.elem[e] || 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const top = counts[0];
  const missing = ELEMS.filter((e) => !st.elem[e]);
  let lead;
  if (top.n >= Math.ceil(st.withSaju / 2) && top.n > 1) {
    const hint = pk(ELEM_HINT[top.e], 'eh');
    lead = pk([
      `일간으로 보면 **${ELEM_WORD[top.e]}(${top.e})** 기운을 타고난 사람이 가장 많아요. 그래서 모임 전체에 ${hint} 결이 은근히 흘러요.`,
      `타고난 기운을 세어 보면 **${ELEM_WORD[top.e]}(${top.e})**이 으뜸이에요. 모일수록 ${hint} 분위기가 짙어져요.`,
    ], 'sj');
  } else {
    lead = pk([
      '일간 오행이 고루 섞인 모임이에요. 어느 한 기운에 쏠리지 않아, 서로 다른 바탕이 균형을 이뤄요.',
      '타고난 기운이 이리저리 흩어져 있어요. 어느 한쪽으로 쏠리지 않아서 서로 모자란 기운을 채워 주기 좋아요.',
    ], 'sj0');
  }
  const kv = counts.map((x) => ({ k: `${ELEM_WORD[x.e]} ${x.e}`, v: `${x.n}명` }));
  const blocks = [{ type: 'lead', text: lead }, { type: 'kv', items: kv }];
  if (missing.length && missing.length <= 2) blocks.push(P(pk([
    `${missing.map((e) => ELEM_WORD[e]).join('·')} 기운을 타고난 사람은 아직 없네요. 새로 들어오면 모임의 결이 또 달라질 거예요.`,
    `아직 ${missing.map((e) => ELEM_WORD[e]).join('·')} 기운은 비어 있어요. 그 기운을 가진 사람이 오면 빈칸이 채워져요.`,
  ], 'sjm')));
  blocks.push({ type: 'callout', tone: 'info', text: '모임 사주는 재미로 읽는 해석이에요. 사람을 틀에 가두는 말로 쓰진 말아요.' });
  return {
    id: 'g-saju', title: '모임 사주 한 스푼', emoji: '🧧',
    summary: { lead: '타고난 기운으로 본 모임의 결이에요.', points: counts.slice(0, 3).map((x) => `${ELEM_WORD[x.e]} ${x.n}명`) },
    blocks,
  };
}

export function groupReport(members) {
  const list2 = (members || []).filter((m) => m && m.card);
  if (list2.length < 2) return null;
  const st = stats(list2);
  const seed = list2.map((m) => m.id || m.nickname || '').sort().join('|');
  const pk = chooser(seed);
  const sections = [
    secOverview(list2, st, pk),
    secStrength(list2, st, pk, seed),
    secCare(list2, st, pk),
    secRoles(list2, st, pk),
    secTogether(list2, st, pk, seed),
    secSaju(list2, st, pk),
  ].filter(Boolean).map((sec) => ({ ...sec, blocks: sec.blocks.filter((b) => b && (b.type !== 'list' || (b.items && b.items.length)) && (b.text == null || String(b.text).trim())) }));

  const mp = metaphor(st, pk);
  const o = sections[0].summary;
  return {
    id: 'group', title: '우리 모임 총평', emoji: mp.emoji,
    headline: mp.line,
    tags: [`${st.n}명`, st.comp > st.sim ? '보완형' : '안정형', st.withSaju >= 2 ? '사주 포함' : null].filter(Boolean),
    summary: { lead: mp.line, points: o.points },
    sections,
  };
}
