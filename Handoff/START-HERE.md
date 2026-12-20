# Marjoram | Project handoff
20 December 2026 · Mac mini and cloud work combined

## First session
Open the extracted Handoff folder in Codex on the Mac mini. Paste the following into the project chat.

> Continue Marjoram from START-HERE.md. Read the product spec, Marjoram/PROJECT.md and Plantry/acceptance.md. Run the v4 prototype locally and compare it to the archived v3 interface. Preserve existing work. First test a linked lunch cancellation through Plantry's actual calendar and grocery workflow. Record observed results and recommend whether to integrate Plantry before committing to a backend. Use disposable data and keep services on loopback.

## Current decision
Use Marjoram v4 as the working interface. Plantry is a promising backend candidate. No backend has been selected or connected. The goal is for two people to plan their week and export groceries in under ten minutes on MacBook Safari, with private shared storage on the mini.

## Reading order
1. meal-planner-v0.3.md defines the household workflow, hosting and migration. Later requests add tags, clearer add/remove actions, a Templates tab, URL extraction and ingredient-based nutrition.
2. Marjoram/PROJECT.md and RESEARCH.md capture the cloud design and recipe-entry research. This handoff supersedes their earlier instructions to rediscover the mini or locate project files.
3. Marjoram/README.md covers running the prototype, limitations and data export. From Marjoram run `python3 server.py --open` with Python 3.9+. Use http://127.0.0.1:8765 consistently. Stop with Control-C.
4. Plantry/acceptance.md covers results and pending tests. See MINI.md for reproducibility.
5. Archive/Marjoram-v3.zip contains the earlier UI and screenshots. Archive/mini-original preserves the first local demo and its calculation test. Keep these separate from v4.

## Provenance and limits
The cloud chat “Define Meal Planning App Spec” rebuilt v4 separately from v3. This package reconstructs v4 from the cloud source commands, including the URL reader changes, with fresh USDA data and 11 sample photos. It omits cloud v4 screenshots. On the mini, three reader tests passed, the preview returned HTTP 200, and six views ran with simulated DOM controls in Node. Safari and the full interaction flow still need testing. Compare v3 drag-and-drop, template handling and nutrition views before retiring it.

The prototype uses browser storage. Personal browser records, real recipes, private keys, databases and model weights are outside this bundle. Export any browser-only edits from the original browser before moving them. There is no restore UI. Keep scans outside the served directory.

## Work after the first session
- Test absences, guests, template copies, mixed weights and unknown volume conversions. Preserve original ingredient wording, recipe versions and nutrition history. Treat missing data as unknown.
- Test the URL editor with real recipes, ambiguous yields and manual corrections. Validate ingredient matching and grams before relying on nutrient totals.
- Verify shared persistence and restore with photos and a sample week. Then pilot ten varied PDFs through local Inkling with review and duplicate detection before importing roughly 100 recipes.
- Validate private Safari access from the MacBook and the Reminders Shortcut separately. Keep clipboard and email draft export available.
