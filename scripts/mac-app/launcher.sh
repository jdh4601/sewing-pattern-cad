#!/bin/bash
# Launcher baked into sewing-pattern-cad.app by make-mac-app.sh.
# Starts the built editor (vite preview) and the local assist bridge if they
# are not running, then opens the editor in a Chrome app window and hands the
# bridge token over through the URL hash (read once, then cleared by the UI).
set -euo pipefail

REPO="__REPO__"
export PATH="__PATH__:/usr/bin:/bin:/usr/sbin:/sbin"
APP_PORT=4180
BRIDGE_PORT=8787
STATE="$HOME/Library/Application Support/sewing-pattern-cad"
LOGS="$HOME/Library/Logs/sewing-pattern-cad"
mkdir -p "$STATE" "$LOGS"
chmod 700 "$STATE"

# A port counts as ours only if the process listening on it is the one this
# launcher started (PID files below). Otherwise fail closed: never hand the
# bridge token to a page or server we did not start.
listener_pid() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null | head -1; }
owned() { [ -f "$STATE/$2.pid" ] && [ "$(listener_pid "$1")" = "$(cat "$STATE/$2.pid")" ]; }
fail() { osascript -e "display alert \"sewing-pattern-cad\" message \"$1\"" >/dev/null 2>&1 || true; exit 1; }

cd "$REPO"
if [ ! -f dist/index.html ]; then
  npm run build >"$LOGS/build.log" 2>&1
fi

if ! owned "$APP_PORT" editor; then
  [ -n "$(listener_pid "$APP_PORT")" ] && fail "포트 $APP_PORT 를 다른 프로그램이 쓰고 있습니다."
  nohup node node_modules/vite/bin/vite.js preview --port "$APP_PORT" --strictPort --bypass-lock \
    >"$LOGS/editor.log" 2>&1 &
  echo $! >"$STATE/editor.pid"
fi

TOKEN=""
if owned "$BRIDGE_PORT" bridge && [ -f "$STATE/bridge.token" ]; then
  TOKEN="$(cat "$STATE/bridge.token")"
else
  [ -n "$(listener_pid "$BRIDGE_PORT")" ] && fail "포트 $BRIDGE_PORT 를 다른 프로그램이 쓰고 있습니다."
  (umask 077; : >"$LOGS/bridge.log")
  ASSIST_BRIDGE_ORIGINS="http://localhost:$APP_PORT,http://127.0.0.1:$APP_PORT" \
    nohup node bridge/server.ts >"$LOGS/bridge.log" 2>&1 &
  echo $! >"$STATE/bridge.pid"
  for _ in $(seq 1 50); do
    TOKEN="$(sed -n 's/^Token: //p' "$LOGS/bridge.log" | head -1)"
    [ -n "$TOKEN" ] && break
    sleep 0.1
  done
  (umask 077; printf '%s' "$TOKEN" >"$STATE/bridge.token")
fi

for _ in $(seq 1 50); do owned "$APP_PORT" editor && break; sleep 0.1; done
owned "$APP_PORT" editor || fail "편집기를 시작하지 못했습니다. 로그: $LOGS/editor.log"
owned "$BRIDGE_PORT" bridge || TOKEN=""

# The token travels in the URL hash (never sent to the server) and the editor
# clears it on load. It is visible in this user's own process list for the
# moment `open` runs; macOS hides other users' process arguments.
URL="http://localhost:$APP_PORT/"
if [ -n "$TOKEN" ]; then
  URL="${URL}#bridge-token=${TOKEN}&bridge-url=http%3A%2F%2F127.0.0.1%3A${BRIDGE_PORT}"
fi
open -na "Google Chrome" --args --app="$URL"
