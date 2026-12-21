#!/usr/bin/env bash
# Runs as the household user from launchd at 03:00. Copies each dated backup
# folder from CUMIN_STAGE that OneDrive does not have yet, checks it, and
# keeps the newest CUMIN_BACKUP_KEEP in OneDrive.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

root="$(backup_root)"
[[ -d "$root" ]] || die "backup folder missing: $root"
[[ -r "$CUMIN_STAGE" ]] || die "cannot read $CUMIN_STAGE (is this user in group $CUMIN_USER?)"
shopt -s nullglob
copied=0
for src in "$CUMIN_STAGE"/$STAMP_GLOB; do
  name="$(basename "$src")"
  [[ -d "$root/$name" ]] && continue
  tmp="$root/.partial-$name"
  rm -rf "$tmp"
  cp -R "$src" "$tmp"
  (cd "$tmp" && shasum -a 256 -c SHA256SUMS >/dev/null) || { rm -rf "$tmp"; die "checksum mismatch copying $name"; }
  mv "$tmp" "$root/$name"
  log "copied to OneDrive: $name"
  copied=$((copied + 1))
done
shopt -u nullglob
(( copied > 0 )) || log "nothing new to copy"
prune "$root"
