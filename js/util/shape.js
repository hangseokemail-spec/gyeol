// 문단 모양 맞추기 (개인·관계 보고서 공용) [R3]
// - p 문단: 2~3문장, 50~170자 안팎으로 고르게. 긴 문단은 문장 경계에서 나누고, 짧은 문단은 이웃 문단과 합친다.
// - '**제목**'만 있는 p는 소제목이라 건드리지 않고, 합치기의 경계로 쓴다.
// - 문장 수를 셀 때 큰따옴표 안의 마침표·물음표는 문장 끝으로 보지 않는다.

export const PARA = { min: 50, max: 170, maxSent: 3 };

/** 문장 나누기 (큰따옴표 안은 나누지 않음) */
export function sentences(text) {
  const s = String(text ?? '').trim();
  const out = [];
  let buf = '';
  let inQ = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    buf += c;
    if (c === '"') inQ = !inQ;
    if (!inQ && (c === '.' || c === '?' || c === '!') && (i + 1 >= s.length || /\s/.test(s[i + 1]))) {
      out.push(buf.trim());
      buf = '';
    }
  }
  if (buf.trim()) out.push(buf.trim());
  return out;
}

/** 굵게 표시를 뺀 글자 수 */
export const plainLen = (t) => String(t ?? '').replace(/\*\*/g, '').length;

/** '**제목**' 꼴의 소제목 문단인지 */
export function isHeading(b) {
  if (!b || b.type !== 'p') return false;
  const t = String(b.text || '').trim();
  if (!t.startsWith('**')) return false;
  const rest = t.replace(/\*\*[^*]*\*\*/g, '').trim();
  return !/[.?!]/.test(rest) && plainLen(t) <= 30;
}

const isPara = (b) => b && b.type === 'p' && !isHeading(b);

/** 문장 n개를 2~3개짜리 묶음으로 나누는 모든 방법 중 가장 고른 것 */
function bestSplit(sents, max) {
  const n = sents.length;
  const lens = sents.map((x) => plainLen(x) + 1);
  let best = null;
  const walk = (i, parts) => {
    if (i === n) {
      const sizes = parts.map(([a, b]) => lens.slice(a, b).reduce((x, y) => x + y, 0));
      const over = sizes.reduce((acc, v) => acc + Math.max(0, v - max), 0);
      const worst = Math.max(...sizes);
      const spread = worst - Math.min(...sizes);
      const score = over * 1000 + worst + spread * 0.5 + parts.length * 5;
      if (!best || score < best.score) best = { score, parts: parts.slice() };
      return;
    }
    for (const k of [2, 3]) {
      if (i + k > n) continue;
      if (n - (i + k) === 1) continue; // 한 문장만 남기지 않기
      parts.push([i, i + k]);
      walk(i + k, parts);
      parts.pop();
    }
  };
  walk(0, []);
  return best ? best.parts.map(([a, b]) => sents.slice(a, b).join(' ')) : [sents.join(' ')];
}

/**
 * 블록 목록의 p 문단 모양 맞추기 (원본을 바꾸지 않고 새 배열을 돌려줌)
 * 1) 4문장 이상 문단은 2~3문장씩 나눈다.
 * 2) 짧은 문단(min 미만이거나 한 문장)은 바로 붙은 이웃 문단과 합친다(합친 결과가 max·3문장 이내일 때만).
 */
export function shapeBlocks(blocks, opt = {}) {
  const { min, max, maxSent } = { ...PARA, ...opt };
  let out = [];
  for (const b of blocks || []) {
    if (isPara(b)) {
      const ss = sentences(b.text);
      if (ss.length > maxSent) {
        for (const t of bestSplit(ss, max)) out.push({ ...b, text: t });
        continue;
      }
    }
    out.push(b);
  }
  const short = (b) => plainLen(b.text) < min || sentences(b.text).length < 2;
  const fits = (a, b) => sentences(a.text).length + sentences(b.text).length <= maxSent && plainLen(a.text) + plainLen(b.text) + 1 <= max;
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const b = out[i];
      if (!isPara(b) || !short(b)) continue;
      const next = out[i + 1];
      const prev = out[i - 1];
      if (isPara(next) && fits(b, next)) {
        out = [...out.slice(0, i), { ...b, text: `${b.text} ${next.text}` }, ...out.slice(i + 2)];
        changed = true;
        break;
      }
      if (isPara(prev) && fits(prev, b)) {
        out = [...out.slice(0, i - 1), { ...prev, text: `${prev.text} ${b.text}` }, ...out.slice(i + 1)];
        changed = true;
        break;
      }
    }
  }
  return out;
}

/** Section 배열 전체에 shapeBlocks 적용 */
export function shapeSections(sections, opt) {
  return (sections || []).map((s) => (s && Array.isArray(s.blocks) ? { ...s, blocks: shapeBlocks(s.blocks, opt) } : s));
}

/** 요약 카드용 짧은 구: 22자 이내만 남기고, 겹치는 건 뺀다 */
export function pickPoints(cands, { max = 4, limit = 22 } = {}) {
  const out = [];
  for (const c of cands) {
    const t = String(c ?? '').replace(/\*\*/g, '').trim();
    if (!t || t.length > limit || out.includes(t)) continue;
    out.push(t);
    if (out.length >= max) break;
  }
  return out;
}
