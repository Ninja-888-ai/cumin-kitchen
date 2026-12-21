#!/usr/bin/env bash
# Build Cumin Kitchen as the household user, then install it with sudo
# (ops/install-system.sh). Run from the repository root: ops/install-mini.sh
# Needs bun and go on PATH. Safe to run again after a git pull: data and
# cumin.conf stay.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"
[[ "$(uname)" == "Darwin" ]] || die "macOS only"
[[ "$(id -u)" != "0" ]] || die "run as your own user, not with sudo"
command -v bun >/dev/null || die "bun not on PATH"
command -v go >/dev/null || die "go not on PATH"

repo="$(cd "$(dirname "$0")/.." && pwd)"
out="$(mktemp -d)"
webui="$repo/backend/internal/webui/files"
trap 'find "$webui" -mindepth 1 ! -name .keep -exec rm -rf {} +' EXIT

log "building frontend"
(cd "$repo/frontend" && bun install --frozen-lockfile && bun run build)
find "$webui" -mindepth 1 ! -name .keep -exec rm -rf {} +
cp -R "$repo/frontend/dist/." "$webui/"
log "building backend"
commit="$(git -C "$repo" rev-parse --short HEAD)"
(cd "$repo/backend" && go build -trimpath -ldflags="-s -w -X main.commit=$commit" -o "$out/cumin" ./cmd/plantry)

log "installing (asks for your admin password)"
sudo "$repo/ops/install-system.sh" "$out/cumin" "$repo/ops"
log "installed $commit; open http://$(scutil --get LocalHostName).local:$PLANTRY_PORT"
