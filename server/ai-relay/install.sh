#!/usr/bin/env bash
# 결 AI 중계 서버 설치 1단계: 파일 두기 → 서비스 등록·시작 → /health 확인
# 쓰는 법: sudo OWNER_UIDS=uid1[,uid2] bash install.sh   (server.mjs, gyeol-ai*.service·.path가 같은 폴더에 있어야 함)
# 다시 올리기(업데이트)에도 그대로 쓴다 — env·data는 건드리지 않고 server.mjs·유닛만 바꾼 뒤 다시 켠다. 포트 검사는 처음 설치 때만.
set -euo pipefail
APP=gyeol-ai; PORT=8820; DIR=/opt/$APP
command -v node >/dev/null || { echo "node 없음"; exit 1; }
node -e 'process.exit(+process.versions.node.split(".")[0] >= 18 ? 0 : 1)' || { echo "node 18 이상 필요: $(node -v)"; exit 1; }
if [ ! -f $DIR/server.mjs ] && ss -tln | grep -q ":$PORT "; then echo "포트 $PORT 이미 사용 중"; ss -tlnp | grep ":$PORT "; exit 1; fi
mkdir -p $DIR/data/cache
install -m 0644 server.mjs $DIR/server.mjs
if [ ! -f $DIR/env ]; then
  printf 'PORT=%s\nHOST=127.0.0.1\nDATA_DIR=%s/data\nFIREBASE_PROJECT=gyeol-403a4\nALLOW_ORIGINS=https://hangseokemail-spec.github.io,https://seoks.app\nOWNER_UIDS=%s\n' "$PORT" "$DIR" "${OWNER_UIDS:-}" > $DIR/env
fi
chown -R www-data:www-data $DIR/data; chmod 0750 $DIR/data; chmod 0640 $DIR/env; chown root:www-data $DIR/env
install -m 0644 gyeol-ai.service /etc/systemd/system/$APP.service
install -m 0644 gyeol-ai-keys.path /etc/systemd/system/$APP-keys.path
install -m 0644 gyeol-ai-keys.service /etc/systemd/system/$APP-keys.service
systemctl daemon-reload
systemctl enable --now $APP-keys.path
systemctl enable $APP; systemctl restart $APP
sleep 2
systemctl is-active $APP && curl -fsS http://127.0.0.1:$PORT/health && echo && echo INSTALL_OK
