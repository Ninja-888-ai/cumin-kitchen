#!/usr/bin/env bash
# Restore one backup folder made by backup.sh:
#   ops/restore.sh <backup folder>
# Stops the server, moves the current data aside (never deletes it), checks
# the files, puts the backup in place, starts the server and checks health.
# CUMIN_NO_SERVICE=1 skips launchctl (tests).
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

src="${1:-}"
[[ -n "$src" && -d "$src" ]] || die "usage: restore.sh <backup folder>"
for f in plantry.db secret.key images.tar.gz SHA256SUMS; do
  [[ -f "$src/$f" ]] || die "backup incomplete: $f missing in $src"
done
# OneDrive may keep only a placeholder: reading the files downloads them.
(cd "$src" && shasum -a 256 -c SHA256SUMS >/dev/null) || die "checksum mismatch in $src"
ok="$(sqlite3 "$src/plantry.db" 'pragma integrity_check;')"
[[ "$ok" == "ok" ]] || die "integrity_check failed: $ok"

uid="$(id -u)"
if [[ "${CUMIN_NO_SERVICE:-}" != "1" ]]; then
  launchctl bootout "gui/$uid/$LABEL_SERVER" 2>/dev/null || true
fi

aside="$CUMIN_DATA.before-restore-$(date '+%Y-%m-%d_%H%M%S')"
mkdir -p "$aside"
for f in plantry.db plantry.db-wal plantry.db-shm secret.key images; do
  if [[ -e "$CUMIN_DATA/$f" ]]; then mv "$CUMIN_DATA/$f" "$aside/"; fi
done
log "current data moved to $aside"

mkdir -p "$CUMIN_DATA"
cp "$src/plantry.db" "$CUMIN_DATA/plantry.db"
cp "$src/secret.key" "$CUMIN_DATA/secret.key"
chmod 600 "$CUMIN_DATA/plantry.db" "$CUMIN_DATA/secret.key"
tar -xzf "$src/images.tar.gz" -C "$CUMIN_DATA"
mkdir -p "$CUMIN_DATA/images"

if [[ "${CUMIN_NO_SERVICE:-}" != "1" ]]; then
  launchctl bootstrap "gui/$uid" "$HOME/Library/LaunchAgents/$LABEL_SERVER.plist"
  host="$PLANTRY_BIND"
  [[ "$host" == "0.0.0.0" ]] && host=127.0.0.1
  for _ in $(seq 1 30); do
    if curl -fsS "http://$host:$PLANTRY_PORT/api/health" >/dev/null 2>&1; then
      log "restore ok, server healthy"
      exit 0
    fi
    sleep 1
  done
  die "server did not answer /api/health after restore; old data is in $aside"
fi
log "restore ok (no service)"
