#!/usr/bin/env bash
# Daily backup: database (consistent copy while the server runs), secret.key
# and images, into <backup root>/<date-time>/. Keeps the newest
# CUMIN_BACKUP_KEEP folders. Runs from launchd at 03:00 (install-mini.sh).
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

root="$(backup_root)"
[[ -d "$root" ]] || die "backup folder missing: $root"
[[ -f "$CUMIN_DATA/plantry.db" ]] || die "no database at $CUMIN_DATA/plantry.db"

stamp="$(date '+%Y-%m-%d_%H%M%S')"
tmp="$root/.partial-$stamp"
dest="$root/$stamp"
mkdir -p "$tmp"
trap 'rm -rf "$tmp"' EXIT

server_env
# Copies plantry.db and secret.key (when it is a file) into $tmp.
"$CUMIN_BIN" backup -out "$tmp/plantry.db"
[[ -f "$tmp/secret.key" ]] || die "secret.key was not copied; restore would lose stored keys"
if [[ -d "$CUMIN_DATA/images" ]]; then
  tar -czf "$tmp/images.tar.gz" -C "$CUMIN_DATA" images
else
  tar -czf "$tmp/images.tar.gz" -T /dev/null
fi
(cd "$tmp" && shasum -a 256 plantry.db secret.key images.tar.gz > SHA256SUMS)
mv "$tmp" "$dest"
trap - EXIT
log "backup ok: $dest"

# Prune: folders named like a stamp, oldest first, beyond the newest N.
shopt -s nullglob
all=("$root"/20[0-9][0-9]-[01][0-9]-[0-3][0-9]_[0-9][0-9][0-9][0-9][0-9][0-9])
shopt -u nullglob
excess=$(( ${#all[@]} - CUMIN_BACKUP_KEEP ))
for (( i = 0; i < excess; i++ )); do
  rm -rf "${all[$i]}"
  log "pruned: ${all[$i]}"
done
