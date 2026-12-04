// 파이어베이스 연결 정보 — 모둠결은 결과 같은 프로젝트(gyeol-403a4)를 쓰고, 컬렉션은 modum_ 로 시작해요.
// 비워 두면 '로컬 미리보기 모드'로 동작해요(이 기기 브라우저 안에만 저장, 남과 공유 안 됨).
// 채우는 법(README.md 1단계): 파이어베이스 콘솔에서 웹 앱을 추가하면 나오는
//   const firebaseConfig = { apiKey: "...", authDomain: "...", projectId: "...", ... };
// 덩어리를 통째로 복사해서 아래 const firebaseConfig = { ... }; 부분을 바꿔 붙여 넣으면 돼요.
// apiKey는 원래 웹페이지에 드러나도 되는 값이에요. 안전은 보안 규칙(firebase/firestore.rules)이 지켜요.

const firebaseConfig = {
  apiKey: "AIzaSyDrm4FRtN-WWRdm6HxW_-bwWkZ4rxLndG8",
  authDomain: "gyeol-403a4.firebaseapp.com",
  projectId: "gyeol-403a4",
  storageBucket: "gyeol-403a4.firebasestorage.app",
  messagingSenderId: "440954362949",
  appId: "1:440954362949:web:b12d4727ba0cfee4efd72c"
};

// 결 AI 중계 서버(결 3.7): 운영자 키는 이 서버에만 있다. 비워 두면 예전처럼 사람마다 이 기기에 키를 넣는 방식
const aiServer = 'https://gyeol-ai.3-34-169-45.sslip.io';

export const CONFIG = { firebase: firebaseConfig, aiServer };
