# Cumin Kitchen

Household meal planner for two people. Fork of Plantry (https://github.com/brokdar/plantry) frozen at 8d95fea. It is our own code now: no upstream merges. One Go binary with an embedded React SPA and one SQLite file. Runs on the Mac mini. Home Wi-Fi only (no Tailscale, no internet exposure): the launchd job (as the hidden user `_cumin`) sets `PLANTRY_BIND` so devices on the home network reach `http://mini-monster.local:<port>`. The guest Wi-Fi must stay separate. No app login by design.

Read before you change an area: `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `docs/factory/CORRECTNESS.md`. Work plan and lanes: `PLAN.md`. Status between agents: `STATUS.md`.

## Two agents (Claude and Codex)
1. Each lane in `PLAN.md` owns its folders. Do not edit files in the other lane. Ask under "Requests" in `STATUS.md`.
2. One branch per task, from `main`: `claude/<task>` or `codex/<task>`. Open a pull request. Commit messages start with `[claude]` or `[codex]`.
3. Update your line in `STATUS.md` when you start and finish a task.
4. Cross-review only at the check points in `PLAN.md`. The reviewer runs the tests.

## Checks
| When | Command |
|---|---|
| While editing | `go test ./<pkg> -run <Test>` (in `backend/`), `bunx vitest related --run <files>` (in `frontend/`) |
| Before a PR | `scripts/check.sh --full` if the tools are installed, otherwise the Go and Vitest suites of the changed areas |

Build the frontend with Bun (`bun install`, `bun run build`), not npm, so the lockfile applies.

## Never
- Commit a key, token, `.env`, `secret.key`, a database or real household data.
- Change the default bind (127.0.0.1). Only the launchd job on the mini sets `PLANTRY_BIND`. Never forward a router port to the mini.
- Use real household data in tests. Use disposable SQLite files.
