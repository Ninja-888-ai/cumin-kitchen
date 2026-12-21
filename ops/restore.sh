#!/bin/bash
# Restore one dated backup folder:
#   sudo "/Library/Application Support/Cumin/ops/restore.sh" <backup folder>
# Copy a OneDrive backup to a local folder first if it is offloaded.
# 1. Checks the backup (checksums, no symlinks, archive holds only images/).
# 2. Builds a complete new data folder and checks it.
# 3. Stops server and backup jobs, swaps the folders, starts the server.
# 4. If the server is not healthy, swaps back and starts the old data.
# Nothing is deleted: the old data stays in data.before-restore-<time>.
# CUMIN_NO_SERVICE=1 skips launchctl and chown (tests).
PATH=/usr/bin:/bin:/usr/sbin:/sbin
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

src="${1:-}"
[[ -n "$src" && -d "$src" && ! -L "$src" ]] || die "usage: restore.sh <backup folder>"
ns="${CUMIN_NO_SERVICE:-}"
[[ "$ns" == "1" || "$(id -u)" == "0" ]] || die "run with sudo"
for f in plantry.db secret.key images.tar.gz SHA256SUMS; do
  [[ -f "$src/$f" && ! -L "$src/$f" ]] || die "backup incomplete or not a plain file: $f"
done

stamp="$(date '+%Y-%m-%d_%H%M%S')"
new="$CUMIN_HOME/.restore-$stamp"
mkdir -m 700 "$new"
trap 'rm -rf "$new"' EXIT
cp -P "$src/plantry.db" "$src/secret.key" "$src/images.tar.gz" "$src/SHA256SUMS" "$new/"
if find "$new" -type l | grep -q .; then die "symlink in $src; refusing"; fi
verify_backup "$new" || die "checksum mismatch in $src"
# Only plain files and folders under images/ may come out of the archive.
if tar -tvzf "$new/images.tar.gz" | grep -qv '^[-d]'; then die "archive holds links or devices"; fi
if tar -tzf "$new/images.tar.gz" | grep -qvE '^images(/|$)'; then die "archive holds paths outside images/"; fi
if tar -tzf "$new/images.tar.gz" | grep -q '\.\.'; then die "archive holds .. paths"; fi
tar -xzf "$new/images.tar.gz" -C "$new"
rm -f "$new/images.tar.gz" "$new/SHA256SUMS"
mkdir -p "$new/images"
chmod 600 "$new/plantry.db" "$new/secret.key"
check_data_folder "$new"
[[ "$ns" == "1" ]] || chown -R "$CUMIN_USER:$CUMIN_USER" "$new"

if [[ "$ns" != "1" ]]; then
  stop_job "system/$LABEL_BACKUP"
  stop_job "system/$LABEL_SERVER"
fi
aside="$CUMIN_DATA.before-restore-$stamp"
if [[ -e "$CUMIN_DATA" ]]; then mv "$CUMIN_DATA" "$aside"; fi
mv "$new" "$CUMIN_DATA"
trap - EXIT
log "restored into $CUMIN_DATA; old data in $aside"
if [[ "$ns" == "1" ]]; then log "restore ok (no service)"; exit 0; fi

start_job system "/Library/LaunchDaemons/$LABEL_SERVER.plist"
if wait_healthy; then
  start_job system "/Library/LaunchDaemons/$LABEL_BACKUP.plist"
  log "restore ok, server healthy"
  exit 0
fi
log "server not healthy; putting the old data back"
stop_job "system/$LABEL_SERVER"
mv "$CUMIN_DATA" "$CUMIN_DATA.failed-restore-$stamp"
if [[ -e "$aside" ]]; then mv "$aside" "$CUMIN_DATA"; fi
start_job system "/Library/LaunchDaemons/$LABEL_SERVER.plist"
start_job system "/Library/LaunchDaemons/$LABEL_BACKUP.plist"
die "restore failed; old data is back; the restored copy is in $CUMIN_DATA.failed-restore-$stamp"
