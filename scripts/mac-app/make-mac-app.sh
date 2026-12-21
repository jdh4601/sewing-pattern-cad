#!/bin/bash
# Builds ~/Applications/sewing-pattern-cad.app for this checkout (macOS only).
# Usage: scripts/mac-app/make-mac-app.sh [--dock]
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
REPO="$(cd "$HERE/../.." && pwd)"
APP="$HOME/Applications/sewing-pattern-cad.app"
NODE_DIR="$(dirname "$(command -v node)")"
CLAUDE_DIR="$(dirname "$(command -v claude || echo /usr/local/bin/claude)")"

(cd "$REPO" && npm run build >/dev/null)

rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources"
cp "$HERE/AppIcon.icns" "$APP/Contents/Resources/AppIcon.icns"
sed -e "s|__REPO__|$REPO|" -e "s|__PATH__|$NODE_DIR:$CLAUDE_DIR|" \
  "$HERE/launcher.sh" >"$APP/Contents/MacOS/sewing-pattern-cad"
chmod +x "$APP/Contents/MacOS/sewing-pattern-cad"
cat >"$APP/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>sewing-pattern-cad</string>
  <key>CFBundleDisplayName</key><string>Sewing Pattern CAD</string>
  <key>CFBundleIdentifier</key><string>local.sewing-pattern-cad.launcher</string>
  <key>CFBundleExecutable</key><string>sewing-pattern-cad</string>
  <key>CFBundleIconFile</key><string>AppIcon</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleShortVersionString</key><string>0.3</string>
  <key>LSMinimumSystemVersion</key><string>12.0</string>
</dict></plist>
PLIST
touch "$APP"
echo "Built $APP"

if [ "${1:-}" = "--dock" ]; then
  if ! defaults read com.apple.dock persistent-apps | grep -q "sewing-pattern-cad.app"; then
    defaults write com.apple.dock persistent-apps -array-add \
      "<dict><key>tile-data</key><dict><key>file-data</key><dict><key>_CFURLString</key><string>file://$APP/</string><key>_CFURLStringType</key><integer>15</integer></dict></dict></dict>"
    killall Dock
  fi
  echo "Added to Dock"
fi
