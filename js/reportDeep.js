// 깊은 풀이 보고서 [결 3.6] — 본인만 보는 화면
// deepReport(card, deep, { name, school }) → { title, intro, sections:[Section] }
//  - card: 공개 카드(검사 점수·사주 표식) — 겉과 속(엇갈림)·확실도에 씀
//  - deep: sajuDeep.deepSaju(원자료) 결과 — 용신·자리·관계·격국·흐름
//  - school: 모둠결 학생판(학교 말로, 대운은 가까운 것만)
import { fill, hashStr, level } from './util/text.js';
import { DIMS, sajuMarks, mirrors } from './integrate.js';
import { GOD_GROUP_OF } from './saju.js';
import * as T from './copy/deepText.js';

const P = (text) => ({ type: 'p', text });
const LEAD = (text) => ({ type: 'lead', text });
const WHY = (text) => ({ type: 'callout', tone: 'info', why: true, text });
// 결 3.9: 근거('왜 이렇게 보나요')는 풀이 아래 접는 칸으로 — 화면에는 나에게 무슨 뜻인지가 먼저
function foldWhy(sec) {
  const why = (sec.blocks || []).filter((b) => b && b.why);
  if (!why.length) return sec;
  return { ...sec, blocks: [...sec.blocks.filter((b) => !(b && b.why)), { type: 'fold', title: '왜 이렇게 보나요 (사주 근거)', blocks: why.map((b) => ({ type: 'p', text: b.text })) }] };
}

export function deepReport(card, deep, opts = {}) {
  if (!deep) return null;
  const school = !!opts.school;
  const N = opts.name || '나';
  const base = `${N}|${deep.dayGan}|${(deep.positions || []).map((p) => p.zhiGod).join('')}`;
  const one = (v, key) => (Array.isArray(v) ? v[hashStr(`${base}|${key}`) % v.length] : v);
  const y = deep.yongsin || {};
  const elName = (e) => (T.EL[e] ? T.EL[e].name : '');
  const vars = {
    N, Y: elName(y.element), H: elName(y.helper), B: elName(y.burden), S: elName(y.second),
    PLACE: school ? '학교' : '일터', TASK: school ? '공부' : '일', MATE: school ? '친구' : '동료',
  };
  const f = (t, extra) => fill(t, extra ? { ...vars, ...extra } : vars);
  const say = (v, key, extra) => f(one(v, key), extra);
  // 같은 보고서 안에서 같은 문장을 두 번 쓰지 않게: 이미 쓴 변형은 건너뛴다
  const used = new Map();
  const fresh = (v, key, extra, optional = false) => {
    if (!Array.isArray(v)) return f(v, extra);
    const u = used.get(v) || new Set();
    if (optional && u.size >= v.length) return ''; // 다 썼으면 빼는 게 되풀이보다 낫다
    let i = hashStr(`${base}|${key}`) % v.length;
    for (let k = 0; k < v.length && u.has(i); k++) i = (i + 1) % v.length;
    u.add(i); used.set(v, u);
    return f(v[i], extra);
  };

  const sections = [
    secYong(), secPlace(), secGap(), secLinks(), secGyeok(), secFlow(),
  ].filter(Boolean).map(foldWhy);

  return {
    title: '깊은 풀이',
    intro: say(T.DEEP_NOTE, 'note'),
    sections,
  };

  /* 1. 나를 살리는 기운 */
  function secYong() {
    if (!y.element) return null;
    const use = T.YONG_USE[y.element];
    const el = T.EL[y.element];
    const whyKey = y.by === 'johu' ? (y.johu && y.johu.why) : (y.eokbu && y.eokbu.why);
    const blocks = [
      LEAD(say(T.YONG_CORE[y.element], 'core')),
      WHY([
        (y.by === 'eokbu' && y.eokbu && y.eokbu.light)
          ? say(T.YONG_LIGHT_LEAN[y.eokbu.lean] || T.YONG_LIGHT, 'why')
          : say(T.YONG_WHY[whyKey] || T.YONG_LIGHT, 'why'),
        y.by === 'both' ? say(T.YONG_BOTH, 'both') : '',
        y.second ? say(y.by === 'johu' ? T.YONG_SECOND : T.YONG_SECOND_MILD, 'second') : '',
      ].filter(Boolean).join(' ')),
      P(say(T.YONG_PRESENCE[y.presence] || T.YONG_PRESENCE.thin, 'presence')),
      { type: 'list', style: 'good', items: [
        { title: '머물면 좋은 곳', text: say(use.place, 'place') },
        { title: '힘이 나는 때', text: say(use.time, 'time') },
        { title: '곁에 두면 좋은 사람', text: say(use.people, 'people') },
        { title: school ? '잘 맞는 공부·활동' : '잘 맞는 일', text: say(use.work, 'work') },
        { title: '생활 속에서 채우기', text: say(use.life, 'life') },
      ] },
      { type: 'list', style: 'warn', items: [{ title: `조심할 기운 · ${vars.B}`, text: say(T.BURDEN[y.burden], 'burden') }] },
      { type: 'callout', tone: 'fun', text: say(T.FUN_LINE, 'fun', { C: el.color, D: el.dir, SS: el.season }) },
    ];
    return {
      id: 'deep-yong', ...T.TITLES.yong,
      summary: { lead: f(`${vars.Y}이 {N}을 살려요`), points: [`${el.season}·${el.time}`, say(use.place, 'place').split(',')[0], `조심: ${vars.B}`] },
      blocks,
    };
  }

  /* 2. 자리마다 다른 나 */
  function secPlace() {
    const pos = deep.positions || [];
    if (!pos.length) return null;
    const items = pos.map((p) => {
      const main = p.key === 'day' ? p.zhiGroup : (p.ganGroup || p.zhiGroup);
      let text = say(T.PLACE_GOD[p.key][main], `pl${p.key}`);
      if (p.key !== 'day' && p.ganGroup && p.zhiGroup && p.ganGroup !== p.zhiGroup) {
        const under = fresh(T.PLACE_UNDER, `pu${p.key}`, { O: T.GROUP_WORD[p.ganGroup], U: T.GROUP_WORD[p.zhiGroup] }, true);
        if (under) text += ` ${under}`;
      }
      if (p.key === 'day' && T.DAY_STAGE[p.stage]) text += ` ${say(T.DAY_STAGE[p.stage], 'stage')}`;
      return { title: f(T.PLACE_TITLE[p.key]), text };
    });
    const blocks = [P(say(T.PLACE_INTRO, 'plIntro')), { type: 'list', style: 'plain', items }];
    if (!deep.hasTime) blocks.push({ type: 'callout', tone: 'info', text: '태어난 시각을 몰라서 꿈 자리(시주)는 빼고 읽었어요.' });
    const day = pos.find((p) => p.key === 'day');
    return {
      id: 'deep-place', ...T.TITLES.place,
      summary: { lead: f('뿌리, {PLACE}, 가까운 관계, 꿈 — 자리마다 다른 {N}'), points: pos.map((p) => `${{ year: '뿌리', month: vars.PLACE, day: '가까운 자리', time: '꿈' }[p.key]}: ${T.GROUP_WORD[p.key === 'day' ? p.zhiGroup : (p.ganGroup || p.zhiGroup)]}`).slice(0, 3) },
      blocks,
      _day: day,
    };
  }

  /* 3. 겉과 속, 바탕과 지금 */
  function secGap() {
    const oi = deep.outerInner || {};
    const blocks = [];
    const outer = (oi.outer || []).filter((o, i, a) => a.findIndex((x) => x.group === o.group) === i).slice(0, 2);
    if (outer.length) {
      const lines = outer.map((o, i) => `${say(T.OUTER[o.group], `out${i}`)} ${say(o.rooted ? T.OUTER_ROOTED : T.OUTER_FLOAT, `outr${i}`)}`);
      blocks.push({ type: 'list', style: 'plain', items: [{ title: '남들이 보는 겉모습', text: lines.join(' ') }] });
    }
    const inner = (oi.inner || [])[0];
    if (inner) blocks.push({ type: 'list', style: 'plain', items: [{ title: '가까운 사람만 아는 속', text: say(T.INNER[inner.group], 'inner') }] });
    if (oi.dayRoot && T.DAY_ROOT[oi.dayRoot]) blocks.push(P(say(T.DAY_ROOT[oi.dayRoot], 'root')));

    // 사주(바탕) vs 검사(지금)
    const gaps = [];
    const sure = [];
    const marks = card && card.saju ? sajuMarks(card.saju) : null;
    let ms = [];
    try { ms = mirrors(card) || []; } catch (e) { ms = []; }
    const side = (v) => (v == null ? null : { low: 'left', mid: 'mid', high: 'right' }[level(v, 45, 55)]);
    for (const d of DIMS) {
      const test = card && card.dims ? card.dims[d.id] : null;
      const sj = marks ? marks[d.id] : null;
      const m = ms.find((x) => x.id === d.id);
      const type = m ? m.type : null;
      const sT = side(test), sS = side(sj), sY = side(type);
      if (sS && sT && sS !== 'mid' && sT !== 'mid' && sS !== sT && T.GAP[d.id]) {
        gaps.push({ title: `${d.label} · 바탕은 ${sS === 'right' ? d.right : d.left}, 지금은 ${sT === 'right' ? d.right : d.left}`, text: say(T.GAP[d.id][sS === 'right' ? 'high' : 'low'], `gap${d.id}`) });
      }
      const sides = [sT, sY, sS].filter((x) => x && x !== 'mid');
      if (sides.length >= 2 && sides.every((x) => x === sides[0])) {
        sure.push({ label: d.label, side: sides[0] === 'right' ? d.right : d.left, n: sides.length });
      }
    }
    if (gaps.length) {
      blocks.push(P(say(T.GAP_HEAD, 'gapHead')));
      blocks.push({ type: 'list', style: 'tip', items: gaps.slice(0, 3) });
    }
    if (sure.length) {
      blocks.push(P(say(T.SURE_HEAD, 'sureHead')));
      blocks.push({ type: 'kv', items: sure.sort((a, b) => b.n - a.n).map((s) => ({ k: s.label, v: `**${s.side}** · ${s.n >= 3 ? T.SURE_LINE.strong : T.SURE_LINE.lean}` })) });
    }
    if (!blocks.length) return null;
    return {
      id: 'deep-gap', ...T.TITLES.gap,
      summary: { lead: gaps.length ? `타고난 바탕과 지금 쓰는 방식이 ${gaps.length}곳에서 달라요` : '겉모습과 속마음, 그리고 분명한 나', points: [outer[0] ? `겉: ${T.GROUP_WORD[outer[0].group]}` : null, inner ? `속: ${T.GROUP_WORD[inner.group]}` : null, sure[0] ? `분명: ${sure[0].side}` : null].filter(Boolean) },
      blocks,
    };
  }

  /* 4. 내 안의 어울림과 당김 */
  function secLinks() {
    const all = deep.links || [];
    const rank = { 충: 1, 삼합: 2, 방합: 2, 육합: 3, 형: 4, 반합: 5, 천간합: 6, 천간충: 6, 원진: 7, 자형: 8, 해: 9, 파: 9 };
    const touches = (l) => (l.a === 'day' || l.b === 'day' ? 0 : 1);
    const seen = new Set();
    const bigEl = new Set(all.filter((l) => l.type === '삼합' || l.type === '방합').map((l) => l.el));
    const picked = all
      .filter((l) => T.LINK_TEXT[l.type])
      .filter((l) => !(l.type === '반합' && bigEl.has(l.el)))
      .sort((a, b) => touches(a) - touches(b) || (rank[a.type] || 9) - (rank[b.type] || 9))
      .filter((l) => { const k = l.type === '자형' ? '자형' : `${l.a}-${l.b}`; if (seen.has(k)) return false; seen.add(k); return true; })
      .slice(0, 4);
    const blocks = [];
    if (!picked.length) blocks.push(P(say(T.LINK_NONE, 'none')));
    const items = picked.map((l, i) => {
      const key = l.a && l.b ? `${l.a}-${l.b}` : null;
      const theme = key ? f(T.PAIR_THEME[key] || '') : '';
      const good = ['육합', '반합', '삼합', '방합', '천간합'].includes(l.type);
      return { title: `${theme || '세 자리의 짜임'} · ${good ? '어울림' : '당김'}`, text: fresh(T.LINK_TEXT[l.type], `lk${i}${l.type}`, { T: theme, E: elName(l.el) }, true), good };
    }).filter((x) => x.text);
    const goods = items.filter((x) => x.good), cares = items.filter((x) => !x.good);
    if (goods.length) blocks.push({ type: 'list', style: 'good', items: goods.map(({ title, text }) => ({ title, text })) });
    if (cares.length) blocks.push({ type: 'list', style: 'tip', items: cares.map(({ title, text }) => ({ title, text })) });
    return {
      id: 'deep-links', ...T.TITLES.links,
      summary: { lead: picked.length ? '네 기둥이 서로 손잡고, 또 당기는 곳' : '네 기둥이 순하게 이어져 있어요', points: items.slice(0, 3).map((x) => x.title) },
      blocks,
    };
  }

  /* 5. 일하는 방식의 바탕 */
  function secGyeok() {
    const g = deep.gyeok;
    if (!g || !T.GYEOK[g.name]) return null;
    const t = school ? { ...T.TITLES.gyeok, title: '공부하고 활동하는 방식의 바탕' } : T.TITLES.gyeok;
    return {
      id: 'deep-gyeok', ...t,
      summary: { lead: f(one(T.GYEOK[g.name], 'gy')).split('. ')[0].replace(/\.$/, ''), points: [`태어난 달의 기운: ${T.GROUP_WORD[g.group]}`] },
      blocks: [
        LEAD(say(T.GYEOK[g.name], 'gy')),
        WHY(f(`태어난 달의 기운은 사회에서 {N}이 쓰는 기본 도구를 보여 줘요. {N}의 달에는 ${T.GROUP_WORD[g.group]}이 자리 잡고 있어요(${g.name}).`)),
      ],
    };
  }

  /* 6. 언제 힘을 내고 아낄지 */
  function secFlow() {
    const dw = deep.daewoons || [];
    const yrs = deep.years || [];
    if (!dw.length && !yrs.length) return null;
    const blocks = [P(say(T.FLOW_INTRO, 'flowIntro'))];
    const curIdx = dw.findIndex((d) => d.now);
    if (dw.length) {
      const from = Math.max(0, curIdx < 0 ? 0 : curIdx - (school ? 0 : 1));
      const list = dw.slice(from, from + (school ? 3 : 5));
      blocks.push({ type: 'list', style: 'plain', items: list.map((d, i) => {
        const tone = T.TONE[d.tone];
        const grp = GOD_GROUP_OF[d.god];
        return {
          title: `${d.now ? '지금 · ' : ''}${d.from}~${d.to}년${d.age != null && d.age >= 0 ? `(만 ${d.age}살쯤부터)` : ''} · ${tone.label}`,
          text: [fresh(T.FLOW_THEME[grp], `dwt${i}`, null, true), fresh(tone.text, `dw${i}`, null, true)].filter(Boolean).join(' '),
        };
      }) });
    } else {
      blocks.push({ type: 'callout', tone: 'info', text: '성별을 고르지 않아 10년 흐름(대운)은 빼고, 앞으로 몇 해만 봤어요.' });
    }
    if (yrs.length) {
      blocks.push(P(f('가까운 몇 해를 한 해씩 보면 이래요.')));
      blocks.push({ type: 'list', style: 'tip', items: yrs.map((x, i) => {
        const tone = T.TONE[x.tone];
        const grp = GOD_GROUP_OF[x.god];
        const lk = (x.links || []).find((l) => T.YEAR_LINK[l.type]);
        const extra = lk ? fresh(T.YEAR_LINK[lk.type], `yl${i}`, { W: f(T.YEAR_WHERE[lk.with]) }, true) : '';
        return { title: `${x.year}년(${x.ko}년) · ${tone.label}`, text: [fresh(T.YEAR_THEME[grp], `yt${i}`), extra].filter(Boolean).join(' ') };
      }) });
    }
    const cur = curIdx >= 0 ? dw[curIdx] : null;
    return {
      id: 'deep-flow', ...T.TITLES.flow,
      summary: { lead: cur ? `지금은 ${T.TONE[cur.tone].label}(${cur.from}~${cur.to}년)` : '앞으로 몇 해의 흐름', points: yrs.slice(0, 3).map((x) => `${x.year}년 ${T.TONE[x.tone].label}`) },
      blocks,
    };
  }
}
