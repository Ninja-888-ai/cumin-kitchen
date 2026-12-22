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
| 2026-12-21 | AI provider "Ollama (on the app's computer)": the local model, no key, loopback only. The assistant shows once it is set | Neeraj moved the assistant (Ollama, inkling-2-mini) into use; nothing leaves the mini |
| 2026-12-21 | Plan generation never puts the same dish in two meals in a row (lunch then dinner, dinner then the next lunch); the first day of a week may repeat once and the plan note says so | Neeraj: no back-to-back meals; leftovers later in the week are fine |
| 2026-12-21 | Plan wizard: "Already on hand" ingredients; recipes that use them come first among equals | Neeraj: use what is in the kitchen |
| 2026-12-21 | Shopping: when a food has an amount line, its "to taste" line joins that line (the to-taste recipes are added to its "used in"). With amounts in two units it joins the weight line, else the first unit line. A food that is only to taste keeps its to-taste line. Ticks and "at home" marks of the old to-taste line no longer apply | The same food showed twice, for example "Garlic — to taste" and "Garlic — 4 cloves" |
| 2026-12-21 | Cumin look: warm spice-paper colours with a roasted-cumin brown accent (was Plantry's green), Young Serif for page titles, a cumin-seed logo and favicon. Batch colours unchanged. Rules in `DESIGN.md` | Theme (v2): the app had no identity of its own and looked like a stock template |
| 2026-12-21 | Recipes without a photo: library cards show a cover with the name instead of a purple letter; recipe detail drops the empty photo box; plan tiles are 152 px with a thin badge band when no meal of the week has a photo | 154 recipes have no photos; half of every card was empty and the week did not fit |
| 2026-12-21 | Plan: the servings questions are one line ("N recipes this week have no servings yet") with Add servings, which asks one recipe at a time | Seven questions pushed the week off the screen, on phones by a full page |
| 2026-12-21 | Today's week list no longer cuts off batch badges. Cups show in kitchen fractions ("⅓ cup", not "0.333 cups") and one piece is "1 pc" | Readability |
| 2026-12-21 | Plan: every meal tile has a people menu (1 to 25) next to the sides line. A pick saves at once with Undo; shopping amounts follow. A meal now takes up to 25 people (was 20); the household default stays at most 20 | Neeraj sets the number of people per meal while planning the week |
| 2026-12-21 | Planner: when one day is planned again and its only cooking time is a later meal, an empty breakfast gets the same fallback as lunch (a cold plate, else the day's dish). Before, only lunch and dinner had it, so breakfast could stay empty | The no-back-to-back rule moves some cooking to dinner; a day replan then left breakfast empty |
| 2026-12-22 | Shopping: when a recipe is used inside another recipe and one of the two gives no quantity, the inner recipe's ingredients are listed without an amount. Before, they were left off the list, or listed with a tiny wrong amount | An ingredient could be missed at the store |
