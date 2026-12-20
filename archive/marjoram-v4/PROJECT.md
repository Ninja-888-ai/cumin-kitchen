# Household meal planner · continuity notes
Design goal: an attractive laptop planner for two household members, variable attendance and guests. Use the MacBook in Safari and the Mac mini as the intended private host. No mobile UI, pantry accounting or public hosting requested.

Week starts Monday. Breakfast, lunch, dinner, out and open slots. Named templates. Schedule one cooking session for multiple meals, default preference for eating twice. Scale from all linked portions once. Keep source recipes separate from batch allocations. Grocery list combines all required quantities, allows overrides, exports to email or clipboard. Plan a MacBook Shortcut for Reminders. Prep should consolidate identical components when safe, with food-specific storage checks. Current prototype groups repeated ingredients for review only.

## Cumin Kitchen project plan · 20 December 2026

Keep Marjoram v4 as the interface. Proceed with a disposable Plantry integration trial at 8d95fea. Defer permanent storage and recipe migration until steps 1–3 pass. Keep one authoritative recipe store.

**Evidence.** The [SQLite regression](../../backend/internal/domain/plate/cumin_test.go) passed. Reducing linked lunch attendance from two to one kept dinner at three portions. Rice fell from 525 g to 450 g. A six-portion batch stayed at 600 g including the second dish. Show planned cooking quantity separately from attendance and surface spare portions. See [acceptance notes](../handoff/Plantry/acceptance.md).

### Proposed division of work

1. **CC — verify the browser workflow.** Run Plantry on loopback with disposable data. Repeat both cases in Safari within one Monday–Sunday week. Reload groceries, undo the edit and verify dinner nutrition remains unchanged. Check that grocery overrides never alter nutrition. Record results in acceptance.md.
2. **Codex — test templates and units.** Copy a linked week, retain Wednesday dinner out and add Friday guests. Verify independent session IDs, unchanged source and correct shopping totals. Expect 1 lb plus 100 g to give about 553.59 g. Keep a cup separate without density.
3. **CC — prove recovery.** Restore database, key and image directory into a fresh instance. Verify photos, tags, links, absences and portions after restart. Document any missing fields and agree on fixes before adoption.
4. **Together — review the decision.** If the checks pass, connect one v4 week to Plantry. Verify stable IDs, recipe versions, original ingredient text, USDA IDs, gram weights, manual corrections and unknown nutrient coverage. Compare v3 interactions before retiring them. Keep URL fetching restricted and rate limited.
5. **Pilot and release.** Confirm local Inkling vision support. Review ten varied PDFs with stable source IDs and duplicate-safe retries before importing roughly 100 recipes. Validate private MacBook access, shared edits and a timed two-person plan and grocery export under ten minutes. Test Reminders separately.

Use this file for priorities and acceptance.md for evidence. Record the tested revision and distinguish browser observations from service tests.
