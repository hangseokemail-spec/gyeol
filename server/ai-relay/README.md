# 결 AI 중계 서버 (결 3.7 · 모둠결 2.4)

서버 공용 Anthropic 키(전략실 관리, `/etc/seoks/secrets.env`의 `ANTHROPIC_API_KEY`·`ANTHROPIC_API_KEY_B`)로 결·모둠결 사용자 모두에게 AI 풀이를 해 주는 작은 Node 서버. 키는 서버 `data/secret.json`(권한 600)에만 있고 웹페이지에는 없다.

- 주소: https://gyeol-ai.3-34-169-45.sslip.io (AWS Lightsail Ubuntu-2gb, 127.0.0.1:8820 → Caddy)
- 설치: `sudo OWNER_UIDS=<운영자 파이어베이스 uid> bash install.sh` → `sudo bash caddy-add.sh`
- 설정 파일 `/opt/gyeol-ai/env`: OWNER_UIDS(쉼표로 여러 개 — 결 계정·모둠결 선생님 계정), ALLOW_ORIGINS(깃허브 페이지·seoks.app)
- 키(2026-12-18부터): 서비스가 켜질 때 `ExecStartPre=+`가 공용 키 두 줄만 `data/keys.env`(600)로 뽑고, `gyeol-ai-keys.path`가 secrets.env 변경을 보고 다시 켠다. 순서 공용 A → 공용 B → 예전 앱 화면 키(`data/secret.json`, 예비). 앞 키가 401·403·429·월 한도·잔액 부족이면 다음 키. 한도 초과는 `quota`(503)로 알림
- 결의 길(2026-12-30부터): `app: 'gyeol'`인 요청은 늘 오퍼스. 운영자 본인은 `data/desk.token`이 있으면 `DESK_URL`(운영자 컴퓨터의 구독), 아니면 `GYEOL_GATE_URL`(서버 AI 통로), 통로가 꺼졌을 때만 위의 공용 키. 풀이를 파일로 남기지 않는다. 모둠결은 그대로
- 시험: `node server/ai-relay/test.mjs`
- 모델·켜고 끄기·하루 횟수는 앱에서 운영자 계정으로(결 맨 위 '내 정보' 옆 ⚙️)
- 경로: GET /api/status · POST /api/ask(로그인 토큰 필수, SSE 그대로 흘려보냄) · GET/POST /api/admin, POST /api/admin/test(운영자만) · GET /health
- 로그인 확인: 파이어베이스 ID 토큰 서명을 구글 공개 인증서로 직접 검증(aud·iss = gyeol-403a4)
- 비용 지킴: 한 사람당 하루 횟수, 하루 전체 횟수, 동시 6건, 같은 풀이 저장(data/cache, 최대 4,000개), 결과 무관한 요청 거절 규칙
- 되돌리기: `sudo systemctl disable --now gyeol-ai`, Caddyfile은 `/etc/caddy/Caddyfile.bak-before-gyeol-ai` 복원 후 validate → reload
