# Status (one line per entry, newest first)

## Now
- 2026-12-20 claude: the plan asks for missing servings (tag "servings missing"), branch claude/servings-missing. Recipe import into the live app is done through the API; the live app has recipes now, so back up before you change data.
- 2026-12-20 claude: v1 handoff to a new thread (this entry). Next agent: start here.

## Handoff (2026-12-20, end of the first v1 thread)

### Where things run
- Live app: http://mini-monster.local:8080 (main at aaa047d or later, installed with `ops/install-mini.sh`). Runs as the hidden user `_cumin` (system launchd jobs `com.cumin-kitchen.server` and `com.cumin-kitchen.backup`; user job `com.cumin-kitchen.offsite`). Data: `/Library/Application Support/Cumin/data`. Health checked after the install: app answers, listener is `_cumin`, offsite job can read the backup folder. The recipes are imported (2026-12-20).
- Backups: `_cumin` writes at 02:50 to staging; the offsite job copies to OneDrive `claude/_backups/Cumin`, keep 14. See `ops/README.md`.
- Old per-user data folder (Application Support/CuminKitchen in the user home) is still on the mini. Delete only after Neeraj says yes.
- Go on the mini is not on PATH (see `ops/README.md`). Codex runs on the mini through a Claude Remote Control session. Agents never run sudo; Neeraj runs the installer.

### Done in v1
- PR 1-14: Plantry import, cook mode and German removed, opens on the week plan, assistant hidden without a provider, `PLANTRY_BIND`, rename to Cumin, week templates (backend PR 13 + UI PR 14), `_cumin` system install with backup, offsite copy and restore (PR 12). Details in `CHANGES.md`.

### Remaining for v1
1. Check that the first 02:50 backup ran and reached OneDrive, then do a test restore into a throwaway folder.
2. Recipe import (owned by the recipe import thread): text conversion done (118 recipes, 23 to review), load into a trial copy not finished (counted items without weights, "to taste" rules, duplicate food name crash). Automatic food matching is wrong for paneer, ricotta, cornmeal, water chestnuts. Nothing goes into the live app without Neeraj's yes.
3. Playwright tests for week templates.
4. Safari household-week test on the live address.
5. Cup without density (today folded as 240 g water): fix or document.
6. Email/Reminders export of the shopping list.
7. Update `PLAN.md` to match this list. Theme work is after v1.

### Open questions for Neeraj (recipes)
1. Chicken curry (3 Gmail PDFs): amounts?
2. "Chicken masala (Akshay)": recipe text?
3. Keep one of each likely duplicate (fish/tofu tacos, firecracker lettuce wraps, egg muffins, lemon cake)?
4. Import the 23 incomplete recipes with a "check" note?
5. Mango cheesecake: steam 40-45 min or 1 hour?

## Done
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
