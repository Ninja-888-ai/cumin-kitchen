# Marjoram · Mac mini handoff
Open index.html in a desktop browser or serve the folder locally with python3 -m http.server 8772 --bind 127.0.0.1 then visit http://127.0.0.1:8772. This is a standalone design prototype. Browser storage is local to each browser and origin. No shared server or AI required. Sample photos from images.unsplash.com/photo- followed by the IDs in photos.txt. Sample ingredients, calories and times are illustrative.

Click any meal to adjust servings or reserve a later open slot. Drag cards to swap. The first loaded week has sample meals. Apply a template to populate another week. Templates replace a week including absences. Undo restores the last calendar change. Review manual grocery overrides after changes. Prep shows common ingredients only. Copy uses plain text and Email opens a draft. No Shortcut is installed.

## Source evaluation
Reviewed https://github.com/brokdar/Plantry/tree/8d95fea statically. MIT license. Go backend, SQLite and React 19 frontend. Candidate for a trial, no dependency or source incorporated here.
- backend/internal/domain/plate/batch.go defines ordered day and slot geometry. See batch_test.go. backend/internal/domain/shopping/list.go derives purchases from cook sessions and leaf components. Inspect list_units_test.go and window_test.go before modifying conversion or week boundaries.
- backend/internal/transport/http/router.go exposes plate move, copy, confirm and unlock, plus import extract, check, resolve and lookup. No direct bulk PDF ingestion established. Trace the final food save through the UI and test stable duplicate handling before migration.
- No Go test run here. go.mod requests Go 1.26.12 toolchain. Verify ARM image availability and pinned revision on mini. Check access controls before LAN exposure.
- Start with a disposable volume and loopback binding. Test 3 portions plus 2 leftover portions at 75 g dry rice each and a second dish at 150 g. Expect 525 g then 450 g when one diner cancels. Verify template copies preserve links and absences. Test backup and restore. Decide on extending Plantry only after these checks.
- Identify Inkling serving software and image support locally. Pilot ten PDFs per spec. Keep scans outside any public web directory. Set up the MacBook Shortcut separately. Test Safari, shared persistence, household access and restart recovery.
