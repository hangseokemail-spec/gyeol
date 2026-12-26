// 2027년에 들일 습관 셋: 채울 것 하나, 덜 것 하나, 올해만 하는 것 하나 [결 3.16]
// 고르는 기준은 앱이 이미 셈한 값이다: 나를 살리는 기운(용신), 나를 지치게 하는 기운(기신), 올해 기운(丁)의 십성.
import { seeder, seoulYmd, addDays, readGZ } from './fortune.js';
import { peekDay, rhythmOf, DOW } from './futureDay.js';
import { fill, josa } from './util/text.js';
import { ADD, DROP, YEAR_HABIT } from './copy/habitText.js';

const EL = { 목: '나무', 화: '불', 토: '흙', 금: '쇠', 수: '물' };
const EL_DOES = { 목: '시작하고 뻗어 나가는', 화: '드러내고 데우는', 토: '한자리를 지키고 받치는', 금: '고르고 끝맺는', 수: '쉬고 깊어지는' };
const EL_MUCH = { 목: '벌이는 일이 늘 때', 화: '마음이 들떠 서두를 때', 토: '걱정을 오래 붙들 때', 금: '따지는 일이 많아질 때', 수: '생각만 깊어질 때' };
const YEAR_DOES = { 비겁: '내 힘으로 서고 같은 편을 만드는', 식상: '만들고 말한 것을 밖에 내놓는', 재성: '돈과 실속을 챙기는', 관성: '맡은 일과 약속이 커지는', 인성: '배우고 도움을 받는' };
const AT = { morning: '아침에 일어나서', evening: '저녁을 먹고 나서', mid: '점심을 먹고 나서' };

/** 시작하기 좋은 날: 새해 첫날(지났으면 오늘)부터 두 주 안에서 처음으로 바람이 미는 날. 없으면 그 가운데 가장 수월한 날 */
export function firstDay(ctx, today = seoulYmd()) {
  const from = today.y < 2027 ? addDays({ y: 2027, m: 1, d: 1 }, 0) : today;
  let best = null;
  for (let i = 0; i < 14; i++) {
    const d = peekDay(ctx, addDays(from, i));
    if (d.tone === 'rise') return d;
    if (!best || d.score > best.score) best = d;
  }
  return best;
}

/**
 * @param {object} ctx buildCtx 결과
 * @param {{careM:number[], today?:object}} opt careM: 아껴 쓸 달
 */
export function habits2027(ctx, { careM = [], today } = {}) {
  const { one } = seeder(ctx, 'habit2027');
  const N = ctx.N, y = ctx.yong;
  const rh = rhythmOf(ctx.ans);
  const say = (x) => fill(x.how, { AT: AT[rh ? rh.type : 'mid'] });
  const g = readGZ(ctx, '丁未').group;
  const does = `${EL[y.element]} 기운, 곧 ${EL_DOES[y.element]} 힘을`;
  const fillWhy = { absent: `${josa(N, '의')} 사주에 거의 없는 ${does} 채워요.`, thin: `${josa(N, '의')} 사주에 적은 ${does} 채워요.`, present: `${N}에게 힘이 되는 ${does} 더 키워요.` }[y.presence];
  const from = [
    { kind: '채우기', list: ADD[y.element], why: fillWhy },
    { kind: '덜기', list: DROP[y.burden], why: `${josa(N, '은')} ${EL_MUCH[y.burden]} 쉽게 지쳐요. 그 틈을 줄여요.` },
    { kind: '올해만', list: YEAR_HABIT[g], why: `2027년은 ${N}에게 ${YEAR_DOES[g]} 해라서 골랐어요.` },
  ];
  const picks = from.map((f) => { const h = one(f.list, f.kind); return { ...h, kind: f.kind, why: f.why, how: say(h), rest: f.list.filter((x) => x !== h).map((x) => x.t) }; });
  const t0 = today || seoulYmd(), d = firstDay(ctx, t0), fresh = t0.y < 2027;
  const start = `시작은 ${d.y === 2027 ? '' : `${d.y}년 `}${d.m}월 ${d.d}일(${DOW[d.dow]})이 좋아요. ${d.tone === 'rise' ? `${fresh ? '새해 들어 ' : '앞으로 두 주 안에서 '}${N}에게 처음으로 바람이 밀어 주는 날이에요.` : `${fresh ? '새해 첫' : '앞으로'} 두 주 가운데 ${N}에게 가장 수월한 날이에요.`}`;
  const early = careM.includes(d.m) && d.y === 2027;
  const hard = careM.length ? `${careM.map((m) => `${m}월`).join(', ')}은 힘이 덜 붙는 달이라, 아래에 적은 절반만 해도 한 걸로 쳐요.${early ? ` ${d.m}월이 거기 들어가니 처음은 절반 크기로 시작하세요.` : ''}` : '한 해 동안 크게 처지는 달이 없으니 같은 크기로 이어 가면 돼요.';
  return { picks, start, hard, startDay: d, careM };
}

/** 2027년 화면에 넣을 단락 */
export function habitSection(ctx, opt) {
  const H = habits2027(ctx, opt);
  return {
    top: H.picks.map((p) => p.t).join(', '),
    section: {
      id: 'y-habit', emoji: '🌱', title: '올해 들일 습관 셋',
      blocks: [
        { type: 'lead', text: `${H.start} ${H.hard}` },
        ...H.picks.flatMap((p) => [
          { type: 'h3', text: `${p.kind}: ${p.t}` },
          { type: 'p', text: p.how },
          { type: 'kv', items: [...(H.careM.length ? [{ k: '힘든 달에는', v: p.small }] : []), { k: '고른 까닭', v: p.why }] },
        ]),
        { type: 'fold', title: '다른 습관으로 바꾸고 싶다면', blocks: [
          { type: 'p', text: '셋 가운데 손이 안 가는 것이 있으면 같은 줄에서 하나 골라 바꾸세요. 셋을 다 하기 벅차면 채우기 하나만 남기세요.' },
          { type: 'kv', items: H.picks.map((p) => ({ k: p.kind, v: p.rest.join(', ') })) },
        ] },
      ],
    },
  };
}
