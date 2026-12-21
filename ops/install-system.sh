#!/bin/bash
# Called by install-mini.sh with sudo:
#   install-system.sh <built cumin binary> <repo ops folder>
# 1. Creates the hidden user and group _cumin (no login, no admin, no home).
# 2. Installs the binary and scripts, owned by root, into CUMIN_HOME.
# 3. Moves data from the old per-user install once, checked, if there is one.
# 4. Server and 02:50 backup run as _cumin (start at boot); the OneDrive copy
#    runs as the household user at login and every hour.
# 5. Checks that the server answers and runs as _cumin.
PATH=/usr/bin:/bin:/usr/sbin:/sbin
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"
[[ "$(id -u)" == "0" ]] || die "run with sudo"
bin="${1:?binary}"; opsdir="${2:?ops folder}"
person="${SUDO_USER:?run through sudo from your own account}"
[[ "$person" != "root" ]] || die "run through sudo from your own account"
person_uid="$(id -u "$person")"
person_home="$(dscl . -read "/Users/$person" NFSHomeDirectory | sed 's/^NFSHomeDirectory: //')"
as_person() { sudo -u "$person" "$@"; }

# 1. User and group. Both exist with matching IDs, or neither exists.
has_user=0; has_group=0
dscl . -read "/Users/$CUMIN_USER" >/dev/null 2>&1 && has_user=1
dscl . -read "/Groups/$CUMIN_USER" >/dev/null 2>&1 && has_group=1
if (( has_user != has_group )); then
  die "only one of user/group $CUMIN_USER exists; check it with dscl, then remove it or fix it by hand"
fi
if (( has_user == 0 )); then
  id=""
  for c in $(seq 450 499); do
    if ! dscl . -search /Groups PrimaryGroupID "$c" | grep -q . && ! dscl . -search /Users UniqueID "$c" | grep -q .; then id="$c"; break; fi
  done
  [[ -n "$id" ]] || die "no free ID between 450 and 499"
  dscl . -create "/Groups/$CUMIN_USER" PrimaryGroupID "$id"
  dscl . -create "/Groups/$CUMIN_USER" RealName "Cumin Kitchen"
  dscl . -create "/Users/$CUMIN_USER" UniqueID "$id"
  dscl . -create "/Users/$CUMIN_USER" PrimaryGroupID "$id"
  dscl . -create "/Users/$CUMIN_USER" UserShell /usr/bin/false
  dscl . -create "/Users/$CUMIN_USER" NFSHomeDirectory /var/empty
  dscl . -create "/Users/$CUMIN_USER" RealName "Cumin Kitchen"
  dscl . -create "/Users/$CUMIN_USER" IsHidden 1
  dscl . -create "/Users/$CUMIN_USER" Password '*'
  log "created user and group $CUMIN_USER ($id)"
fi
uid="$(dscl . -read "/Users/$CUMIN_USER" UniqueID | awk '{print $2}')"
ugid="$(dscl . -read "/Users/$CUMIN_USER" PrimaryGroupID | awk '{print $2}')"
gid="$(dscl . -read "/Groups/$CUMIN_USER" PrimaryGroupID | awk '{print $2}')"
[[ "$uid" == "$gid" && "$ugid" == "$gid" ]] || die "$CUMIN_USER IDs do not match (user $uid/$ugid, group $gid)"
[[ "$(dscl . -read "/Users/$CUMIN_USER" UserShell | awk '{print $2}')" == "/usr/bin/false" ]] || die "$CUMIN_USER has a login shell; not ours"
# The household user may read the backup staging folder (offsite.sh).
dseditgroup -o edit -a "$person" -t user "$CUMIN_USER"

# 2. Folders, program and scripts. root owns what runs; _cumin owns its data.
install -d -o root -g "$CUMIN_USER" -m 750 "$CUMIN_HOME"
install -d -o root -g wheel -m 755 "$CUMIN_HOME/bin" "$CUMIN_HOME/ops"
install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 750 "$CUMIN_STAGE"
install -o root -g wheel -m 755 "$bin" "$CUMIN_BIN"
for f in lib.sh run-server.sh backup.sh offsite.sh restore.sh; do
  install -o root -g wheel -m 755 "$opsdir/$f" "$CUMIN_HOME/ops/$f"
done
[[ -f "$CUMIN_CONF" ]] || install -o root -g wheel -m 644 "$opsdir/cumin.conf.example" "$CUMIN_CONF"

# Stop everything before touching data (old per-user jobs and our own).
for label in "$LABEL_SERVER" "$LABEL_BACKUP"; do
  as_person launchctl bootout "gui/$person_uid/$label" 2>/dev/null || true
  rm -f "$person_home/Library/LaunchAgents/$label.plist"
done
pkill -u "$person" -f "CuminKitchen/bin/" 2>/dev/null || true
stop_job "system/$LABEL_BACKUP"
stop_job "system/$LABEL_SERVER"

# 3. Data: move the old per-user install once, into a checked new folder.
old="$person_home/Library/Application Support/CuminKitchen"
if [[ ! -e "$CUMIN_DATA" ]]; then
  if [[ -f "$old/plantry.db" ]]; then
    new="$CUMIN_HOME/.migrate-$(date '+%Y%m%d%H%M%S')"
    mkdir -m 700 "$new"
    for f in plantry.db plantry.db-wal plantry.db-shm secret.key images; do
      if [[ -e "$old/$f" ]]; then cp -RP "$old/$f" "$new/"; fi
    done
    mkdir -p "$new/images"
    check_data_folder "$new"
    chown -R "$CUMIN_USER:$CUMIN_USER" "$new"
    mv "$new" "$CUMIN_DATA"
    log "copied data from $old (left in place; delete it after you check the app)"
  else
    install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 700 "$CUMIN_DATA"
  fi
fi

# 4. launchd jobs.
plist() { # label, user keys, script, schedule keys, log file
  cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$1</string>
  $2
  <key>ProgramArguments</key>
  <array><string>/bin/bash</string><string>$CUMIN_HOME/ops/$3</string></array>
  <key>StandardOutPath</key><string>$5</string>
  <key>StandardErrorPath</key><string>$5</string>
$4
</dict>
</plist>
PLIST
}
asuser="<key>UserName</key><string>$CUMIN_USER</string><key>GroupName</key><string>$CUMIN_USER</string>"
install -d -o "$CUMIN_USER" -g "$CUMIN_USER" -m 750 /Library/Logs/Cumin
plist "$LABEL_SERVER" "$asuser" run-server.sh "  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>" /Library/Logs/Cumin/server.log > "/Library/LaunchDaemons/$LABEL_SERVER.plist"
plist "$LABEL_BACKUP" "$asuser" backup.sh "  <key>StartCalendarInterval</key>
  <dict><key>Hour</key><integer>2</integer><key>Minute</key><integer>50</integer></dict>" /Library/Logs/Cumin/backup.log > "/Library/LaunchDaemons/$LABEL_BACKUP.plist"
for l in "$LABEL_SERVER" "$LABEL_BACKUP"; do
  chown root:wheel "/Library/LaunchDaemons/$l.plist"
  chmod 644 "/Library/LaunchDaemons/$l.plist"
done

if lsof -nP -iTCP:"$PLANTRY_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  die "port $PLANTRY_PORT is still in use: $(lsof -nP -iTCP:"$PLANTRY_PORT" -sTCP:LISTEN | tail -n +2)"
fi
start_job system "/Library/LaunchDaemons/$LABEL_SERVER.plist"
start_job system "/Library/LaunchDaemons/$LABEL_BACKUP.plist"

# The OneDrive copy, written by the household user into their own folders.
agents="$person_home/Library/LaunchAgents"
as_person mkdir -p "$agents" "$person_home/Library/Logs"
as_person launchctl bootout "gui/$person_uid/$LABEL_OFFSITE" 2>/dev/null || true
plist "$LABEL_OFFSITE" "" offsite.sh "  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>" "$person_home/Library/Logs/$LABEL_OFFSITE.log" \
  | as_person tee "$agents/$LABEL_OFFSITE.plist" >/dev/null
as_person launchctl bootstrap "gui/$person_uid" "$agents/$LABEL_OFFSITE.plist" \
  || log "OneDrive copy job not loaded; log out and in once, it loads at login"

# 5. Check.
wait_healthy || die "server did not answer /api/health; see /Library/Logs/Cumin/server.log"
owner="$(lsof -nP -iTCP:"$PLANTRY_PORT" -sTCP:LISTEN | awk 'NR==2{print $3}')"
[[ "$owner" == "$CUMIN_USER" ]] || die "port $PLANTRY_PORT is served by $owner, not $CUMIN_USER"
log "installed: server and backup run as $CUMIN_USER; OneDrive copy runs as $person"
