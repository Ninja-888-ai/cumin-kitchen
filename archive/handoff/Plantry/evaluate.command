#!/bin/bash
set -eu
cd "$(dirname "$0")/../../../backend"
command -v go >/dev/null || { echo "Go required for backend tests. Plantry requests Go 1.26.12."; exit 1; }
go version
go test -count=1 -run 'Cumin|Marjoram' -v ./internal/domain/plate ./internal/domain/shopping
go test -count=1 ./...
