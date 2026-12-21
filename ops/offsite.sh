#!/usr/bin/env bash
# Runs as the household user from launchd at login and every hour. Copies
# each dated backup folder from CUMIN_STAGE that OneDrive does not have (or
# has damaged), checks it, and keeps the newest CUMIN_BACKUP_KEEP there.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"

root="$(backup_root)"
mkdir -p "$root"
[[ -r "$CUMIN_STAGE" ]] || die "cannot read $CUMIN_STAGE (log out and in once after the install)"
shopt -s nullglob
copied=0
for src in "$CUMIN_STAGE"/$STAMP_GLOB; do
  name="$(basename "$src")"
  dest="$root/$name"
  if [[ -d "$dest" ]]; then
    # Re-read an existing copy at most once a day (OneDrive may offload it).
    if [[ -n "$(find "$dest/.verified" -mtime -1 2>/dev/null)" ]]; then continue; fi
    if verify_backup "$dest"; then touch "$dest/.verified"; continue; fi
    log "copy looks damaged, copying again: $name"
  fi
  tmp="$root/.partial-$name"
  rm -rf "${tmp:?}"
  cp -R "$src" "$tmp"
  verify_backup "$tmp" || { rm -rf "${tmp:?}"; die "checksum mismatch copying $name"; }
  touch "$tmp/.verified"
  # Swap only after the new copy is checked.
  if [[ -d "$dest" ]]; then mv "$dest" "$root/.old-$name"; fi
  mv "$tmp" "$dest"
  rm -rf "${root:?}/.old-$name"
  log "copied to OneDrive: $name"
  copied=$((copied + 1))
done
shopt -u nullglob
(( copied > 0 )) || log "nothing new to copy"
prune "$root"
