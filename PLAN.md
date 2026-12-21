# Cumin Kitchen v1 · Work plan

Approved by Neeraj on 20 December 2026. Status marks (✓ done, Open) updated 21 December 2026. `STATUS.md` has the current handoff.

## Decisions
1. Plantry is v1 (UI + backend), frozen at 8d95fea, our own code. No upstream merges.
2. Attendance: headcount per meal is enough.
3. Named week templates are required. Applying a template asks first, then replaces the entire week.
4. Groceries: export with "Copy as text" (exists). This is enough for v1: no email or Reminders export. No shared ticks. No server-side grocery overrides for v1.
5. AI assistant (Ollama Inkling 2) is v2. Hide the assistant, recipe discovery, cook mode and German for v1. Changed 2026-12-21 (Neeraj's yes): the Ollama provider is built; the assistant shows once Settings → Assistant is set to Ollama.
6. Theme: v2 (after v1). Access: home Wi-Fi only (changed 2026-12-20, was Tailscale). Server starts at mini reboot.
7. The ~100 old recipes are part of v1, imported at the end. A separate recipe import thread owns this work (118 recipes converted to text, not yet in the live app). Nothing goes into the live app without Neeraj's yes.

## Lanes (each folder has one owner)
### Codex (backend)
- ✓ C1 (PR 4). Shopping: an amount with no known weight (for example 1 cup without density) stays a separate line and keeps its "estimated" flag after save. Owns `backend/internal/domain/shopping/**` and unit conversion code.
- ✓ C2 (PR 10, 13). Week templates backend: save a week under a name, list, rename, delete, apply (confirm, replace entire week, new batch IDs, links inside the new week). Owns new `backend/internal/domain/template/**`, its migration and API routes. Write the API shape in `STATUS.md` before Claude starts L1.
- Open: C3 (end). Owned by the recipe import thread. Recipe import of ~100 recipes: pilot 10 first, stable source IDs, no duplicates on retry. Method to agree when the PDFs arrive.

### Claude (frontend, ops, tests)
- ✓ L1 (PR 14). Template screens (frontend) on the C2 API.
- ✓ L2. Check "Copy as text" works over plain HTTP on Wi-Fi in Safari.
- ✓ L3 (PR 3, 5, 7). Hide assistant, discovery, cook mode and the German option.
- ✓ L4 (PR 8, 9, 12). Ops: configurable bind (`PLANTRY_BIND`), launchd service, one backup and restore script (database, secret.key, images) to OneDrive/claude/_backups, keep 14. As built: backup at 02:50 as `_cumin`, copy to OneDrive at login and every hour (see `ops/README.md`).
- ✓ L5. Final Safari test: a real household week in under 10 minutes, plus a restore test.

## Added after approval
- ✓ L6. Playwright tests for the week template screens (save, rename, delete, apply with confirm, Undo).
- ✓ L7. Backup and restore check on the `_cumin` install: the 02:50 backup ran and reached OneDrive, then a test restore. Neeraj runs any `sudo` step.

## Check points
1. Claude reviews C1 and C2 PRs and runs their tests.
2. Codex reviews L4 (bind, backup, restore).
3. Claude checks 3 of the 10 pilot recipes against their sources before the full import.
4. v1 is done when L5 passes.

## Order
| Phase | Claude | Codex |
|---|---|---|
| 0 | Import Plantry (this PR) | Pull main |
| 1 | L3, L4 | C1, C2 |
| 2 | L1, review C1/C2 | review L4 |
| 3 | L5 | C3 when PDFs arrive |
