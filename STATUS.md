# Status (one line per entry, newest first)

## Now
- 2026-12-22 claude: ingredients without a quantity show "no qty", the recipe editor takes an empty amount, and a recipe without quantities shows "calories unknown". Branch `claude/project-thread-0982qq`. Needs an app update on the mini after the merge.
- 2026-12-21 claude: branch `claude/meal-plan-autogeneration-c4a3d6`: Ollama provider, no back-to-back meals, "Already on hand" in the plan wizard. Measured on a copy of the database: 8 repeats a week before, 1 now (the first day). Needs an app update on the mini, then the settings in "After the next install" below.
- 2026-12-21 claude: People per meal on the week plan (menu 1 to 25 on each tile, limit per meal raised from 20 to 25). Branch `claude/meal-servings-weekly-plan-106bf3`. Needs an app update on the mini after the merge.
- 2026-12-21 claude: Cumin look and UX pass (theme v2): new colours, title font, logo, recipe covers, compact plan tiles, servings on one line, cup fractions. Branch `claude/cumin-design-ux-d6ab60`. Needs an app update on the mini after the merge.
- 2026-12-21 claude: 34 recipes added from 10 scanned PDFs (154 in the live app). Method and scripts for the next batch: `ops/recipe-import/` (branch `claude/recipe-import-method`).
- 2026-12-21 claude: v1 done. Neeraj passed the Safari test (L2, L5). Next: Neeraj writes up changes to make the flow better.
- 2026-12-21 claude: L7 done (backup, OneDrive copy and a throwaway restore checked). Next: Neeraj's Safari test.
- 2026-12-21 claude: L6 done (`frontend/e2e/templates.spec.ts`, branch `claude/e2e-templates`).
- 2026-12-21 claude: v1 handoff to a new coding agent. Next agent: read "Start here" in `AGENTS.md`, then this section.
- 2026-12-20 claude: recipe import into the live app is done; branch claude/servings-missing (PR 18) asks for missing servings in the plan.

## Handoff (2026-12-21)

### Where things run
1. Live app: http://mini-monster.local:8080 on the home Wi-Fi. Installed from main (tree of `c15776b`, PR 14 and PR 12) with `ops/install-mini.sh`. The live app has 154 recipes (120 imported 2026-12-20, 34 from scanned PDFs on 2026-12-21), so back up before you change data.
2. The app runs as the hidden user `_cumin`. Jobs: `com.cumin-kitchen.server` and `com.cumin-kitchen.backup` (system), `com.cumin-kitchen.offsite` (the household user). Data: `/Library/Application Support/Cumin/data`. Full details: `ops/README.md`.
3. Backups: `_cumin` writes at 02:50; the offsite job copies to OneDrive `claude/_backups/Cumin`, keep 14.
4. The old per-user data folder (`Library/Application Support/CuminKitchen` in the household user's home) is still on the mini. Delete it only after Neeraj says yes.
5. Mac mini tools: Go is under `~/Claude/_tools/go1.26.12` (not on PATH; put its `bin` folder on PATH before `ops/install-mini.sh`). Bun is on PATH. FileVault is on: after a restart, Neeraj logs in once, then the app starts.
6. Agents never run `sudo`. Neeraj runs the installer and any restore. After a docs-only change, no new install is needed.
7. The repository clone on the mini is the project folder (`Meal Planning App`). Pull main there before you work.

### Done in v1
- PR 1-14: Plantry import, cook mode and German removed, opens on the week plan, assistant hidden without a provider, `PLANTRY_BIND`, rename to Cumin, cup without a density kept as its own line and liquids in ml (PR 4), week templates (backend PR 13, screens PR 14), `_cumin` system install with backup, offsite copy and restore (PR 12). Details: `CHANGES.md`.

### Remaining after v1
1. Recipe import (`PLAN.md` C3): owned by the recipe import thread, not by the next coding agent. 154 recipes are in the live app (120 on 2026-12-20, 34 from scanned PDFs on 2026-12-21; method in `ops/recipe-import/`). Tags "servings missing" (91 recipes) and "check amounts" (47) mark what Neeraj still checks.

### After the next install (Neeraj, in the app)
1. Settings → Assistant: provider "Ollama (this Mac)", model `inkling-2-mini:latest`.
2. Settings → Meals: turn breakfast on and set it to No plate every day. The day's targets then leave out breakfast (about 1600 of 2200 kcal).
3. Settings → Profile: weight and protein g per kg, so low-protein days get a protein add-on. Without them protein is only reported.
4. Profile says "vegetarian" but the library has chicken and fish: check the diet type.

### Work outside main (on the Mac mini clone, checked 2026-12-21)
1. `claude/servings-missing`: PR 18, merged and live (the live build `bcaeaf88` holds it, checked 2026-12-21).
2. `feat-units`: uncommitted changes in 62 files, old `app/` layout (before the Plantry import). PR 4 may replace part of it. Not compared yet. Exists only on the mini.
3. `feat-ollama`: uncommitted changes in 7 files plus new files, old layout. Superseded by `claude/meal-plan-autogeneration-c4a3d6` (its code was ported). Exists only on the mini; delete after Neeraj's yes.
4. `v1`: three early setup commits, nothing uncommitted.
Keep all four until Neeraj decides.

### Decided, not v1
- Email or Reminders export: "Copy as text" is enough for v1.
- Theme: v2. AI assistant (Ollama): v2.

### Open questions for Neeraj (recipes)
1. Chicken curry (3 Gmail PDFs): amounts?
2. "Chicken masala (Akshay)": recipe text?
3. Keep one of each likely duplicate (fish/tofu tacos, firecracker lettuce wraps, egg muffins, lemon cake)?
4. Import the 23 incomplete recipes with a "check" note?
5. Mango cheesecake: steam 40-45 min or 1 hour?

## Done
- 2026-12-21 Neeraj: Safari test passed: a real household week planned on the live address, and "Copy as text" works over plain HTTP on Wi-Fi (L2, L5). v1 is done.
- 2026-12-21 claude: L7 backup and restore check. Backup `2026-12-21_025002` ran at 02:50 and reached OneDrive at 02:55; both copies pass their checksums; the database passes `integrity_check` and has 120 recipes and 352 ingredients. `restore.sh` with `CUMIN_NO_SERVICE=1` restored it into a throwaway folder; the installed program opened it (health 200, 120 recipes, plan page loads). A damaged database and a missing `secret.key` are refused and nothing is restored. Not proven: pruning to 14 (check around 2027-01-04: 14 folders in both places) and the live swap with `sudo` (same script; launchctl and chown not run). Small finding: after a restore into an empty folder the log names a `data.before-restore-…` folder that does not exist (message only).
- 2026-12-21 claude: L6 Playwright tests for week templates (save, rename, delete, apply with confirm, Undo), plus a unit test for the inactive-meal error
- 2026-12-21 claude: docs updated for the handoff (AGENTS start here and Test-change rule, PLAN status marks, CHANGES fixes)
- 2026-12-20 claude+codex: PR 6-14 merged; `_cumin` install done on the mini
- 2026-12-20 claude: baseline commit 1f58569; Plantry checks steps 1 and 3 passed (archive/handoff/Plantry/acceptance.md on the mini)
- 2026-12-20 codex: step 2 templates and units (cup without density fails spec)

## Requests

## Week templates API for L1

Send JSON. A summary is `{id: number, name: string, meal_count: number}`. Both starts are `YYYY-MM-DD` on the configured shopping day. Names are trimmed and keep their casing.

| Route | Body | Success |
| --- | --- | --- |
| POST `/api/templates` | `{name, source_start}` | 201 summary |
| GET `/api/templates` | none | 200 summary array in case-insensitive name order |
| PATCH `/api/templates/{id}` | `{name}` | 200 summary |
| DELETE `/api/templates/{id}` | none | 204 no body |
| POST `/api/templates/{id}/apply` | `{target_start, confirm: true}` | 200 Copy week result below |

Apply replaces all seven days, including pinned meals and gaps. For Undo, send `DELETE /api/plates/{id}` for each ID in `created_plate_ids`, then POST `removed` (the full `{plates, sessions}` snapshot) to `/api/plan/restore`. The remaining fields `skipped_occupied`, `skipped_unavailable`, `skipped_no_slot`, `created_overrides` and `skipped_overrides` are all `[]`. Refresh Plan, Today and Shopping on success.

Errors use `{status, message_key, params?}`. All params are strings.

- 400 `error.invalid_id`, `error.invalid_date` (missing or malformed start), `error.plan.invalid_start` (wrong weekday), `error.invalid_body` (bad JSON, blank name or missing/false confirmation), `error.template.empty_week` (no source plates).
- 404 `error.not_found` (unknown template).
- 409 `error.template.duplicate_name` (including Unicode case matches), `error.template.food_missing` with `{food_id}`, `error.template.slot_inactive` (missing or inactive slot) or `error.plate.cell_unavailable` (No plate). Both slot errors include `{date, day, slot_id, meal}`, for example `{"date":"2027-01-04","day":"Monday","slot_id":"3","meal":"dinner"}`. The server checks both meal and cook times. A conflict leaves the week unchanged.
- Standard write guards return 403 `error.request.cross_site` or 415 `error.request.content_type`. Unexpected failures return 500 `error.server`.

## Blocked
- none
