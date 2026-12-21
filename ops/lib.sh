# shellcheck shell=bash disable=SC2034
# Shared by the ops scripts. Sourced, not run.
set -euo pipefail

# The app runs as the hidden user _cumin from a system folder that the
# household account cannot change. _cumin owns only its data folder.
CUMIN_USER="${CUMIN_USER:-_cumin}"
CUMIN_HOME="${CUMIN_HOME:-/Library/Application Support/Cumin}"
CUMIN_CONF="${CUMIN_CONF:-$CUMIN_HOME/cumin.conf}"
if [[ -r "$CUMIN_CONF" ]]; then
  # shellcheck source=/dev/null
  source "$CUMIN_CONF"
fi
CUMIN_DATA="${CUMIN_DATA:-$CUMIN_HOME/data}"
CUMIN_STAGE="${CUMIN_STAGE:-$CUMIN_HOME/backups}"
CUMIN_BIN="${CUMIN_BIN:-$CUMIN_HOME/bin/cumin}"
CUMIN_BACKUP_KEEP="${CUMIN_BACKUP_KEEP:-14}"
PLANTRY_PORT="${PLANTRY_PORT:-8080}"
PLANTRY_BIND="${PLANTRY_BIND:-127.0.0.1}"
LABEL_SERVER="com.cumin-kitchen.server"
LABEL_BACKUP="com.cumin-kitchen.backup"
LABEL_OFFSITE="com.cumin-kitchen.offsite"
STAMP_GLOB="20[0-9][0-9]-[01][0-9]-[0-3][0-9]_[0-9][0-9][0-9][0-9][0-9][0-9]"

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

# The OneDrive copy: CUMIN_BACKUP_DIR, or Cumin/ in the one OneDrive
# claude/_backups (a folder of its own, so pruning touches nothing else).
backup_root() {
  if [[ -n "${CUMIN_BACKUP_DIR:-}" ]]; then
    printf '%s\n' "$CUMIN_BACKUP_DIR"
    return
  fi
  local matches=()
  shopt -s nullglob
  matches=("$HOME"/Library/CloudStorage/OneDrive-*/claude/_backups)
  shopt -u nullglob
  case ${#matches[@]} in
    1) printf '%s\n' "${matches[0]}/Cumin" ;;
    0) die "no OneDrive claude/_backups folder; create it or set CUMIN_BACKUP_DIR" ;;
    *) die "more than one OneDrive claude/_backups folder; set CUMIN_BACKUP_DIR" ;;
  esac
}

# Keeps the newest CUMIN_BACKUP_KEEP dated folders in $1.
prune() {
  if ! [[ "$CUMIN_BACKUP_KEEP" =~ ^[0-9]+$ ]] || (( CUMIN_BACKUP_KEEP < 1 )); then
    die "CUMIN_BACKUP_KEEP must be 1 or more"
  fi
  local all=()
  shopt -s nullglob
  # shellcheck disable=SC2206
  all=("$1"/$STAMP_GLOB)
  shopt -u nullglob
  local excess=$(( ${#all[@]} - CUMIN_BACKUP_KEEP )) i
  for (( i = 0; i < excess; i++ )); do
    rm -rf "${all[$i]}"
    log "pruned: ${all[$i]}"
  done
}

# True when every file in SHA256SUMS of folder $1 matches.
verify_backup() {
  [[ -f "$1/SHA256SUMS" ]] && (cd "$1" && shasum -a 256 -c SHA256SUMS >/dev/null 2>&1)
}

server_env() {
  export PLANTRY_DB_PATH="$CUMIN_DATA/plantry.db"
  export PLANTRY_IMAGE_PATH="$CUMIN_DATA/images"
  export PLANTRY_PORT PLANTRY_BIND
}

# launchd helpers for the system jobs (root only).
job_loaded() { launchctl print "$1" >/dev/null 2>&1; }
# Unloads every job given (e.g. system/com.cumin-kitchen.server), then waits
# until none is loaded and no _cumin program runs. Dies after 30 s.
stop_jobs() {
  local j i busy
  for j in "$@"; do
    if job_loaded "$j"; then launchctl bootout "$j" 2>/dev/null || true; fi
  done
  for i in $(seq 1 30); do
    busy=0
    for j in "$@"; do job_loaded "$j" && busy=1; done
    pgrep -u "$CUMIN_USER" -f "$CUMIN_HOME" >/dev/null 2>&1 && busy=1
    (( busy == 0 )) && return 0
    sleep 1
  done
  die "jobs did not stop within 30 s: $*"
}
# Loads plist $2 into domain $1, retrying while launchd still tears down.
start_job() {
  local i
  for i in 1 2 3 4 5; do
    launchctl bootstrap "$1" "$2" 2>/dev/null && return 0
    sleep 2
  done
  launchctl bootstrap "$1" "$2"
}
# Waits up to 30 s for /api/health.
wait_healthy() {
  local host="$PLANTRY_BIND" i
  [[ "$host" == "0.0.0.0" ]] && host=127.0.0.1
  for i in $(seq 1 30); do
    curl -fsS --max-time 3 "http://$host:$PLANTRY_PORT/api/health" >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}
# Checks a backup or data folder $1 before it goes live: no symlinks, the
# key present, a non-empty intact database that has the app's tables.
check_data_folder() {
  local f
  if find "$1" -type l | grep -q .; then die "symlink found in $1; refusing"; fi
  for f in plantry.db secret.key; do [[ -s "$1/$f" ]] || die "$f missing or empty in $1"; done
  [[ "$(sqlite3 "$1/plantry.db" 'pragma integrity_check;')" == "ok" ]] || die "integrity_check failed in $1"
  [[ "$(sqlite3 "$1/plantry.db" "select count(*) from sqlite_master where type='table' and name='foods';")" == "1" ]] \
    || die "$1/plantry.db is not a Cumin database"
}
# One install or restore at a time.
take_lock() {
  mkdir "$CUMIN_HOME/.lock" 2>/dev/null || die "another install or restore runs (or remove $CUMIN_HOME/.lock)"
}
drop_lock() { rmdir "$CUMIN_HOME/.lock" 2>/dev/null || true; }
