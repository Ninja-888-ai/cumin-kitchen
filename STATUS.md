# Status (one line per entry, newest first)

## Now
- codex: week templates backend done (branch codex/templates), reviewed and tested by claude on the mini. API for L1 is below.
- claude: L3b remove cook mode, open on week plan (PR 5) merged
- codex: household acceptance tests moved into the Go suites (plate: TestCuminLinkedLunch, TestCuminStep2*; shopping: TestMarjoram); all pass on the mini (branch codex/acceptance-tests)

## Done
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
- Recipe PDFs are not on the mini yet (needed for C3)
