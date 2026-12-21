#!/usr/bin/env bash
# Build Cumin Kitchen and install it on the Mac mini as two launchd agents:
#   com.cumin-kitchen.server  starts at login, restarts when it stops
#   com.cumin-kitchen.backup  runs ops/backup.sh every day at 03:00
# Run from the repository root: ops/install-mini.sh
# Needs bun and go on PATH. Safe to run again after a git pull (rebuilds,
# reloads both agents, keeps data and cumin.conf).
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"
[[ "$(uname)" == "Darwin" ]] || die "macOS only"
command -v bun >/dev/null || die "bun not on PATH"
command -v go >/dev/null || die "go not on PATH"

repo="$(cd "$(dirname "$0")/.." && pwd)"
mkdir -p "$CUMIN_HOME/bin" "$CUMIN_HOME/ops" "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
if [[ ! -f "$CUMIN_CONF" ]]; then
  cp "$repo/ops/cumin.conf.example" "$CUMIN_CONF"
  log "wrote $CUMIN_CONF (edit it, then run this again)"
fi
chmod 700 "$CUMIN_HOME"

log "building frontend"
(cd "$repo/frontend" && bun install --frozen-lockfile && bun run build)
# Build in a temporary copy of webui/files, so the checkout stays clean.
webui="$repo/backend/internal/webui/files"
find "$webui" -mindepth 1 ! -name .keep -exec rm -rf {} +
cp -R "$repo/frontend/dist/." "$webui/"
trap 'find "$webui" -mindepth 1 ! -name .keep -exec rm -rf {} +' EXIT
log "building backend"
commit="$(git -C "$repo" rev-parse --short HEAD)"
(cd "$repo/backend" && go build -trimpath -ldflags="-s -w -X main.commit=$commit" -o "$CUMIN_BIN.new" ./cmd/plantry)
# The scripts run from a copy, so a checkout on another branch cannot break them.
cp "$repo/ops/lib.sh" "$repo/ops/run-server.sh" "$repo/ops/backup.sh" "$repo/ops/restore.sh" "$CUMIN_HOME/ops/"

uid="$(id -u)"
launchctl bootout "gui/$uid/$LABEL_SERVER" 2>/dev/null || true
launchctl bootout "gui/$uid/$LABEL_BACKUP" 2>/dev/null || true
mv "$CUMIN_BIN.new" "$CUMIN_BIN"

write_plist() { # label, script, extra keys
  cat > "$HOME/Library/LaunchAgents/$1.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$1</string>
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$CUMIN_HOME/ops/$2</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>CUMIN_HOME</key><string>$CUMIN_HOME</string></dict>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/$1.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/$1.log</string>
$3
</dict>
</plist>
PLIST
}
write_plist "$LABEL_SERVER" run-server.sh "  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>"
write_plist "$LABEL_BACKUP" backup.sh "  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>0</integer></dict>"

launchctl bootstrap "gui/$uid" "$HOME/Library/LaunchAgents/$LABEL_SERVER.plist"
launchctl bootstrap "gui/$uid" "$HOME/Library/LaunchAgents/$LABEL_BACKUP.plist"
log "installed $commit; open http://$(scutil --get LocalHostName).local:$PLANTRY_PORT"
