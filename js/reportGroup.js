// 모임 총평 [R5]
// groupReport(members) → { id:'group', title, emoji, summary, headline, tags, sections }
// members = [{ id, nickname, card }] (2명 이상). 모임 전체를 하나의 결로 본다.
import { DIMS } from './integrate.js';
import { pairSummary } from './reportPair.js';
import { josa, level } from './util/text.js';

const num = (v, d = 50) => (v == null || Number.isNaN(Number(v)) ? d : Number(v));
const nim = (n) => `${String(n || '').trim()} 님`;
const DIM = Object.fromEntries(DIMS.map((d) => [d.id, d]));
const ELEMS = ['목', '화', '토', '금', '수'];
const ELEM_WORD = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };

const P = (text) => ({ type: 'p', text });
const head = (text) => P(`**${text}**`);
const list = (style, items) => ({ type: 'list', style, items });
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const round = (v) => Math.round(v);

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
    chem,
  };
}

// 모임을 빗댄 한마디
function metaphor(st) {
  const e = st.dims.energy.mean, o = st.dims.openness.mean, or = st.dims.order.mean, w = st.dims.warmth.mean;
  const spreadAvg = avg(DIMS.map((d) => st.dims[d.id].spread));
  if (spreadAvg > 20) return { emoji: '🎚️', line: '장르가 제각각인 플레이리스트 같은 모임이에요. 결이 다 달라서, 어떤 자리든 누군가는 꼭 어울려요.' };
  if (e > 60 && o > 58) return { emoji: '🎉', line: '즉흥 연주가 끊이지 않는 밴드 같은 모임이에요. 모이면 에너지가 올라가고 새 아이디어가 튀어나와요.' };
  if (or > 60 && e < 48) return { emoji: '🛠️', line: '조용한 공방 같은 모임이에요. 각자 제 몫을 야무지게 해내고, 벌인 일은 끝을 봐요.' };
  if (w > 60) return { emoji: '🍲', line: '따뜻한 식탁 같은 모임이에요. 서로 챙기는 정이 많아, 함께 있으면 마음이 놓여요.' };
  if (e < 45) return { emoji: '📚', line: '조용한 독서실 같은 모임이에요. 왁자하진 않아도, 깊이 있는 대화가 오가요.' };
  return { emoji: '🧺', line: '성격이 고루 섞인 잡화점 같은 모임이에요. 모난 데 없이 두루 어울려요.' };
}

function secOverview(members, st) {
  const mp = metaphor(st);
  const ps = [];
  // 1문단: 비유 + 전체 인상
  ps.push(P(`${st.n}명이 모인 이 모임은 ${mp.line}`));
  // 2문단: 어디로 기울고 얼마나 퍼졌나
  const leaned = DIMS.map((d) => ({ d, dev: st.dims[d.id].mean - 50, spread: st.dims[d.id].spread }))
    .sort((a, b) => Math.abs(b.dev) - Math.abs(a.dev));
  const top = leaned[0];
  const side = top.dev >= 0 ? top.d.right : top.d.left;
  const wide = leaned.filter((x) => x.spread > 18).map((x) => x.d.label);
  let p2 = `전체로 보면 **${top.d.label}**이 ‘${side}’ 쪽으로 가장 또렷하게 기울어요.`;
  if (wide.length) p2 += ` 반대로 ${wide.slice(0, 2).join('과 ')} 쪽은 사람마다 폭이 넓어서, 그 자리에선 서로 다른 모습이 고루 나와요.`;
  else p2 += ' 전체적으로 결이 비슷한 편이라, 함께 있으면 손발이 잘 맞아요.';
  ps.push(P(p2));
  // 3문단: 유형·케미
  const L = st.letters;
  const eI = L.E >= L.I ? `밖으로 꺼내는 사람(${L.E})` : `안으로 모으는 사람(${L.I})`;
  const jP = L.J >= L.P ? `계획파(${L.J})` : `즉흥파(${L.P})`;
  let p3 = `유형으로 보면 ${eI}이 좀 더 많고, ${jP}가 조금 앞서요.`;
  const topChem = Object.entries(st.chem).sort((a, b) => b[1] - a[1])[0];
  if (topChem) p3 += ` 둘씩 묶어 보면 '${topChem[0]}' 결의 짝이 가장 자주 나와요.`;
  if (st.comp > st.sim) p3 += ' 전반적으로 닮음보다 서로 **채워 주는** 조합이 많은 모임이에요.';
  else p3 += ' 전반적으로 결이 **비슷해 편안한** 조합이 많은 모임이에요.';
  ps.push(P(p3));
  return {
    id: 'g-overview', title: '모임 총평', emoji: mp.emoji,
    summary: { lead: mp.line, points: [`${top.d.label} ‘${side}’ 쪽`, st.comp > st.sim ? '채워 주는 조합' : '비슷해 편한 조합'] },
    blocks: ps,
  };
}

function secStrength(members, st) {
  const out = [];
  const spreadAvg = avg(DIMS.map((d) => st.dims[d.id].spread));
  if (spreadAvg > 18) out.push({ title: '빈틈을 서로 메워요', text: '결이 제각각이라, 한 사람이 약한 자리를 다른 사람이 자연스레 채워 줘요.' });
  if (st.dims.order.mean > 58) out.push({ title: '계획이 탄탄해요', text: '챙기고 정리하는 사람이 많아, 벌인 일이 흐지부지되지 않고 끝까지 가요.' });
  if (st.dims.warmth.mean > 58) out.push({ title: '서로 챙기는 정이 깊어요', text: '다정한 결이 많아, 누가 처지면 먼저 알아채고 손을 내밀어요.' });
  if (st.dims.openness.mean > 58) out.push({ title: '아이디어가 마르지 않아요', text: '새로운 걸 좋아하는 사람이 많아, 뭘 하든 신선한 제안이 끊이지 않아요.' });
  if (st.letters.E > st.letters.I && st.letters.I > 0) out.push({ title: '떠들 사람과 들어 줄 사람이 고루 있어요', text: '말이 넘치는 사람과 가만히 들어 주는 사람이 섞여 있어, 대화의 균형이 잡혀요.' });
  if (st.dims.energy.mean > 58) out.push({ title: '모이면 활기가 올라요', text: '함께 충전되는 사람이 많아, 만남 자체가 에너지를 줘요.' });
  if (st.comp > 0.55) out.push({ title: '서로 보완이 잘 돼요', text: '다른 결끼리 맞물리는 짝이 많아, 혼자서는 못 할 일을 같이 해내요.' });
  if (st.dims.emotion.mean > 55) out.push({ title: '마음을 세심하게 읽어요', text: '감정에 민감한 사람이 있어, 분위기가 가라앉으면 금세 알아채고 보듬어요.' });
  if (st.dims.order.mean < 45) out.push({ title: '분위기가 자유로워요', text: '틀에 매이지 않는 사람이 많아, 함께 있으면 편하고 즉흥적인 즐거움이 있어요.' });
  // 최소 5개 보장
  const FILL = [
    { title: '두루 어울리는 결이에요', text: '모난 데가 적어, 어떤 자리에서도 큰 마찰 없이 섞여요.' },
    { title: '각자 색이 분명해요', text: '한 사람 한 사람 개성이 또렷해, 함께 있으면 이야깃거리가 많아요.' },
    { title: '오래 볼수록 편해요', text: '튀지 않아도 꾸준한 결이라, 시간이 지날수록 믿음이 쌓여요.' },
  ];
  for (const f of FILL) { if (out.length >= 6) break; if (!out.some((x) => x.title === f.title)) out.push(f); }
  const chosen = out.slice(0, 7);
  return {
    id: 'g-strength', title: '이 모임의 강점', emoji: '💪',
    summary: { lead: '이 모임이 잘하는 것들을 넉넉히 꼽아 봤어요.', points: chosen.slice(0, 3).map((x) => x.title.slice(0, 16)) },
    blocks: [{ type: 'lead', text: '여럿이 모였을 때 특히 빛나는 점들이에요.' }, list('good', chosen)],
  };
}

function secCare(members, st) {
  const out = [];
  if (st.fric > 0.5) out.push({ title: '부딪히는 결도 있어요', text: '성향 차가 큰 짝이 있어 가끔 삐걱일 수 있어요. 다르다는 걸 미리 알아 두면 오해가 줄어요.' });
  if (st.dims.order.mean < 45) out.push({ title: '마감 챙길 사람이 적어요', text: '즉흥파가 많아 일이 늘어질 수 있어요. 모일 때마다 ‘오늘의 총무’를 한 명 정해 두면 좋아요.' });
  if (st.letters.E > 0 && st.letters.I === 0) out.push({ title: '다 같이 떠들면 정리가 안 돼요', text: '말이 넘치는 사람이 많아요. 가끔 한 명이 흐름을 잡아 주면 대화가 길을 잃지 않아요.' });
  if (st.dims.warmth.mean > 62) out.push({ title: '서로 눈치 보다 할 말을 못할 수 있어요', text: '배려가 깊은 만큼 속말을 삼킬 수 있어요. ‘솔직해도 괜찮다’는 분위기를 만들어 둬요.' });
  if (st.sim > 0.6 && st.comp < 0.45) out.push({ title: '비슷해서 자극이 적을 수 있어요', text: '결이 닮아 편한 대신 새 바람이 적어요. 가끔 낯선 활동을 끼워 넣으면 활기가 돌아요.' });
  if (!out.length) out.push({ title: '큰 지뢰는 안 보여요', text: '눈에 띄게 조심할 조합은 없어요. 그래도 다름이 보이면 서로 한 번씩 물어봐 주세요.' });
  const chosen = out.slice(0, 3);
  return {
    id: 'g-care', title: '조금 조심할 점', emoji: '🪧',
    summary: { lead: '크진 않지만 알아 두면 좋은 것 몇 가지.', points: chosen.map((x) => x.title.slice(0, 16)) },
    blocks: [{ type: 'lead', text: '겁낼 일은 아니고, 알아 두면 한결 매끄러워지는 것들이에요.' }, list('warn', chosen)],
  };
}

const ROLE = {
  'energy+': { name: '분위기 메이커', why: '자리를 환하게 데워요' },
  'energy-': { name: '조용한 관찰자', why: '한발 물러서 흐름을 읽어요' },
  'warmth+': { name: '다정한 통역사', why: '서로의 마음을 이어 줘요' },
  'warmth-': { name: '솔직한 돌직구', why: '할 말을 분명히 해 줘요' },
  'order+': { name: '든든한 닻', why: '벌인 일을 끝까지 챙겨요' },
  'order-': { name: '아이디어 공장', why: '즉흥으로 판을 벌여요' },
  'openness+': { name: '길잡이 탐험가', why: '안 가 본 길을 먼저 내요' },
  'openness-': { name: '믿음직한 기준점', why: '검증된 길을 지켜 줘요' },
  'emotion+': { name: '섬세한 감지기', why: '분위기 변화를 먼저 느껴요' },
  'emotion-': { name: '흔들림 없는 바위', why: '어떤 일에도 차분해요' },
  'distance+': { name: '쿨한 자유인', why: '적당한 거리로 숨통을 틔워요' },
  'distance-': { name: '끈끈한 연결고리', why: '사람들을 가깝게 묶어요' },
};
function roleOf(card) {
  const ranked = DIMS.map((d) => ({ id: d.id, dev: num(card.dims && card.dims[d.id]) - 50 }))
    .sort((a, b) => Math.abs(b.dev) - Math.abs(a.dev));
  const top = ranked[0];
  if (Math.abs(top.dev) < 6) return { name: '올라운더', why: '어느 자리에나 무던히 녹아들어요' };
  return ROLE[top.id + (top.dev >= 0 ? '+' : '-')] || { name: '올라운더', why: '두루 어울려요' };
}

function secRoles(members, st) {
  const assigned = members.map((m) => ({ m, role: roleOf(m.card) }));
  if (members.length <= 10) {
    const li = assigned.map(({ m, role }) => ({ title: `${nim(m.nickname)} — ${role.name}`, text: `${role.why}.` }));
    return {
      id: 'g-roles', title: '모임 안의 역할', emoji: '🎭',
      summary: { lead: '한 사람씩, 이 모임에서 맡으면 어울릴 자리예요.', points: assigned.slice(0, 3).map(({ role }) => role.name) },
      blocks: [{ type: 'lead', text: '정해진 자리는 아니지만, 결을 보면 이런 역할이 어울려요.' }, list('plain', li)],
    };
  }
  // 10명 초과: 역할별로 묶기
  const byRole = {};
  for (const { m, role } of assigned) (byRole[role.name] = byRole[role.name] || { why: role.why, names: [] }).names.push(nim(m.nickname));
  const li = Object.entries(byRole).sort((a, b) => b[1].names.length - a[1].names.length)
    .map(([name, v]) => ({ title: `${name} (${v.names.length}명)`, text: `${v.why}. ${v.names.slice(0, 6).join(', ')}${v.names.length > 6 ? ' 외' : ''}` }));
  return {
    id: 'g-roles', title: '모임 안의 역할', emoji: '🎭',
    summary: { lead: '사람이 많아 역할별로 묶어 봤어요.', points: Object.keys(byRole).slice(0, 3) },
    blocks: [{ type: 'lead', text: '비슷한 역할끼리 묶어 봤어요.' }, list('plain', li)],
  };
}

function secTogether(members, st) {
  const out = [];
  if (st.dims.energy.mean > 56 && st.dims.openness.mean > 54) out.push({ title: '낯선 데로 떠나는 당일치기', text: '활기와 호기심이 많은 모임이라, 안 가 본 동네 탐방이 특히 즐거워요.' });
  if (st.dims.order.mean > 56) out.push({ title: '목표 있는 프로젝트', text: '계획을 잘 세우는 모임이라, 함께 뭔가를 끝까지 만들어 내는 일이 잘 맞아요.' });
  if (st.dims.warmth.mean > 56) out.push({ title: '둘러앉는 밥상', text: '정이 많은 모임이라, 같이 요리하고 나눠 먹는 자리에서 가장 빛나요.' });
  if (st.dims.emotion.mean > 55 || st.dims.openness.mean > 56) out.push({ title: '이야기 나누는 모임', text: '깊이 느끼고 생각하는 사람이 많아, 책·영화 한 편 두고 나누는 대화가 오래 남아요.' });
  if (avg(DIMS.map((d) => st.dims[d.id].spread)) > 18) out.push({ title: '역할 나눠 맡는 활동', text: '결이 다양하니, 각자 잘하는 몫을 나눠 맡는 활동이 효율도 재미도 좋아요.' });
  out.push({ title: '가볍게 자주 보기', text: '거창한 모임보다, 짧아도 자주 얼굴 보는 쪽이 이 모임엔 더 잘 맞아요.' });
  const chosen = out.slice(0, 5);
  return {
    id: 'g-together', title: '함께하면 좋은 것', emoji: '🧭',
    summary: { lead: '이 모임의 결에 맞는 활동을 골라 봤어요.', points: chosen.slice(0, 3).map((x) => x.title.slice(0, 14)) },
    blocks: [{ type: 'lead', text: '이 모임이라면 특히 즐거울 만한 것들이에요.' }, list('tip', chosen)],
  };
}

function secSaju(members, st) {
  if (st.withSaju < 2) return null;
  const counts = ELEMS.map((e) => ({ e, n: st.elem[e] || 0 })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n);
  const top = counts[0];
  const missing = ELEMS.filter((e) => !st.elem[e]);
  let lead;
  if (top.n >= Math.ceil(st.withSaju / 2) && top.n > 1) lead = `일간으로 보면 **${ELEM_WORD[top.e]}(${top.e})** 기운을 타고난 사람이 가장 많아요. 그래서 모임 전체에 ${ELEM_HINT[top.e]} 결이 은근히 흘러요.`;
  else lead = '일간 오행이 고루 섞인 모임이에요. 어느 한 기운에 쏠리지 않아, 서로 다른 바탕이 균형을 이뤄요.';
  const kv = counts.map((x) => ({ k: `${ELEM_WORD[x.e]} ${x.e}`, v: `${x.n}명` }));
  const blocks = [{ type: 'lead', text: lead }, { type: 'kv', items: kv }];
  if (missing.length && missing.length <= 2) blocks.push(P(`${missing.map((e) => ELEM_WORD[e]).join('·')} 기운을 타고난 사람은 아직 없네요. 새로 들어오면 모임의 결이 또 달라질 거예요.`));
  blocks.push({ type: 'callout', tone: 'info', text: '모임 사주는 재미로 읽는 해석이에요. 사람을 틀에 가두는 말로 쓰진 말아요.' });
  return {
    id: 'g-saju', title: '모임 사주 한 스푼', emoji: '🧧',
    summary: { lead: '타고난 기운으로 본 모임의 결이에요.', points: counts.slice(0, 3).map((x) => `${ELEM_WORD[x.e]} ${x.n}명`) },
    blocks,
  };
}
const ELEM_HINT = { 목: '쭉쭉 뻗는', 화: '환하고 뜨거운', 토: '듬직한', 금: '단단하고 깔끔한', 수: '유연하고 깊은' };

export function groupReport(members) {
  const list2 = (members || []).filter((m) => m && m.card);
  if (list2.length < 2) return null;
  const st = stats(list2);
  const sections = [
    secOverview(list2, st),
    secStrength(list2, st),
    secCare(list2, st),
    secRoles(list2, st),
    secTogether(list2, st),
    secSaju(list2, st),
  ].filter(Boolean).map((sec) => ({ ...sec, blocks: sec.blocks.filter((b) => b && (b.type !== 'list' || (b.items && b.items.length)) && (b.text == null || String(b.text).trim())) }));

  const mp = metaphor(st);
  const o = sections[0].summary;
  return {
    id: 'group', title: '우리 모임 총평', emoji: mp.emoji,
    headline: mp.line,
    tags: [`${st.n}명`, st.comp > st.sim ? '보완형' : '안정형', st.withSaju >= 2 ? '사주 포함' : null].filter(Boolean),
    summary: { lead: mp.line, points: o.points },
    sections,
  };
}
