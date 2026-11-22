// 보고서(Section/Block) 렌더러 + 작은 DOM 도구
// 원칙: 모든 글자는 textContent(텍스트 노드)로만 넣는다. **굵게** 만 <strong>으로 안전하게 바꾼다.
import { ELEMENT_COLORS, mix } from './pattern.js';

const PAPER = '#F2ECDF';

/** 엘리먼트 만들기. props.text는 textContent, props.svg는 앱 내부에서 만든 SVG 문자열 전용 */
export function h(tag, props, ...kids) {
  const node = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v == null || v === false) continue;
      if (k === 'class') node.className = v;
      else if (k === 'text') node.textContent = String(v);
      else if (k === 'style' && typeof v === 'object') {
        for (const [sk, sv] of Object.entries(v)) {
          if (sv == null) continue;
          if (sk.startsWith('--')) node.style.setProperty(sk, sv);
          else node.style[sk] = sv;
        }
      } else if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
      else if (k === 'dataset') Object.assign(node.dataset, v);
      else if (k === 'svg') node.innerHTML = v; // pattern.js가 만든 SVG(숫자·색만 들어 있음)
      else if (v === true) node.setAttribute(k, '');
      else node.setAttribute(k, String(v));
    }
  }
  append(node, kids);
  return node;
}

function append(node, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false || k === '') continue;
    node.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return node;
}

/** 문장 → 텍스트 노드 + <strong>(**굵게**) + 줄바꿈 */
export function rich(text) {
  const frag = document.createDocumentFragment();
  const lines = String(text ?? '').split('\n');
  lines.forEach((line, li) => {
    if (li) frag.append(document.createElement('br'));
    const parts = line.split(/\*\*(.+?)\*\*/g);
    parts.forEach((part, i) => {
      if (!part) return;
      if (i % 2) {
        const st = document.createElement('strong');
        st.textContent = part;
        frag.append(st);
      } else frag.append(document.createTextNode(part));
    });
  });
  return frag;
}

const pct = (v) => `${Math.max(0, Math.min(100, Number(v) || 0))}%`;

/** 같은 자리에 겹친 표식은 위·아래로 살짝 비켜 세운다. list: [{v, ...}] → 각 항목에 dy(px) */
function nudge(list, gap = 4) {
  const sorted = [...list].sort((a, b) => a.v - b.v);
  let cluster = [];
  const flush = () => {
    if (cluster.length > 1) {
      const offs = cluster.length === 2 ? [-9, 9] : [-10, 0, 10, -5, 5];
      cluster.forEach((m, i) => { m.dy = offs[i % offs.length]; });
    }
    cluster = [];
  };
  for (const m of sorted) {
    m.dy = 0;
    if (cluster.length && m.v - cluster[cluster.length - 1].v > gap) flush();
    cluster.push(m);
  }
  flush();
  return list;
}
const markStyle = (m) => ({ left: pct(m.v), marginTop: m.dy ? `${m.dy}px` : null });
const isNum = (v) => v != null && Number.isFinite(Number(v));

// ---------- 블록 ----------
const BLOCKS = {
  lead: (b) => h('p', { class: 'b-lead' }, rich(b.text)),

  p: (b) => h('p', { class: 'b-p' }, rich(b.text)),

  tags: (b) => h('ul', { class: 'b-tags', 'aria-label': '태그' },
    (b.items || []).filter(Boolean).map((t) => h('li', { class: 'tag', text: String(t).startsWith('#') ? String(t) : `#${t}` }))),

  list: (b) => {
    const style = ['good', 'warn', 'tip', 'plain'].includes(b.style) ? b.style : 'plain';
    return h('ul', { class: `b-list b-list-${style}` },
      (b.items || []).map((it) => {
        const item = typeof it === 'string' ? { text: it } : (it || {});
        return h('li', null,
          item.title ? h('strong', { class: 'li-title', text: item.title }) : null,
          h('span', { class: 'li-text' }, rich(item.text)));
      }));
  },

  meter: (b, opts) => renderMeter(b, opts),

  mirrors: (b) => renderMirrors(b),

  bars: (b) => h('div', { class: 'b-bars' },
    (b.items || []).map((it) => h('div', { class: 'bar' },
      h('div', { class: 'bar-head' },
        h('span', { class: 'bar-label', text: it.label }),
        isNum(it.value) ? h('span', { class: 'bar-val', text: String(Math.round(it.value)) }) : null),
      h('div', { class: 'bar-track', role: 'img', 'aria-label': `${it.label} ${Math.round(Number(it.value) || 0)}` },
        h('div', { class: 'bar-fill', style: { width: pct(it.value), background: it.color || ELEMENT_COLORS[it.label] || null } })),
      it.note ? h('p', { class: 'bar-note' }, rich(it.note)) : null))),

  callout: (b) => {
    const tone = ['info', 'fun', 'warn'].includes(b.tone) ? b.tone : 'info';
    return h('aside', { class: `b-callout b-callout-${tone}` }, h('p', null, rich(b.text)));
  },

  kv: (b) => h('dl', { class: 'b-kv' },
    (b.items || []).map((it) => h('div', { class: 'kv-row' },
      h('dt', { text: it.k }), h('dd', null, rich(it.v))))),

  scene: (b, opts) => {
    const names = (opts && opts.names) || [];
    return h('figure', { class: 'b-scene' },
      b.title ? h('figcaption', { class: 'scene-title', text: b.title }) : null,
      h('div', { class: 'scene-row scene-a' },
        names[0] ? h('span', { class: 'scene-who', text: names[0] }) : null,
        h('p', { class: 'bubble' }, rich(b.a))),
      h('div', { class: 'scene-row scene-b' },
        names[1] ? h('span', { class: 'scene-who', text: names[1] }) : null,
        h('p', { class: 'bubble' }, rich(b.b))),
      b.tip ? h('div', { class: 'scene-tip' },
        h('span', { class: 'scene-tip-label', text: '이렇게 풀어 봐요' }),
        h('p', null, rich(b.tip))) : null);
  },

  pillars: (b) => renderPillars(b),
};

/** 블록 하나 그리기 (모르는 type은 조용히 건너뜀) */
export function renderBlock(block, opts = {}) {
  if (!block || !BLOCKS[block.type]) return null;
  try {
    return BLOCKS[block.type](block, opts);
  } catch (e) {
    console.warn('블록을 그리지 못했어요', block.type, e);
    return null;
  }
}

/** Section 배열 → 보고서 */
export function renderSections(sections, opts = {}) {
  const wrap = h('div', { class: 'report' });
  (sections || []).filter(Boolean).forEach((s, i) => {
    const sec = h('section', { class: 'sec', id: s.id ? `sec-${s.id}` : null, style: { '--d': `${Math.min(i, 6) * 60}ms` } },
      h('header', { class: 'sec-head' },
        h('h2', { class: 'sec-title' },
          s.emoji ? h('span', { class: 'sec-emoji', 'aria-hidden': 'true', text: s.emoji }) : null,
          h('span', { text: s.title || '' })),
        s.subtitle ? h('p', { class: 'sec-sub' }, rich(s.subtitle)) : null),
      (s.blocks || []).map((b) => renderBlock(b, opts)));
    wrap.append(sec);
  });
  return wrap;
}

// ---------- 양끝 막대 ----------
function markerName(m, opts) {
  if (m.kind === 'saju') return '사주가 본 위치';
  return m.name || (m.kind === 'other' ? '상대' : '나');
}

function renderMeter(b, opts = {}) {
  const items = b.items || [];
  // 범례: 실제로 쓰인 표식만
  const legend = [];
  const seen = new Set();
  const hasSaju = items.some((it) => (it.marks || []).some((m) => m.kind === 'saju'));
  const add = (kind, name) => { const key = `${kind}|${name}`; if (!seen.has(key)) { seen.add(key); legend.push({ kind, name }); } };
  if (items.some((it) => isNum(it.value))) add('value', opts.valueName || (hasSaju ? '응답으로 본 위치' : '나'));
  items.forEach((it) => (it.marks || []).forEach((m) => add(m.kind === 'saju' ? 'saju' : (m.kind === 'other' ? 'other' : 'self'), markerName(m))));

  const box = h('div', { class: 'b-meter' });
  if (legend.length > 1) {
    box.append(h('ul', { class: 'legend', 'aria-label': '표식 설명' },
      legend.map((l) => h('li', null, h('i', { class: `mk mk-${l.kind}`, 'aria-hidden': 'true' }), h('span', { text: l.name })))));
  }
  items.forEach((it) => {
    const marks = (it.marks || []).filter((m) => isNum(m.value));
    const desc = [isNum(it.value) ? `${legend[0] ? legend[0].name : '나'} ${Math.round(it.value)}` : null,
      ...marks.map((m) => `${markerName(m)} ${Math.round(m.value)}`)].filter(Boolean).join(', ');
    // 같은 자리에 겹치면 위·아래로 비켜서 둘 다 보이게
    const pts = nudge([
      ...marks.map((m) => ({ v: Number(m.value), cls: m.kind === 'saju' ? 'saju' : m.kind === 'other' ? 'other' : 'self', title: markerName(m) })),
      ...(isNum(it.value) ? [{ v: Number(it.value), cls: 'value', title: legend[0] ? legend[0].name : '' }] : []),
    ]);
    box.append(h('div', { class: 'meter' },
      it.label ? h('div', { class: 'meter-label', text: it.label }) : null,
      h('div', { class: 'meter-track', role: 'img', 'aria-label': `${it.label || ''} (${it.left || ''}~${it.right || ''}) ${desc}` },
        h('span', { class: 'meter-mid', 'aria-hidden': 'true' }),
        pts.map((m) => h('i', { class: `mk mk-${m.cls}`, style: markStyle(m), title: m.title }))),
      h('div', { class: 'meter-ends' }, h('span', { text: it.left || '' }), h('span', { text: it.right || '' })),
      it.note ? h('p', { class: 'meter-note' }, rich(it.note)) : null));
  });
  return box;
}

// ---------- 세 거울 ----------
const VERDICT_CLASS = { 일치: 'v-same', 비슷: 'v-near', 어긋남: 'v-diff' };

function renderMirrors(b) {
  const items = b.items || [];
  const box = h('div', { class: 'b-mirrors' },
    h('ul', { class: 'legend', 'aria-label': '거울 설명' },
      h('li', null, h('i', { class: 'mk mk-test', 'aria-hidden': 'true' }), h('span', { text: '성격검사' })),
      h('li', null, h('i', { class: 'mk mk-type', 'aria-hidden': 'true' }), h('span', { text: '16유형 성향' })),
      h('li', null, h('i', { class: 'mk mk-saju', 'aria-hidden': 'true' }), h('span', { text: '사주' }))));
  items.forEach((it) => {
    const dots = [
      ['test', it.test, '성격검사'],
      ['type', it.type, '16유형 성향'],
      ['saju', it.saju, '사주'],
    ].filter(([, v]) => isNum(v));
    box.append(h('div', { class: 'mirror' },
      h('div', { class: 'mirror-head' },
        h('span', { class: 'mirror-label', text: it.label }),
        it.verdict ? h('span', { class: `verdict ${VERDICT_CLASS[it.verdict] || 'v-near'}`, text: it.verdict }) : null),
      h('div', { class: 'meter-track', role: 'img', 'aria-label': `${it.label}: ${dots.map(([, v, n]) => `${n} ${Math.round(v)}`).join(', ')}` },
        h('span', { class: 'meter-mid', 'aria-hidden': 'true' }),
        nudge(dots.map(([k, v, n]) => ({ k, v: Number(v), n }))).map((m) => h('i', { class: `mk mk-${m.k}`, style: markStyle(m), title: m.n }))),
      h('div', { class: 'meter-ends' }, h('span', { text: it.left || '' }), h('span', { text: it.right || '' })),
      it.text ? h('p', { class: 'mirror-text' }, rich(it.text)) : null));
  });
  return box;
}

// ---------- 사주 원국 ----------
function tint(el, t) {
  const c = ELEMENT_COLORS[el];
  return c ? mix(PAPER, c, t) : null;
}

function renderPillars(b) {
  const pillars = b.pillars || [];
  const cell = (ch, ko, el, god, kind) => {
    const empty = !ch;
    return h('div', { class: `pil-cell pil-${kind}${empty ? ' pil-empty' : ''}`, style: empty ? null : { background: tint(el, 0.26), '--el': ELEMENT_COLORS[el] || null } },
      god ? h('span', { class: 'pil-god', text: god }) : null,
      h('span', { class: 'pil-han', lang: 'zh', text: empty ? '?' : ch }),
      h('span', { class: 'pil-ko', text: empty ? '모름' : [ko, el].filter(Boolean).join(' ') }));
  };
  return h('div', { class: 'b-pillars', role: 'table', 'aria-label': '사주 원국' },
    pillars.map((p) => h('div', { class: 'pil', role: 'row' },
      h('div', { class: 'pil-label', text: p.label || '' }),
      cell(p.gan, p.ganKo, p.ganElement, p.ganGod, 'gan'),
      cell(p.zhi, p.zhiKo, p.zhiElement, p.zhiGod, 'zhi'))));
}
