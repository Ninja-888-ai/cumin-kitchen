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

Keep the Marjoram interface independent until the batch, template and restore checks pass. The cloud v3 prototype is newer than the local prototype. Use v3 as the interface reference.

## Mac mini results

Go 1.26.12 on Apple silicon. All 64 backend packages containing tests passed. The additional marjoram_test.go fixture passed with 525 g and 450 g in one shopping item across two sessions. It supplies the changed portion count directly. The calendar edit path remains unverified. Plantry’s plate.Sync preserves deliberate surplus when consumption changes, so test both exact and surplus batches through the UI.

The trial build changed the server bind address to 127.0.0.1. A clean SQLite database migrated to schema 86. The health endpoint returned OK before and after restarting from a live backup. SQLite integrity passed. The CLI backs up the database and key. Image files need separate backup and restore testing. No household records were imported.

Inkling answered a text calculation locally. Vision extraction, template copying, mixed units and the browser workflow remain open.
