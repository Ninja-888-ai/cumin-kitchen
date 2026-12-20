# Plantry evaluation · 8d95fea

The cloud source review found batch links and shopping calculations based on cooking sessions. Local backend results follow below. The companion script checks connectivity and runs upstream Go tests in a fresh checkout when Go is available. The household scenarios below require separate checks with disposable data.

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

Go 1.26.12 on Apple silicon. All 64 backend packages containing tests passed. The additional marjoram_test.go fixture passed with 525 g and 450 g in one shopping item across two sessions. It supplies the changed portion count directly. The subsequent SQLite test below covers the calendar service. Plantry’s plate.Sync preserves deliberate surplus when consumption changes, so test both exact and surplus batches through the UI.

The trial build changed the server bind address to 127.0.0.1. A clean SQLite database migrated to schema 86. The health endpoint returned OK before and after restarting from a live backup. SQLite integrity passed. The CLI backs up the database and key. Image files need separate backup and restore testing. No household records were imported.

Inkling answered a text calculation locally. Vision extraction, template copying, mixed units and the browser workflow remain open.

## Cumin Kitchen · 20 December 2026 · 8d95fea

TestCuminLinkedLunch passed on Go 1.26.12 using disposable SQLite. It creates two sessions, calls AddLeftovers, changes lunch eaters through UpdateMeal and reads shopping.List from the same database before and after. Both reads returned one rice item with two contributions.

| Cooked portions planned | Links before → after | Rice before → after |
|---|---|---|
| Exact, 5 → 4 | 3 + 2 → 3 + 1 | 525 → 450 g |
| Explicit surplus, 6 → 6 | 3 + 2 → 3 + 1 | 600 → 600 g |

PlateSheet.tsx sends an eaters patch. In backend/internal/domain/plate/service.go, UpdateMeal records prior usage and settles linked sessions after saving. Sync in batch.go follows demand only when the prior total matched. A surplus is preserved as a fixed cooking quantity. Avoid sending an explicit batch resize on every attendance edit.

Run evaluate.command with Git and Go available. For a focused rerun from the prepared backend directory use `go test -count=1 -v -run 'TestCuminLinkedLunch|TestMarjoram' ./internal/domain/plate ./internal/domain/shopping`. Both focused tests passed. HTTP, browser refresh, undo and nutrient values remain unverified. The fixture spans Sunday to Tuesday with an explicit shopping range, so repeat within one displayed week in Safari.
