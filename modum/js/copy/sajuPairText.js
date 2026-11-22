// 사주 궁합 문구 [S]
// - 이름은 {A} {B} 토큰. 방향이 있는 문장은 {X}(주는 쪽·다듬는 쪽) {Y}(받는 쪽)로 써 두고
//   swap()으로 {A}/{B}로 바꾼 뒤, sajuPair.js가 fill로 이름을 채운다.
// - 충·원진처럼 부딪히는 관계도 겁주지 않고 '서로를 깨우는 자극'으로 읽되, 조심할 점은 구체적으로.
import { DAY_MASTERS, EL_THING, EL_HANJA, dayImage, josa } from './sajuText.js';

const jo = (word, kind) => josa(word, kind).slice(String(word).length);
const ZHI_KO = { 子: '자', 丑: '축', 寅: '인', 卯: '묘', 辰: '진', 巳: '사', 午: '오', 未: '미', 申: '신', 酉: '유', 戌: '술', 亥: '해' };
const zhiName = (z) => `${ZHI_KO[z] || ''}(${z})`;

/** {X…}/{Y…} 같은 역할 토큰을 실제 {A…}/{B…} 토큰으로 바꾼다 */
function swap(t, map) {
  return String(t ?? '').replace(/\{([XYSWM])(?![a-z])/g, (m, k) => (map[k] ? `{${map[k]}` : m));
}
// 이름 말고 글자로 채우는 자리: {zz} {zs} {za} {zb} {el} {ia} {ib}
const sub = (t, vars) => Object.entries(vars).reduce((acc, [k, v]) => acc.split(`{${k}}`).join(v), String(t ?? ''));

/* ───────────── 일간 관계 ───────────── */

// 상생: 주는 쪽(X)의 오행 기준
const GEN_TEXT = {
  목: '나무가 불을 지피듯, {X은} {Y의} 열정에 장작을 대 주는 쪽이에요. {Y은} {X} 덕분에 더 환하게 타올라요.',
  화: '불이 타고 남은 재가 흙을 기름지게 하듯, {X의} 열기가 {Y의} 일상을 데워 줘요. 무뚝뚝하던 {Y}도 {X} 곁에서는 조금 말랑해져요.',
  토: '흙 속에서 쇠가 나오듯, {X은} {Y이} 단단해질 자리를 만들어 줘요. {Y은} {X} 앞에서 편하게 자기 기준을 세워요.',
  금: '바위틈에서 샘물이 솟듯, {X의} 분명함이 {Y의} 생각에 물길을 내 줘요. 흩어지던 {Y의} 고민이 {X의} 한마디에 정리될 때가 많아요.',
  수: '물이 나무를 키우듯, {X은} {Y이} 자랄 수 있게 조용히 물을 주는 쪽이에요. {Y의} 새 계획 뒤에는 {X의} 응원이 있을 때가 많아요.',
};
const GEN_CARE = '주는 쪽인 {X이} 지치지 않게, {Y}도 가끔은 먼저 챙겨 주세요. 받는 데 익숙해지면 고마움이 당연함이 되기 쉬워요.';

// 상극: 다듬는 쪽(X)의 오행 기준
const CTRL_TEXT = {
  목: '나무뿌리가 흙을 움켜쥐듯, {X은} {Y을} 붙잡아 움직이게 하는 쪽이에요. {Y은} 가끔 답답해도, 덕분에 흙이 흘러내리지 않아요.',
  토: '둑이 물길을 잡듯, {X은} 사방으로 흐르는 {Y의} 생각에 방향을 잡아 줘요. 다만 너무 막으면 물이 넘쳐요.',
  수: '물이 불을 끄듯, {X의} 차분함이 {Y의} 열기를 식혀요. 덕분에 큰 실수는 막지만, {Y은} 김이 빠진다고 느낄 때가 있어요.',
  화: '불이 쇠를 녹여 그릇을 빚듯, {X은} {Y의} 굳은 고집을 녹여 새 모양으로 만들어요. 뜨거운 만큼 서로 데기도 쉬워요.',
  금: '도끼가 나무를 다듬듯, {X은} {Y의} 뻗어 나가는 가지를 쳐 줘요. 쓸모 있는 재목이 되지만, 잘리는 쪽은 아플 때도 있어요.',
};
const CTRL_CARE = {
  목: '{X이} "이렇게 하자"를 너무 자주 말하면 {Y은} 숨이 막혀요. 결정권을 번갈아 가져 보세요.',
  토: '{X의} "그건 좀…"이 쌓이면 {Y의} 생각이 넘쳐 버려요. 반대하기 전에 끝까지 들어 주세요.',
  수: '{X의} 냉정한 한마디가 {Y의} 신난 기분에 찬물이 되곤 해요. 지적은 들뜬 순간이 지나고 나서 해 주세요.',
  화: '{X의} 열기가 {Y}에게는 재촉으로 들리기 쉬워요. 마감 얘기는 날짜를 정해 한 번만 하세요.',
  금: '{X의} 정확한 지적이 {Y}에게는 가지치기처럼 아프게 들리기도 해요. 고칠 점 하나에 좋은 점 둘을 같이 말해 주세요.',
};

const BIHWA = {
  목: { text: '나무 두 그루가 나란히 선 사이예요. 같은 하늘을 보고 자라서 말이 잘 통하지만, 햇빛 드는 자리를 두고 은근히 겨루기도 해요.', care: '둘 다 앞장서고 싶어 할 때가 있어요. 일을 나눌 땐 각자 맡을 가지를 먼저 정해 두세요.' },
  화: { text: '불 두 개가 만난 사이예요. 함께 있으면 두 배로 뜨겁고 재밌는데, 둘 다 화나면 불을 끌 사람이 없어요.', care: '다툴 땐 둘이 한꺼번에 타올라요. "십 분 뒤에 다시 얘기하자"를 둘만의 소화기로 정해 두세요.' },
  토: { text: '흙과 흙이 만나 넓은 땅이 된 사이예요. 서로 듬직하게 받쳐 주지만, 둘 다 먼저 움직이지 않아 일이 고여 있을 때가 있어요.', care: '둘 다 "나중에 하지 뭐" 하는 사이에 일이 굳어요. 결정할 날짜를 달력에 박아 두세요.' },
  금: { text: '쇠와 쇠가 만난 사이예요. 의리로 똘똘 뭉치지만, 부딪히면 쨍 하고 큰 소리가 나요.', care: '둘 다 물러서지 않아서 작은 일도 승부가 돼요. 이기고 지는 문제가 아니라는 걸 먼저 말로 확인해 두세요.' },
  수: { text: '물과 물이 만나 한 줄기로 흐르는 사이예요. 말하지 않아도 통하는 게 많지만, 둘 다 속을 다 안 보여 줘서 깊이를 모른 채 흘러가기도 해요.', care: '둘 다 "괜찮아"로 넘기다 보면 진짜 속마음은 아무도 몰라요. 한 달에 한 번은 솔직하게 말하는 날을 정해 보세요.' },
};

const HAP = {
  甲己: '갑기합(甲己合)이에요. 큰 나무와 기름진 밭이 손을 잡는 합으로, 믿음을 바탕으로 오래 가는 인연으로 봐요.',
  乙庚: '을경합(乙庚合)이에요. 부드러운 덩굴과 단단한 쇠가 만나는 합으로, 정반대 같은데 묘하게 서로를 끌어당겨요.',
  丙辛: '병화와 신금의 합(丙辛合)이에요. 햇빛을 받아 보석이 반짝이는 합으로, 서로를 가장 돋보이게 해 주는 사이로 봐요.',
  丁壬: '정임합(丁壬合)이에요. 등불이 밤 강물에 비치는 합으로, 다정하고 은근한 끌림이 있는 사이로 봐요.',
  戊癸: '무계합(戊癸合)이에요. 큰 산이 비를 머금고 비가 산을 적시는 합으로, 서로 없는 걸 채워 주는 사이로 봐요.',
};

/* ───────────── 일지 · 띠 ───────────── */

const DAYZHI = {
  육합: { text: '일지가 {zz} 육합이에요. 일지는 생활 리듬과 가까운 사람이 닿는 자리인데, 여기가 합이면 같이 밥 먹고 쉬는 일상이 편안하게 맞물려요.', good: '일지가 육합이라 함께 지내는 일상이 편안하게 맞물려요.' },
  반합: { text: '일지가 {zz} 반합이에요. 셋이 모이면 완성되는 삼합에서 두 글자가 만난 사이라, 같은 목표를 보면 힘을 합치기 쉬워요. 공통 취미나 친구가 하나 끼면 더 단단해져요.', good: '일지가 반합이라 같은 목표 앞에서 힘을 잘 합쳐요.' },
  '같은 글자': { text: '일지가 둘 다 {zs}. 일지는 생활 리듬과 가까운 사람이 닿는 자리인데, 여기가 같으면 생활 습관이 닮아서 편해요. 대신 같은 걸 원할 때 양보할 사람이 없을 수 있어요.' },
  충: {
    text: '일지가 {zz} 충이에요. 일지는 생활 리듬이 닿는 자리라, 충이면 서로의 일상을 흔들어 깨우는 자극 같은 사이예요. 같이 있으면 지루할 틈이 없는 대신 매일 하는 일에서 부딪히기 쉬워요.',
    care: '일지가 충이라 잠자는 시간, 정리 습관, 돈 쓰는 방식처럼 매일 하는 일에서 자주 부딪혀요. 이런 것부터 규칙을 정해 두면 훨씬 편해져요.',
    tips: [
      { title: '생활 규칙 먼저', text: '누가 설거지하는지, 주말엔 나가는지 쉬는지처럼 작은 것부터 말로 정해 두세요.' },
      { title: '혼자 있는 시간', text: '충은 오래 붙어 있을수록 부딪히기 쉽다고 봐요. 각자 쉬는 시간을 일부러 비워 두세요.' },
    ],
  },
  원진: {
    text: '일지가 {zz} 원진이에요. 괜히 신경 쓰이고 별것 아닌 일에 서운해지기 쉬운 사이로 봐요. 뒤집어 보면 서로에게 그만큼 예민하게 반응한다는 뜻이에요.',
    care: '일지가 원진이라 사소한 서운함이 쌓이기 쉬워요. 그날 일은 그날 짧게 말하고, 지난 일은 다시 꺼내지 않기로 약속해 두세요.',
    tips: [
      { title: '당일 정산', text: '서운한 건 그날 한 문장으로 말하고 끝내요. 묵히면 서운함이 커지기 쉬워요.' },
      { title: '지난 일 금지', text: '다툴 때 "저번에도"는 꺼내지 않기로 정해 두세요.' },
    ],
  },
  null: { text: '일지끼리는 특별한 합도 충도 없어요. 생활 리듬은 둘이 맞춰 가기 나름인, 담백한 출발선이에요.' },
};

const ZODIAC_REL = {
  삼합: { text: '{za}띠와 {zb}띠는 삼합이에요. 같은 무리에서 자란 친구처럼 목표를 함께 보기 쉬운 띠 조합이에요.', good: '띠끼리도 삼합이라 같은 방향을 보기 쉬워요.' },
  육합: { text: '{za}띠와 {zb}띠는 육합이에요. 처음 만나도 낯가림이 금방 풀리는 띠 조합이에요.', good: '띠끼리도 육합이라 낯가림이 짧아요.' },
  충: { text: '{za}띠와 {zb}띠는 충이에요. 첫인상부터 "나와는 꽤 다르다"고 느끼기 쉬워요. 다른 만큼 서로가 못 보는 쪽을 봐 주는 사이가 돼요.', care: '띠가 충이라 의견이 자주 갈려요. 누가 맞는지보다 "내가 뭘 놓쳤지?"를 물어보면 다름이 힘이 돼요.' },
  원진: { text: '{za}띠와 {zb}띠는 원진이에요. 사소한 말투가 서로 신경 쓰일 수 있는 띠 조합으로 봐요.', care: '띠가 원진이라 농담이 가끔 가시처럼 박혀요. 서로 웃고 넘길 수 있는 농담의 선을 한 번 맞춰 두세요.' },
  '같은 띠': { text: '둘 다 {za}띠예요. 새해마다 띠 운세를 같이 보며 웃을 거리가 하나 생겼어요.' },
  null: { text: '띠끼리는 특별한 합도 충도 없는 무난한 조합이에요.' },
};

/* ───────────── 오행 보완 ───────────── */

const COMPLEMENT = {
  목: '{X의} 나무 기운이 {Y의} 모자란 나무 기운을 채워 줘요. 미루던 일을 "같이 해 보자"는 한마디로 시작하게 만드는 사람이 {X이에요}.',
  화: '{X의} 불 기운이 {Y의} 모자란 불 기운을 채워 줘요. {X} 곁에서는 {Y의} 속마음이 한 번 더 밖으로 나와요.',
  토: '{X의} 흙 기운이 {Y의} 모자란 흙 기운을 채워 줘요. {Y이} 붕 뜰 때 {X이} 발밑을 단단하게 다져 줘요.',
  금: '{X의} 쇠 기운이 {Y의} 모자란 쇠 기운을 채워 줘요. {Y의} 고민이 길어질 때 "이걸로 하자"를 대신 말해 주는 사람이 {X이에요}.',
  수: '{X의} 물 기운이 {Y의} 모자란 물 기운을 채워 줘요. 쉼 없이 달리는 {Y을} 한 번 멈춰 숨 돌리게 해 주는 사람이 {X이에요}.',
};
const COMPLEMENT_SHORT = '{X의} 넉넉한 {el} 기운이 {Y의} 빈칸을 채워 줘요.';

/* ───────────── 힘의 크기 ───────────── */

const STRENGTH_PAIR = {
  '신강+신강': { text: '둘 다 뿌리가 깊은 신강이에요. 선장 둘이 한 배에 탄 격이라, 방향만 맞으면 누구보다 빠르게 가요. 키를 잡는 순서를 미리 정해 두세요.', care: '둘 다 신강이라 고집이 부딪히면 오래 가요. 먼저 물러서는 쪽이 지는 게 아니라는 걸 둘이 같이 기억해 두세요.' },
  '신약+신약': { text: '둘 다 함께일 때 힘이 커지는 신약이에요. 서로 기대 쉬기 좋은 사이예요. 다만 둘 다 지칠 땐 기댈 벽이 없으니, 바깥 도움을 함께 구하는 법도 알아 두세요.' },
  '중화+중화': { text: '둘 다 중화예요. 누구 하나 크게 밀어붙이지 않아 편안한 대신, 결정이 늦어지기 쉬워요. 메뉴든 여행지든 결정 담당을 번갈아 정해 두세요.' },
  '신강+신약': { text: '{S은} 뿌리가 깊은 신강, {W은} 함께일 때 힘이 커지는 신약이에요. {S이} 끌고 {W이} 맞춰 주는 그림이 자연스러운데, {W의} 의견이 묻히지 않게 {S이} 한 번씩 먼저 물어봐 주세요.' },
  '신강+중화': { text: '{S은} 신강, {M은} 중화예요. {S이} 앞장서면 {M이} 빈 곳을 메우는 짝이라 일이 잘 굴러가요.' },
  '중화+신약': { text: '{M은} 중화, {W은} 신약이에요. {M이} 옆에서 받쳐 주면 {W이} 편하게 제 기량을 펴요.' },
};

/* ───────────── 조립 ───────────── */

const TONE_LINE = {
  good: '사주로 보면 서로 끌어 주는 글자가 많은 사이예요.',
  mixed: '사주로 보면 끌어 주는 글자와 부딪히는 글자가 섞여 있는 사이예요.',
  care: '사주로 보면 서로를 자주 깨우는, 자극이 큰 사이예요.',
};


// 조립하면서 쓰는 고정 문장 (관계 유형별 변형은 pairText.SAJU_LINES[mode]에 같은 키로)
// {X}/{Y}: 주는 쪽·받는 쪽(상생), 다듬는 쪽·다듬어지는 쪽(상극). {ia}/{ib}: 두 사람의 일간 그림.
const LINES = {
  ONE_LINER: '{ia} 같은 {A과} {ib} 같은 {B의} 만남이에요.',
  ONE_GEN: '{X이} {Y을} 키워 주는 상생의 흐름이에요.',
  GOOD_GEN: '{X이} {Y을} 키워 주는 상생이라, 함께 있으면 {Y의} 기운이 살아나요.',
  ONE_CTRL: '{X이} {Y을} 다듬어 주는, 긴장감 있는 상극의 흐름이에요.',
  ONE_BIHWA: '같은 오행끼리 나란히 선 비화의 사이예요.',
  GOOD_BIHWA: '같은 오행이라 말하지 않아도 통하는 게 많아요.',
  ONE_HAP: '두 일간이 천간합으로 묶여 있어서, 서로 끌리기 쉬운 사이로 읽어요.',
  GOOD_HAP: '두 일간이 천간합이라, 처음부터 묘하게 끌리는 인연으로 봐요.',
  HAP_CTRL_TAIL: '오행으로는 서로 누르는 사이인데, 합이 되면 밀고 당기던 힘이 끌림으로 바뀌어요.',
  FALLBACK_CTRL: '{X이} {Y의} 모서리를 다듬어 주는 상극이라, 함께 있으면 둘 다 한 뼘씩 단단해져요.',
  FALLBACK_CHUNG: '일지가 충이라 같이 있으면 지루할 틈이 없어요. 서로의 굳은 습관을 흔들어 깨워 줘요.',
  FALLBACK_WONJIN: '원진이 있는 사이는 서로에게 그만큼 예민하게 반응해요. 잘 맞춰 두면 누구보다 서로를 잘 아는 사이가 돼요.',
  FALLBACK_NONE: '부딪히는 글자가 적어서 서로에게 부담이 적은 사이예요.',
  TIP_TITLE: '이 사이의 한 가지',
  DAYGIFT: '{X의} 일간이 바로 {Y}에게 모자란 {el} 기운이에요. 곁에 있는 것만으로 빈칸 하나를 채워 주는 사이예요.',
  EL_SIMILAR: '오행 분포가 꽤 닮았어요. 서로 채워 주기보다 같은 쪽으로 힘을 모으는 사이라, 둘 다 약한 기운은 둘이 함께 챙겨야 해요.',
  EL_DIFFERENT: '눈에 띄게 빈칸을 채워 주는 기운은 없지만, 분포가 서로 달라서 같은 일을 다른 각도로 보는 사이예요.',
  NOTE_CALLOUT: '사주 궁합은 재미로 읽는 해석의 언어예요. 케미 유형이나 결 지도 계산에는 들어가지 않아요.',
  // '사주가 건네는 한마디'에 남은 게 없을 때(위 섹션에서 다 이야기했을 때)
  TIPS_ALL_SHOWN: '사주가 건넬 말은 위에서 다 했어요. 하나만 고른다면 맨 위 "이 사이의 한 가지"부터 시작해 보세요.',
};

/** 공통 원본 묶음: 관계 유형 파일(copy/pairModes/saju/<mode>.js)과 같은 키 이름 */
export const SAJU_BASE = {
  GEN_TEXT, GEN_CARE, CTRL_TEXT, CTRL_CARE, BIHWA, HAP, DAYZHI, ZODIAC_REL,
  COMPLEMENT, COMPLEMENT_SHORT, STRENGTH_PAIR, TONE_LINE, ...LINES,
};

// 문구 찾기 도구가 없을 때(직접 부를 때) 쓰는 기본값: 공통 원본에서 첫 번째 것
const BASE_R = {
  raw: (path) => path.reduce((o, k) => (o == null ? undefined : o[k]), SAJU_BASE),
  str(path) { const v = this.raw(path); return Array.isArray(v) ? v[0] : v; },
  nth(path, k = 0) { const v = this.raw(path); return Array.isArray(v) ? v[k % v.length] : v; },
  pickFields(o) { return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])); },
};

/** 팁 목록: [{title, text}] (칸 값이 배열이면 하나 고름). 목록 자체가 변형 여러 벌이면 한 벌 고름 */
function tipsOf(R, path) {
  let v = R.raw(path);
  if (!Array.isArray(v) || !v.length) return null;
  if (Array.isArray(v[0])) v = R.pick ? R.pick(v, path.join('.')) : v[0];
  return v.filter((t) => t && typeof t === 'object').map((t, i) => R.pickFields(t, `${path.join('.')}.${i}`));
}

function strengthPair(sA, sB, R) {
  const a = sA.strength, b = sB.strength;
  const rank = { 신강: 0, 중화: 1, 신약: 2 };
  if (a === b) {
    const key = `${a}+${b}`;
    return { text: R.str(['STRENGTH_PAIR', key, 'text']), care: R.str(['STRENGTH_PAIR', key, 'care']) };
  }
  const [hi, lo] = rank[a] < rank[b] ? ['A', 'B'] : ['B', 'A'];
  const [sh, sl] = hi === 'A' ? [a, b] : [b, a];
  const key = `${sh}+${sl}`;
  const roleHi = sh === '신강' ? 'S' : 'M';
  const roleLo = sl === '신약' ? 'W' : 'M';
  const map = { [roleHi]: hi, [roleLo]: lo };
  return { text: swap(R.str(['STRENGTH_PAIR', key, 'text']), map), care: swap(R.str(['STRENGTH_PAIR', key, 'care']), map) };
}

function parts(sA, sB, c, R) {
  const dm = c.dayMaster;
  const out = { relText: '', relCare: '', hapText: '', oneTail: '', good: [], care: [] };
  const dirMap = dm.dir === 'A→B' ? { X: 'A', Y: 'B' } : { X: 'B', Y: 'A' };
  if (dm.type === '상생') {
    const giverEl = dm.dir === 'A→B' ? sA.dayElement : sB.dayElement;
    out.relText = swap(R.str(['GEN_TEXT', giverEl]), dirMap);
    out.relCare = swap(R.str(['GEN_CARE']), dirMap);
    out.oneTail = swap(R.str(['ONE_GEN']), dirMap);
    out.good.push(swap(R.str(['GOOD_GEN']), dirMap));
  } else if (dm.type === '상극') {
    const ctrlEl = dm.dir === 'A→B' ? sA.dayElement : sB.dayElement;
    out.relText = swap(R.str(['CTRL_TEXT', ctrlEl]), dirMap);
    out.relCare = swap(R.str(['CTRL_CARE', ctrlEl]), dirMap);
    out.oneTail = swap(R.str(['ONE_CTRL']), dirMap);
    out.care.push(out.relCare);
  } else {
    out.relText = R.str(['BIHWA', sA.dayElement, 'text']);
    out.relCare = R.str(['BIHWA', sA.dayElement, 'care']);
    out.oneTail = R.str(['ONE_BIHWA']);
    out.good.push(R.str(['GOOD_BIHWA']));
    out.care.push(out.relCare);
  }
  if (dm.hap) {
    out.hapText = R.str(['HAP', dm.hapKey]) + (dm.type === '상극' ? ` ${R.str(['HAP_CTRL_TAIL'])}` : '');
    out.oneTail = R.str(['ONE_HAP']);
    out.good.unshift(R.str(['GOOD_HAP']));
    if (dm.type === '상극') out.care = out.care.filter((x) => x !== out.relCare);
  }
  return out;
}

// '진(辰)과 해(亥)로' / '둘 다 자(子)예요' 처럼 조사까지 붙여 넣는다
function zhiVars(a, b) {
  const ka = ZHI_KO[a] || '', kb = ZHI_KO[b] || '';
  const zz = `${zhiName(a)}${jo(ka, '과')} ${zhiName(b)}${jo(kb, '으로')}`;
  const zs = `${zhiName(a)}${jo(ka, '이에요')}`;
  return (t) => sub(t, { zz, zs });
}

/**
 * 관계 보고서 통합 탭용: { oneLiner, good:[], care:[], tone }
 * @param R 문구 찾기 도구(pairCopy.sajuCopy). 없으면 공통 원본.
 */
const GK = { 甲: '갑', 乙: '을', 丙: '병', 丁: '정', 戊: '무', 己: '기', 庚: '경', 辛: '신', 壬: '임', 癸: '계' };
const ZK = { 子: '자', 丑: '축', 寅: '인', 卯: '묘', 辰: '진', 巳: '사', 午: '오', 未: '미', 申: '신', 酉: '유', 戌: '술', 亥: '해' };
/** 일주 이름 '병자일주 · ' (일지가 없으면 빈 문자열) */
const ilju = (s) => (s && GK[s.dayGan] && ZK[s.dayZhi] ? `${GK[s.dayGan]}${ZK[s.dayZhi]}일주 · ` : '');

export function buildPairSnippets(sA, sB, c, R = BASE_R) {
  const p = parts(sA, sB, c, R);
  const zd = zhiVars(sA.dayZhi, sB.dayZhi);
  const zy = (t) => sub(t, { za: sA.zodiac, zb: sB.zodiac });
  const oneLiner = `${sub(R.str(['ONE_LINER']), { ia: dayImage(sA), ib: dayImage(sB) })} ${p.oneTail}`;
  const good = [...p.good];
  const care = [...p.care];
  const dzKey = c.dayZhi.type ?? 'null';
  const zrKey = c.zodiac.type ?? 'null';
  const dzGood = R.str(['DAYZHI', dzKey, 'good']);
  const dzCare = R.str(['DAYZHI', dzKey, 'care']);
  if (dzGood) good.push(zd(dzGood));
  if (dzCare) care.push(zd(dzCare));
  const zrGood = R.str(['ZODIAC_REL', zrKey, 'good']);
  const zrCare = R.str(['ZODIAC_REL', zrKey, 'care']);
  if (zrGood) good.push(zy(zrGood));
  if (zrCare) care.push(zy(zrCare));
  // 보완이 둘이면 서로 다른 변형으로 (같은 꼬리 문장이 두 번 나오지 않게)
  c.complement.slice(0, 2).forEach((cm, i) => {
    good.push(sub(swap(R.nth(['COMPLEMENT_SHORT'], i), cm.giver === 'A' ? { X: 'A', Y: 'B' } : { X: 'B', Y: 'A' }), { el: EL_THING[cm.element] }));
  });
  const sp = strengthPair(sA, sB, R);
  if (sp.care) care.push(sp.care);
  if (c.dayMaster.type === '상생' && care.length === 0) care.push(p.relCare);
  // 좋은 점이 하나도 없으면, 부딪히는 관계를 '서로를 깨우는 자극' 쪽에서 한 번 더 읽어 준다
  if (good.length === 0) {
    const map = c.dayMaster.dir === 'A→B' ? { X: 'A', Y: 'B' } : { X: 'B', Y: 'A' };
    if (c.dayMaster.type === '상극') good.push(swap(R.str(['FALLBACK_CTRL']), map));
    else if (c.dayZhi.type === '충') good.push(R.str(['FALLBACK_CHUNG']));
    else if (c.dayZhi.type === '원진' || c.zodiac.type === '원진') good.push(R.str(['FALLBACK_WONJIN']));
    else good.push(R.str(['FALLBACK_NONE']));
  }
  // 좋은 점·조심할 점 사이에서 문장 하나라도 겹치는 항목은 뒤엣것을 뺀다
  const seen = new Set(sentencesOf(oneLiner));
  const uniq = (list) => list.filter((t) => {
    const ss = sentencesOf(t);
    if (ss.some((x) => seen.has(x))) return false;
    ss.forEach((x) => seen.add(x));
    return true;
  });
  const g = uniq(good);
  const cr = uniq(care);
  return { oneLiner, good: (g.length ? g : good.slice(0, 1)).slice(0, 4), care: cr.slice(0, 3), tone: c.tone };
}

export function buildPairSections(sA, sB, c, R = BASE_R) {
  const p = parts(sA, sB, c, R);
  const snip = buildPairSnippets(sA, sB, c, R);
  const dmA = DAY_MASTERS[sA.dayGan], dmB = DAY_MASTERS[sB.dayGan];
  const sections = [];

  // ① 두 일간의 만남
  const b1 = [
    { type: 'lead', text: snip.oneLiner },
    { type: 'kv', items: [{ k: '{A}', v: `${dmA.name} · ${ilju(sA)}${dayImage(sA)}` }, { k: '{B}', v: `${dmB.name} · ${ilju(sB)}${dayImage(sB)}` }] },
  ];
  if (p.hapText) b1.push({ type: 'callout', tone: 'fun', text: p.hapText });
  b1.push({ type: 'p', text: p.relText });
  b1.push({ type: 'list', style: 'tip', items: [{ title: R.str(['TIP_TITLE']), text: p.relCare }] });
  sections.push({ id: 'sp-daymaster', title: '두 일간의 만남', emoji: '🌗', subtitle: R.str(['TONE_LINE', c.tone]), blocks: b1 });

  // ② 생활 리듬(일지)과 띠
  const zd = zhiVars(sA.dayZhi, sB.dayZhi);
  const zy = (t) => sub(t, { za: sA.zodiac, zb: sB.zodiac });
  const dzKey = c.dayZhi.type ?? 'null';
  const zrKey = c.zodiac.type ?? 'null';
  const b2 = [{ type: 'p', text: zd(R.str(['DAYZHI', dzKey, 'text'])) }];
  const tips = tipsOf(R, ['DAYZHI', dzKey, 'tips']);
  if (tips && tips.length) b2.push({ type: 'list', style: 'tip', items: tips.map((t) => ({ title: zd(t.title || ''), text: zd(t.text || '') })) });
  b2.push({ type: 'p', text: zy(R.str(['ZODIAC_REL', zrKey, 'text'])) });
  sections.push({ id: 'sp-zhi', title: '생활 리듬과 띠', emoji: '🔗', subtitle: '일지(태어난 날의 지지)와 띠(태어난 해의 지지)를 봤어요.', blocks: b2 });

  // ③ 서로 채워 주는 기운
  const order = ['목', '화', '토', '금', '수'];
  const b3 = [{
    type: 'kv',
    items: order.map((e) => ({ k: `${e}(${EL_HANJA[e]}) ${EL_THING[e]}`, v: `{A} ${sA.elements?.[e] ?? 0}% · {B} ${sB.elements?.[e] ?? 0}%` })),
  }];
  const used = new Set();
  for (const cm of c.complement) {
    b3.push({ type: 'p', text: sub(swap(R.str(['COMPLEMENT', cm.element]), cm.giver === 'A' ? { X: 'A', Y: 'B' } : { X: 'B', Y: 'A' }), { el: EL_THING[cm.element] }) });
    used.add(`${cm.giver}${cm.element}`);
  }
  // 일간 오행 자체가 상대에게 모자란 기운일 때
  const gifts = [];
  if ((sB.lack || []).includes(sA.dayElement) && !used.has(`A${sA.dayElement}`)) gifts.push(['A', 'B', sA.dayElement]);
  if ((sA.lack || []).includes(sB.dayElement) && !used.has(`B${sB.dayElement}`)) gifts.push(['B', 'A', sB.dayElement]);
  for (const [g, r, e] of gifts) {
    b3.push({ type: 'p', text: sub(swap(R.str(['DAYGIFT'], e), { X: g, Y: r }), { el: EL_THING[e] }) });
  }
  if (c.complement.length === 0 && gifts.length === 0) {
    const diff = order.reduce((a, e) => a + Math.abs((sA.elements?.[e] || 0) - (sB.elements?.[e] || 0)), 0);
    b3.push({ type: 'p', text: diff <= 30 ? R.str(['EL_SIMILAR']) : R.str(['EL_DIFFERENT']) });
  }
  sections.push({ id: 'sp-elements', title: '서로 채워 주는 기운', emoji: '🧩', blocks: b3 });

  // ④ 힘의 크기
  const sp = strengthPair(sA, sB, R);
  sections.push({ id: 'sp-strength', title: '힘의 크기', emoji: '⚖️', subtitle: '신강·중화·신약은 일간이 얼마나 도움을 받고 있는지를 뜻해요.', blocks: [{ type: 'p', text: sp.text }] });

  // ⑤ 정리 — 위 네 섹션에서 이미 보여 준 문장은 다시 넣지 않는다(문장 하나라도 겹치면 그 항목은 뺀다)
  const shown = new Set();
  for (const sec of sections) for (const t of textsOf(sec.blocks)) for (const x of sentencesOf(t)) shown.add(x);
  const fresh = (list) => {
    const out = [];
    for (const t of list) {
      const ss = sentencesOf(t);
      if (ss.some((x) => shown.has(x))) continue;
      ss.forEach((x) => shown.add(x));
      out.push(t);
    }
    return out;
  };
  const restGood = fresh(snip.good);
  const restCare = fresh(snip.care);
  const b5 = [];
  if (restGood.length) b5.push({ type: 'list', style: 'good', items: restGood.map((t) => ({ text: t })) });
  if (restCare.length) b5.push({ type: 'list', style: 'warn', items: restCare.map((t) => ({ text: t })) });
  if (!b5.length) b5.push({ type: 'p', text: R.str(['TIPS_ALL_SHOWN']) });
  b5.push({ type: 'callout', tone: 'info', text: R.str(['NOTE_CALLOUT']) });
  sections.push({ id: 'sp-tips', title: '사주가 건네는 한마디', emoji: '💡', blocks: b5 });
  return sections;
}

// 블록 안의 보이는 글(kv 사실 표기는 빼고)
function textsOf(blocks) {
  const out = [];
  for (const b of blocks || []) {
    if (b.type === 'kv') continue;
    if (typeof b.text === 'string') out.push(b.text);
    if (Array.isArray(b.items)) for (const it of b.items) if (it && typeof it.text === 'string') out.push(it.text);
  }
  return out;
}
/** 문장 단위로 쪼개기 (12자 미만 조각은 겹쳐도 눈에 안 띄니 뺀다) */
export function sentencesOf(t) {
  return String(t || '').replace(/\*\*/g, '').split(/(?<=[.?!])\s+/).map((x) => x.trim()).filter((x) => x.length >= 12);
}
