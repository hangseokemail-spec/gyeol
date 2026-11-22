// 한국 음력 표 (1900~2050) — tools/build-klunar.mjs가 만든 파일, 손으로 고치지 말 것.
// 한국천문연구원 음양력 기준. 중국 음력과 초하루가 하루 다른 달(66개월)과 2012·2017년 윤달 자리를 반영했다.
// 한 해 = 'YYYYMMDD'(음력 1월 1일의 양력) + 윤달 월(16진수, 0이면 없음) + 달 길이 비트(30일=1, 36진수 3자리)
const Y0 = 1900;
const ROWS = '1900013181v1 1901021900xa 19020208021j 190301295219 1904021602li 1905020402ol 1906012542mt 19070213012i 1908020201wt 1909012221ul 1910021000xa 19110130642j 191202180219 1913020602lh 1914012655d5 19150214028l 19160204012i 1917012323q2 1918021101ul 1919020171uj 1920022000wr 192102080217 1922012854ej 1923021601bd 192402050250 1925012444hh 1926021300ja 1927020201uj 1928012321tj 1929021000wn 1930013062hi 1931021702tm 1932020602w5 1933012652p5 19340214014l 1935020400ja 1936012433ou 1937021101ta 1938013174z1 1939021902hh 1940020802mi 1941012765e2 194202150295 19430205012l 194401264123 1945021300gt 1946020201t9 1947012224yz 194802100239 194901297591 19500217028a 19510206028l 195201275251 1953021400yj 1954020400gr 1955012433mf 19560212010r 19570131846j 1958021901at 1959020801be 1960012864a2 196102150245 1962020500xi 196301254432 19640213021j 19650202010n 1966012232li 1967020902ol 1968013072mt 19690217012i 1970020601wt 1971012751ul 1972021500xa 19730203021a 197401234571 1975021102lh 19760131859l 19770218028k 1978020702ne 1979012863q2 1980021601uj 1981020500wr 19820125442j 198302130217 19840202a4ej 1985022001b9 1986020901ck 1987012964hh 1988021800ja 1989020601uj 1990012751tj 1991021500wn 19920204018r 1993012332mi 1994021002w5 1995013182p5 19960219014d 1997020800ja 1998012853n2 1999021601ta 2000020502hi 2001012445n9 2002021202mi 2003020102p1 20040122228l 20050209012k 20060129747v 2007021800gt 2008020701t9 2009012654yz 201002140239 20110203028a 2012012334lm 20130210028l 201401319245 2015021900xm 20160208021n 20170128521j 20180216010r 201902050239 2020012544gl 2021021201be 202202010251 202301222245 2024021000xi 202501296432 20260217021j 20270207010n 2028012752li 2029021302oj 20300203014a 20310123348a 2032021101v1 20330131b1ul 2034021900xa 203502080219 203601286571 2037021502lh 2038020402mq 2039012455ec 204002120296 2041020101v1 2042012221uj 2043021000wr 20440130742f 204502170217 204602060279 2047012654h1 2048021401ck 204902020256 2050012333p2'.split(' ');

function jdOf(y, m, d) { // 그레고리력 → 율리우스일(정오 기준 정수)
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3;
  return d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4) - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045;
}
function ymdOf(jd) {
  const a = jd + 32044, b = Math.floor((4 * a + 3) / 146097), c = a - Math.floor(146097 * b / 4);
  const d = Math.floor((4 * c + 3) / 1461), e = c - Math.floor(1461 * d / 4), m = Math.floor((5 * e + 2) / 153);
  return { y: 100 * b + d - 4800 + Math.floor(m / 10), m: m + 3 - 12 * Math.floor(m / 10), d: e - Math.floor((153 * m + 2) / 5) + 1 };
}

/** 그해 음력 달 목록 [{ m, leap, jd(1일), len }] 또는 null(범위 밖) */
export function koreanLunarYear(y) {
  const r = ROWS[y - Y0];
  if (!r) return null;
  const L = parseInt(r[8], 16);
  const n = L ? 13 : 12;
  const bits = parseInt(r.slice(9), 36).toString(2).padStart(n, '0');
  const months = [];
  let jd = jdOf(+r.slice(0, 4), +r.slice(4, 6), +r.slice(6, 8));
  let k = 0;
  for (let m = 1; m <= 12; m++) {
    for (const leap of m === L ? [false, true] : [false]) {
      const len = bits[k++] === '1' ? 30 : 29;
      months.push({ m, leap, jd, len });
      jd += len;
    }
  }
  return { leapMonth: L, months };
}

/** 한국 음력 → 양력. 없는 윤달·없는 30일은 고쳐서 계산하고 그 사실을 fixed로 알려 준다. */
export function koreanLunarToSolar(y, m, d, leap) {
  const Y = koreanLunarYear(y);
  if (!Y) return null;
  const fixed = [];
  let useLeap = !!leap;
  if (useLeap && Y.leapMonth !== m) { useLeap = false; fixed.push('noLeap'); }
  const M = Y.months.find((x) => x.m === m && x.leap === useLeap);
  if (!M) return null;
  let dd = d;
  if (dd > M.len) { dd = M.len; fixed.push('noDay30'); }
  const s = ymdOf(M.jd + dd - 1);
  return { ...s, fixed, leapMonth: Y.leapMonth, monthLen: M.len };
}

/** 그해 그 달의 날 수 (입력 화면용). 없으면 0 */
export function koreanLunarMonthDays(y, m, leap) {
  const Y = koreanLunarYear(y);
  if (!Y) return 0;
  const M = Y.months.find((x) => x.m === m && x.leap === !!leap);
  return M ? M.len : 0;
}

/** 그해 윤달 월 (없으면 0, 범위 밖이면 -1) */
export function koreanLeapMonth(y) {
  const Y = koreanLunarYear(y);
  return Y ? Y.leapMonth : -1;
}

export const KOREAN_LUNAR_RANGE = [Y0, Y0 + ROWS.length - 1];
