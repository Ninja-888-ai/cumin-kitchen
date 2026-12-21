# Cumin Kitchen

Household meal planner for two people. Fork of Plantry (https://github.com/brokdar/plantry) frozen at 8d95fea. It is our own code now: no upstream merges. One Go binary with an embedded React SPA and one SQLite file. Runs on the Mac mini. Home Wi-Fi only (no Tailscale, no internet exposure): the launchd job (as the hidden user `_cumin`) sets `PLANTRY_BIND` so devices on the home network reach `http://mini-monster.local:<port>`. The guest Wi-Fi must stay separate. No app login by design.

Read before you change an area: `backend/CLAUDE.md`, `frontend/CLAUDE.md`, `docs/factory/CORRECTNESS.md`. Work plan and lanes: `PLAN.md`. Status between agents: `STATUS.md`.

## Start here (a new agent)
1. Read `STATUS.md` → "Handoff". It says where the app runs, what is done and what remains, in order.
2. Read `PLAN.md` for the decisions. Do not change a decision without Neeraj's yes.
3. Read `CHANGES.md` for what we removed or changed from Plantry, and `ops/README.md` before you touch the install.
4. Pull `main` in the project folder on the Mac mini before you work there.
5. Neeraj wants: a plan before any code change, numbered points, simple English, short replies.
6. `README.md` is short. `docs/plantry-README.md` is the old Plantry README: its Development section applies, its install steps do not.
7. Some work is not on `main` yet: see `STATUS.md` → "Work outside main". Do not redo or delete it without Neeraj's yes.
8. The live app on the mini: logs, run records and how to check the version are in `ops/README.md` → "When something goes wrong". Open problems are in `STATUS.md` → "Open problems".

## Two agents (Claude and Codex)
The lane rules apply when two agents work at the same time. One agent alone may work in all folders, but still uses branches, pull requests and `STATUS.md`. A new agent uses its own branch prefix and commit tag, for example `agent/<task>` and `[agent]`.

1. Each lane in `PLAN.md` owns its folders. Do not edit files in the other lane. Ask under "Requests" in `STATUS.md`.
2. One branch per task, from `main`: `claude/<task>` or `codex/<task>`. Open a pull request. Commit messages start with `[claude]` or `[codex]`.
3. Update your line in `STATUS.md` when you start and finish a task.
4. Cross-review only at the check points in `PLAN.md`. The reviewer runs the tests.

## Checks
| When | Command |
|---|---|
| While editing | `go test ./<pkg> -run <Test>` (in `backend/`), `bunx vitest related --run <files>` (in `frontend/`) |
| Before a PR | `scripts/check.sh --full` if the tools are installed, otherwise the Go and Vitest suites of the changed areas |

### Commit trailers for changed tests
CI runs `go run ./cmd/test-integrity` (in `backend/`). If you weaken, change or delete a test, add one trailer per item to the commit message:
`Test-change: <full path from the repository root> — <why the old check was wrong>`
Example: `Test-change: frontend/src/routes/cook.test.tsx — cook mode is removed`.
A short file name or a test name alone can fail the check. Copy the exact lines that the check prints. A fix without a test needs `Regression-test: none — <why no test can reproduce it>`.

### Pull request text
`scripts/check-pr-body.py` checks the PR body: no home paths (`/Users/`, `~/`), no e-mail addresses, sections Why / What changed / Notes (see `.github/pull_request_template.md`).

Build the frontend with Bun (`bun install`, `bun run build`), not npm, so the lockfile applies.

## Never
- Commit a key, token, `.env`, `secret.key`, a database or real household data.
- Change the default bind (127.0.0.1). Only the launchd job on the mini sets `PLANTRY_BIND`. Never forward a router port to the mini.
- Use real household data in tests. Use disposable SQLite files.
