// 2027년 총평 — 미래 엿보기(본인만) [결 3.8]
// 원자료 사주(네 기둥·용신·대운) + 검사 점수 + 이름 + 맞춤 질문 답 → 한 해 풀이
import { readGZ, monthGZ, seeder, tojeong, samjae, nameElements, JIEQI_KO, GAN, ZHI } from './fortune.js';
import { zhiLinks, ganLinks } from './sajuDeep.js';
import { linkStory, rhythmOf, lifeOf } from './futureDay.js';
import { habitSection } from './habit2027.js';
import { fill, josa } from './util/text.js';
import * as T from './copy/futureText.js';
import * as YT from './copy/yearText.js';
import { TJ144, TJ_SRC, TJ_HAN } from './copy/tojeongText.js';

const YEAR = 2027, YGZ = '丁未';
const ML = (m) => `${m}월`;
const joinM = (ms) => ms.map((x) => `${x}월`).join('·');
// 사주로 본 한 해와 토정비결이 같은 쪽인지, 다른 쪽인지에 따라 잇는 말을 달리한다
const TJ_SAME = '옛 점서인 토정비결도 비슷한 이야기를 해요.';
const TJ_JOIN = {
  rise: { good: TJ_SAME, mid: '토정비결은 이보다 차분하게 말해요.', hard: '다만 토정비결은 조금 다르게, 서두르지 말라고 해요.' },
  build: { good: '토정비결은 이보다 더 반가운 이야기를 해요.', mid: TJ_SAME, hard: '토정비결은 여기에 조심하라는 말을 하나 보태요.' },
  save: { good: '그런데 토정비결은 오히려 반가운 이야기를 해요. 아껴 쓰되 좋은 소식까지 밀어내지는 마세요.', mid: '토정비결은 이보다 한결 편안하게 말해요.', hard: TJ_SAME },
};
const P = (text) => ({ type: 'p', text });

function monthsOf(ctx, one) {
  const out = [];
  const pUsed = {};
  const a = ctx.ans || {};
  for (let m = 1; m <= 12; m++) {
    const mg = monthGZ({ y: YEAR, m, d: 15 });
    const r = readGZ(ctx, mg.gz);
    const stories = r.links.slice(0, 2).map((l) => linkStory(ctx, l, '이달에는', one)).filter(Boolean);
    const S = T.SPAN[r.god];
    const yearMeet = [YT.YEAR_MONTH[mg.gz[1]], YT.YEAR_MONTH[mg.gz[0]]].filter(Boolean);
    const yongHit = [GAN[mg.gz[0]].element, ZHI[mg.gz[1]].element].includes(ctx.yong.element);
    const tags = [];
    for (const s of stories) {
      if (s.type === '같은') continue;
      const nice = ['육합', '반합', '천간합'].includes(s.type);
      tags.push({ t: `${s.area} ${YT.LINK_PLAIN[s.type] || ''}`, k: nice ? 'good' : 'warn' });
    }
    if (yongHit) tags.unshift({ t: '나를 살리는 기운', k: 'good' });
    const focusLines = (a.focus || []).map((f) => T.FOCUS[f] && T.FOCUS[f][r.group]).filter(Boolean)
      .map((t) => t.replace('날이에요', '달이에요').replace('오늘', '이달'));
    const personas = [];
    const types = new Set(r.links.map((l) => l.type));
    for (const p of T.PERSONA) {
      if (!ctx.flags[p.flag]) continue;
      if ((p.gods || []).includes(r.god) || (p.links || []).some((t) => types.has(t)) || (p.tones || []).includes(r.tone)) {
        personas.push({ flag: p.flag, t: fill(one(p.text, `mp${m}${p.flag}`), { N: ctx.N, W: '이달에는', S: '달' }) });
      }
    }
    personas.sort((x, y) => (pUsed[x.flag] || 0) - (pUsed[y.flag] || 0));
    const pz = personas.find((x) => (pUsed[x.flag] || 0) < 2);
    if (pz) pUsed[pz.flag] = (pUsed[pz.flag] || 0) + 1;
    const lifeT = a.life && T.LIFE[a.life] ? T.LIFE[a.life][r.group].replace(/오늘로/g, '이달로').replace(/오늘/g, '이달').replace(/날이에요/g, '달이에요') : '';
    out.push({
      m, gz: mg.gz, life: lifeT, ko: GAN[mg.gz[0]].ko + ZHI[mg.gz[1]].ko, from: mg.from, jie: JIEQI_KO[mg.fromName] || mg.fromName,
      next: mg.next, tone: r.tone, toneLabel: T.TONE[r.tone].label, score: r.score + (yongHit ? 0.05 : 0), god: r.god, group: r.group,
      zhiGod: r.zhiGod, theme: S.theme, tags: tags.slice(0, 3),
      para: `${one(YT.MONTH_PARA[r.god], `mpara${m}`)} ${one(T.UNDER[r.zhiGroup], `mu${m}`)}`,
      yearMeet, stories, good: S.good, care: S.care, try: S.try, persona: pz ? pz.t : '', focusLines,
      note: m === 1 ? '사주의 해는 입춘(2월 4일)에 바뀌어요. 1월은 아직 2026년(병오년) 기운의 끝자락이라 2027년의 예고편으로 읽으세요.' : '',
    });
  }
  return out;
}

function pickMonths(months, pred, n = 3, desc = true) {
  return months.filter(pred).sort((a, b) => (desc ? b.score - a.score : a.score - b.score)).slice(0, n).map((x) => x.m).sort((a, b) => a - b);
}

function strengthText(ctx, B, lean) {
  const t = lean === 'weak' ? B.weak : B.strong;
  if (ctx.full.strength !== '중화') return t;
  return t.replace(/^(이미 )?(힘|불)이 (넉넉한|여린|강한) 사주라/, (m0, a, b, c) => `사주 힘은 고른 편이지만 살짝 ${c === '여린' ? '여린' : '넉넉한'} 쪽이라`);
}

export function year2027(ctx) {
  if (!ctx) return null;
  const { one } = seeder(ctx, 'y2027');
  const N = ctx.N;
  const a = ctx.ans || {};
  const B = YT.BY_DAY[ctx.dayGan];
  const Y = readGZ(ctx, YGZ);
  const lean = ctx.yong && ctx.yong.eokbu ? ctx.yong.eokbu.lean : (ctx.full.strength === '신약' ? 'weak' : 'strong');
  const months = monthsOf(ctx, one);
  const yStories = Y.links.slice(0, 3).map((l) => linkStory(ctx, l, '올해는', one)).filter(Boolean);

  // 대운
  const dws = ctx.deep.daewoons || [];
  const dw = dws.find((d) => d.from <= YEAR && YEAR <= d.to);
  const dwNext = dws.find((d) => d.from > YEAR);
  let dwText = '';
  if (dw) {
    dwText = `${YEAR}년은 ${dw.from}~${dw.to}년, 10년짜리 큰 흐름 안에 있어요. ${fill(YT.DAEWOON[dw.tone], { N })}`;
    if (dw.from === YEAR || dw.to === YEAR) dwText += ` ${YT.DAEWOON.change}`;
    else if (dwNext && dwNext.from - YEAR <= 2) dwText += ` ${fill(YT.DAEWOON.soon, { Y: dwNext.from })}`;
    const dl = [...zhiLinks(YGZ[1], dw.zhi), ...ganLinks(YGZ[0], dw.gan)].find((l) => ['육합', '천간합', '충', '천간충', '형', '원진'].includes(l.type));
    if (dl) dwText += ['육합', '천간합'].includes(dl.type) ? ' 10년 흐름과 올해 기운이 서로 손을 잡는 사이라, 10년 흐름 안에서도 올해가 특히 매끄럽게 이어져요.' : ' 10년 흐름과 올해 기운이 서로 맞서는 사이라, 10년 흐름 안에서 올해는 방향을 한 번 점검하게 되는 해예요.';
  } else if (ctx.gender == null) {
    dwText = '성별을 고르지 않아 10년 흐름(대운)은 보지 않았어요.';
  }

  // 흐름 요약
  const avg = (arr) => arr.reduce((s, x) => s + x.score, 0) / Math.max(1, arr.length);
  const h1 = avg(months.slice(1, 7)), h2 = avg(months.slice(7));
  const half = h2 - h1 >= 0.15 ? 'up' : h1 - h2 >= 0.15 ? 'down' : 'flat';
  let best = pickMonths(months, (x) => x.tone === 'rise');
  if (best.length < 2) best = pickMonths(months, (x) => x.tone !== 'save');
  const hardOf = (x) => x.tone === 'save' || x.stories.some((s) => ['충', '천간충', '원진', '형'].includes(s.type) && ['day', 'self', 'month'].includes(s.pos));
  const careM = pickMonths(months, hardOf, 3, false);

  // 영역별 좋은 달
  const isM = ctx.gender === 'M';
  const loveStar = isM ? '재성' : ctx.gender === 'F' ? '관성' : null;
  const loveGood = pickMonths(months, (x) => x.tone !== 'save' && ((loveStar && x.group === loveStar) || x.stories.some((s) => ['육합', '반합', '천간합'].includes(s.type) && (s.pos === 'day' || s.pos === 'self'))), 3);
  const loveHard = pickMonths(months, (x) => x.stories.some((s) => ['충', '원진', '형'].includes(s.type) && s.pos === 'day'), 2, false);
  const areaMonths = (groups) => pickMonths(months, (x) => groups.includes(x.group) && x.tone !== 'save', 3);
  const workM = areaMonths(['관성', '식상', '인성']);
  const moneyM = areaMonths(['재성', '식상']);
  const moneyCare = pickMonths(months, (x) => x.group === '비겁' || (x.tone === 'save' && x.group === '재성'), 2, false);
  const bodyCare = pickMonths(months, (x) => x.tone === 'save' || x.stories.some((s) => s.pos === 'day' && ['충', '형'].includes(s.type)), 3, false);

  // ───── 섹션 ─────
  const sections = [];
  const coreTitle = B.title;

  // 1) 한 해 총평
  const core = B.core.map((t) => fill(t, { N }));
  const stageT = Y.stage && YT.STAGE[Y.stage] ? fill(YT.STAGE[Y.stage], { N }) : '';
  const toneT = {
    rise: `{N}을 살리는 기운(${ctx.yong.element})과 견줘 보면 올해는 반가운 쪽이 더 많은 해예요. 같은 힘을 써도 결과가 잘 붙어요.`,
    build: `{N}을 살리는 기운(${ctx.yong.element})과 견줘 보면 올해는 좋고 나쁨이 크게 기울지 않는 해예요. 어느 달에 힘을 쓰느냐가 결과를 가르니, 아래 달별 흐름이 특히 중요해요.`,
    save: `{N}을 살리는 기운(${ctx.yong.element})과 견줘 보면 올해는 기운이 쉽게 새는 쪽이에요. 크게 벌이기보다 지키고 다지는 해로 잡으면 오히려 내년이 가벼워져요.`,
  }[Y.tone];
  const sj = samjae(YGZ[1], ctx.natal.year.zhi);
  const EL_KO = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
  const toneWord = { rise: '바람이 등을 밀어 주는 해', build: '고르게 흘러가는 해', save: '힘을 아껴 쓸 해' }[Y.tone];
  const toneP = {
    rise: `{N}에게 힘이 되는 ${EL_KO[ctx.yong.element]} 기운과 견줘 보면, 올해는 반가운 쪽이 더 많은 해예요. 같은 힘을 써도 결과가 잘 붙으니 미뤄 둔 일을 꺼내도 좋아요.`,
    build: `{N}에게 힘이 되는 ${EL_KO[ctx.yong.element]} 기운과 견줘 보면, 올해는 좋고 나쁨이 크게 기울지 않는 해예요. 그래서 어느 달에 힘을 쓰느냐가 결과를 갈라요. 아래 달별 흐름을 일정표에 옮겨 두면 훨씬 수월해요.`,
    save: `{N}에게 힘이 되는 ${EL_KO[ctx.yong.element]} 기운과 견줘 보면, 올해는 기운이 쉽게 새는 쪽이에요. 크게 벌이기보다 지키고 다지는 해로 잡으면 오히려 내년이 가벼워져요.`,
  }[Y.tone];
  const stagePlain = stageT.replace(/\([^)]*\)/g, '');
  const relStories = yStories.filter((st) => st.type !== '같은');
  const plainHead = (st) => YT.LINK_PLAIN[st.type] || st.head.replace(/\(.+\)/, '').trim();
  sections.push({
    id: 'y-core', emoji: '🕯️', title: `한 해 총평 — ${coreTitle}`,
    subtitle: `${josa(N, '에게')} 2027년은 ${toneWord}`.replace('님에게', '님에게'),
    blocks: [
      { type: 'lead', text: fill(YT.PLAIN[ctx.dayGan], { N }) },
      P(`${fill(toneP, { N })} ${stagePlain}`.trim()),
      P(strengthText(ctx, B, lean).replace(/^(이미 )?(힘|불)이 (넉넉한|여린|강한) 사주라/, (m0) => m0.replace('사주라', '편이라')).replace(/^사주 힘은 고른 편이지만/, '타고난 힘은 고른 편이지만')),
      ...(relStories.length ? [
        P(`올해 기운이 ${josa(N, '의')} 생활 곳곳과 이렇게 만나요.`),
        { type: 'list', style: 'plain', items: relStories.map((st) => ({ title: `${st.area} · ${plainHead(st)}`, text: `${st.ex} ${st.how}` })) },
      ] : []),
      ...(dwText ? [P(dwText)] : []),
      ...(sj ? [{ type: 'callout', tone: 'info', text: YT.SAMJAE[sj] }] : []),
      { type: 'fold', title: '왜 이렇게 보나요 (사주 근거)', blocks: [
        P(YT.YEAR_INTRO),
        P(fill(B.core[0], { N })),
        P(fill(B.core[1], { N })),
        ...(Y.stage ? [P(`올해 ${josa(N, '의')} 기운이 서는 자리: ${stageT}`)] : []),
        ...(yStories.length ? [P(`올해 기운(丁未)과 사주 기둥의 관계: ${Y.links.map((l) => `${l.on === 'gan' ? '일간' : ({ day: '일지', month: '월지', year: '년지', time: '시지' })[l.pos]} ${l.type}`).join(', ')}`)] : []),
        ...(dw ? [P(`지금 대운: ${dw.ko}(${dw.gan}${dw.zhi}) ${dw.from}~${dw.to}년 · ${T.TONE[dw.tone].label}`)] : []),
      ] },
    ],
  });

  // 2) 한눈에: 달별 흐름 요약
  sections.push({
    id: 'y-glance', emoji: '🗓️', title: '열두 달 한눈에',
    blocks: [
      P(YT.END.half[half]),
      { type: 'kv', items: [
        { k: '힘이 붙는 달', v: best.length ? `${joinM(best)} — 시작, 제안, 중요한 결정은 이때로` : '뚜렷한 순풍 달은 없어요. 대신 무난한 달에 꾸준히' },
        { k: '아껴 쓸 달', v: careM.length ? `${joinM(careM)} — 큰 지출·큰 결정은 피하고 몸과 관계를 챙기기` : '크게 흔들리는 달은 없어요' },
      ] },
    ],
  });

  // 3) 영역별
  const areas = [];
  const love = YT.LOVE_YEAR[a.love];
  const loveBits = [];
  if (love) {
    loveBits.push(love.open);
    loveBits.push(loveGood.length ? fill(love.good, { GOOD: joinM(loveGood) }) : '특별히 몰리는 달 없이 고르게 흘러가요.');
    if (loveHard.length) loveBits.push(fill(love.hard, { HARD: joinM(loveHard) }));
  }
  const dayStory = yStories.find((s) => s.pos === 'day');
  areas.push({ key: 'career', title: '일·공부', emoji: '💼', text: [B.work, workM.length ? `일 쪽으로 힘이 실리는 달은 ${joinM(workM)}이에요. ${lifeOf(ctx).out === 'plain' ? '신청, 모임, 배우기처럼 날을 정해야 하는 일은' : '발표, 지원, 평가처럼 결과가 드러나는 일은'} 이 달들에 맞춰 보세요.` : ''] });
  areas.push({ key: 'money', title: '돈', emoji: '💰', text: [B.money, moneyM.length ? `돈 흐름이 좋은 달은 ${joinM(moneyM)}이에요.` : '', moneyCare.length ? `${joinM(moneyCare)}에는 나가는 돈이 커지기 쉬우니 큰 지출을 미뤄 두세요.` : ''] });
  areas.push({ key: 'love', title: '사람·사랑', emoji: '🫶', text: [B.people, loveBits.join(' '), dayStory ? `${dayStory.base} ${dayStory.ex} ${dayStory.how}` : ''] });
  const hp = [B.body];
  const lack = ctx.full.lack || [], exc = ctx.full.excess || [];
  for (const el of ['금', '수']) if (lack.includes(el)) hp.push(fill(YT.HEALTH.pressed[el], { N }));
  for (const el of ['화', '토']) if (exc.includes(el)) hp.push(fill(YT.HEALTH.excess[el], { N }));
  if (lack.includes('화')) hp.push(fill(YT.HEALTH.lackFire, { N }));
  if (lack.includes('토')) hp.push(fill(YT.HEALTH.lackEarth, { N }));
  if (bodyCare.length) hp.push(`몸을 특히 아껴 쓸 달은 ${joinM(bodyCare)}이에요. 이 달에는 운동 강도보다 잠과 식사를 먼저 챙기세요.`);
  if (a.stress && T.STRESS[a.stress]) hp.push(fill(one(T.STRESS[a.stress], 'yst'), { N }).replace('오늘은 ', '힘든 달에는 ').replace('오늘 ', '그런 달에 '));
  areas.push({ key: 'health', title: '몸과 마음', emoji: '🌿', text: hp, note: YT.HEALTH.note });
  const yrStory = yStories.find((s) => s.pos === 'year');
  const famM = areaMonths(['인성', '비겁']);
  areas.push({ key: 'family', title: '가족·집안', emoji: '🏠', text: [yrStory ? `${yrStory.base} ${yrStory.ex} ${yrStory.how}` : '올해 기운이 집안 자리와 크게 부딪히지 않아요. 가족 일은 평소대로 흘러가요.', famM.length ? `가족과 함께 계획을 세우거나 부모님을 찾아뵙기 좋은 달은 ${joinM(famM)}이에요.` : ''] });
  // 관심사 순서대로
  const order = (a.focus || []).map((f) => (f === 'learn' ? 'career' : f === 'project' ? 'career' : f));
  areas.sort((x, y) => {
    const ix = order.indexOf(x.key), iy = order.indexOf(y.key);
    return (ix < 0 ? 9 : ix) - (iy < 0 ? 9 : iy);
  });
  sections.push({
    id: 'y-areas', emoji: '🧭', title: '영역별로 보는 2027',
    subtitle: order.length ? '마음 쓰고 싶다고 고른 것부터 보여 드려요.' : null,
    blocks: areas.flatMap((x) => [
      { type: 'h3', text: `${x.emoji} ${x.title}` },
      ...x.text.filter(Boolean).map((t) => P(t)),
      ...(x.note ? [{ type: 'callout', tone: 'info', text: x.note }] : []),
    ]),
  });

  // 4) 토정비결 — 화면에는 '나에게 무슨 뜻인지', 원문·괘·계산은 접기
  const tj = tojeong(ctx.full, YEAR);
  if (tj) {
    const up = YT.TJ_UP[tj.upper];
    const tx = TJ144[tj.code];
    const TONE_TJ = { good: '반가운 괘', mid: '고르게 흐르는 괘', hard: '조심해서 건너는 괘' };
    const TJ_HOW = {
      good: `옛 점서로 봐도 올해는 반가운 쪽이에요. 사주로 본 힘이 붙는 달(${best.length ? joinM(best) : '봄'})과 겹쳐 쓰면 기세를 제대로 탈 수 있어요.`,
      mid: `옛 점서로 봐도 올해는 크게 기울지 않는 해예요. 좋은 달에 힘을 모으고 나머지 달은 꾸준함으로 채우면 충분해요.`,
      hard: `옛 점서는 올해를 조심해서 건너라고 말해요. 겁낼 일이 아니라, 아껴 쓸 달(${careM.length ? joinM(careM) : '여름 무렵'})에 큰 결정을 피하고 미리 대비하라는 뜻으로 읽으면 돼요.`,
    };
    sections.push({
      id: 'y-tojeong', emoji: '📜', title: '토정비결이 말하는 2027',
      subtitle: tx ? TONE_TJ[tx[3]] : null,
      blocks: [
        ...(tx ? [{ type: 'lead', text: tx[2] }, P(TJ_HOW[tx[3]])] : [P(up.text)]),
        P(YT.TJ_LOW[tj.lower].replace(/^하괘가 \d이?라 /, '')),
        { type: 'fold', title: `원문·괘 풀이·계산 보기 (${tj.code}괘)`, blocks: [
          ...(tx ? [{ type: 'p', text: `**${TJ_HAN[tj.code] || ''}** (${tx[0]})` }, P(`풀어 읽으면 — ${tx[1]}`)] : []),
          P(`상괘 ${up.name}. ${up.text}`),
          P(YT.TJ_MID[tj.mid]),
          P(YT.TJ_LOW[tj.lower]),
          { type: 'kv', items: [
            { k: '상괘', v: `세는 나이 ${tj.age} + 태세수 ${tj.taese}(정미) → 8로 나눈 나머지 ${tj.upper}` },
            { k: '중괘', v: `음력 생월 ${tj.lmonth}월의 2027년 월건 ${tj.mGZ}의 월건수 ${tj.wolgeon} + 그 달 날수 ${tj.monthLen} → 6으로 나눈 나머지 ${tj.mid}` },
            { k: '하괘', v: `2027년 음력 ${tj.lmonth}월 ${tj.lday}일(양력 ${tj.birthDay2027.m}월 ${tj.birthDay2027.d}일)의 일진 ${tj.dGZ}의 일진수 ${tj.iljin} + 생일 ${tj.lday} → 3으로 나눈 나머지 ${tj.lower}` },
          ] },
          P(`${YT.TJ_NOTE} ${TJ_SRC}`),
        ] },
      ],
    });
  }

  // 5) 성향·이름으로 보는 2027
  const traitLines = Object.keys(YT.TRAIT).filter((f) => ctx.flags[f]).slice(0, 4).map((f) => fill(YT.TRAIT[f], { N }));
  // 결 3.10: 하루 리듬·가치관·강점(맞춤 질문)
  const rh = rhythmOf(a);
  const meLines = [];
  if (rh) meLines.push(fill(T.CHRONO[rh.type].text, { N }));
  if ((a.notes || []).length) meLines.push(`직접 적어 준 이야기: ${a.notes.join(' ')}`);
  const vName = (v) => (T.VALUES.find(([k]) => k === v) || [])[1] || v;
  for (const v of (a.values || []).slice(0, 2)) {
    const fitV = (T.VALUE_FIT[v] || []).includes(Y.group) || (T.VALUE_FIT[v] || []).includes(Y.zhiGroup);
    const vm = pickMonths(months, (x) => (T.VALUE_FIT[v] || []).includes(x.group) && x.tone !== 'save', 3);
    meLines.push(`${fill(T.VALUE_YEAR[v][fitV ? 'fit' : 'nofit'], { N })}${vm.length ? ` ${fill(T.VALUE_MONTHS, { V: vName(v), M: joinM(vm) })}` : ''}`);
  }
  const strs = a.strengths || [];
  if (strs.length) {
    const sName = (x) => (T.STRENGTHS.find(([k]) => k === x) || [])[1] || x;
    const shine = strs.filter((x) => (T.STR_FIT[Y.group] || []).includes(x) || (T.STR_FIT[Y.zhiGroup] || []).includes(x));
    const main = shine[0] || strs[0];
    const need = (T.STR_FIT[Y.group] || []).find((x) => !strs.includes(x));
    meLines.push(`${josa(N, '이')} 꼽은 강점은 ${josa(strs.map(sName).join('·'), '이에요')}. 그중 ${shine.length ? `${josa(sName(main), '이')} 올해 기운과 가장 잘 맞아요` : `${josa(sName(main), '을')} 올해 가장 앞에 세워 보세요`}. ${T.STR_YEAR[main]}${need ? ` 올해 기운이 바라는 건 ${sName(need)}이기도 해서, 이 부분은 의식해서 조금 더 써 보면 좋아요.` : ''}`);
  }
  const ne = nameElements((ctx.card && ctx.card.nickname) || '');
  const neSet = [...new Set(ne.map((x) => x.el))];
  let nameT = '';
  if (ne.length) {
    if (neSet.includes(ctx.yong.element)) nameT = fill(YT.NAME.hasYong, { N, Y: ctx.yong.element });
    else if (neSet.some((e) => e === '화' || e === '토')) nameT = fill(YT.NAME.hasYear, { N, E: neSet.filter((e) => e === '화' || e === '토').join('·') });
    else nameT = fill(YT.NAME.none, { N, E: neSet.join('·') });
    var nameFold = `이름 소리: ${ne.map((x) => `${x.ch}(${x.el})`).join(' ')} — 첫소리로 본 오행이에요.`;
  }
  if (traitLines.length || nameT || meLines.length) {
    sections.push({
      id: 'y-me', emoji: '🪞', title: '내 성향·리듬·가치관으로 보는 2027',
      blocks: [...meLines.map(P), ...traitLines.map(P), ...(nameT ? [P(nameT.replace(/\(([목화토금수·]+)\)/g, ''))] : []), ...(nameT ? [{ type: 'fold', title: '이름 소리 근거', blocks: [P(nameFold)] }] : [])],
    });
  }

  // 6) 조심할 것 · 해 볼 것 (시기와 함께)
  const doList = [], careList = [];
  for (const m of best.slice(0, 3)) {
    const x = months[m - 1];
    doList.push({ title: `${m}월 · ${x.theme}`, text: `${x.try} ${x.good[0]}` });
  }
  for (const m of careM.slice(0, 3)) {
    const x = months[m - 1];
    const s = x.stories.find((st) => !['육합', '반합', '천간합', '같은'].includes(st.type));
    careList.push({ title: `${m}월 · ${s ? `${s.area} ${YT.LINK_PLAIN[s.type] || s.head.replace(/\(.+\)/, '').trim()}` : '기운 아끼기'}`, text: s ? `${s.ex} ${s.how}` : `${x.care[0]} ${x.care[1]}` });
  }
  sections.push({
    id: 'y-do', emoji: '✅', title: '해 볼 것과 조심할 것',
    blocks: [
      { type: 'h3', text: '해 볼 것' },
      { type: 'list', style: 'good', items: doList.length ? doList : [{ title: '한 해 내내', text: T.SPAN[Y.god].try }] },
      { type: 'h3', text: '조심할 것' },
      { type: 'list', style: 'warn', items: careList.length ? careList : [{ title: '한 해 내내', text: T.SPAN[Y.god].care[0] }] },
    ],
  });

  // 올해 들일 습관 셋(결 3.16)
  const habit = habitSection(ctx, { careM });
  sections.push(habit.section);

  // 7) 결론 — 길게, 구체적으로
  const end = [];
  end.push(`${fill(one(YT.END.lead, 'end'), { N, TITLE: coreTitle })} ${fill(B.core[1], { N })}`);
  const why = (m) => { const x = months[m - 1]; return `${m}월(${x.theme})`; };
  const whyCare = (m) => { const x = months[m - 1]; const st = x.stories.find((q) => !['육합', '반합', '천간합', '같은'].includes(q.type)); return `${m}월(${st ? `${st.area} 쪽 ${YT.LINK_PLAIN[st.type] || ''}` : '기운이 새는 달'})`; };
  if (best.length || careM.length) end.push(`달마다 짚어 보면, ${best.length ? `${best.map(why).join(', ')}이 ${N}에게 문이 열리는 달이에요.` : ''} ${careM.length ? `한편 ${careM.map(whyCare).join(', ')}은 미리 알고 맞으면 훨씬 덜 흔들리는 달이에요.` : ''}`.replace(/\s+/g, ' ').trim());
  end.push(`${best.length ? `${joinM(best)}에는 올해 꼭 해내고 싶은 일의 시작과 중요한 결정을 두세요. 같은 힘을 써도 결과가 잘 붙어요.` : ''} ${careM.length ? `${joinM(careM)}에는 큰 지출·이동·관계의 결론을 피하고, 이미 하던 일을 지키는 쪽으로 가세요.` : ''}`.replace(/\s+/g, ' ').trim());
  end.push(`일과 돈의 결로 보면, ${B.work.split('. ')[0]}. ${B.money.split('. ')[0]}. 올해 ${N}에게 가장 크게 남는 것은 ${{ 비겁: '내 힘으로 해낸 경험과 함께한 사람', 식상: '내 손과 말로 만들어 낸 결과물', 재성: '꾸준히 쌓은 실속과 돈', 관성: '책임을 다해 얻은 자리와 신뢰', 인성: '배움과 자격, 그리고 나를 받쳐 줄 사람' }[Y.group]}이에요.`);
  if (a.goal) {
    const groups = { career: ['관성', '식상', '인성'], money: ['재성', '식상'], learn: ['인성', '관성'], project: ['식상', '비겁'], health: ['인성', '비겁'], love: [loveStar || '재성', '식상'], family: ['인성', '비겁'] }[(a.focus || [])[0]] || [Y.group];
    const startM = pickMonths(months.filter((x) => x.m <= 6), (x) => x.tone !== 'save' && (groups.includes(x.group) || x.tone === 'rise'), 1)[0] || best[0] || 3;
    const harvestM = pickMonths(months.filter((x) => x.m >= 8), (x) => x.tone !== 'save', 1)[0] || 11;
    const hardM = careM.find((m) => m > startM && m < harvestM);
    const goal = String(a.goal).trim().slice(0, 60);
    end.push(`${fill(YT.END.goalLead, { N }).replace('"{GOAL}"이에요', `"${goal}"${josa(goal, '이에요').slice(goal.length)}`)} ${fill(hardM ? YT.END.goalPlan : YT.END.goalPlanNoHard, { START: ML(startM), HARD: hardM ? ML(hardM) : '', HARVEST: ML(harvestM) })}`);
  }
  const relBits = [];
  if (love) relBits.push(`${love.open} ${loveGood.length ? `${joinM(loveGood)}이 가장 순해요` : '특별히 몰리는 달 없이 고르게 흘러가요'}${loveHard.length ? `. ${joinM(loveHard)}에는 말 한마디를 더 아끼세요` : ''}.`);
  relBits.push(`${B.people.split('. ')[0].replace(/\.$/, '')}.`);
  end.push(relBits.join(' ').replace(/\.\./g, '.'));
  end.push(bodyCare.length ? `몸은 ${joinM(bodyCare)}에 조금 더 아껴 쓰세요. 이 달에는 약속을 하나 줄이고 잠자는 시간을 먼저 지키면 충분해요.` : '몸은 지금 생활 리듬을 그대로 지키는 것만으로 충분해요.');
  if (tj) {
    const tx = TJ144[tj.code];
    if (tx) end.push(`${TJ_JOIN[Y.tone][tx[3]]} ${tx[2]} ${YT.TJ_LOW[tj.lower].replace(/^하괘가 \d이?라 /, '')}`);
  }

  const mind = [];
  if (meLines.length && (a.values || []).length) mind.push(meLines.find((t) => t.includes('가장 중요하게')) || '');
  if (traitLines[0]) mind.push(traitLines[0]);
  if (a.stress && T.STRESS[a.stress]) mind.push(`힘든 달에 꺼내 쓸 처방은 이미 {N}이 알고 있어요. ${{ alone: '혼자 삭이는 대신 마음을 세 줄로 적어 두는 것', talk: '믿는 사람 한 명에게 털어놓는 것', move: '땀이 살짝 날 만큼 몸을 움직이는 것', work: '할 일을 늘리는 대신 하나를 지우는 것', treat: '작은 선물을 하되 상한선을 정해 두는 것' }[a.stress]}, 그거면 충분해요.`.replace('{N}', N));
  if (mind.length) end.push(mind.join(' '));
  if (dw) end.push(`조금 멀리서 보면, ${dwText.split('. ').slice(1).join('. ') || dwText}`);
  end.push(fill(B.close, { N }));

  // 근거
  const basis = [
    { k: '올해 간지', v: `${YGZ}(정미) — 천간 丁은 {N}에게 ${Y.god}, 지지 未(본기 己)는 ${Y.zhiGod}`.replace('{N}', N) },
    { k: '나를 살리는 기운', v: `${ctx.yong.element} (사주 힘: ${ctx.full.strength || '-'})` },
    { k: '올해 흐름 점수', v: `${Y.score >= 0 ? '+' : ''}${Y.score} → ${T.TONE[Y.tone].label}` },
    { k: '12운성', v: Y.stage ? `일간이 未에서 ${Y.stage}` : '-' },
    { k: '기둥과의 관계', v: Y.links.length ? Y.links.map((l) => `${l.on === 'gan' ? '천간' : T.AREA_SHORT[l.pos]} ${l.type}`).join(', ') : '크게 걸리는 관계 없음' },
    ...(dw ? [{ k: '대운', v: `${dw.ko}(${dw.from}~${dw.to}) · ${T.TONE[dw.tone].label}` }] : []),
    ...(tj ? [{ k: '토정비결', v: `${tj.code}괘${TJ144[tj.code] ? ` ${TJ144[tj.code][0]}` : ''}` }] : []),
    ...(sj ? [{ k: '삼재', v: sj }] : []),
  ];

  const top = [];
  top.push({ k: '올해 한 줄', v: `${coreTitle}. ${{ rise: '바람이 등을 밀어 주는 해', build: '고르게 흘러가는 해', save: '힘을 아껴 쓸 해' }[Y.tone]}예요.` });
  if (best.length) top.push({ k: '힘이 붙는 달', v: `${joinM(best)} — 시작·제안·중요한 결정은 이때로` });
  if (careM.length) top.push({ k: '아껴 쓸 달', v: `${joinM(careM)} — 큰 지출·이동·관계의 결론은 피해서` });
  top.push({ k: '들일 습관', v: `${habit.top}. 아래 '올해 들일 습관 셋'에 시작하기 좋은 날이 있어요` });
  const tx0 = tj && TJ144[tj.code];
  if (tx0) top.push({ k: '토정비결', v: tx0[2].split('. ')[0].replace(/\.$/, '') + '.' });
  if (a.goal) top.push({ k: '내 목표', v: `"${String(a.goal).trim().slice(0, 60)}" — 아래 결론에 시작·고비·거둘 달을 적어 두었어요` });
  return { top, year: YEAR, title: `${N}의 2027년`, coreTitle, tone: Y.tone, toneLabel: T.TONE[Y.tone].label, pair: B.pair, sections, months, end, basis, best, careM };
}
