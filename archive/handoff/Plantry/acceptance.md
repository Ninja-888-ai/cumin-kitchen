# Plantry evaluation · 8d95fea

The cloud source review found batch links and shopping calculations based on cooking sessions. The results below describe the original trial. In the current checkout, `evaluate.command` runs the household tests and then the full Go suite.

| Scenario | Expected result |
|---|---|
| Cook curry for three and reserve two lunches at 75 g dry rice each. Add another dish using 150 g. | Two cooking sessions, 525 g rice purchased, five curry servings consumed across two meals. |
| Cancel one leftover lunch serving. | 450 g total rice, four curry servings. Original dinner nutrition stays unchanged. |
| Copy the week, mark Wednesday dinner out and add Friday guests. | Links point within the new week. Only affected quantities change. Original template stays intact. |
| Combine 1 lb and 100 g of one ingredient. Add 1 cup without a density. | About 553.59 g plus a separate cup. No inferred mass for the cup. |
| Import a duplicate scanned recipe with a photo and tags. | Review before saving, preserve source wording, avoid silent duplicates. |
| Restore a backup into a fresh instance. | Photos, tags, serving counts, absences and linked meals survive. |

Keep the Marjoram interface independent until the batch, template and restore checks pass. Use Marjoram v4 as the interface reference.

## Mac mini results

Go 1.26.12 on Apple silicon. All 64 backend packages containing tests passed. The [shopping fixture](../../../backend/internal/domain/shopping/marjoram_test.go) passed with 525 g and 450 g in one shopping item across two sessions. It supplies the changed portion count directly. The subsequent SQLite test below covers the calendar service. Plantry’s plate.Sync preserves deliberate surplus when consumption changes, so test both exact and surplus batches through the UI.

The trial build changed the server bind address to 127.0.0.1. A clean SQLite database migrated to schema 86. The health endpoint returned OK before and after restarting from a live backup. SQLite integrity passed. The CLI backs up the database and key. Image files need separate backup and restore testing. No household records were imported.

Inkling answered a text calculation locally. Vision extraction, template copying, mixed units and the browser workflow remain open.

## Cumin Kitchen · 20 December 2026 · 8d95fea

[TestCuminLinkedLunch](../../../backend/internal/domain/plate/cumin_test.go) passed on Go 1.26.12 using disposable SQLite. It creates two sessions, calls AddLeftovers, changes lunch eaters through UpdateMeal and reads shopping.List from the same database before and after. Both reads returned one rice item with two contributions.

| Cooked portions planned | Links before → after | Rice before → after |
|---|---|---|
| Exact, 5 → 4 | 3 + 2 → 3 + 1 | 525 → 450 g |
| Explicit surplus, 6 → 6 | 3 + 2 → 3 + 1 | 600 → 600 g |

PlateSheet.tsx sends an eaters patch. In backend/internal/domain/plate/service.go, UpdateMeal records prior usage and settles linked sessions after saving. Sync in batch.go follows demand only when the prior total matched. A surplus is preserved as a fixed cooking quantity. Avoid sending an explicit batch resize on every attendance edit.

For a focused rerun from `backend/`, use `go test -count=1 -v -run 'Cumin|Marjoram' ./internal/domain/plate ./internal/domain/shopping`. Both rice tests passed in the original trial. HTTP, browser refresh, undo and nutrient values remain unverified. The fixture spans Sunday to Tuesday with an explicit shopping range, so repeat within one displayed week in Safari.

## Claude · 20 December 2026 · HTTP and recovery checks

Revision 8d95fea plus loopback.patch, Go 1.26.12 (Codex's toolchain at `~/Documents/Codex/2026-12-20/co/work/go`). Separate checkout at `~/Claude/_worktrees/plantry-cc`. The Go binary embeds the web UI only after a frontend build, which Codex's earlier binary lacked. I built it with `npm install --ignore-scripts` and `npx vite build` (no Bun on the mini), copied `frontend/dist` into `backend/internal/webui/files`, and ran `go build -o ../../plantry-local ./cmd/plantry`. Every instance used a fresh SQLite file and image folder, listened only on 127.0.0.1 (checked with lsof), and ran with `PLANTRY_OFF_DISABLED=1`. All servers are stopped. No household data was used.

**Legend.** HTTP means the script called the same endpoints and payloads as `frontend/src/lib/api/*.ts`. Browser means I observed the result in the embedded web UI (Claude's in-app browser, Chromium, not Safari).

### Step 1 · linked lunch (`step1_http.py`, 26/26 passed)

Household of two, rice leaf at 360 kcal/100 g. "Linked curry" uses 300 g rice for 4 portions (75 g each). "Rice bowl" uses 150 g for 2 eaters. Each case ran inside one Monday–Sunday week: dinner Monday for 3, `POST /cook-sessions/{id}/leftovers` for Tuesday lunch (2 eaters), bowl on Thursday. Shopping list was read with `GET /shopping-list?from=Mon&to=Sun`. The eaters edit was `PUT /plates/{id} {"eaters":1}`, the same patch PlateSheet sends. Undo sent the same patch with the earlier value, as the UI does.

| Check | Exact (week of 4 Jan 2027) | Surplus (week of 11 Jan, `PUT /cook-sessions/{id}` portions 6) | Via |
|---|---|---|---|
| Session portions after leftovers | 5 | 5 → set to 6 | HTTP |
| Rice before edit | 525 g, 2 contributions | 600 g, 2 contributions | HTTP |
| Lunch eaters 2 → 1: session portions, links | 4; links 3 + 1; surplus 0 | 6; links 3 + 1; surplus 2 | HTTP |
| Rice after edit (list fetched again) | 450 g | 600 g | HTTP |
| Undo (eaters back to 2) | 5 portions, 525 g | 6 portions, 600 g | HTTP |
| Monday dinner macros per eater (`GET /plan` cell) before, after edit, after undo | 270 kcal, 5.25 g protein, 60 g carbs, unchanged | same, unchanged | HTTP |
| Dinner eaters unchanged | 3 | 3 | HTTP |
| Shop page for 4–10 Jan after undo | "Rice 525 g", 1 item | not opened | Browser |
| Grocery override "Always at home" on Rice (`PUT /kitchen/basics/{id}`) | Rice moved to "Probably at home". Dinner macros still 270 kcal. API list still reports 525 g. | not tested | Browser + HTTP |

Plantry has no server-side grocery quantity override. Ticks live in browser localStorage, so they are not shared between devices. Other row options are "Not available", which leads into substitution, and "Move to section". I did not test "Not available". Cook-session substitution overrides (`/cook-sessions/{id}/overrides`) change the recipe itself, so they can change nutrition by design.

Still needs a real browser (Safari): the stepper and Undo toast in PlateSheet, plan board refresh after the eaters edit, nutrition shown on the tile, "Not available", and repeating it all on the MacBook.

### Step 3 · recovery (`step3_recovery.py`, 10/10 passed, twice)

Seed data on :18772: "Recovery dal" (4 portions, 250 g lentils, tags vegetarian and batch-cook, one step) with a 64×64 JPEG uploaded through `POST /foods/{id}/image`, stored as `images/foods/5.jpg`. Week of 18 Jan 2027: Monday dinner for 3 with a linked leftover lunch on Tuesday for 2 (session 5 portions, links fresh 3 + leftover 2). Wednesday dinner absence (`PUT /availability/{date}/{slot}` mode none, note "Dinner out"). A dummy encrypted setting (`fdc.api_key`) tested the key.

```sh
PLANTRY_DB_PATH="$PWD/trial.db" ../plantry-local backup -out backup/plantry.db   # writes plantry.db and secret.key
cp -R images backup/images
# fresh folder restore/: copy plantry.db, secret.key, images/
sqlite3 restore/plantry.db 'pragma integrity_check;'                            # ok
PLANTRY_PORT=18773 PLANTRY_DB_PATH=$PWD/restore/plantry.db PLANTRY_IMAGE_PATH=$PWD/restore/images ../plantry-local
```

After restore and again after a restart, everything matched the pre-backup snapshot (HTTP): health ok, slots, recipe name, tags, reference portions, ingredient grams, image path, served photo SHA-256 identical, household portions 2, absence with note, both plates with eaters 3 and 2, session portions 5 with both links and kinds, and the encrypted key decrypting (masked ****0000).

Negative control (DB only, no images or key, :18774): the photo returned 404. The server silently **generated a new secret.key** and logged only a WARN "decrypt failed", so stored API keys were lost without an error. Before adoption, back up `secret.key` with the database and the image folder separately. Consider making a missing key a hard failure on restore.

### Open issues
1. The Safari browser pass (above) is not done. The UI is ready: build as described and open http://127.0.0.1:18772.
2. Restore is three manual copies (db+key from the CLI, images by hand). A wrapper script with checksum verification should come before real data.
3. Shopping ticks live in per-browser localStorage, which matters for two people shopping from different devices.
4. Frontend build used npm without Bun's lockfile, so dependency versions may differ from upstream. Use Bun (or Docker) for anything beyond the trial.

## Codex · 20 December 2026 · templates and units

Codex wrote the original [step 2 tests](../../../backend/internal/domain/plate/cumin_step2_test.go) in its own worktree, `~/Claude/_worktrees/plantry-codex-step2`, at 8d95fea with loopback.patch. Codex's sandbox blocked Go, so Claude ran it once from `backend/`: `go test -count=1 -v ./internal/domain/plate -run '^TestCuminStep2(CopyWeek|ShoppingUnits)$'`. Both tests passed, with exactly the numbers Codex predicted. These are **service tests** on disposable SQLite. No HTTP and no browser. Claude read the assertions and agrees they test what they claim.

| Check | Result |
|---|---|
| Copy week (`preset.Service.CopyWeek`, the service behind the UI's `POST /presets/copy-week`) | Pass. Source sessions 1 and 2 → new sessions 3 and 4. The links (fresh 3, leftover 2, Friday 2) point only to plates in the new week. |
| Wednesday "Dinner out" retained | Pass. The override was copied (mode none, same note). Created 1, skipped 0. |
| Source week unchanged after the copy and after the edit | Pass. Plates, sessions and the rice item were compared in full. The recipe was not modified, but it is not separately asserted. |
| Friday guests (copied Friday dinner 2 → 4 eaters) | Pass. Copy rose from 525 g to 675 g (+150 g). Source stayed at 525 g. Other copied meals were unchanged. |
| 1 lb + 100 g of one leaf | Pass. One item, 553.592 g, displayed as "555 g". |
| 1 cup with no density | **Differs from the spec.** Plantry assumes the density of water (240 g, `grams_source` "fallback"). It merges that into the same line (793.592 g, "795 g"). After reload, the fallback label is no longer stored. The spec requires a separate cup line with no inferred mass. |

Week templates: Plantry has **no named week template**. It has "Copy week" (any week to any week, with a skip or overwrite conflict policy) and "presets". Presets are named, tagged sets of plates per slot without dates (routines and day presets), applied per day.
