# Status (one line per entry, newest first)

## Now
- 2026-12-23 claude: new logo (heart of two cumin seeds, Rozha One lettering) and iPhone Home Screen icon. Branch `claude/project-thread-7avtd5`. Needs an app update on the mini after the merge; then remove and add the Home Screen icon again on each phone.
- 2026-12-23 claude: tighter cook mode (Next right below the step text) a shorter open meal (no diet line, single foods apart from recipes), only recipes are suggested (never single foods), and no ratings anywhere. PR 44, merged 2026-12-24. `docs/BEHAVIOUR_SPEC.md` is v1.8 since then and says the same (Neeraj approved). Branch `claude/project-thread-qfq4lk`. Needs an app update on the mini.
- 2026-12-23 claude: cook mode is back, with amounts in the steps (`frontend/src/components/cook`, `frontend/src/lib/cook`). Branch `claude/project-thread-yqh841`, after PR 42. Limits over plain http: the screen can go off, and a timer cannot ring while the phone is locked. Needs an app update on the mini after the merge.
- 2026-12-23 claude: UX changes from the approved review (recipe links on Today, phone recipe page, copy on the phone Shop page, plan opens on today, search by ingredient, less clutter). Branch `claude/project-thread-yqh841`. Needs an app update on the mini after the merge.
- 2026-12-23 claude: photo look-up. "Find photo" on a recipe finds free photos (Openverse, else Wikimedia Commons) and saves the author and license (migration 00089). Branch `claude/project-thread-6n9kp1`. Needs an app update on the mini after the merge; the mini needs internet access for the search.
- 2026-12-23 claude: add a recipe from copied text (Recipes → Add recipe → Paste recipe text), and "No quantity" in the import review. Branch `claude/project-thread-6n9kp1`. Merge PR 38 too: it sends the low thinking setting to Ollama, which this uses. Needs an app update on the mini after the merge.
- 2026-12-23 claude: ingredient weights stay as saved, and recipes show an estimated weight next to non-gram amounts. Branch `claude/project-thread-833ysx`. After the update is on the mini: back up, set recipe 76 red cabbage to 500 g and the food's piece to 1000 g (Neeraj said yes); recipes 431, 532 and 622 stay as they are.
- 2026-12-22 claude: faster assistant with the local model (short tool texts, thinking setting sent to Ollama). Branch `claude/project-thread-hqrfsl`. Needs an app update on the mini after the merge.
- 2026-12-22 claude: several recipes per meal, part 1 (adding): one add screen, recipe page adds to a filled meal. Branch `claude/project-thread-9df0jz`. Part 2 (viewing): the week tile and the open meal show every recipe; its own pull request. Needs an app update on the mini after the merge.
- 2026-12-22 claude: shopping list keeps the ingredients of an inner recipe without quantities. Branch `claude/shopping-nested-no-qty`. Needs an app update on the mini after the merge.
- 2026-12-22 claude: ingredients without a quantity show "no qty", the recipe editor takes an empty amount, and a recipe without quantities shows "calories unknown". Branch `claude/project-thread-0982qq`. Needs an app update on the mini after the merge.
- 2026-12-21 claude: handoff. Everything below is merged and live on the mini (`9daa7274`); main CI passes (after PR 32). No open pull requests. Open problem: "Generate plan" fails for the week of Dec 22 (see "Open problems" in the handoff).
- 2026-12-21 claude: branch `claude/meal-plan-autogeneration-c4a3d6`: Ollama provider, no back-to-back meals, "Already on hand" in the plan wizard. Measured on a copy of the database: 8 repeats a week before, 1 now (the first day). PR 30, live since 2026-12-21 (`9daa7274`).
- 2026-12-21 claude: People per meal on the week plan (menu 1 to 25 on each tile, limit per meal raised from 20 to 25). PR 29 (+ PR 31 test fix), live since 2026-12-21.
- 2026-12-21 claude: Cumin look and UX pass (theme v2): new colours, title font, logo, recipe covers, compact plan tiles, servings on one line, cup fractions. PR 27, live since 2026-12-21.
- 2026-12-21 claude: 34 recipes added from 10 scanned PDFs (154 in the live app). Method and scripts for the next batch: `ops/recipe-import/` (branch `claude/recipe-import-method`).
- 2026-12-21 claude: v1 done. Neeraj passed the Safari test (L2, L5). Next: Neeraj writes up changes to make the flow better.
- 2026-12-21 claude: L7 done (backup, OneDrive copy and a throwaway restore checked). Next: Neeraj's Safari test.
- 2026-12-21 claude: L6 done (`frontend/e2e/templates.spec.ts`, branch `claude/e2e-templates`).
- 2026-12-21 claude: v1 handoff to a new coding agent. Next agent: read "Start here" in `AGENTS.md`, then this section.
- 2026-12-20 claude: recipe import into the live app is done; branch claude/servings-missing (PR 18) asks for missing servings in the plan.

## Handoff (2026-12-21)

### Where things run
1. Live app: http://mini-monster.local:8080 on the home Wi-Fi. Installed 2026-12-21 17:42 from main `9daa7274` (PR 30) with `ops/install-mini.sh`; PR 32 after it changes tests only. The live app has 154 recipes (120 imported 2026-12-20, 34 from scanned PDFs on 2026-12-21), so back up before you change data.
2. The app runs as the hidden user `_cumin`. Jobs: `com.cumin-kitchen.server` and `com.cumin-kitchen.backup` (system), `com.cumin-kitchen.offsite` (the household user). Data: `/Library/Application Support/Cumin/data`. Full details: `ops/README.md`.
3. Backups: `_cumin` writes at 02:50; the offsite job copies to OneDrive `claude/_backups/Cumin`, keep 14.
4. The old per-user data folder (`Library/Application Support/CuminKitchen` in the household user's home) is still on the mini. Delete it only after Neeraj says yes.
5. Mac mini tools: Go is under `~/Claude/_tools/go1.26.12` (not on PATH; put its `bin` folder on PATH before `ops/install-mini.sh`). Bun is on PATH. FileVault is on: after a restart, Neeraj logs in once, then the app starts.
6. Agents never run `sudo`. Neeraj runs the installer and any restore. After a docs-only change, no new install is needed.
7. The repository clone on the mini is the project folder (`Meal Planning App`). Pull main there before you work. It was on main at `9daa7274`, clean, on 2026-12-21.
8. Logs and run records (how to debug the live app): `ops/README.md` → "When something goes wrong".
9. Update the live app: pull main in the project folder, then Neeraj runs (it asks for his admin password):
   `cd "<project folder>" && PATH="$HOME/Claude/_tools/go1.26.12/bin:$PATH" ops/install-mini.sh`
   Check first that `backend/db/migrations` did not change since the live commit; if it did, back up first.
10. In a worktree (`.claude/worktrees/*`), prefix Go commands with `GOWORK=off` and put Go on PATH as in 5.

### Done in v1
- PR 1-14: Plantry import, cook mode and German removed, opens on the week plan, assistant hidden without a provider, `PLANTRY_BIND`, rename to Cumin, cup without a density kept as its own line and liquids in ml (PR 4), week templates (backend PR 13, screens PR 14), `_cumin` system install with backup, offsite copy and restore (PR 12). Details: `CHANGES.md`.

### Done after v1 (2026-12-21, all live)
- PR 23, 26: recipe import method and nutrition (`ops/recipe-import/`).
- PR 24: secrets guard fix.
- PR 27: Cumin look and UX pass (theme v2), see `CHANGES.md`.
- PR 28: shopping folds a food's to-taste line into its amount line.
- PR 29: people per meal: a people menu (1 to 25) on each meal tile of the week plan (`frontend/src/components/plan/PeopleMenu.tsx`). A pick saves at once with Undo; shopping follows. Per-meal limit 25 (`plate.MaxEaters`); the household default stays at most 20. PR 31 fixed a type error in its test.
- PR 30: Ollama provider, no back-to-back meals (heuristic `h53`, `planning/backtoback.go`), "Already on hand" in the plan wizard (`planning/onhand.go`). Its last commit also: gofumpt fix, `plantry-eval` test reads `planning.HeuristicVersion`, and a day replan's empty breakfast now gets the cold-plate fallback (`planning/dayfill.go`, `dayfill_breakfast_test.go`).
- PR 32: jsdom 29.1.1 (parse5 advisory GHSA-wp8c-jm64-5g84); the "Known vulnerabilities" check runs only on pushes to main.

### Open problems (2026-12-21)
1. "Generate plan" for the week Dec 22-28 fails every time ("A hard rule is still open, so nothing was saved: frozen portions (2026-12-28)"; runs 4, 5 and 7 in Settings → Assistant → Insights). Cause, in the live data, not in code: two pinned meals were added by hand (no AI run). Mon Dec 28 lunch cooks Vegetable lasagna (session 35) and Hearts of palm ceviche (session 36), 8 portions each, keep 3 days (use by Dec 31). Fri Jan 1 lunch and dinner eat 3 portions of each, so 6 portions count as frozen (freezing is on), but both batches have 0 frozen portions (H3 `frozen_deficit`). Pinned plates are kept, so every run fails. Sun Dec 27 also has only Blueberry cheesecake at lunch (about 508 kcal, under the day's floor, H9) and no dinner. Fix, after Neeraj chooses: set the lasagna's frozen portions to 6 (ceviche does not freeze well), or unpin or change the Jan 1 meals; add a dinner or a main on Dec 27. Neeraj has not chosen yet.
2. Done: `docs/BEHAVIOUR_SPEC.md` v1.8 (2026-12-24) no longer describes a cold plate. The spec is signed: change it only with Neeraj's yes.

### Remaining after v1
1. Recipe import (`PLAN.md` C3): owned by the recipe import thread, not by the next coding agent. 154 recipes are in the live app (120 on 2026-12-20, 34 from scanned PDFs on 2026-12-21; method in `ops/recipe-import/`). Tags "servings missing" (91 recipes) and "check amounts" (47) mark what Neeraj still checks.

### Live settings (read from the app, 2026-12-21)
Neeraj set these after the install.
1. Assistant: provider Ollama (this Mac), model `inkling-2-mini:latest`.
2. Meals: Breakfast (light), lunch and dinner are active. Freezing is on (freezer keep 90 days).
3. Profile: weight 60 kg, protein g per kg not set (protein is then only reported, no protein add-on), household 2 portions, 2200 kcal.
4. Diet type is still "vegetarian" while the library has chicken and fish: Neeraj's call, ask before you change it.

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
