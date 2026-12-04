#!/usr/bin/env bash
# 결 AI 중계 서버 설치 2단계: Caddyfile 백업 → 끝에 블록 추가 → 검사 통과 시 다시 읽기, 실패 시 백업 복원
set -uo pipefail
APP=gyeol-ai; PORT=8820; HOST=$APP.3-34-169-45.sslip.io; CF=/etc/caddy/Caddyfile; BAK=$CF.bak-before-$APP
if grep -q "^$HOST" $CF; then echo "이미 블록 있음"; exit 0; fi
cp $CF $BAK
printf '\n%s {\n\ttls {\n\t\tissuer acme {\n\t\t\tdisable_http_challenge\n\t\t}\n\t}\n\tencode gzip\n\treverse_proxy 127.0.0.1:%s {\n\t\tflush_interval -1\n\t}\n}\n' "$HOST" "$PORT" >> $CF
tail -12 $CF
if caddy validate --config $CF --adapter caddyfile >/tmp/v-$APP.txt 2>&1; then
  systemctl reload caddy && echo RELOAD_OK
else
  echo "검사 실패 → 백업 복원"; tail -3 /tmp/v-$APP.txt; cp $BAK $CF; exit 1
fi
sleep 20
echo "새 주소: $(curl -s -o /dev/null -w '%{http_code}' https://$HOST/health)"
echo "구구탑: $(curl -s -o /dev/null -w '%{http_code}' https://gugutop.seoks.app/) $(curl -s -o /dev/null -w '%{http_code}' https://3-34-169-45.sslip.io/)"
