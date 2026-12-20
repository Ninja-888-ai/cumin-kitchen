# Feature inventory · 20 December 2026

Sources:
- **Marjoram v4:** `Archive/Marjoram-v4-handoff` (README, PROJECT.md, app.js)
- **Plantry 8d95fea:** frontend routes, `router.go`, PRODUCT.md
- **Spec:** `meal-planner-v0.3.md`

How each cell was established:
- "Yes" for Plantry: the route or screen exists in source or was exercised in the trial.
- Marjoram v4 cells: read from source. The v4 UI was not exercised for this table.
- "Partial": present, but weaker than the spec asks.

| Feature | Marjoram v4 | Plantry UI | In spec v0.3? |
|---|---|---|---|
| Week grid, Monday start, 7 days × meal slots | Yes (breakfast, lunch, dinner) | Yes, plan board with configurable slots | Yes, opens on Week |
| Open / Out / Skip slot states | Open and "Eating out". No Skip | Plan / No plate (with note) / Routine per cell. No separate Skip | Yes (Out, Skip, Open) |
| Attendance per named person + guests | Yes: named people, "Who's home?" and a guests row per slot | No. Each plate has an eaters count only. Household portions is a number | Yes |
| Leftovers / eat twice | Yes, linked second slot | Yes: cook sessions, leftover cells, fresh/leftover/frozen links, surplus kept | Yes, default "Eat twice" |
| Cook-quantity preview ("Cook 5 · 3 + 2") | Not found | Yes: session portions, links, surplus and warnings | Yes |
| Drag and drop | Yes, tiles and recipe rail | Yes (dnd-kit), plus move/copy/replace endpoints | Yes, plus keyboard Move |
| Keyboard-accessible move | Not found | Not verified | Yes |
| Undo | One-level restore button | Yes: snapshot undo (`/plan/restore`), undo toasts per edit | Yes |
| Recipe library with photos and tags | Yes, demo photos and tags | Yes: image upload and URL fetch, tags (verified in step 3) | Yes |
| Recipe editor + USDA nutrition matching | Yes: offline USDA catalog, per-line match, gram override | Yes: ingredients with FDC lookup (key needed), Open Food Facts, barcode scan, portions per unit | Yes (USDA or labels) |
| URL import | Yes: server.py reads schema.org JSON-LD | Yes: `/import/extract`, check, resolve | Yes, restricted and rate limited |
| Paste ingredients | Yes, "Paste list" | Yes, line lookup (`/import/lookup`) | Implied (manual entry) |
| Week templates | Yes: named templates replace the week, including absences | No named week templates. "Copy week" (`/presets/copy-week`) plus per-slot presets (routines). Codex step 2 checks behaviour | Yes: named, relative, keeps absences, never edits the template |
| Grocery list grouped by aisle with sources | Yes, grouped by name and unit | Yes: 9 store sections, "where used", calculated server-side | Yes |
| Grocery manual overrides (edit, add, exclude, restore) | Yes, overrides persist | Partial: "Always at home", "Not available" and "Move to section" only. No quantity edit or added items | Yes, kept across recalculation and flagged on change |
| Grocery export | Clipboard copy and email draft | "Copy as text" only | Yes: clipboard → Reminders Shortcut, email fallback |
| Shared ticks between two people | No (localStorage) | No (ticks in per-browser localStorage) | Two-way sync excluded. Shared edits to the plan are required |
| Nutrition dashboard per person | Yes: household or per person, weekly | Per eater per plate and day, weekly ledger against one profile's target. No per-person view | Yes: per portion and meal |
| Prep / shared components | Review-only "Shared prep" grouping | Batches only. No cross-recipe prep matching | Yes, small explicit feature |
| Pantry / inventory | No | "Kitchen basics" (always-at-home list). No stock tracking | Excluded |
| Login / household authentication | No | No. Single user on the LAN, no login | Yes, required |
| Backup and restore | JSON export, no restore | CLI backup (DB + key). Images are copied separately. Restore verified in step 3 | Yes |
| Recipe versions pinned to planned weeks | No (edits change past plans) | Not verified | Yes |
| Plan generation (heuristic or LLM) | No | Yes: Generate plan, regenerate, replan, alternatives | Deferred |
| Draft vs confirmed plan | No | Yes | No |
| Assistant / Chef (tips, substitutions, variants, Taste page, finds, themes, help, recipe sites, monthly library review, insights) | No | Yes. Needs an OpenAI/Anthropic key for most of it | No (local model only) |
| Discover (find new recipes online) | No | Yes (`/discovery`) | No |
| Today view | No | Yes (`/today`) | No |
| Cook mode | No | Yes (`/cook/$sessionId`, `/recipes/$id/cook`) | No |
| In-store shopping mode | No | Yes (ShoppingOverlay) | Excluded |
| Setup wizard | No | Yes (`/setup`, 10-recipe target) | No |
| Settings: household, meals/slots, cooking, kitchen, taste, assistant, system | Minimal | Yes, 7 sections | Partly (slots, household) |
| Data export / import (JSON) | Export only | Yes (`/data/export`, `/data/import`) | Migration via a temporary importer |
| Phone layout | No | Yes, phone-first for Today, cook and shop | Excluded (laptop only) |
| Bilingual en/de | No | Yes | No |
| Mixed units (1 lb + 100 g; cup without density kept separate) | Groups by name and unit | Codex step 2 checks behaviour | Yes |

Plantry's full screen list from its routes: `/` (index), `/today`, `/plan`, `/plan/new`, `/recipes`, `/recipes/new`, `/recipes/$id`, `/recipes/$id/edit`, `/recipes/$id/cook`, `/recipes/ingredients` (list, new, edit), `/shop`, `/cook/$sessionId`, `/setup`, `/settings` and `/settings/$section` (Assistant, Cooking, Household, Kitchen, Meals, System, Taste), `/settings/assistant/insights`.
