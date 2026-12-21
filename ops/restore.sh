#!/bin/bash
# Restore one dated backup folder:
#   sudo "/Library/Application Support/Cumin/ops/restore.sh" <backup folder>
# Copy a OneDrive backup to a local folder first if it is offloaded.
# 1. Checks the backup (checksums, no links, archive holds only images/).
# 2. Builds a complete new data folder and checks it.
# 3. Stops server and backup jobs, swaps the folders, starts the server.
# 4. On any failure after the stop, puts the old data back and starts it.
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

take_lock
stamp="$(date '+%Y-%m-%d_%H%M%S')"
new="$CUMIN_HOME/.restore-$stamp"
aside="$CUMIN_DATA.before-restore-$stamp"
phase=prepare
# prepare: drop the half-built folder. swapped: put the old data back and
# start it. finished: nothing.
recover() {
  local rc=$?
  case "$phase" in
    prepare) rm -rf "$new" ;;
    stopped | swapped)
      log "restore failed; putting the old data back"
      if [[ "$ns" != "1" ]]; then ( stop_jobs "system/$LABEL_SERVER" "system/$LABEL_BACKUP" ) || true; fi
      if [[ "$phase" == "swapped" && -e "$CUMIN_DATA" ]]; then mv "$CUMIN_DATA" "$CUMIN_DATA.failed-restore-$stamp"; fi
      if [[ -e "$aside" && ! -e "$CUMIN_DATA" ]]; then mv "$aside" "$CUMIN_DATA"; fi
      rm -rf "$new"
      if [[ "$ns" != "1" ]]; then
        start_job system "/Library/LaunchDaemons/$LABEL_SERVER.plist" || true
        start_job system "/Library/LaunchDaemons/$LABEL_BACKUP.plist" || true
      fi
      ;;
  esac
  drop_lock
  exit "$rc"
}
trap recover EXIT

mkdir -m 700 "$new"
cp -P "$src/plantry.db" "$src/secret.key" "$src/images.tar.gz" "$src/SHA256SUMS" "$new/"
if find "$new" -type l | grep -q .; then die "symlink in $src; refusing"; fi
verify_backup "$new" || die "checksum mismatch in $src"
# Only plain files and folders under images/ may come out of the archive.
tar -tvzf "$new/images.tar.gz" > "$new/list-long"
tar -tzf "$new/images.tar.gz" > "$new/list"
if grep -v '^[-d]' "$new/list-long" | grep -q .; then die "archive holds links or devices"; fi
if grep -vE '^images(/|$)' "$new/list" | grep -q .; then die "archive holds paths outside images/"; fi
if grep -F '..' "$new/list" | grep -q .; then die "archive holds .. paths"; fi
tar -xzf "$new/images.tar.gz" -C "$new"
rm -f "$new/images.tar.gz" "$new/SHA256SUMS" "$new/list" "$new/list-long"
mkdir -p "$new/images"
chmod 600 "$new/plantry.db" "$new/secret.key"
check_data_folder "$new"
[[ "$ns" == "1" ]] || chown -R "$CUMIN_USER:$CUMIN_USER" "$new"

phase=stopped
[[ "$ns" == "1" ]] || stop_jobs "system/$LABEL_SERVER" "system/$LABEL_BACKUP"
if [[ -e "$CUMIN_DATA" ]]; then mv "$CUMIN_DATA" "$aside"; fi
phase=swapped
mv "$new" "$CUMIN_DATA"
if [[ -e "$aside" ]]; then
  log "restored into $CUMIN_DATA; old data in $aside"
else
  log "restored into $CUMIN_DATA; there was no old data"
fi

if [[ "$ns" != "1" ]]; then
  start_job system "/Library/LaunchDaemons/$LABEL_SERVER.plist"
  wait_healthy || die "server not healthy after restore"
  start_job system "/Library/LaunchDaemons/$LABEL_BACKUP.plist"
fi
phase=finished
log "restore ok"
