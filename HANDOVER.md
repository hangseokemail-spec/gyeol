# 결·모둠결 인수 카드 — 마지막 갱신 2026-12-05 07:00 (계정 B)

## 한 줄
결 = 사주·16유형 성향·심리검사를 묶어 나·관계·모임을 읽는 웹앱(아는 사람끼리 링크 공유). 모둠결 = 같은 저장소 `modum/`의 학교판(선생님 조 편성). 결 3.9(해석 먼저·근거는 접기)·모둠결 2.4.3까지 배포됨.

## 지금 상태
- 버전·주소: 결 3.9 https://hangseokemail-spec.github.io/gyeol/ (seoks.app/gyeol로도 씀) · 모둠결 2.4.3 https://hangseokemail-spec.github.io/gyeol/modum/
- 마지막으로 한 일: 맨 위 '미래 엿보기' 탭(오늘·이번 주·이번 달 달력·2027년 총평, 맞춤 질문 5문항 → `raw.future`에 저장). 첫 화면 오늘의 결도 같은 엔진. 그 앞(같은 날) 3.7 운영자 키 AI 중계 서버, 3.6.2 늘 밝은 화면, 3.7.1 스크립트 지문(import map).
- 하다 만 일: 없음.
- 알려진 문제·결정 대기: ① 토정비결은 144괘 한문 원문 + 결이 쓴 풀이까지 들어감. 월별 구절은 원문에 없어 없음 ② 조후 표(궁통보감) 단순화 ③ AI 중계 서버는 실제 키로 답 품질 확인이 남음.

## 이어받는 법 (계정 A가 그대로 따라 한다)
1. 이 저장소를 붙인다(add_repo push) → CLAUDE.md(없음) → 이 파일 → README.md(판마다 '3.x' 항목) → docs/ 순서로 읽는다.
2. 본부 편지: 허브 core/signal/gyeol/inbox/(+done/)에서 HQ_NOTES.md의 '마지막으로 읽은 본부 편지' 뒤 것(HQ_NOTES.md가 아직 없으면 inbox 전체).
3. 바로 다음 할 일: 선생님이 미래 엿보기를 써 보고 준 의견 반영(문장 결·달별 효과 체감).

## 꼭 지킬 규칙
- 결 버전을 올리면 모둠결도: `python3 modum/tools/sync_from_gyeol.py` → 점검 → `modum/index.html` 버전 줄 → 커밋, 다음 커밋에 `modum/GYEOL_VERSION`. 파일 지문: `python3 tools/stamp.py`(sync가 같이 돌림).
- 결에만 있는 것(sync SKIP): daily.js, fortune.js, futureDay.js, year2027.js, copy/dailyText.js·futureText.js·yearText.js, preview2027.js 등.
- 보안 규칙은 언제나 합친 `modum/firebase/firestore.rules`를 콘솔에 게시(결 규칙만 올리면 모둠결이 멈춤).
- 로컬 시험은 복사본의 `js/config.js`에서 **줄 맨 앞** `const firebaseConfig = {…};`를 `{}`로 바꿔 로컬 미리보기 모드로(주석 줄에 걸리면 실제 DB에 씀 — 2026-12-05 실제로 겪음).
- 풀이 원칙(선생님 2026-12-05): 화면에는 나에게 무슨 뜻인지·무엇을 할지를 쉬운 말로 먼저, 괘·간지·십성·근거는 맨 아래 접기(`fold`)로.
- 화면 맨 아래 버전 표시를 판마다 올린다. 문구 원칙은 docs/README.md 요점과 `docs/결-설계-규격` 요점.

## 자원 (값은 절대 쓰지 않는다 — 이름만)
- 서버: AWS Lightsail Ubuntu-2gb, `/opt/gyeol-ai/`(중계 서버), systemd `gyeol-ai.service`, 포트 127.0.0.1:8820, Caddy 블록 gyeol-ai.3-34-169-45.sslip.io. 키는 `/opt/gyeol-ai/data/secret.json`, 운영자 uid는 서버 env `OWNER_UIDS`.
- 키 이름: Anthropic API 키(중계 서버 설정 화면으로 넣음), 파이어베이스 웹 설정(공개용, js/config.js)
- 외부 서비스: 파이어베이스 프로젝트 gyeol-403a4(결 `profiles/raw/rooms/accounts`, 모둠결 `modum_*`)
- 그림·음악: 공용 자료실 [결] — img/hanji-light.jpg·hanji-dark.jpg, og.jpg, modum/img/board.jpg, modum/og.jpg(힉스필드)
- 연결한 커넥터·로그인: 힉스필드(그림), 내장 브라우저의 파이어베이스 콘솔 로그인(규칙 게시용)

## 계정 B에만 있는 것 (A로 옮길 때 다시 만들어야 함)
- 예약 작업·루틴: 없음
- 프로젝트 지침 칸: 비어 있음 — docs/b-project-instructions.md
- 프로젝트 문서: docs/에 복사(결-3.8-미래엿보기, 결-3.6-깊은풀이, 결-AI-풀이, 설계 규격·모둠결 계획서 요점). 원본은 claude.ai 프로젝트 「결」, 큰 인수인계서·스냅샷은 드라이브 `AI/결`.
- 이 앱용 스킬: 없음

## 지난 기록
- 2026-12-05 07:00 결 3.9 해석 먼저·근거는 접기(깊은 풀이·미래 엿보기·2027), 모둠결 2.4.3
- 2026-12-05 06:45 결 3.8.2 토정비결 144괘 한문 원문(낭월명리학당 정리본)·결의 독음·풀이
- 2026-12-05 06:20 결 3.8.1 토정비결 태세수·일진수 바로잡음(중천수), 공개 예 3개 일치
- 2026-12-05 결 3.8 미래 엿보기·맞춤 질문 / 3.7.1 스크립트 지문 / 3.7 운영자 키 AI 중계 서버 / 3.6.1~3.6.2 밝은 화면·가독성
- 2026-12-04 결 3.6 깊은 풀이·오늘의 결·내 상황 물어보기, 모둠결 2.3
- 2026-11-27 결 3.4 AI 풀이(선택), 3.5 힉스필드 그림
- 2026-11-23 모둠결 2.0~2.0.1 학생 명부·모임·조 편성
- 2026-11-22 결 3.0~3.3(사주 전수 조사), 모둠결 1.0~1.2
