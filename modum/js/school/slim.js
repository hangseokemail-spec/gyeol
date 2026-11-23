// 모둠결 전용 — 남에게(선생님 명부·같은 조 친구) 가는 결 카드 사본을 깎는다.
// 사주 공개값 가운데 일간·띠·계절 열 칸만 남긴다. 원본(학생 본인 문서)은 그대로.
// 왜: 일주·오행 수·십신·대운을 함께 두면 같은 해 안에서 생일이 하루로 맞춰진다(실측 100%).
//     이 열 칸만 두면 하루로 맞는 비율 1%, 같은 해 후보 중앙값 6일. 보고서 분량은 개인 95%·친구 관계 98%·조 총평 100%.
// 카드를 명부 줄·조 칸에 쓰는 길은 저장소 계층(mstore.js)에서 이 함수 하나만 거친다.
export const SAJU_KEEP = ['hasTime', 'dayGan', 'dayGanKo', 'dayElement', 'dayYin', 'yearZhi', 'yearZhiKo', 'zodiac', 'season', 'seasonRel'];
// 사본에 있으면 안 되는 사주 칸(시험에서 찾는 이름)
export const SAJU_DROP = ['dayZhi', 'dayZhiKo', 'dayZhiElement', 'elements', 'tenGods', 'tenGodsDetail', 'strength', 'excess', 'lack', 'daewoon', 'traits'];

export function slimCard(card) {
  if (!card || typeof card !== 'object') return null;
  const c = JSON.parse(JSON.stringify(card));
  if (c.saju && typeof c.saju === 'object') {
    const s = {};
    for (const k of SAJU_KEEP) if (k in c.saju) s[k] = c.saju[k];
    c.saju = s;
  }
  c.slim = 1;
  return c;
}
export const slimJson = (card) => (card ? JSON.stringify(slimCard(card)) : '');
