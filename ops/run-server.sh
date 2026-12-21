#!/usr/bin/env bash
# launchd starts this at boot as _cumin and restarts it if it stops.
# shellcheck source=ops/lib.sh
source "$(dirname "$0")/lib.sh"
mkdir -p "$CUMIN_DATA/images"
server_env
exec "$CUMIN_BIN"
