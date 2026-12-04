// 모둠결 전용 — 결 카드 계산 판(CARD_V)과 조 짜기 점수(dims) 세대의 짝.
// 조 짜기는 dims·attach만 쓴다(문항 응답에서만 나옴, 사주 없음). 판이 올라도 dims 계산이 같으면 세대가 같다.
// 결을 가져올 때(tools/sync_from_gyeol.py) 모르는 판 번호가 있으면 멈춘다 → 점수 계산이 바뀌었는지 보고 여기에 적는다.
export const DIMS_GEN = { 1: 1, 2: 1, 3: 1 }; // 3: 공개 사주에 용신 오행만 더함(점수 계산 같음, 결 3.6)
export const dimsGen = (card) => DIMS_GEN[(card && card.v) || 1] || 0;
