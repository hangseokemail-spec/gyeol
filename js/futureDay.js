// 미래 엿보기 — 오늘·이번 주·이번 달 [결 3.8]
import { readGZ, rateGZ, dayGZ, monthGZ, hourSlots, slotIndexNow, seoulYmd, addDays, daysInMonth, seeder, JIEQI_KO, ZHI } from './fortune.js';
import { zhiLinks } from './sajuDeep.js';
import { fill, josa, hashStr } from './util/text.js';
import * as T from './copy/futureText.js';
import { MONTH_PARA } from './copy/yearText.js';

export const DOW = '일월화수목금토';

/** 하루 리듬(아침형·저녁형) — 맞춤 질문 r1~r5 */
export function rhythmOf(ans) {
  if (!ans) return null;
  const v = ['r1', 'r2', 'r3', 'r4', 'r5'].map((k) => Number(ans[k]));
  if (v.some((x) => !x)) return null;
  const score = v.reduce((a, b) => a + b, 0); // 5~24
  const type = score >= 19 ? 'morning' : score <= 11 ? 'evening' : 'mid';
  const peak = T.PEAK_SLOTS[v[3]] || [];
  const low = type === 'evening' ? [3, 4] : type === 'morning' ? [10, 11] : [];
  return { score, type, label: T.CHRONO[type].label, peak, low: low.filter((i) => !peak.includes(i)) };
}
const nameOfOpt = (list, id) => (list.find(([k]) => k === id) || [])[1] || id;
const fmtD = (x) => `${x.m}월 ${x.d}일(${DOW[x.dow]})`;

function areaOf(ctx, pos) {
  if (pos === 'day' && ctx.ans && T.DAY_AREA_BY_LOVE[ctx.ans.love]) return T.DAY_AREA_BY_LOVE[ctx.ans.love];
  return T.AREA[pos];
}

/** 관계 하나 → { head, text(장면), how } */
export function linkStory(ctx, l, W, one) {
  const L = T.LINK[l.type];
  if (!L) return null;
  const AREA = areaOf(ctx, l.pos);
  const ex = (L.ex && (L.ex[l.pos] || L.ex.self)) || [];
  const base = fill(one(L.base, `lb${l.type}${l.pos}`), { W, AREA });
  return { type: l.type, pos: l.pos, head: L.head, base, ex: one(ex, `le${l.type}${l.pos}`), how: one(L.how, `lh${l.type}`), area: T.AREA_SHORT[l.pos] };
}
const GOOD_LINK = new Set(['육합', '반합', '천간합']);

/** 성향 신호 고르기 */
function personaFor(ctx, r, scale, one) {
  const W = { day: '오늘은', month: '이달에는', year: '올해는' }[scale];
  const S = { day: '날', month: '달', year: '해' }[scale];
  const types = new Set(r.links.map((l) => l.type));
  const hits = T.PERSONA.filter((p) => ctx.flags[p.flag] && (
    (p.gods || []).includes(r.god) || (p.gods || []).includes(r.zhiGod) ||
    (p.links || []).some((t) => types.has(t)) || (p.tones || []).includes(r.tone)));
  if (!hits.length) return [];
  return hits.map((p) => fill(one(p.text, `pz${p.flag}`), { N: ctx.N, W, S }));
}

/**
 * 하루 풀이
 * @param ctx buildCtx() 결과
 * @param ymd {y,m,d,dow}
 * @param opt {nowMs, isToday}
 */
export function readDay(ctx, ymd, opt = {}) {
  const gz = dayGZ(ymd);
  const r = readGZ(ctx, gz);
  const { one } = seeder(ctx, `day|${ymd.key}`);
  const N = ctx.N;
  const G = T.DAY[r.god], Z = T.DAY[r.zhiGod];
  const W = '오늘은';
  const stories = r.links.slice(0, 3).map((l) => linkStory(ctx, l, W, one)).filter(Boolean);

  // 총평
  const p1 = `${fill(one(T.TONE[r.tone].day, 'tone'), { N })} ${one(G.sum, 'sum')}`;
  const p2parts = [one(T.UNDER[r.zhiGroup], 'under')];
  if (stories[0]) p2parts.push(`${stories[0].base} ${stories[0].ex}`);
  const summary = [p1, p2parts.join(' ')];
  const personas = personaFor(ctx, r, 'day', one);

  // 좋은 점 · 조심할 점
  const good = [one(G.good, 'g1'), one(G.good, 'g2')];
  if (r.zhiGod !== r.god) good.push(one(Z.good, 'gz'));
  for (const s of stories) if (GOOD_LINK.has(s.type)) { good.push(`${s.ex} ${s.how}`); break; }
  const care = [one(G.care, 'c1'), one(G.care, 'c2')];
  for (const s of stories) if (!GOOD_LINK.has(s.type) && s.type !== '같은') { care.push(`${s.area} 쪽: ${s.ex}`); break; }
  if (personas[0]) care.push(personas[0]);

  // 생길 수 있는 일 → 그럴 땐
  const events = [];
  const ev = G.events.slice();
  const evi = hashStr(`${ctx.id}|${ymd.key}|ev`) % ev.length; // 날마다 달라지게(옛 식은 글자 수라 늘 같은 둘만 나왔다)
  events.push(ev[evi], ev[(evi + 1) % ev.length]);
  for (const s of stories.slice(0, 2)) events.push({ what: `${s.ex}`, how: s.how, tag: s.head });

  // 내 생활·관심사 맞춤
  const a = ctx.ans || {};
  const life = a.life && T.LIFE[a.life] ? T.LIFE[a.life][r.group] : '';
  const focus = (a.focus || []).slice(0, 2).map((f) => T.FOCUS[f] && T.FOCUS[f][r.group]).filter(Boolean);
  const hard = r.tone === 'save' || r.links.some((l) => ['충', '형', '원진', '천간충'].includes(l.type) && (l.pos === 'day' || l.pos === 'self'));
  const stressTip = hard && a.stress && T.STRESS[a.stress] ? fill(one(T.STRESS[a.stress], 'st'), { N }) : '';

  // 시간표
  const yEl = ctx.yong.element;
  const slots = hourSlots(gz[0]); // 시진 천간은 그날 일진의 천간으로 잡는다
  const rh = rhythmOf(ctx.ans);
  const nowSlot = opt.isToday ? slotIndexNow(opt.nowMs) : -1;
  const hours = slots.map((s) => {
    const hr = rateGZ(ctx, s.gan + s.zhi);
    const clash = zhiLinks(s.zhi, ctx.natal.day.zhi).some((l) => l.type === '충') || zhiLinks(s.zhi, gz[1]).some((l) => l.type === '충');
    const mine = !!(rh && rh.peak.includes(s.i)), tired = !!(rh && rh.low.includes(s.i));
    return { ...s, tone: hr.tone, score: hr.score - (clash ? 0.3 : 0) + (mine ? 0.35 : 0) - (tired ? 0.7 : 0), group: hr.group, label: T.HOUR[hr.group][hr.tone], clash, mine, tired, now: s.i === nowSlot };
  });
  const ranked = hours.slice().sort((x, y) => y.score - x.score);
  ranked.filter((x) => !x.tired).slice(0, 2).forEach((x) => { if (x.score > 0) x.best = true; });
  ranked.slice(-1).forEach((x) => { if (x.score < 0 || x.clash) x.worst = true; });

  const me = [];
  if (rh) {
    const bestNames = hours.filter((x) => x.best).map((x) => `${x.from}~${x.to}`);
    if (bestNames.length) me.push(`${rh.label}인 ${josa(N, '에게')} 오늘 가장 쓰기 좋은 시간은 ${bestNames.join(', ')}이에요. ${rh.type === 'evening' ? '이른 아침엔 몸이 덜 깨 있으니 손에 익은 일부터 하세요.' : rh.type === 'morning' ? '늦은 밤에 떠오른 결정은 내일 아침에 다시 보세요.' : '머리가 가장 잘 도는 때에 어려운 일 하나를 두세요.'}`);
  }
  const vFit = (a.values || []).find((v) => (T.VALUE_FIT[v] || []).includes(r.group));
  if (vFit) me.push(fill(T.VALUE_DAY[vFit], { N }));
  const sFit = (a.strengths || []).find((x) => (T.STR_FIT[r.group] || []).includes(x));
  if (sFit) me.push(fill(T.STR_DAY[sFit], { N }));
  const mo = monthGZ(ymd);
  return {
    ...ymd, label: fmtD(ymd), gz, ko: `${r.ko}일`, god: r.god, zhiGod: r.zhiGod, group: r.group,
    tone: r.tone, toneLabel: T.TONE[r.tone].label, score: r.score,
    theme: one(G.theme, 'theme'), summary, good, care, events: events.slice(0, 4), personas,
    life, focus, stressTip, hours, me, rhythm: rh,
    act: one(T.ACT[yEl], 'act'), color: T.COLOR[yEl], number: T.NUMBER[yEl], direction: T.DIRECTION[yEl], yEl,
    links: stories, month: { gz: mo.gz },
  };
}

/** 가볍게(달력·한 주) */
export function peekDay(ctx, ymd) {
  const gz = dayGZ(ymd);
  const r = readGZ(ctx, gz);
  const { one } = seeder(ctx, `day|${ymd.key}`);
  const big = r.links.find((l) => l.pos === 'day' || l.pos === 'self' || l.pos === 'month');
  return { ...ymd, gz, ko: r.ko, god: r.god, group: r.group, tone: r.tone, toneLabel: T.TONE[r.tone].label, score: r.score, theme: one(T.DAY[r.god].theme, 'theme'), link: big || null };
}

/** 이번 주(오늘부터 7일) */
export function readWeek(ctx, today) {
  const days = [];
  for (let i = 0; i < 7; i++) days.push(peekDay(ctx, addDays(today, i)));
  const sc = days.map((d) => d.score);
  const avg = (a) => a.reduce((s, x) => s + x, 0) / a.length;
  const first = avg(sc.slice(0, 3)), last = avg(sc.slice(4)), mid = avg(sc.slice(2, 5));
  const spread = Math.max(...sc) - Math.min(...sc);
  let shape = 'flat';
  if (spread >= 0.35) {
    if (last - first >= 0.25) shape = 'up';
    else if (first - last >= 0.25) shape = 'down';
    else if (mid - (first + last) / 2 >= 0.2) shape = 'mid';
    else shape = 'wave';
  }
  const { one } = seeder(ctx, `week|${today.key}`);
  const lead = fill(one(T.WEEK.lead, 'lead'), { N: ctx.N, SHAPE: T.WEEK.shape[shape] });
  const tag = (d, i) => (i === 0 ? '오늘' : i === 1 ? '내일' : `${DOW[d.dow]}요일`);
  const plan = [];
  const rises = days.map((d, i) => ({ d, i })).filter((x) => x.d.tone === 'rise');
  const saves = days.map((d, i) => ({ d, i })).filter((x) => x.d.tone === 'save');
  if (rises.length) plan.push(fill(T.WEEK.plan.rise, { D: rises.slice(0, 2).map((x) => `${tag(x.d, x.i)}(${x.d.m}/${x.d.d})`).join('·') }));
  if (saves.length) plan.push(fill(T.WEEK.plan.save, { D: saves.slice(0, 2).map((x) => `${tag(x.d, x.i)}(${x.d.m}/${x.d.d})`).join('·') }));
  if (!rises.length) {
    const best = days.map((d, i) => ({ d, i })).sort((a, b) => b.d.score - a.d.score)[0];
    plan.push(`이번 주에 순풍이 뚜렷한 날은 없지만, 그중 ${tag(best.d, best.i)}(${best.d.m}/${best.d.d})이 가장 수월해요. 중요한 일은 그날로 모아 보세요.`);
  }
  const linkDay = days.map((d, i) => ({ d, i })).find((x) => x.d.link && ['충', '원진', '형', '천간충', '육합', '천간합'].includes(x.d.link.type));
  if (linkDay) {
    const s = linkStory(ctx, linkDay.d.link, '그날은', one);
    if (s) plan.push(`${tag(linkDay.d, linkDay.i)}(${linkDay.d.m}/${linkDay.d.d})은 ${s.area} 쪽에 ${s.head}이 있어요. ${s.how}`);
  }
  return { days: days.map((d, i) => ({ ...d, tag: tag(d, i) })), shape, lead, plan };
}

/** 이번 달 달력 */
export function readMonth(ctx, y, m) {
  const n = daysInMonth(y, m);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const days = [];
  for (let d = 1; d <= n; d++) {
    const t = new Date(Date.UTC(y, m - 1, d));
    days.push(peekDay(ctx, { y, m, d, dow: t.getUTCDay(), key: t.toISOString().slice(0, 10) }));
  }
  // 절기 달: 이 달 안에서 바뀌는 날 기준 앞·뒤
  const mA = monthGZ({ y, m, d: 1 });
  const mB = monthGZ({ y, m, d: n });
  const parts = [];
  if (mA.gz === mB.gz) parts.push({ ...mA, fromDay: 1, toDay: n });
  else {
    const sw = mB.from.m === m ? mB.from.d : 1;
    parts.push({ ...mA, fromDay: 1, toDay: sw - 1 }, { ...mB, fromDay: sw, toDay: n });
  }
  const { one } = seeder(ctx, `month|${y}-${m}`);
  const reads = parts.map((p) => {
    const r = readGZ(ctx, p.gz);
    const S = T.SPAN[r.god];
    const stories = r.links.slice(0, 2).map((l) => linkStory(ctx, l, '이 기간에는', one)).filter(Boolean);
    return {
      ...p, r, jie: JIEQI_KO[p.fromName] || p.fromName, nextJie: JIEQI_KO[p.nextName] || p.nextName,
      toneLabel: T.TONE[r.tone].label, theme: S.theme,
      text: `${fill(one(T.TONE[r.tone].month, 'mt'), { N: ctx.N })} ${one(MONTH_PARA[r.god], 'mpara')}`,
      good: S.good, care: S.care, try: S.try, stories,
      personas: personaFor(ctx, r, 'month', one),
    };
  });
  const sorted = days.slice().sort((a, b) => b.score - a.score);
  const best = sorted.filter((d) => d.tone === 'rise').slice(0, 4).sort((a, b) => a.d - b.d);
  const care = sorted.slice().reverse().filter((d) => d.tone === 'save' || (d.link && ['충', '천간충'].includes(d.link.type) && d.link.pos !== 'year')).slice(0, 4).sort((a, b) => a.d - b.d);
  return { y, m, first, days, parts: reads, best, care };
}

export { seoulYmd, addDays };
