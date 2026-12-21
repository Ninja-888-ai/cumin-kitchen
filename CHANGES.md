# Changes from Plantry 8d95fea

Cumin Kitchen started as a copy of Plantry at 8d95fea. This file lists what we removed or changed, and why.

| Date | Change | Why |
|---|---|---|
| 2026-12-20 | Server binds to 127.0.0.1 only (later made configurable, see `PLANTRY_BIND` below) | No access from outside the mini unless the launchd job allows it |
| 2026-12-20 | Removed upstream agent tooling, release, health and CodeQL workflows | Not used by this household fork |
| 2026-12-20 | English only: removed the language picker (Settings and the setup wizard) and browser language detection. The German copy stays as dormant data for the upstream tests; the tests that picked German in Settings or the wizard are removed | Household recipes and use are in English |
| 2026-12-20 | Shopping: an amount with no known weight (for example 1 cup of an ingredient without a density) stays its own grocery line in its own unit, marked estimated. It is no longer counted as 240 g of water. The name-based density table is no longer used for shopping (nutrition still uses it). Oils, sauces and other liquids show in ml | Spec v0.3: never guess a weight from the ingredient name |
| 2026-12-20 | Assistant button and "Set up the assistant" link hidden on the plan board when no AI provider is set. Settings → Assistant stays in the menu. Recipe discovery code stays; it shows only with an AI provider | AI assistant is v2; keep the board simple |
| 2026-12-20 | `PLANTRY_BIND` sets the listen address (IP only; default 127.0.0.1). Replaces the fixed loopback bind | Access is home Wi-Fi only, without Tailscale |
| 2026-12-20 | Added ops/: launchd install, daily backup to OneDrive (keep 14), restore with checksum and integrity checks | Runs on the Mac mini without Docker |
| 2026-12-20 | Removed cook mode (cook pages, step pager, timers, cooking help) and its links; the substitute dialog moved to the shop | Not needed for the household; fewer screens |
| 2026-12-20 | The app opens on the week plan instead of Today | Spec: open on Week |
| 2026-12-20 | App renamed to Cumin: browser title, home-screen name, English text, report title, export errors and the program file (`cumin`). Code and module names stay `plantry`; NOTICE keeps the credit | Household name for the app |
| 2026-12-21 | Week templates (screens): Plan → week menu → Week templates. Save, list, rename, delete, apply with confirm (no day preview) | Neeraj needs named weeks |
| 2026-12-21 | The app runs as hidden user `_cumin` from /Library/Application Support/Cumin as a launchd daemon (starts at boot). Backup at 02:50 as `_cumin`; copy to OneDrive at login and every hour as the household user | A bug in the app cannot reach the household account files |
| 2026-12-21 | `README.md` rewritten for Cumin Kitchen. The Plantry README moved to `docs/plantry-README.md` | The old README told readers to clone Plantry and use Docker |
| 2026-12-21 | AI provider "Ollama (this Mac)": the local model, no key, loopback only. The assistant shows once it is set | Neeraj moved the assistant (Ollama, inkling-2-mini) into use; nothing leaves the mini |
| 2026-12-21 | Plan generation never puts the same dish in two meals in a row (lunch then dinner, dinner then the next lunch); the first day of a week may repeat once and the plan note says so | Neeraj: no back-to-back meals; leftovers later in the week are fine |
| 2026-12-21 | Plan wizard: "Already on hand" ingredients; recipes that use them come first among equals | Neeraj: use what is in the kitchen |
