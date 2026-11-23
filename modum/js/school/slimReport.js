// 모둠결 전용 — 깎은 카드(slim.js)로 개인 보고서를 볼 때(선생님 화면) 빠진 사주 칸에 기대는 부분을 걷어 낸다.
// 일주·오행 수·신강약은 생일 짐작을 막으려고 사본에서 뺐으므로, 그 칸을 쓰는 사주 섹션은 보여 주지 않는다.
const DROP = ['saju-elements', 'saju-balance', 'saju-strength'];
const broken = (x) => /undefined|NaN/.test(JSON.stringify(x));
function fix(secs) {
  return (secs || []).filter((s) => s && !DROP.includes(s.id))
    .map((s) => (s.id === 'saju-zodiac' ? { ...s, blocks: (s.blocks || []).map((b) => (b.type === 'kv' ? { ...b, items: (b.items || []).filter((it) => it.k !== '일주') } : b)) } : s))
    .filter((s) => !broken(s));
}
export function pruneSlimReport(rep) {
  if (!rep) return rep;
  const lenses = (rep.lenses || []).map((L) => {
    const sections = fix(L.sections);
    const out = { ...L, sections };
    if (L.summary && broken(L.summary)) delete out.summary;
    return out;
  }).filter((L) => L.sections.length);
  const hero = rep.hero && broken(rep.hero) ? { ...rep.hero, tagline: broken(rep.hero.tagline) ? '' : rep.hero.tagline, intro: broken(rep.hero.intro) ? '' : rep.hero.intro, tags: (rep.hero.tags || []).filter((t) => !broken(t)) } : rep.hero;
  return { ...rep, hero, sections: fix(rep.sections), lenses };
}
