// 파이어베이스 연결 정보
// 비워 두면 '로컬 미리보기 모드'로 동작해요(이 기기 브라우저 안에만 저장, 남과 공유 안 됨).
// 모둠결 파이어베이스 프로젝트를 만들고 웹 앱을 추가하면 나오는
//   const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };
// 덩어리를 통째로 복사해서 아래 const firebaseConfig = {}; 부분을 바꿔 붙여 넣으면 돼요.
// (결의 gyeol-403a4 프로젝트와는 따로 씁니다.)

const firebaseConfig = {};

export const CONFIG = { firebase: firebaseConfig };
