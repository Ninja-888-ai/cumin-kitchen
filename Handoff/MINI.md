# Mac mini environment and evaluation

Apple M6, 32 GB, arm64. GitHub and Ollama both worked after a turn-scoped network grant. If blocked, request network access in the new Codex session. No DNS change was needed. Homebrew Ollama 0.40.19 is managed by sh.brew.ollama on 127.0.0.1:11434. The installed inkling-2-mini model advertises vision and answered a text calculation. No scan accuracy result yet.

## Reproduce the backend trial
Plantry source https://github.com/brokdar/Plantry at 8d95feaf44dd27b421a44a9fbbf65b1ad1d06748. The prior workspace used a local Go 1.26.12 darwin-arm64 toolchain under work/go. Go was absent from the system PATH. The bundle excludes downloaded toolchains and upstream source.

With Git and Go 1.26.12 on PATH, run `bash Plantry/evaluate.command` from the extracted root. It checks connectivity, clones a disposable checkout, applies the loopback patch and rice fixture, and runs Go tests. The original upstream run is recorded in packages.txt. The fixture ran separately. The combined launcher was syntax checked. Reuse the printed trial directory for the following commands, starting in its source/backend folder.

```sh
go build -o ../../plantry-local ./cmd/plantry
cd ../..
mkdir -p trial/restore
cd trial
export PLANTRY_PORT=18772 PLANTRY_DB_PATH="$PWD/trial.db" PLANTRY_IMAGE_PATH="$PWD/images"
../plantry-local
```

From a second terminal in the same trial folder, check `curl -fsS http://127.0.0.1:18772/api/health`. For a fresh backup run `PLANTRY_DB_PATH="$PWD/trial.db" ../plantry-local backup -out restore/test.db`. Stop the first server with Control-C. In that first terminal run `PLANTRY_DB_PATH="$PWD/restore/test.db" ../plantry-local` and check health again. From the second terminal run `sqlite3 restore/test.db 'pragma integrity_check;'`. Stop the server when done.

This tests the backend only. The original upstream bind address listens on all interfaces, so retain loopback.patch. Keep the database key private and back up the image directory separately. The v4 server is independent, on port 8765. No production deployment is running from this evaluation.
