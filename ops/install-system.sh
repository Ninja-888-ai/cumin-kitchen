#!/usr/bin/env bash
# Called by install-mini.sh with sudo:
#   install-system.sh <built cumin binary> <repo ops folder>
# 1. Creates the hidden user and group _cumin (no login, no admin, no home).
# 2. Installs the binary and scripts, owned by root, into CUMIN_HOME.
# 3. Moves data from the old per-user install once, if there is one.
# 4. Installs launchd jobs: server and 02:50 backup as _cumin (start at
#    boot), 03:00 OneDrive copy as the household user.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"
[[ "$(id -u)" == "0" ]] || die "run with sudo"
bin="${1:?binary}"; opsdir="${2:?ops folder}"
person="${SUDO_USER:?run through sudo from your own account}"
person_uid="$(id -u "$person")"
person_home="$(dscl . -read "/Users/$person" NFSHomeDirectory | awk '{print $2}')"

# 1. User and group, with a free ID below 500 (hidden from the login window).
if ! dscl . -read "/Groups/$CUMIN_USER" >/dev/null 2>&1; then
  gid=""
  for id in $(seq 450 499); do
    if ! dscl . -search /Groups PrimaryGroupID "$id" | grep -q . && ! dscl . -search /Users UniqueID "$id" | grep -q .; then gid="$id"; break; fi
  done
  [[ -n "$gid" ]] || die "no free ID between 450 and 499"
  dscl . -create "/Groups/$CUMIN_USER" PrimaryGroupID "$gid"
  dscl . -create "/Groups/$CUMIN_USER" RealName "Cumin Kitchen"
  dscl . -create "/Users/$CUMIN_USER"
  dscl . -create "/Users/$CUMIN_USER" UniqueID "$gid"
  dscl . -create "/Users/$CUMIN_USER" PrimaryGroupID "$gid"
  dscl . -create "/Users/$CUMIN_USER" UserShell /usr/bin/false
  dscl . -create "/Users/$CUMIN_USER" NFSHomeDirectory /var/empty
  dscl . -create "/Users/$CUMIN_USER" RealName "Cumin Kitchen"
  dscl . -create "/Users/$CUMIN_USER" IsHidden 1
  dscl . -create "/Users/$CUMIN_USER" Password '*'
  log "created user and group $CUMIN_USER ($gid)"
fi
# The household user may read the backup staging folder (offsite.sh).
dseditgroup -o edit -a "$person" -t user "$CUMIN_USER"

# 2. Folders, program and scripts. root owns what runs; _cumin owns its data.
install -d -o root -g "$CUMIN_USER" -m 750 "$CUMIN_HOME"
install -d -o root -g wheel -m 755 "$CUMIN_HOME/bin" "$CUMIN_HOME/ops"
install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 700 "$CUMIN_DATA"
install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 750 "$CUMIN_STAGE"
install -o root -g wheel -m 755 "$bin" "$CUMIN_BIN"
for f in lib.sh run-server.sh backup.sh offsite.sh restore.sh; do
  install -o root -g wheel -m 755 "$opsdir/$f" "$CUMIN_HOME/ops/$f"
done
if [[ ! -f "$CUMIN_CONF" ]]; then
  install -o root -g wheel -m 644 "$opsdir/cumin.conf.example" "$CUMIN_CONF"
  log "wrote $CUMIN_CONF"
fi

# 3. Old per-user install (PR 9): stop it, move its data once, keep the rest.
old="$person_home/Library/Application Support/CuminKitchen"
for label in "$LABEL_SERVER" "$LABEL_BACKUP"; do
  launchctl bootout "gui/$person_uid/$label" 2>/dev/null || true
  rm -f "$person_home/Library/LaunchAgents/$label.plist"
done
launchctl bootout "system/$LABEL_SERVER" 2>/dev/null || true
launchctl bootout "system/$LABEL_BACKUP" 2>/dev/null || true
if [[ -f "$old/plantry.db" && ! -f "$CUMIN_DATA/plantry.db" ]]; then
  for f in plantry.db plantry.db-wal plantry.db-shm secret.key images; do
    if [[ -e "$old/$f" ]]; then cp -Rp "$old/$f" "$CUMIN_DATA/"; fi
  done
  chown -R "$CUMIN_USER:$CUMIN_USER" "$CUMIN_DATA"
  log "copied data from $old (left in place; delete it after you check the app)"
fi

# 4. launchd jobs.
plist() { # path, label, user, script, extra keys
  cat > "$1" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$2</string>
  $3
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$CUMIN_HOME/ops/$4</string></array>
  <key>StandardOutPath</key><string>$6</string>
  <key>StandardErrorPath</key><string>$6</string>
$5
</dict>
</plist>
PLIST
}
install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 750 /Library/Logs/Cumin
plist "/Library/LaunchDaemons/$LABEL_SERVER.plist" "$LABEL_SERVER" \
  "<key>UserName</key><string>$CUMIN_USER</string><key>GroupName</key><string>$CUMIN_USER</string>" \
  run-server.sh "  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>" /Library/Logs/Cumin/server.log
plist "/Library/LaunchDaemons/$LABEL_BACKUP.plist" "$LABEL_BACKUP" \
  "<key>UserName</key><string>$CUMIN_USER</string><key>GroupName</key><string>$CUMIN_USER</string>" \
  backup.sh "  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>50</integer></dict>" /Library/Logs/Cumin/backup.log
chmod 644 "/Library/LaunchDaemons/$LABEL_SERVER.plist" "/Library/LaunchDaemons/$LABEL_BACKUP.plist"
launchctl bootstrap system "/Library/LaunchDaemons/$LABEL_SERVER.plist"
launchctl bootstrap system "/Library/LaunchDaemons/$LABEL_BACKUP.plist"

agents="$person_home/Library/LaunchAgents"
install -d -o "$person" -m 755 "$agents"
launchctl bootout "gui/$person_uid/$LABEL_OFFSITE" 2>/dev/null || true
plist "$agents/$LABEL_OFFSITE.plist" "$LABEL_OFFSITE" "" offsite.sh \
  "  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>3</integer><key>Minute</key><integer>0</integer></dict>" \
  "$person_home/Library/Logs/$LABEL_OFFSITE.log"
chown "$person" "$agents/$LABEL_OFFSITE.plist"
launchctl bootstrap "gui/$person_uid" "$agents/$LABEL_OFFSITE.plist"
log "installed: server and backup run as $CUMIN_USER; OneDrive copy runs as $person"
