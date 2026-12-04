// 미래 엿보기 계산 엔진 [결 3.8]
// 본인만 보는 화면(미래 엿보기)에서 쓴다. 원자료(sajuFull)의 네 기둥 전체·용신·대운을 그대로 쓴다.
// 문장은 만들지 않는다 — futureDay.js(오늘·주·달)와 year2027.js(2027 총평)가 쓴다.
import { GAN, ZHI, tenGodOf, GOD_GROUP_OF } from './saju.js';
import { deepSaju, zhiLinks, ganLinks, flowTone, stageOf, elementGroup } from './sajuDeep.js';
import { koreanLunarYear } from './klunar.js';
import { CHO, CHO_ELEM } from './nameReading.js';
import { hashStr } from './util/text.js';

export const POS = ['day', 'month', 'year', 'time']; // 중요도 순
const GAN_ORDER = '甲乙丙丁戊己庚辛壬癸';
const ZHI_ORDER = '子丑寅卯辰巳午未申酉戌亥';

/* ───────── 날짜 ───────── */
/** 서울 날짜 */
export function seoulYmd(ms = Date.now(), plusDays = 0) {
  const d = new Date(ms + 9 * 3600000 + plusDays * 86400000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), dow: d.getUTCDay(), key: d.toISOString().slice(0, 10) };
}
/** y-m-d에서 n일 뒤 */
export function addDays({ y, m, d }, n) {
  const t = new Date(Date.UTC(y, m - 1, d) + n * 86400000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), dow: t.getUTCDay(), key: t.toISOString().slice(0, 10) };
}
export const daysInMonth = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const lunarOf = (y, m, d, hh = 12) => globalThis.Solar.fromYmdHms(y, m, d, hh, 0, 0).getLunar();

/** 그날의 일진 */
export function dayGZ({ y, m, d }) { return lunarOf(y, m, d).getDayInGanZhi(); }
/** 그날이 속한 절기 달(월건)과 그 달의 시작 절기·다음 절기 */
export function monthGZ({ y, m, d }) {
  const L = lunarOf(y, m, d);
  const p = L.getPrevJie(true), n = L.getNextJie(true);
  const ymd = (s) => ({ y: s.getYear(), m: s.getMonth(), d: s.getDay() });
  return { gz: L.getMonthInGanZhiExact(), from: ymd(p.getSolar()), fromName: p.getName(), next: ymd(n.getSolar()), nextName: n.getName() };
}
export const JIEQI_KO = { 立春: '입춘', 惊蛰: '경칩', 清明: '청명', 立夏: '입하', 芒种: '망종', 小暑: '소서', 立秋: '입추', 白露: '백로', 寒露: '한로', 立冬: '입동', 大雪: '대설', 小寒: '소한' };

/** 하루의 시진(한국 시각 기준, 경도 보정으로 30분 늦게 바뀜). 깨어 있는 시간(묘~해)만 */
const SLOT_FROM = ['23:30', '01:30', '03:30', '05:30', '07:30', '09:30', '11:30', '13:30', '15:30', '17:30', '19:30', '21:30'];
export function hourSlots(dayGan, { all = false } = {}) {
  // 오서둔: 甲己→甲子, 乙庚→丙子, 丙辛→戊子, 丁壬→庚子, 戊癸→壬子
  const start = [0, 2, 4, 6, 8][GAN_ORDER.indexOf(dayGan) % 5];
  const out = [];
  for (let i = 0; i < 12; i++) {
    if (!all && (i < 3)) continue; // 자·축·인시(밤 11시 반~새벽 5시 반)는 뺀다
    const zhi = ZHI_ORDER[i];
    out.push({ i, zhi, gan: GAN_ORDER[(start + i) % 10], ko: `${ZHI[zhi].ko}시`, from: SLOT_FROM[i], to: SLOT_FROM[(i + 1) % 12] });
  }
  return out;
}
/** 지금 몇 번째 시진인지 */
export function slotIndexNow(ms = Date.now()) {
  const d = new Date(ms + 9 * 3600000);
  const t = d.getUTCHours() * 60 + d.getUTCMinutes();
  return Math.floor(((t + 30) % 1440) / 120);
}

/* ───────── 사람 ───────── */
const flagOf = (v, hi, lo) => (v == null ? null : v >= hi ? 'hi' : v <= lo ? 'lo' : null);

/**
 * 미래 엿보기 문맥
 * @param {{card:object, full:object, name:string, id:string, year?:number}} p
 */
export function buildCtx({ card, full, name, id, year = 2027 }) {
  if (!full || !full.pillars || !full.dayGan) return null;
  const deep = deepSaju(full, { year: 2026, years: 3 });
  const P = full.pillars;
  const b = (card && card.big5) || {}, ax = (card && card.axes) || {}, at = (card && card.attach) || {};
  const flags = {
    outgoing: flagOf(b.E, 62, 38) === 'hi', inward: flagOf(b.E, 62, 38) === 'lo',
    yielding: flagOf(b.A, 64, 36) === 'hi', blunt: flagOf(b.A, 64, 36) === 'lo',
    planner: flagOf(b.C, 64, 38) === 'hi', loose: flagOf(b.C, 64, 38) === 'lo',
    sensitive: flagOf(b.N, 60, 36) === 'hi', steady: flagOf(b.N, 60, 36) === 'lo',
    curious: flagOf(b.O, 64, 38) === 'hi', practical: flagOf(b.O, 64, 38) === 'lo',
    reassure: (at.ANX ?? 0) >= 60, space: (at.AVO ?? 0) >= 60,
  };
  return {
    N: name || '나', id: id || name || '', full, deep, P, card,
    dayGan: full.dayGan, dayEl: full.dayElement, yong: deep.yongsin,
    natal: Object.fromEntries(POS.filter((k) => P[k]).map((k) => [k, P[k]])),
    hasTime: !!full.hasTime, gender: full.input && full.input.gender,
    big5: b, axes: ax, attach: at, code: card && card.code, flags,
    year,
  };
}

/** 간지 하나가 이 사람에게 얼마나 반가운지 + 십성 */
export function rateGZ(ctx, gz) {
  const gan = gz[0], zhi = gz[1];
  const t = flowTone(gan, zhi, ctx.yong, ctx.dayEl);
  const god = tenGodOf(ctx.dayGan, gan);
  const zhiGod = tenGodOf(ctx.dayGan, ZHI[zhi].hide[0][0]);
  return { gz, gan, zhi, ko: GAN[gan].ko + ZHI[zhi].ko, god, group: GOD_GROUP_OF[god], zhiGod, zhiGroup: GOD_GROUP_OF[zhiGod], score: t.score, tone: t.tone };
}

const LINK_KEEP = ['육합', '반합', '충', '형', '파', '해', '원진', '자형'];
const LINK_W = { 충: 3, 형: 2, 원진: 2, 육합: 2, 반합: 1.5, 파: 1, 해: 1, 자형: 1.5, 같은: 1 };
const POS_W = { day: 3, month: 2.5, year: 1.5, time: 1.5 };
/** 들어오는 지지·천간이 내 네 기둥과 맺는 관계 (중요한 것부터) */
export function linksOf(ctx, gz) {
  const out = [];
  for (const k of POS) {
    const p = ctx.natal[k];
    if (!p) continue;
    const ls = zhiLinks(gz[1], p.zhi).filter((l) => LINK_KEEP.includes(l.type));
    if (gz[1] === p.zhi && !ls.length) ls.push({ type: '같은' });
    for (const l of ls) out.push({ ...l, on: 'zhi', pos: k, w: (LINK_W[l.type] || 1) * POS_W[k] });
  }
  for (const l of ganLinks(gz[0], ctx.dayGan)) out.push({ ...l, on: 'gan', pos: 'self', w: l.type === '천간합' ? 4 : 3.5 });
  // 형과 파가 같은 자리에 겹치면(戌未 등) 형 하나로
  const seen = new Set();
  return out.sort((a, b) => b.w - a.w).filter((l) => {
    const key = `${l.pos}|${l.on}|${l.type === '파' || l.type === '해' ? 'x' : l.type}`;
    if (l.type === '파' || l.type === '해') { if (seen.has(`${l.pos}|${l.on}|형`) || seen.has(`${l.pos}|${l.on}|원진`) || seen.has(`${l.pos}|${l.on}|충`)) return false; }
    if (seen.has(key)) return false;
    seen.add(key); seen.add(`${l.pos}|${l.on}|${l.type}`);
    return true;
  });
}

/** 하루·한 달·한 해 공통 읽기 재료 */
export function readGZ(ctx, gz) {
  const r = rateGZ(ctx, gz);
  const links = linksOf(ctx, gz);
  // 관계가 점수에 주는 작은 보정(충·형·원진은 흔들림, 합은 순함) — 순풍/잔잔/쉬어 가기 판정에만 살짝
  let adj = 0;
  for (const l of links) {
    if (l.pos === 'day' || l.pos === 'self') {
      if (['충', '형', '원진'].includes(l.type) || l.type === '천간충') adj -= 0.12;
      if (['육합', '반합'].includes(l.type) || l.type === '천간합') adj += 0.08;
    }
  }
  const score = Math.round((r.score + adj) * 100) / 100;
  const tone = score >= 0.45 ? 'rise' : score <= -0.35 ? 'save' : 'build';
  return { ...r, score, tone, links, stage: stageOf(ctx.dayGan, gz[1]) };
}

/** 시드 고르기 */
export function seeder(ctx, salt) {
  const used = new Set();
  const one = (arr, k) => {
    if (!Array.isArray(arr) || !arr.length) return '';
    const h = hashStr(`${ctx.id}|${salt}|${k}`);
    for (let i = 0; i < arr.length; i++) {
      const t = arr[(h + i) % arr.length];
      if (!used.has(t)) { used.add(t); return t; }
    }
    return arr[h % arr.length];
  };
  return { one, used };
}

/* ───────── 이름 소리 ───────── */
export function nameElements(name) {
  const out = [];
  for (const ch of String(name || '')) {
    const c = ch.charCodeAt(0) - 0xac00;
    if (c < 0 || c > 11171) continue;
    const cho = CHO[Math.floor(c / 588)];
    out.push({ ch, cho, el: CHO_ELEM[cho] });
  }
  return out;
}

/* ───────── 토정비결 작괘 ───────── */
// 수표(결 3.8.1 바로잡음): 태세수 = 중천수+중천수 · 월건수 = 선천수+선천수 · 일진수 = 선천수(천간)+중천수(지지)
// 선천수: 甲己子午 9 · 乙庚丑未 8 · 丙辛寅申 7 · 丁壬卯酉 6 · 戊癸辰戌 5 · 巳亥 4
// 중천수: 甲己辰戌丑未 11 · 乙庚申酉 10 · 丙辛亥子 9 · 丁壬寅卯 8 · 戊癸巳午 7
// (류큐대학교 山里純一 논문 표와 같은 값 — 두 계통이 서로 맞는지 test로 확인. 공개 예: 음1976-08-26/2005→212, 음1975-07-25/2024→811, 2023 31세 음3-8→663)
const XS = { 甲: 9, 己: 9, 子: 9, 午: 9, 乙: 8, 庚: 8, 丑: 8, 未: 8, 丙: 7, 辛: 7, 寅: 7, 申: 7, 丁: 6, 壬: 6, 卯: 6, 酉: 6, 戊: 5, 癸: 5, 辰: 5, 戌: 5, 巳: 4, 亥: 4 };
const JS = { 甲: 11, 己: 11, 辰: 11, 戌: 11, 丑: 11, 未: 11, 乙: 10, 庚: 10, 申: 10, 酉: 10, 丙: 9, 辛: 9, 亥: 9, 子: 9, 丁: 8, 壬: 8, 寅: 8, 卯: 8, 戊: 7, 癸: 7, 巳: 7, 午: 7 };
const taeseNum = (gz) => JS[gz[0]] + JS[gz[1]];
const wolgeonNum = (gz) => XS[gz[0]] + XS[gz[1]];
const iljinNum = (gz) => XS[gz[0]] + JS[gz[1]];
function jdOf(y, m, d) {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function ymdOf(jd) {
  const a = jd + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
}
/** 양력 → 한국 음력 {y,m,d,leap} */
export function solarToKLunar(y, m, d) {
  const jd = jdOf(y, m, d);
  for (const yy of [y, y - 1]) {
    const Y = koreanLunarYear(yy);
    if (!Y) continue;
    for (const mo of Y.months) if (jd >= mo.jd && jd < mo.jd + mo.len) return { y: yy, m: mo.m, d: jd - mo.jd + 1, leap: mo.leap };
  }
  return null;
}

/**
 * 토정비결 괘 (그해 기준)
 * 상괘 = (세는 나이 + 그해 태세수) % 8 · 중괘 = (그해 생월 월건수 + 그 달 날수) % 6 · 하괘 = (그해 생일 일진수 + 생일) % 3 (0이면 끝수)
 */
export function tojeong(full, year = 2027) {
  const inp = (full && full.input) || {};
  return tojeongLunar(inp, year);
}
/** 입력(양력·음력 생일) → 그해 토정비결 괘 */
export function tojeongLunar(inp, year = 2027) {
  let ly, lm, ld;
  if (inp.calendar === 'lunar') { ly = +inp.year; lm = +inp.month; ld = +inp.day; } else {
    const k = solarToKLunar(+inp.year, +inp.month, +inp.day);
    if (!k) return null;
    ({ y: ly, m: lm, d: ld } = k);
  }
  if (!ly || !lm || !ld) return null;
  const age = year - ly + 1;
  const yGZ = GAN_ORDER[((year - 4) % 10 + 10) % 10] + ZHI_ORDER[((year - 4) % 12 + 12) % 12];
  const taese = taeseNum(yGZ);
  const upper = ((age + taese) % 8) || 8;
  // 그해 음력 생월의 월건: 그해 천간으로 정월 천간을 잡는다(갑기→병인, 을경→무인, 병신→경인, 정임→임인, 무계→갑인)
  const firstGan = [2, 4, 6, 8, 0][GAN_ORDER.indexOf(yGZ[0]) % 5];
  const mGZ = GAN_ORDER[(firstGan + lm - 1) % 10] + ZHI_ORDER[(2 + lm - 1) % 12];
  const Y = koreanLunarYear(year);
  if (!Y) return null;
  const mo = Y.months.find((x) => x.m === lm && !x.leap);
  const wolgeon = wolgeonNum(mGZ);
  const mid = ((wolgeon + mo.len) % 6) || 6;
  const dd = Math.min(ld, mo.len);
  const s = ymdOf(mo.jd + dd - 1);
  const dGZ = lunarOf(s.y, s.m, s.d).getDayInGanZhi();
  const iljin = iljinNum(dGZ);
  const lower = ((iljin + ld) % 3) || 3;
  return {
    year, yGZ, age, taese, upper, lmonth: lm, lday: ld, mGZ, wolgeon, monthLen: mo.len, mid, dGZ, iljin, lower,
    code: `${upper}${mid}${lower}`,
    lunarBirth: { y: ly, m: lm, d: ld },
    birthDay2027: s,
  };
}

/* ───────── 삼재 ───────── */
const SAMJAE = { 申: '寅卯辰', 子: '寅卯辰', 辰: '寅卯辰', 巳: '亥子丑', 酉: '亥子丑', 丑: '亥子丑', 寅: '申酉戌', 午: '申酉戌', 戌: '申酉戌', 亥: '巳午未', 卯: '巳午未', 未: '巳午未' };
/** 그해 지지에 대한 삼재 단계: 들(1)·눌(2)·날(3) */
export function samjae(yearZhi, birthZhi) {
  const s = SAMJAE[birthZhi];
  if (!s) return null;
  const i = s.indexOf(yearZhi);
  return i < 0 ? null : ['들삼재', '눌삼재', '날삼재'][i];
}

export { GAN, ZHI, GOD_GROUP_OF, elementGroup, tenGodOf, stageOf };
