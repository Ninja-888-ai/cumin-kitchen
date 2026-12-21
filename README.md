# Cumin Kitchen

Household meal planner for two people. It is a fork of [Plantry](https://github.com/brokdar/plantry) frozen at `8d95fea`, now our own code (no upstream merges). One Go binary with an embedded React app and one SQLite file. The app is called **Cumin** on screen.

## Read in this order
1. `AGENTS.md`: rules for coding agents (branches, checks, commit trailers, never-do list).
2. `STATUS.md` → "Handoff": where the app runs, what is done, what remains.
3. `PLAN.md`: decisions and the v1 work plan.
4. `CHANGES.md`: what we removed or changed from Plantry.
5. `ops/README.md`: install, backup and restore on the Mac mini.

## Where it runs
- Mac mini, home Wi-Fi only: http://mini-monster.local:8080. No login, no internet exposure, no Docker.
- Runs as the hidden user `_cumin`, starts at boot. Daily backup, copied to OneDrive. Details: `ops/README.md`.

## Development
Short version (full details in `docs/plantry-README.md` → "Development", which still applies):

```bash
# from the repository root
(cd backend && go test ./...)                       # Go tests
(cd frontend && bun install && bun run check)       # lint, types, unit tests
(cd frontend && bun run e2e)                        # Playwright tests
scripts/check.sh --full                             # everything, before a pull request
```

Use Bun, not npm. Code and module names stay `plantry`.

## Not in this README
`docs/plantry-README.md` is the original Plantry README. Its Quick start, Docker and server steps do not apply here, and it lists features we removed (cook mode, German) or hid (the assistant and recipe discovery show only with an AI provider).

## License
See `LICENSE` and `NOTICE` (credit to Plantry).
