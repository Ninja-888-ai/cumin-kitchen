# Recommendation · Claude · 20 December 2026

## Decision

Use **Plantry's own UI and backend as v1**. Patch Plantry for the few household gaps. Do not build Marjoram v4 on top of Plantry's API. Keep v4 as a visual and feature reference only.

## Why

- **Plantry already passes the hard parts** (steps 1–3, see acceptance.md):
  - linked leftovers and surplus batches
  - undo
  - nutrition that stays the same when attendance changes
  - copy week that keeps "dinner out" and creates new batches
  - lb + g totals
  - backup and restore with photos, tags and links
- **v4 is a short prototype.** It is about 160 lines of JavaScript that keeps its data in browser storage. Rewiring it to Plantry would rebuild screens Plantry already has (plan board, drag and drop, batches, recipe editor, shopping) and add a second UI to maintain.
- **Codex's step 2 found one spec failure.** Plantry treats a cup as water (240 g) and merges it into the gram line. That is a small, local fix in Plantry's unit code.

## Marjoram v4 features you probably don't need (Plantry covers them)

- Its own USDA catalog and matcher (`foods.js`, `build_foods.py`). Plantry has FDC, Open Food Facts and barcode lookup.
- Its URL reader (`server.py`). Plantry has URL import.
- Its browser-storage data, JSON export and one-level undo. Plantry has SQLite, a backup CLI and snapshot undo.
- Its demo photos and sample meals.
- Its "Shared prep" grouping. It is review-only, the spec makes prep a small later feature, and Plantry's batches cover most of it.

## v4 features worth keeping, as small Plantry patches (proposed v1 list)

1. **Cup without a density stays a separate line** (spec "Mixed measurements"). Also keep the fallback label after saving.
2. **Grocery export:** an email draft and a plain-text copy that works with the Reminders Shortcut. Plantry only has "Copy as text".
3. **Grocery quantity edits and added items** that survive recalculation, as the spec requires. Plantry currently offers only Always at home, Not available and Move to section.
4. **Household access:** Plantry has no login. Keep it on 127.0.0.1 behind a reverse proxy with authentication (or Tailscale) for the MacBook.
5. **Backup wrapper:** one script that copies the database, secret.key and images, with checksums. Without the key, saved API keys are silently lost.

## Decisions for you

- **Per-person attendance and per-person nutrition.** v4 tracks named people. Plantry only counts eaters per meal. For two people plus guests, counts may be enough. Keep it as a count unless you want per-person nutrition.
- **Named week templates.** Plantry has "copy any week" and day presets, but no saved, named week. Copy week may be enough for v1.
- **Features you could hide:**
  - Assistant/Chef and Discover need an OpenAI or Anthropic key. Off without one.
  - Plan generation works without a key. Hide it if unwanted.
  - Today, cook mode and phone views.
  - German translation.
- **Look:** Plantry's style is modern and neutral. The spec asks for warm ivory, dark green type and terracotta accents. A theme change is cosmetic and can wait.

## Suggested split if you agree

- **Codex:** the unit fix (1) and grocery edits (3), each with Go tests.
- **Claude:** export (2), the backup wrapper (5), the access setup (4) and a Safari pass of the whole household week.
- Each reviews the other's diff before merging into the cumin-kitchen repo.
