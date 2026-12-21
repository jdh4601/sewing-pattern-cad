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

is_up() { curl -fsS -o /dev/null --max-time 1 "$1"; }

cd "$REPO"
if [ ! -f dist/index.html ]; then
  npm run build >"$LOGS/build.log" 2>&1
fi

if ! is_up "http://localhost:$APP_PORT/"; then
  nohup node node_modules/vite/bin/vite.js preview --port "$APP_PORT" --strictPort \
    >"$LOGS/editor.log" 2>&1 &
fi

TOKEN=""
if is_up "http://127.0.0.1:$BRIDGE_PORT/health" && [ -f "$STATE/bridge.token" ]; then
  TOKEN="$(cat "$STATE/bridge.token")"
else
  if [ -f "$STATE/bridge.pid" ]; then kill "$(cat "$STATE/bridge.pid")" 2>/dev/null || true; fi
  : >"$LOGS/bridge.log"
  chmod 600 "$LOGS/bridge.log"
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

for _ in $(seq 1 50); do is_up "http://localhost:$APP_PORT/" && break; sleep 0.1; done

URL="http://localhost:$APP_PORT/"
if [ -n "$TOKEN" ]; then
  URL="${URL}#bridge-token=${TOKEN}&bridge-url=http%3A%2F%2F127.0.0.1%3A${BRIDGE_PORT}"
fi
open -na "Google Chrome" --args --app="$URL"
