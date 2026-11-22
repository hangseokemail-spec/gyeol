// 모둠결 — 반 인원을 조로 나누는 계산
// mode 'more'  = 조를 하나 더 만들어 작게(17명·4명씩 → 4,4,3,3,3)
// mode 'fewer' = 조 수는 그대로 두고 크게(17명·4명씩 → 5,4,4,4)
// mode 'custom' = 선생님이 직접 고친 배열(합이 인원과 맞아야 함)

export function groupSizes(n, k, mode = 'more') {
  n = Math.floor(+n); k = Math.floor(+k);
  if (!(n > 0 && k > 0)) return [];
  if (k >= n) return [n];
  const g = mode === 'fewer' ? Math.max(1, Math.floor(n / k)) : Math.ceil(n / k);
  const base = Math.floor(n / g), extra = n % g;
  return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0));
}

/** 나누어떨어지면 한 가지, 아니면 두 가지 안 */
export function sizeOptions(n, k) {
  const more = groupSizes(n, k, 'more');
  const fewer = groupSizes(n, k, 'fewer');
  if (!more.length) return [];
  if (n % k === 0 || more.join() === fewer.join()) return [{ mode: 'more', sizes: more }];
  return [{ mode: 'more', sizes: more }, { mode: 'fewer', sizes: fewer }];
}

export const sum = (a) => (a || []).reduce((s, x) => s + (+x || 0), 0);

const KO_NUM = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
/** "4·4·3·3·3 (다섯 조)" */
export function sizesLabel(sizes) {
  if (!sizes || !sizes.length) return '';
  return `${sizes.join('·')} (${KO_NUM[sizes.length] || sizes.length} 조)`;
}

/** 4명 조 2개, 3명 조 3개 */
export function sizesWords(sizes) {
  const c = new Map();
  for (const s of sizes || []) c.set(s, (c.get(s) || 0) + 1);
  return [...c.entries()].sort((a, b) => b[0] - a[0]).map(([s, m]) => `${s}명 조 ${m}개`).join(', ');
}

/** 직접 고친 배열 점검: 인원과 맞는지, 1명짜리 조가 있는지 */
export function checkSizes(sizes, n) {
  const total = sum(sizes);
  if (total === n) return { ok: true, total, diff: 0, text: `${n}명이 꼭 맞아요` };
  const diff = n - total;
  return { ok: false, total, diff, text: diff > 0 ? `${diff}명이 남아요` : `${-diff}명이 넘쳐요` };
}
