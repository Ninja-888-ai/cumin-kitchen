# shellcheck shell=bash disable=SC2034
# Shared by the ops scripts. Sourced, not run.
set -euo pipefail

CUMIN_HOME="${CUMIN_HOME:-$HOME/Library/Application Support/CuminKitchen}"
CUMIN_CONF="${CUMIN_CONF:-$CUMIN_HOME/cumin.conf}"
if [[ -f "$CUMIN_CONF" ]]; then
  # shellcheck source=/dev/null
  source "$CUMIN_CONF"
fi
CUMIN_DATA="${CUMIN_DATA:-$CUMIN_HOME}"
CUMIN_BIN="${CUMIN_BIN:-$CUMIN_HOME/bin/plantry}"
CUMIN_BACKUP_KEEP="${CUMIN_BACKUP_KEEP:-14}"
PLANTRY_PORT="${PLANTRY_PORT:-8080}"
PLANTRY_BIND="${PLANTRY_BIND:-127.0.0.1}"
LABEL_SERVER="com.cumin-kitchen.server"
LABEL_BACKUP="com.cumin-kitchen.backup"

log() { printf '%s %s\n' "$(date '+%Y-%m-%d %H:%M:%S')" "$*"; }
die() { log "ERROR: $*" >&2; exit 1; }

# The backup folder: CUMIN_BACKUP_DIR, or the one OneDrive claude/_backups.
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
    1) printf '%s\n' "${matches[0]}" ;;
    0) die "no OneDrive claude/_backups folder; create it or set CUMIN_BACKUP_DIR" ;;
    *) die "more than one OneDrive claude/_backups folder; set CUMIN_BACKUP_DIR" ;;
  esac
}

server_env() {
  export PLANTRY_DB_PATH="$CUMIN_DATA/plantry.db"
  export PLANTRY_IMAGE_PATH="$CUMIN_DATA/images"
  export PLANTRY_PORT PLANTRY_BIND
}
