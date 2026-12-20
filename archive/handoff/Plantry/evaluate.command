#!/bin/bash
set -eu
cd "$(dirname "$0")"
echo "Checking local Ollama"
curl -fsS --max-time 5 http://127.0.0.1:11434/api/version || echo "Ollama unreachable"
echo
echo "Checking GitHub"
git ls-remote https://github.com/brokdar/Plantry HEAD
command -v go >/dev/null || { echo "Go required for backend tests. Plantry requests Go 1.26.12."; exit 1; }
here=$PWD
trial=$(mktemp -d "${TMPDIR:-/tmp}/plantry.XXXXXXXX")
echo "Isolated checkout in $trial"
git clone --quiet https://github.com/brokdar/Plantry "$trial/source"
cd "$trial/source"
git checkout --detach 8d95fea
git rev-parse HEAD
git apply "$here/loopback.patch"
cp "$here/marjoram_test.go" backend/internal/domain/shopping/
cp "$here/cumin_test.go" backend/internal/domain/plate/
cd backend
export GOCACHE="$trial/cache" GOMODCACHE="$trial/modules" GOTOOLCHAIN=auto
go version
go test -count=1 ./internal/domain/plate ./internal/domain/shopping
go test -count=1 ./...
