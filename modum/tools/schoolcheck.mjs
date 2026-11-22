// 모둠결 학생판 점검: 무작위 카드 48장으로 개인·학교 친구·모둠 보고서를 만들어 보이는 문장을 훑는다.
// 쓰는 법(결 개발 스냅샷 폴더처럼 lunar-javascript가 설치된 곳에서):
//   node modum/tools/schoolcheck.mjs <modum/js 절대 경로> <randCards.mjs 경로> <lunar-javascript index.js 경로>
// 어른 생활 표현·연애·외모·가족 구성 가정 같은 말이 보이면 줄마다 개수와 예시를 찍는다. 끝에 adapt.check() 결과(고친 수, 원본에서 사라진 고침 조각).
const [JS0, RAND, LUNAR] = process.argv.slice(2);
const lunar = (await import(LUNAR || '/home/claude/snap/node_modules/lunar-javascript/index.js')).default;
globalThis.Solar = lunar.Solar; globalThis.Lunar = lunar.Lunar;
const JS = JS0 || new URL('../js', import.meta.url).pathname;
const school = JS.includes('modum');
const A = school ? await import(JS + '/school/adapt.js') : null;
const { randCards } = await import(RAND || '/home/claude/snap/test/helpers/randCards.mjs');
const { selfReport } = await import(JS + '/reportSelf.js');
const { pairReport } = await import(JS + '/reportPair.js');
const { groupReport } = await import(JS + '/reportGroup.js');
const cards = await randCards(JS, 48, 11);
const texts = [];
const walk = (o, where) => { if (typeof o === 'string') texts.push([where, o]); else if (Array.isArray(o)) o.forEach((x) => walk(x, where)); else if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (['id', 'kind', 'style', 'type', 'tone', 'emoji', 'side', 'value', 'name'].includes(k) && typeof v !== 'object') continue; walk(v, where); } };
for (const c of cards) walk(selfReport(c), 'self');
for (let i = 0; i < 60; i++) { const a = cards[i % 48], b = cards[(i * 7 + 3) % 48]; if (a === b) continue; walk(pairReport(a, b, 'friend'), 'pair'); }
for (let g = 0; g < 10; g++) walk(groupReport(cards.slice(g * 4, g * 4 + 4 + (g % 2)).map((c, i) => ({ id: 'p' + g + i, nickname: c.nickname, card: c }))), 'group');
const BAD = /회사|직장|동료|업무|출근|퇴근|회식|결혼|연애|연인|애인|배우자|남편|육아|자녀|이직|연봉|월급|재테크|술자리|소주|맥주|와인|다이어트|몸무게|외모|남자친구|여자친구|남친|여친|직장인|시댁|거래처|야근|출장|휴가|노후|은퇴|살림|부모님|엄마|아빠|\{[A-Z]|undefined|null/;
const hits = {};
for (const [w, t] of texts) { const m = t.match(BAD); if (m) { const k = w + ':' + m[0]; (hits[k] ||= []).push(t); } }
const uniq = new Set(texts.map((x) => x[1]));
console.log('문장 수', texts.length, '서로 다른 문장', uniq.size);
for (const [k, v] of Object.entries(hits).sort((a, b) => b[1].length - a[1].length)) console.log(v.length, k, '|', [...new Set(v)].slice(0, 2).map((s) => s.slice(0, 120)).join(' ‖ '));
if (A) console.log('check', JSON.stringify(A.check()).slice(0, 300));
