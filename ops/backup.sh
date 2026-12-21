#!/usr/bin/env bash
# Runs as _cumin from launchd at 02:50. Writes plantry.db (consistent copy
# while the server runs), secret.key, images and checksums to a dated folder
# in CUMIN_STAGE, then keeps the newest CUMIN_BACKUP_KEEP. offsite.sh, run as
# the household user, copies these folders to OneDrive.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

[[ -f "$CUMIN_DATA/plantry.db" ]] || die "no database at $CUMIN_DATA/plantry.db"
mkdir -p "$CUMIN_STAGE"
stamp="$(date '+%Y-%m-%d_%H%M%S')"
tmp="$CUMIN_STAGE/.partial-$stamp"
mkdir -p "$tmp"
trap 'rm -rf "$tmp"' EXIT

server_env
"$CUMIN_BIN" backup -out "$tmp/plantry.db"
[[ -f "$tmp/secret.key" ]] || die "secret.key was not copied; restore would lose stored keys"
if [[ -d "$CUMIN_DATA/images" ]]; then
  tar -czf "$tmp/images.tar.gz" -C "$CUMIN_DATA" images
else
  tar -czf "$tmp/images.tar.gz" -T /dev/null
fi
(cd "$tmp" && shasum -a 256 plantry.db secret.key images.tar.gz > SHA256SUMS)
chmod -R g+rX "$tmp"
mv "$tmp" "$CUMIN_STAGE/$stamp"
trap - EXIT
log "backup ok: $CUMIN_STAGE/$stamp"
prune "$CUMIN_STAGE"
