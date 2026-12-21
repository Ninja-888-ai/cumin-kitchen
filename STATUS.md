# Status (one line per entry, newest first)

## Now
- 2026-12-21 claude: v1 handoff to a new coding agent (this entry). Next agent: read "Start here" in `AGENTS.md`, then this section.

## Handoff (2026-12-21)

### Where things run
1. Live app: http://mini-monster.local:8080 on the home Wi-Fi. Installed from main (tree of `c15776b`, PR 14 and PR 12) with `ops/install-mini.sh`. The live app has no recipes yet.
2. The app runs as the hidden user `_cumin`. Jobs: `com.cumin-kitchen.server` and `com.cumin-kitchen.backup` (system), `com.cumin-kitchen.offsite` (the household user). Data: `/Library/Application Support/Cumin/data`. Full details: `ops/README.md`.
3. Backups: `_cumin` writes at 02:50; the offsite job copies to OneDrive `claude/_backups/Cumin`, keep 14.
4. The old per-user data folder (`Library/Application Support/CuminKitchen` in the household user's home) is still on the mini. Delete it only after Neeraj says yes.
5. Mac mini tools: Go is under `~/Claude/_tools/go1.26.12` (not on PATH; put its `bin` folder on PATH before `ops/install-mini.sh`). Bun is on PATH. FileVault is on: after a restart, Neeraj logs in once, then the app starts.
6. Agents never run `sudo`. Neeraj runs the installer and any restore. After a docs-only change, no new install is needed.
7. The repository clone on the mini is the project folder (`Meal Planning App`). Pull main there before you work.

### Done in v1
- PR 1-14: Plantry import, cook mode and German removed, opens on the week plan, assistant hidden without a provider, `PLANTRY_BIND`, rename to Cumin, cup without a density kept as its own line and liquids in ml (PR 4), week templates (backend PR 13, screens PR 14), `_cumin` system install with backup, offsite copy and restore (PR 12). Details: `CHANGES.md`.

### Remaining for v1 (in this order)
1. Playwright tests for the week template screens (`PLAN.md` L6): save, rename, delete, apply with confirm, Undo. Put them in `frontend/e2e/`.
2. Backup and restore check (`PLAN.md` L7): the install health check passed on 2026-12-21 (port 8080 answers 200, the app runs as `_cumin`, server and backup jobs loaded). Not proven yet: the first 02:50 backup and its OneDrive copy. Check both. Then restore a copy into a throwaway folder and open it. Neeraj runs any `sudo` step.
3. Safari test (`PLAN.md` L2 and L5): Neeraj plans a real household week on the live address in Safari, target under 10 minutes, and checks "Copy as text" on the shopping list.
4. Recipe import (`PLAN.md` C3): owned by the recipe import thread, not by the next coding agent. Text conversion is done (118 recipes, 23 to review). Loading into a trial copy is not finished (counted items without weights, "to taste" rules, a duplicate food name crash). Automatic food matching is wrong for paneer, ricotta, cornmeal and water chestnuts.

### Work outside main (on the Mac mini clone, checked 2026-12-21)
1. `claude/servings-missing`: one finished commit (`79fe2683`) that asks for missing servings when a recipe is in the plan. Codex was reviewing it from another session. Not on GitHub as a PR yet.
2. `feat-units`: uncommitted changes in 62 files, old `app/` layout (before the Plantry import). PR 4 may replace part of it. Not compared yet. Exists only on the mini.
3. `feat-ollama`: uncommitted changes in 7 files plus new files, old layout. AI assistant is v2. Exists only on the mini.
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
