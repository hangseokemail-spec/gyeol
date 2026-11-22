// 모둠결 — 결 원본 문구(복사본)를 고등학생·학교 친구판으로 바꿔 끼우는 층.
// app.js가 가장 먼저 불러온다. 보고서 모듈(reportSelf, reportPair, reportGroup)보다 먼저 실행돼야
// 처음 만들어 두는 후보 묶음(reportSelf의 RULESET 등)에 바뀐 문구가 들어간다.
//
// 하는 일
//  1) 어른 생활 표현(직장·회식·연애·결혼·살림 등)이 든 변형은 다른 변형이 남아 있을 때만 뺀다(prune).
//  2) 변형이 하나뿐이거나 다 걸리는 자리는 손으로 고친 학교 문장으로 바꾼다(FIX: 조각 → 새 조각).
//  3) 관계는 '학교 친구' 하나: 친구 장면·약속·안내 문장을 학교 장면(classmate.js)으로 바꾸고, 결 지도에 학교 한 줄을 더한다.
//  4) 학생판 개인 보고서: '작은 실험(일할 때)'·한 줄 소개·설명서 안내 등을 학교 장면으로.
//  5) 문항 몇 개를 학교 장면으로(문항 아이디·채점 방향은 그대로).
// 결 원본을 다시 복사해 와도 이 층이 그대로 다시 씌워진다. FIX 조각이 원본에서 사라지면 check()가 알려 준다.

import { RULES } from '../copy/selfRules.js';
import { VARIANTS } from '../copy/selfVariants.js';
import { MORE as MORE_1 } from '../copy/selfVariants/part1.js';
import { MORE as MORE_2 } from '../copy/selfVariants/part2.js';
import { MORE as MORE_3 } from '../copy/selfVariants/part3.js';
import { MORE as MORE_4 } from '../copy/selfVariants/part4.js';
import * as SELF_MORE from '../copy/selfMore.js';
import * as SELF_WORDS from '../copy/selfWords.js';
import { FIXED } from '../copy/selfFixed.js';
import * as LENS from '../copy/lensText.js';
import { TYPE16 } from '../copy/type16.js';
import * as SAJU_TEXT from '../copy/sajuText.js';
import { SAJU_MORE } from '../copy/sajuMore.js';
import FRIEND from '../copy/pairModes/friend.js';
import S_FRIEND from '../copy/pairModes/saju/friend.js';
import * as PAIR_TEXT from '../copy/pairText.js';
import * as PAIR_CHEM from '../copy/pairChem.js';
import { SCENES, SCENE_INTRO } from '../copy/pairScenes.js';
import * as SAJU_PAIR from '../copy/sajuPairText.js';
import { ITEMS } from '../questions.js';
import * as CM from './classmate.js';
import { TRY_WORK, TAGLINE_SCHOOL, MANUAL_SUBTITLE } from './schoolSelf.js';

// ───────────── 어른 생활 표현 찾기 (뒤돌아보기 정규식은 오래된 사파리에서 안 돼서 앞 글자를 직접 본다)
const ADULT = /회사|직장|상사|팀장|부장님|과장님|출근|퇴근|야근|연봉|월급|이직|퇴사|입사|재테크|투자|대출|적금|주식|전세|월세|카드값|거래처|결재|출장|연차|사무실|동료|직원|업무|승진|명함|클라이언트|매니저|부하 직원|회식|술자리|술잔|술 한|맥주|와인|소주|결혼|연애|애인|배우자|남편|아내|연인|데이트|신혼|시댁|처가|육아|자녀|휴가|은퇴|노후|커리어|살림|경조사/g;
const HANGUL = /[가-힣]/;
export function adultish(s) {
  if (typeof s !== 'string') return false;
  ADULT.lastIndex = 0;
  let m;
  while ((m = ADULT.exec(s))) {
    const prev = s[m.index - 1] || '';
    if (m[0] === '아내' && HANGUL.test(prev)) continue;   // 찾아내·쏟아내
    if (m[0] === '처가' && prev === '상') continue;        // 상처가
    if (m[0] === '명함' && prev === '분') continue;        // 분명함
    if (m[0] === '자녀' && prev === '여') continue;
    return true;
  }
  return false;
}

// ───────────── 손으로 고친 조각 (원문 조각 → 학교판 조각)
const FIX = [
  ['당일 약속 취소, 갑자기 바뀐 회의 시간처럼', '당일 약속 취소, 갑자기 바뀐 수행평가 날짜처럼'],
  ['이사와 이직이 같이 오면 버거워요', '새 학년, 새 반, 새 동아리가 한꺼번에 오면 버거워요'],
  ['근거 없이 감정만 오가는 회의나', '근거 없이 감정만 오가는 토론이나'],
  ['회의를 결론까지 끌고 가는 기관차', '조 회의를 결론까지 끌고 가는 기관차'],
  ['회의에서 빙빙 돌려 말하기', '조 회의에서 빙빙 돌려 말하기'],
  ['회의 막바지에', '조 회의 막바지에'],
  ['초등학교 친구, 첫 직장 동료와 아직도 연락해요', '초등학교 친구와 아직도 연락하고, 학년이 바뀌어도 예전 반 친구를 챙겨요'],
  ['출장이나 단체 여행처럼 하루 종일 사람과 붙어 있으면 사흘째부터 말수가 줄어요', '수학여행이나 수련회처럼 하루 종일 사람과 붙어 있으면 둘째 날부터 말수가 줄어요'],
  ['짧게 끝난 회의, 정리된 결론', '짧게 끝난 조 회의, 정리된 결론'],
  ['모임 살림꾼', '우리 반 분위기 지킴이'],
  ['아무도 손 안 드는 회의에서', '아무도 손 안 드는 토론 시간에'],
  ['살림 솜씨', '챙김 솜씨'],
  ['냉장고 유통기한부터 노후 계획까지', '내일 준비물부터 몇 년 뒤 진로까지'],
  ['질질 끄는 회의를 끝내는', '질질 끄는 조 회의를 끝내는'],
  ['회의가 꽉 막혔을 때', '조 회의가 꽉 막혔을 때'],
  ['이사, 이직, 전학처럼', '이사, 전학, 새 학년 반 배정처럼'],
  ['손이 야무지고 살림 감각이 좋아요', '손이 야무지고 살뜰히 챙기는 감각이 좋아요'],
  ['살림꾼 같은 사람이에요', '든든한 일꾼 같은 사람이에요'],
  ['친구나 동료와 나란히 달릴 때', '친구들과 나란히 달릴 때'],
  ['함께 가는 동료를 잘 고르면', '함께 가는 친구를 잘 고르면'],
  ['친구나 동료와 돈이 얽히는 일은 작은 금액이라도 기록을 남겨 두세요.', '친구와 돈이 얽히는 일은 매점 값처럼 작은 금액이라도 그날 바로 정리해 두세요.'],
  ['일의 결과와 살림의 규모가 커지면서 관리할 것도 늘어나요', '맡는 일과 해낸 결과가 커지면서 챙길 것도 늘어나요'],
  ['돈과 시간을 꼼꼼히 챙길수록', '시간과 용돈을 꼼꼼히 챙길수록'],
  ['단골집 사장님이 둘을 같이 기억해요', '자주 가는 분식집에서 둘의 주문을 같이 기억해요'],
  ['경조사 소식이 돌면 봉투와 인사말이 이미 준비돼 있는 사람', '친구 생일이 다가오면 롤링페이퍼와 축하 문구가 이미 준비돼 있는 사람'],
  ['이직이나 공부 같은 큰 결정도', '진로나 공부 같은 큰 결정도'],
  ['1년 → 분기 → 월 → 주.', '1년 → 학기 → 월 → 주.'],
  ['분기에 한 번, 굵직하게.', '학기마다 한 번, 굵직하게.'],
  ['극단적인 유행 다이어트나 무리한 운동에', '유행하는 극단적인 건강 비법이나 무리한 운동에'],
  ['무거운 고백보다', '무거운 말보다'],
  ['큰 고백보다', '거창한 말보다'],
  ['작은 고백 하나가', '그 작은 이야기 하나가'],
];
// 낱말 바꾸기: 받침 모양이 같은 말로만 바꿔서 조사가 그대로 맞게(동료↔친구, 업무↔과제, 회의실↔교실, 야근↔밤샘, 기획서↔발표 자료)
const WORDS = [['회의실', '교실'], ['동료', '친구'], ['업무', '과제'], ['야근', '밤샘'], ['기획서', '발표 자료']];
FIX.push(
  ['발표, 섭외, 거래처 첫인사처럼', '발표, 인터뷰, 새 친구와의 첫인사처럼'],
  ['재택이나 독립 업무처럼 자율이 큰 일에서', '혼자 하는 탐구나 자율 과제처럼 스스로 정할 게 많은 일에서'],
  ['살림과 자원을 굴리는 일', '시간과 재료를 알뜰하게 굴리는 일'],
);
const FIX_EXACT = new Map([]);
FIX.push(['작은 고백|', '작은 표현|']);
// 문항: 학교 장면으로(같은 축·같은 방향)
const ITEM_FIX = [
  ['장 보러 가기 전에 살 것 목록부터 적어요.', '시험 기간이 시작되면 과목별 공부 순서부터 적어요.'],
  ['여행은 숙소만 잡고 나머지는 가서 정하는 게 좋아요.', '체험학습 자유 시간엔 가서 마음 가는 대로 다니는 게 좋아요.'],
  ['여행 가기 전에 시간대별 일정을 짜 두는 편이에요.', '수학여행 가기 전에 시간대별로 할 일을 정해 두는 편이에요.'],
];

const used = new Set();
function fixStr(s) {
  if (typeof s !== 'string') return s;
  if (FIX_EXACT.has(s)) { used.add(`=${s}`); return FIX_EXACT.get(s); }
  let out = s;
  for (const [a, b] of FIX) if (out.includes(a)) { out = out.split(a).join(b); used.add(a); }
  for (const [a, b] of WORDS) if (out.includes(a)) out = out.split(a).join(b);
  return out;
}

// 관계 유형별 묶음에서 친구 아닌 칸은 건드리지 않는다(학교판에선 친구만 쓴다).
const OTHER = new Set(['lover', 'family', 'work', 'mentor']);
const stats = { pruned: 0, fixed: 0, left: [] };
const isSentList = (a) => a.length >= 2 && a.every((x) => typeof x === 'string' && x.length >= 12);

function clean(o, path = '', pairish = false) {
  if (Array.isArray(o)) {
    for (let i = 0; i < o.length; i++) {
      if (typeof o[i] === 'string') { const f = fixStr(o[i]); if (f !== o[i]) { o[i] = f; stats.fixed++; } }
      else clean(o[i], `${path}[${i}]`, pairish);
    }
    if (isSentList(o)) {
      const keep = o.filter((x) => !adultish(x));
      if (keep.length && keep.length < o.length) { stats.pruned += o.length - keep.length; o.splice(0, o.length, ...keep); }
    }
    o.forEach((x, i) => { if (typeof x === "string" && adultish(x)) stats.left.push(`${path}[${i}] | ${x}`); });
    return;
  }
  if (o && typeof o === 'object') {
    for (const k of Object.keys(o)) {
      if (pairish && OTHER.has(k)) continue;   // 관계 묶음 안의 다른 관계 유형 칸은 학교판에서 안 쓴다
      const v = o[k];
      if (typeof v === 'string') {
        const f = fixStr(v);
        if (f !== v) { o[k] = f; stats.fixed++; }
        if (adultish(o[k])) stats.left.push(`${path}.${k} | ${o[k]}`);
      } else clean(v, `${path}.${k}`, pairish);
    }
  }
}

function cleanFriendOnly(o, path) { clean(o, path, true); }

// ───────────── 1·2) 개인 보고서 문구 정리
clean(RULES, 'RULES');
clean(VARIANTS, 'VARIANTS');
[MORE_1, MORE_2, MORE_3, MORE_4].forEach((m, i) => clean(m, `MORE${i + 1}`));
for (const k of ['LEARN', 'BODY', 'BODY_ELEM', 'TRY']) clean(SELF_MORE[k], k);
for (const k of ['TAGLINE', 'TAGLINE_BALANCED', 'TAG', 'INTRO_FRAG', 'METER_NOTE', 'MOOD_FORECAST', 'PLAN_KV', 'MANUAL_KV', 'MIRROR_TEXT']) if (SELF_WORDS[k]) clean(SELF_WORDS[k], k);
clean(FIXED, 'FIXED');
clean(LENS.BIG5, 'BIG5');
clean(LENS.RELATION, 'RELATION');
clean(TYPE16, 'TYPE16');
clean(SAJU_TEXT.DAY_MASTERS, 'DAY_MASTERS');
clean(SAJU_TEXT.ELEMENT_BRIEF, 'ELEMENT_BRIEF');
clean(SAJU_MORE, 'SAJU_MORE');

// ───────────── 3) 학교 친구 관계
clean(FRIEND, 'FRIEND', true);
clean(S_FRIEND, 'S_FRIEND', true);
for (const k of ['NOTES', 'CARE', 'GOOD_COMP', 'GOOD_AMP', 'GOOD_CLOSE', 'GOOD_SECURE', 'GIFTS', 'CODE_OVERLAP', 'CODE_AXIS', 'ATTACH_COMBO', 'ATTACH_SHORT']) if (PAIR_TEXT[k]) clean(PAIR_TEXT[k], `T.${k}`, true);
for (const k of ['PROMISES', 'GIFT_INTRO', 'CHASE_MODE_LINE', 'ATTACH_MODE_LINE', 'MODE_PROMISES']) if (PAIR_TEXT[k]) cleanFriendOnly(PAIR_TEXT[k], `T.${k}`);
if (PAIR_TEXT.MODE_LINES && PAIR_TEXT.MODE_LINES.friend) clean(PAIR_TEXT.MODE_LINES.friend, 'T.MODE_LINES.friend');
if (PAIR_TEXT.SAJU_LINES && PAIR_TEXT.SAJU_LINES.friend) clean(PAIR_TEXT.SAJU_LINES.friend, 'T.SAJU_LINES.friend');
for (const k of ['CHEM', 'COMBO_GAP', 'COMBO_GAP_WHY', 'COMBO_AMP', 'COMBO_AMP_LINE', 'COMBO_CHASE', 'TAGLINES_MORE']) if (PAIR_CHEM[k] && typeof PAIR_CHEM[k] === 'object') cleanFriendOnly(PAIR_CHEM[k], `C.${k}`);
for (const k of Object.keys(SAJU_PAIR)) if (SAJU_PAIR[k] && typeof SAJU_PAIR[k] === 'object') cleanFriendOnly(SAJU_PAIR[k], `SP.${k}`);

// 장면은 통째로 학교 장면으로
for (const [pid, list] of Object.entries(CM.SCENES)) {
  if (SCENES[pid]) SCENES[pid].friend = list.map((s) => ({ ...s }));
}
SCENE_INTRO.friend = CM.LINES.SCENE_INTRO[0];
// 약속도 학교 약속으로(원본 친구 약속과 섞이지 않게 두 군데 다 바꾼다)
for (const [pid, list] of Object.entries(CM.PROMISES)) {
  if (FRIEND.PROMISES) FRIEND.PROMISES[pid] = list.slice();
  if (PAIR_TEXT.PROMISES && PAIR_TEXT.PROMISES[pid]) PAIR_TEXT.PROMISES[pid].friend = list[0];
}
if (PAIR_TEXT.MODE_PROMISES) PAIR_TEXT.MODE_PROMISES.friend = CM.MODE_PROMISES.slice();
if (PAIR_TEXT.MODE_LINES && PAIR_TEXT.MODE_LINES.friend) {
  const ML = PAIR_TEXT.MODE_LINES.friend;
  ML.SCENE_INTRO = CM.LINES.SCENE_INTRO.slice();
  ML.PROMISE_INTRO = CM.LINES.PROMISE_INTRO.slice();
  ML.GIFT_INTRO = CM.LINES.GIFT_INTRO.slice();
  ML.SUMMARY_LINE = CM.LINES.SUMMARY_LINE.slice();
  ML.MODE_PROMISES = CM.MODE_PROMISES.slice();
}
// 결 지도 한 줄: 학교 장면을 맨 앞에 더한다
for (const [dim, pats] of Object.entries(CM.NOTES)) {
  for (const [pat, line] of Object.entries(pats)) {
    const slot = FRIEND.NOTES && FRIEND.NOTES[dim] && FRIEND.NOTES[dim][pat];
    if (!slot) continue;
    const cur = Array.isArray(slot.note) ? slot.note : (slot.note ? [slot.note] : []);
    slot.note = [line, ...cur.filter((x) => x !== line)];
  }
}

// ───────────── 4) 학생판 개인 보고서
if (SELF_MORE.TRY) SELF_MORE.TRY.work = JSON.parse(JSON.stringify(TRY_WORK));
for (const [k, line] of Object.entries(TAGLINE_SCHOOL)) {
  const T = SELF_WORDS.TAGLINE;
  if (!T || !T[k]) continue;
  const cur = Array.isArray(T[k]) ? T[k] : [T[k]];
  T[k] = [line, ...cur];
}
FIXED.manualSubtitle = MANUAL_SUBTITLE.slice();

// ───────────── 5) 문항
for (const it of ITEMS) for (const [a, b] of ITEM_FIX) if (it.text === a) { it.text = b; used.add(a); }

/** 점검용: 바뀐 수, 남은 어른 표현 자리, 원본에서 사라진 고침 조각 */
export function check() {
  const missing = [...FIX.map(([a]) => a), ...[...FIX_EXACT.keys()].map((k) => `=${k}`), ...ITEM_FIX.map(([a]) => a)].filter((a) => !used.has(a));
  return { pruned: stats.pruned, fixed: stats.fixed, left: stats.left.slice(), missing };
}
export const SCHOOL = true;
