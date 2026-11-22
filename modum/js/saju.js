// 사주 계산 + 사주 문구 [S]
// - 계산: 전역 Solar / Lunar (vendor/lunar.js, lunar-javascript 1.7.8)만 사용한다. 노드 전용 API 금지.
// - 문구: copy/sajuText.js
// 내보내기: REGIONS, computeSaju, toPublicSaju, sajuSnippets, sajuSelfSections, sajuPillarsBlock
//          (+ 궁합 모듈이 함께 쓰는 표: GAN, ZHI, ELEMENTS, ELEMENT_COLORS, ganInfo, zhiInfo, tenGodOf)
import { fill } from './util/text.js';
import { buildSnippets, buildSelfSections } from './copy/sajuText.js';

/* ───────────────────────── 기본 표 ───────────────────────── */

export const ELEMENTS = ['목', '화', '토', '금', '수'];
export const ELEMENT_COLORS = { 목: '#3F8F5E', 화: '#E0583F', 토: '#C69447', 금: '#9AA3B2', 수: '#2E5A8C' };
const ELEMENT_HANJA = { 목: '木', 화: '火', 토: '土', 금: '金', 수: '水' };

// 천간: 한자 → { ko, element, yin }
export const GAN = {
  甲: { ko: '갑', element: '목', yin: false }, 乙: { ko: '을', element: '목', yin: true },
  丙: { ko: '병', element: '화', yin: false }, 丁: { ko: '정', element: '화', yin: true },
  戊: { ko: '무', element: '토', yin: false }, 己: { ko: '기', element: '토', yin: true },
  庚: { ko: '경', element: '금', yin: false }, 辛: { ko: '신', element: '금', yin: true },
  壬: { ko: '임', element: '수', yin: false }, 癸: { ko: '계', element: '수', yin: true },
};

// 지지: 한자 → { ko, element, animal, season }
// hide: 지장간 [천간, 비율] — 본기 0.6 / 중기 0.3 / 여기 0.1 (두 개면 0.7 / 0.3, 하나면 1)
// 순서는 라이브러리 getXxxHideGan()과 같다 (본기가 맨 앞).
export const ZHI = {
  子: { ko: '자', element: '수', animal: '쥐', season: '겨울', hide: [['癸', 1]] },
  丑: { ko: '축', element: '토', animal: '소', season: '겨울', hide: [['己', 0.6], ['癸', 0.3], ['辛', 0.1]] },
  寅: { ko: '인', element: '목', animal: '호랑이', season: '봄', hide: [['甲', 0.6], ['丙', 0.3], ['戊', 0.1]] },
  卯: { ko: '묘', element: '목', animal: '토끼', season: '봄', hide: [['乙', 1]] },
  辰: { ko: '진', element: '토', animal: '용', season: '봄', hide: [['戊', 0.6], ['乙', 0.3], ['癸', 0.1]] },
  巳: { ko: '사', element: '화', animal: '뱀', season: '여름', hide: [['丙', 0.6], ['庚', 0.3], ['戊', 0.1]] },
  午: { ko: '오', element: '화', animal: '말', season: '여름', hide: [['丁', 0.7], ['己', 0.3]] },
  未: { ko: '미', element: '토', animal: '양', season: '여름', hide: [['己', 0.6], ['丁', 0.3], ['乙', 0.1]] },
  申: { ko: '신', element: '금', animal: '원숭이', season: '가을', hide: [['庚', 0.6], ['壬', 0.3], ['戊', 0.1]] },
  酉: { ko: '유', element: '금', animal: '닭', season: '가을', hide: [['辛', 1]] },
  戌: { ko: '술', element: '토', animal: '개', season: '가을', hide: [['戊', 0.6], ['辛', 0.3], ['丁', 0.1]] },
  亥: { ko: '해', element: '수', animal: '돼지', season: '겨울', hide: [['壬', 0.7], ['甲', 0.3]] },
};

export const TEN_GODS = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'];
export const GOD_GROUPS = ['비겁', '식상', '재성', '관성', '인성'];
export const GOD_GROUP_OF = {
  비견: '비겁', 겁재: '비겁', 식신: '식상', 상관: '식상', 편재: '재성', 정재: '재성',
  편관: '관성', 정관: '관성', 편인: '인성', 정인: '인성',
};
// 라이브러리 십성 이름(간체) → 한국어
const GOD_KO = {
  比肩: '비견', 劫财: '겁재', 食神: '식신', 伤官: '상관', 偏财: '편재',
  正财: '정재', 七杀: '편관', 正官: '정관', 偏印: '편인', 正印: '정인', 日主: '일간',
};

export const ganInfo = (g) => GAN[g] || null;
export const zhiInfo = (z) => ZHI[z] || null;

/** 일간 dayGan 기준으로 천간 g의 십성 (한국어) */
export function tenGodOf(dayGan, g) {
  const d = GAN[dayGan], t = GAN[g];
  if (!d || !t) return null;
  const rel = (ELEMENTS.indexOf(t.element) - ELEMENTS.indexOf(d.element) + 5) % 5;
  const same = d.yin === t.yin;
  // 0 같은 오행, 1 내가 낳음, 2 내가 다스림, 3 나를 다스림, 4 나를 낳음
  return [['비견', '겁재'], ['식신', '상관'], ['편재', '정재'], ['편관', '정관'], ['편인', '정인']][rel][same ? 0 : 1];
}

/* ───────────────────────── 출생 지역 ───────────────────────── */

export const REGIONS = [
  { id: 'seoul', label: '서울·경기·인천', lon: 126.98 },
  { id: 'gangwon_w', label: '강원 영서(춘천·원주)', lon: 127.73 },
  { id: 'gangwon_e', label: '강원 영동(강릉)', lon: 128.9 },
  { id: 'chungcheong', label: '충청', lon: 127.15 },
  { id: 'jeolla', label: '전라', lon: 126.9 },
  { id: 'gyeongbuk', label: '경상 북부(대구)', lon: 128.6 },
  { id: 'gyeongnam', label: '경상 남부(부산)', lon: 129.05 },
  { id: 'jeju', label: '제주', lon: 126.53 },
  { id: 'unknown', label: '해외·모름', lon: 126.98 },
];
const regionOf = (id) => REGIONS.find((r) => r.id === id) || REGIONS[0];

/* ───────────────────────── 시각 보정 ───────────────────────── */

let seoulFmt = null;
function seoulOffsetMin(utcMs) {
  // 그 순간 한국 벽시계가 UTC보다 몇 분 앞서 있었는지 (서머타임·UTC+8:30 시기 자동 반영)
  try {
    if (!seoulFmt) {
      seoulFmt = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Seoul', hourCycle: 'h23',
        year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
      });
    }
    const p = {};
    for (const x of seoulFmt.formatToParts(new Date(utcMs))) p[x.type] = x.value;
    const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute, +p.second);
    return Math.round((asUtc - utcMs) / 60000);
  } catch (e) {
    return 540; // 시간대 정보가 없는 환경: UTC+9로 간주
  }
}

const pad = (n) => String(n).padStart(2, '0');
const fmtYmdHm = (y, m, d, h, mi) => `${y}-${pad(m)}-${pad(d)} ${pad(h)}:${pad(mi)}`;
const fmtOffset = (min) => `${min < 0 ? '-' : '+'}${pad(Math.floor(Math.abs(min) / 60))}:${pad(Math.abs(min) % 60)}`;
// 화면용: '그리니치보다 9시간 빠른' 처럼 (영어 노출 금지)
const koOffset = (min) => `그리니치보다 ${Math.floor(Math.abs(min) / 60)}시간${Math.abs(min) % 60 ? ` ${Math.abs(min) % 60}분` : ''} ${min < 0 ? '느린' : '빠른'}`;

/**
 * 한국 벽시계 시각 → 그 지역의 지방평균태양시
 * 1) 벽시계 시각을 UTC로 바꾼다 (오프셋을 반복 근사: 오프셋이 시각에 따라 바뀌므로 2~3번 다시 맞춘다)
 * 2) 지방평균태양시 = UTC + 경도/15 시간
 */
function correctTime(y, m, d, h, mi, lon) {
  const wall = Date.UTC(y, m - 1, d, h, mi, 0);
  let off = 540;
  let utc = wall - off * 60000;
  for (let i = 0; i < 4; i++) {
    const o = seoulOffsetMin(utc);
    const next = wall - o * 60000;
    off = o;
    if (next === utc) break;
    utc = next;
  }
  const lmt = new Date(Math.round((utc + (lon / 15) * 3600000) / 1000) * 1000);
  const shift = Math.round((lmt.getTime() - wall) / 60000);
  return {
    utcOffset: fmtOffset(off), utcOffsetMin: off, dst: off === 600 || off === 570,
    utc: new Date(utc).toISOString().slice(0, 16).replace('T', ' '),
    y: lmt.getUTCFullYear(), m: lmt.getUTCMonth() + 1, d: lmt.getUTCDate(),
    h: lmt.getUTCHours(), mi: lmt.getUTCMinutes(), s: lmt.getUTCSeconds(),
    shiftMin: shift,
  };
}

/* ───────────────────────── 입력 정리 ───────────────────────── */

function toInt(v, def) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? n : def;
}
function validSolar(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** 음력 → 양력 (윤달 포함). 없는 날짜면 가장 가까운 날짜로 맞추고 note에 남긴다. */
function lunarToSolar(y, m, d, leap, note) {
  const L = globalThis.Lunar;
  const tryOne = (mm, dd) => {
    try {
      const lu = L.fromYmd(y, mm, dd);
      const so = lu.getSolar();
      const back = so.getLunar();
      if (back.getYear() === y && back.getMonth() === mm && back.getDay() === dd) {
        return { y: so.getYear(), m: so.getMonth(), d: so.getDay() };
      }
    } catch (e) { /* 없는 날짜 */ }
    return null;
  };
  let r = tryOne(leap ? -m : m, d);
  if (!r && leap) {
    r = tryOne(m, d);
    if (r) note.push(`${y}년에는 윤${m}월이 없어서 평달 ${m}월로 계산했어요.`);
  }
  for (let dd = d - 1; !r && dd >= 28; dd--) {
    r = tryOne(leap ? -m : m, dd) || tryOne(m, dd);
    if (r) note.push(`음력 ${m}월에는 ${d}일이 없어서 ${dd}일로 계산했어요.`);
  }
  if (!r) throw new Error('음력 날짜를 양력으로 바꾸지 못했어요. 날짜를 다시 확인해 주세요.');
  return r;
}

/* ───────────────────────── 계산 ───────────────────────── */

const SEASON_BY_ZHI = Object.fromEntries(Object.entries(ZHI).map(([k, v]) => [k, v.season]));

/** 합이 total이 되도록 정수 반올림 (가장 큰 나머지 방식) */
function roundTo(obj, keys, total = 100) {
  const sum = keys.reduce((a, k) => a + (obj[k] || 0), 0);
  if (sum <= 0) return Object.fromEntries(keys.map((k) => [k, Math.round(total / keys.length)]));
  const raw = keys.map((k) => ((obj[k] || 0) / sum) * total);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const order = raw.map((v, i) => [v - Math.floor(v), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (let i = 0; i < rest; i++) out[order[i % order.length][1]] += 1;
  return Object.fromEntries(keys.map((k, i) => [k, out[i]]));
}

function makePillar(gan, zhi, dayGan, isDay) {
  return {
    gan, zhi,
    ganKo: GAN[gan].ko, zhiKo: ZHI[zhi].ko,
    ganElement: GAN[gan].element, zhiElement: ZHI[zhi].element,
    ganGod: isDay ? '일간' : tenGodOf(dayGan, gan),
    zhiGods: ZHI[zhi].hide.map(([g]) => tenGodOf(dayGan, g)),
    hideGans: ZHI[zhi].hide.map(([g, w]) => ({ gan: g, ko: GAN[g].ko, element: GAN[g].element, weight: w })),
  };
}

/*
 * 해석 대응표 (사주가 본 성향 traits)
 * ─ 이 대응은 명리학의 '정설'이 아니라 이 앱의 해석상 약속이다.
 *   십성·오행의 전통적 성격 묘사를 성격 5요인 + 관계 거리 축에 느슨하게 옮겨 놓은 것.
 * ─ 계산: 십성 상세 비율은 기대값 10%, 오행은 20%에서 얼마나 벗어났는지(편차/기대값)를 더하고 뺀 뒤
 *   50 + 25·tanh(합/척도) 로 눌러 25~75 안쪽에 들어오게 한다. 척도는 무작위 생일 수천 개로
 *   표준편차를 재서 '평범한 사람은 40~60 사이, 뚜렷한 사람만 30대·70대'가 되도록 맞췄다.
 */
const TRAIT_MAP = {
  E: { up: ['상관', '식신', '편재', '겁재', '화'], down: ['편인', '정인', '수'] },
  A: { up: ['식신', '정인', '정재', '목'], down: ['겁재', '편관', '상관', '금'] },
  C: { up: ['정관', '정재', '정인', '토'], down: ['상관', '편재', '겁재'] },
  N: { up: ['편관', '편인', '상관', '@신약'], down: ['식신', '정인', '@신강', '토'] },
  O: { up: ['상관', '편인', '식신', '수', '목'], down: ['정관', '정재', '토'] },
  D: { up: ['비견', '편인', '금', '수'], down: ['정재', '식신', '화'] },
};
// 척도 = 무작위 생일 4천 개에서 잰 합(raw)의 표준편차 × 1.5
//  → 1 표준편차면 50±15점, 2 표준편차면 50±22점 정도 (test/saju.test.js의 '분포 확인' 출력 참고)
const TRAIT_SCALE = { E: 3.9, A: 4.1, C: 3.9, N: 4.7, O: 4.0, D: 3.8 };

function traitDev(key, detail, elements, strength) {
  if (key === '@신약') return strength === '신약' ? 1 : strength === '신강' ? -1 : 0;
  if (key === '@신강') return strength === '신강' ? 1 : strength === '신약' ? -1 : 0;
  if (key in ELEMENT_HANJA) return ((elements[key] || 0) - 20) / 20;
  return ((detail[key] || 0) - 10) / 10;
}

export function computeTraits(detail, elements, strength, scale = TRAIT_SCALE) {
  const out = {}, raw = {};
  for (const [k, { up, down }] of Object.entries(TRAIT_MAP)) {
    let s = 0;
    for (const x of up) s += traitDev(x, detail, elements, strength);
    for (const x of down) s -= traitDev(x, detail, elements, strength);
    raw[k] = s;
    out[k] = Math.round(Math.max(25, Math.min(75, 50 + 25 * Math.tanh(s / scale[k]))));
  }
  return { traits: out, raw };
}

/*
 * 신강·중화·신약 판정
 * ─ 돕는 힘(support) = 일간을 뺀 나머지 글자에서 비겁(같은 편) + 인성(나를 낳는 기운)이 차지하는 비율(%).
 *   월지는 이미 1.5배로 들어가 있다.
 * ─ 득령: 월지 본기가 일간과 같은 오행이거나 일간을 낳으면, 계절의 힘을 얻었다고 보고 +10점.
 * ─ 점수 = support + (득령 ? 10 : 0).  무작위 생일 4천 개로 재 보면 중앙값이 44점,
 *   하위 1/3 경계가 34점, 상위 1/3 경계가 53점이라 53점 이상 신강, 34점 이하 신약,
 *   그 사이를 중화로 두었다(셋이 대략 비슷한 크기로 나뉜다).
 */
const STRONG_AT = 53, WEAK_AT = 34;

/**
 * 출생 정보 → 원자료용 전체 사주
 * @param {object} birth SPEC 3-3
 */
export function computeSaju(birth) {
  const S = globalThis.Solar;
  if (!S || !globalThis.Lunar) throw new Error('사주 계산 라이브러리(lunar.js)가 아직 불러와지지 않았어요.');
  if (!birth) return null;
  const note = [];
  const calendar = birth.calendar === 'lunar' ? 'lunar' : 'solar';
  const leap = calendar === 'lunar' && !!birth.leap;
  const iy = toInt(birth.year, 2000), im = toInt(birth.month, 1), id = toInt(birth.day, 1);
  const hasTime = !birth.timeUnknown && birth.hour != null && birth.hour !== '';
  const ih = hasTime ? Math.max(0, Math.min(23, toInt(birth.hour, 12))) : 12;
  const imi = hasTime ? Math.max(0, Math.min(59, toInt(birth.minute, 0))) : 0;
  const region = regionOf(birth.region || 'seoul');
  const gender = birth.gender === 'M' || birth.gender === 'F' ? birth.gender : null;

  // 1) 양력 벽시계 날짜
  let sy = iy, sm = im, sd = id;
  if (calendar === 'lunar') {
    ({ y: sy, m: sm, d: sd } = lunarToSolar(iy, im, id, leap, note));
    note.push(`음력 ${iy}년 ${leap ? '윤' : ''}${im}월 ${id}일을 양력 ${sy}-${pad(sm)}-${pad(sd)}로 바꿔 계산했어요. 음력은 한국과 중국 역법이 드물게 하루 다를 수 있어서, 결과가 어색하면 양력으로 다시 넣어 보세요.`);
  } else if (!validSolar(sy, sm, sd)) {
    throw new Error('없는 날짜예요. 생년월일을 다시 확인해 주세요.');
  }

  // 2) 시각 보정
  let corrected;
  let cy = sy, cm = sm, cd = sd, ch = ih, cmi = imi, cs = 0;
  if (hasTime) {
    const c = correctTime(sy, sm, sd, ih, imi, region.lon);
    ({ y: cy, m: cm, d: cd, h: ch, mi: cmi, s: cs } = c);
    corrected = {
      applied: true,
      input: fmtYmdHm(sy, sm, sd, ih, imi),
      region: region.id, regionLabel: region.label, lon: region.lon,
      utcOffset: c.utcOffset, dst: c.dst, utc: c.utc,
      solarTime: fmtYmdHm(cy, cm, cd, ch, cmi),
      shiftMin: c.shiftMin,
      text: `${fmtYmdHm(sy, sm, sd, ih, imi)} 한국 시각(${c.dst ? '서머타임, ' : ''}${koOffset(c.utcOffsetMin)} 시계) → ${fmtYmdHm(cy, cm, cd, ch, cmi)} ${region.label} 태양시, ${Math.abs(c.shiftMin)}분 ${c.shiftMin <= 0 ? '앞당김' : '늦춤'}`,
    };
    note.push(`태어난 지역(${region.label}, 동경 ${region.lon}도)의 해 위치에 맞춰 시각을 ${Math.abs(c.shiftMin)}분 ${c.shiftMin <= 0 ? '앞당겼어요' : '늦췄어요'}. 사주는 시계보다 해의 높이로 시간을 보기 때문이에요.`);
    if (c.dst) note.push('태어난 때가 서머타임 기간이어서, 당겨져 있던 시계를 되돌려 계산했어요.');
    if (c.utcOffsetMin === 510 || c.utcOffsetMin === 570) note.push('태어난 때 한국 표준시는 지금보다 30분 느린 시계(그리니치보다 8시간 30분 빠른 시각)였어요. 그때 시계 기준으로 보정했어요.');
  } else {
    corrected = { applied: false, input: `${sy}-${pad(sm)}-${pad(sd)} 시각 모름`, region: region.id, regionLabel: region.label, lon: region.lon, solarTime: `${sy}-${pad(sm)}-${pad(sd)} 12:00`, shiftMin: 0, text: '태어난 시각을 몰라서 정오 기준으로 연·월·일주만 봤어요(시주 제외, 시각 보정 없음).' };
    note.push('시각을 몰라 정오 기준으로 계산했어요. 자정이나 절기 바뀌는 날 근처에 태어났다면 일주·월주가 달라질 수 있어요.');
  }
  note.push('밤 11시~자정 사이 출생은 일주를 그날 그대로 두고, 시주만 다음 날의 자시로 보는 방식으로 계산했어요(사주 계산 도구의 기본 방식).');

  // 3) 팔자
  const ec = S.fromYmdHms(cy, cm, cd, ch, cmi, cs).getLunar().getEightChar();
  const dayGan = ec.getDayGan();
  const pillars = {
    year: makePillar(ec.getYearGan(), ec.getYearZhi(), dayGan, false),
    month: makePillar(ec.getMonthGan(), ec.getMonthZhi(), dayGan, false),
    day: makePillar(dayGan, ec.getDayZhi(), dayGan, true),
    time: hasTime ? makePillar(ec.getTimeGan(), ec.getTimeZhi(), dayGan, false) : null,
  };
  // 라이브러리 십성 표기(간체)도 함께 남겨 둔다 (검증용)
  const libGods = {
    year: [GOD_KO[ec.getYearShiShenGan()], ec.getYearShiShenZhi().map((x) => GOD_KO[x])],
    month: [GOD_KO[ec.getMonthShiShenGan()], ec.getMonthShiShenZhi().map((x) => GOD_KO[x])],
    day: [GOD_KO[ec.getDayShiShenGan()], ec.getDayShiShenZhi().map((x) => GOD_KO[x])],
    time: hasTime ? [GOD_KO[ec.getTimeShiShenGan()], ec.getTimeShiShenZhi().map((x) => GOD_KO[x])] : null,
  };

  // 4) 오행·십성 가중 합
  const elemW = Object.fromEntries(ELEMENTS.map((e) => [e, 0]));
  const godW = Object.fromEntries(TEN_GODS.map((g) => [g, 0]));
  for (const key of ['year', 'month', 'day', 'time']) {
    const p = pillars[key];
    if (!p) continue;
    elemW[GAN[p.gan].element] += 1;
    if (key !== 'day') godW[tenGodOf(dayGan, p.gan)] += 1;
    const mul = key === 'month' ? 1.5 : 1;
    for (const [g, w] of ZHI[p.zhi].hide) {
      elemW[GAN[g].element] += w * mul;
      godW[tenGodOf(dayGan, g)] += w * mul;
    }
  }
  const groupW = Object.fromEntries(GOD_GROUPS.map((g) => [g, 0]));
  for (const g of TEN_GODS) groupW[GOD_GROUP_OF[g]] += godW[g];

  const elements = roundTo(elemW, ELEMENTS);
  const tenGodsDetail = roundTo(godW, TEN_GODS);
  const tenGods = roundTo(groupW, GOD_GROUPS);

  // 5) 신강·신약
  const totalGod = TEN_GODS.reduce((a, g) => a + godW[g], 0);
  const support = totalGod ? ((groupW.비겁 + groupW.인성) / totalGod) * 100 : 0;
  const monthMain = ZHI[pillars.month.zhi].hide[0][0];
  const monthGroup = GOD_GROUP_OF[tenGodOf(dayGan, monthMain)];
  const monthSupports = monthGroup === '비겁' || monthGroup === '인성';
  const strengthScore = Math.round(support + (monthSupports ? 10 : 0));
  const strength = strengthScore >= STRONG_AT ? '신강' : strengthScore <= WEAK_AT ? '신약' : '중화';

  // 6) 넘치는/모자란 오행
  const excess = ELEMENTS.filter((e) => elements[e] >= 30).sort((a, b) => elements[b] - elements[a]).slice(0, 2);
  const lack = ELEMENTS.filter((e) => elements[e] <= 7).sort((a, b) => elements[a] - elements[b]).slice(0, 2);

  // 7) 대운
  let daewoonList = [];
  let daewoon = null;
  if (gender) {
    const yun = ec.getYun(gender === 'M' ? 1 : 0);
    daewoonList = yun.getDaYun()
      .filter((d) => d.getGanZhi())
      .map((d) => {
        const gz = d.getGanZhi();
        const gan = gz[0], zhi = gz[1];
        return {
          ko: GAN[gan].ko + ZHI[zhi].ko, gan, zhi,
          element: GAN[gan].element, ganElement: GAN[gan].element, zhiElement: ZHI[zhi].element,
          from: d.getStartYear(), to: d.getEndYear(), startAge: d.getStartAge(),
          god: tenGodOf(dayGan, gan),
        };
      });
    const yearNow = new Date().getFullYear();
    const cur = daewoonList.find((d) => d.from <= yearNow && yearNow <= d.to);
    if (cur) {
      const { ko, gan, zhi, element, ganElement, zhiElement, from, to } = cur;
      daewoon = { ko, gan, zhi, element, ganElement, zhiElement, from, to };
    }
    note.push(`대운은 ${gender === 'M' ? '남성' : '여성'} 기준 방향으로 셌어요${hasTime ? '' : '(시각을 몰라 시작 나이가 1~2년 어긋날 수 있어요)'}.`);
  } else {
    note.push('성별을 고르지 않아 대운(10년 단위 흐름)은 생략했어요.');
  }

  // 8) 사주가 본 성향
  const { traits, raw: traitsRaw } = computeTraits(tenGodsDetail, elements, strength);

  const dg = GAN[dayGan];
  const dz = ZHI[pillars.day.zhi];
  const yz = ZHI[pillars.year.zhi];
  return {
    v: 1,
    input: { ...birth },
    hasTime,
    corrected,
    pillars,
    libGods,
    dayGan, dayGanKo: dg.ko, dayElement: dg.element, dayYin: dg.yin,
    dayZhi: pillars.day.zhi, dayZhiKo: dz.ko, dayZhiElement: dz.element,
    yearZhi: pillars.year.zhi, yearZhiKo: yz.ko, zodiac: yz.animal,
    monthZhi: pillars.month.zhi,
    season: SEASON_BY_ZHI[pillars.month.zhi],
    elementsRaw: elemW, tenGodsRaw: godW,
    elements, tenGods, tenGodsDetail,
    strength, strengthDetail: { support: Math.round(support), monthSupports, monthGroup, score: strengthScore, strongAt: STRONG_AT, weakAt: WEAK_AT },
    excess, lack,
    daewoon, daewoonList,
    traits, traitsRaw,
    note,
  };
}

const PUBLIC_KEYS = ['hasTime', 'dayGan', 'dayGanKo', 'dayElement', 'dayYin', 'dayZhi', 'dayZhiKo', 'dayZhiElement',
  'yearZhi', 'yearZhiKo', 'zodiac', 'season', 'elements', 'tenGods', 'tenGodsDetail', 'strength', 'excess', 'lack', 'daewoon', 'traits'];

/** 원자료 → 공개값(card.saju). 생년월일·시각·네 기둥 전체는 넣지 않는다. */
export function toPublicSaju(full) {
  if (!full) return null;
  const out = {};
  for (const k of PUBLIC_KEYS) {
    const v = full[k];
    out[k] = v && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v;
  }
  if (out.daewoon === undefined) out.daewoon = null;
  return out;
}

/* ───────────────────────── 문구 ───────────────────────── */

/** 개인 통합 보고서에 녹일 문장들 ({N} 토큰 그대로) */
export function sajuSnippets(saju) {
  if (!saju) return null;
  return buildSnippets(saju);
}

/** 렌즈별 탭 '사주' 섹션들 — 이름을 채워서 반환 */
export function sajuSelfSections(saju, name) {
  if (!saju) return [];
  const N = String(name || '').trim() || '나';
  const sections = buildSelfSections(saju);
  const f = (t) => fill(t, { N });
  for (const s of sections) {
    s.title = f(s.title);
    if (s.subtitle) s.subtitle = f(s.subtitle);
    for (const b of s.blocks) {
      if (typeof b.text === 'string') b.text = f(b.text);
      if (b.title) b.title = f(b.title);
      if (b.a) b.a = f(b.a);
      if (b.b) b.b = f(b.b);
      if (b.tip) b.tip = f(b.tip);
      if (Array.isArray(b.items)) {
        b.items = b.items.map((it) => {
          if (typeof it === 'string') return f(it);
          const o = { ...it };
          for (const key of ['title', 'text', 'note', 'label', 'k', 'v']) if (typeof o[key] === 'string') o[key] = f(o[key]);
          return o;
        });
      }
    }
  }
  return sections;
}

/** 본인 원자료 화면용 원국 블록 (시주 → 일주 → 월주 → 년주 순, 시각 모르면 시주 생략) */
export function sajuPillarsBlock(full) {
  if (!full || !full.pillars) return { type: 'pillars', pillars: [] };
  const order = [['time', '시주'], ['day', '일주'], ['month', '월주'], ['year', '년주']];
  const pillars = [];
  for (const [k, label] of order) {
    const p = full.pillars[k];
    if (!p) continue;
    pillars.push({
      label, gan: p.gan, zhi: p.zhi, ganKo: p.ganKo, zhiKo: p.zhiKo,
      ganElement: p.ganElement, zhiElement: p.zhiElement,
      ganGod: p.ganGod, zhiGod: p.zhiGods[0],
    });
  }
  return { type: 'pillars', pillars };
}
