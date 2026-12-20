# Cumin Kitchen v1 · Work plan

Approved by Neeraj on 20 December 2026.

## Decisions
1. Plantry is v1 (UI + backend), frozen at 8d95fea, our own code. No upstream merges.
2. Attendance: headcount per meal is enough.
3. Named week templates are required. Applying a template asks first, then replaces the entire week.
4. Groceries: export with "Copy as text" (exists). No shared ticks. No server-side grocery overrides for v1.
5. AI assistant (Ollama Inkling 2) is v2. Hide the assistant, recipe discovery, cook mode and German for v1.
6. Theme: later. Access: home Wi-Fi only (changed 2026-12-20, was Tailscale). Server starts at mini reboot.
7. The ~100 old recipes are part of v1, imported at the end. The PDFs are not on the mini yet.

## Lanes (each folder has one owner)
### Codex (backend)
- C1. Shopping: an amount with no known weight (for example 1 cup without density) stays a separate line and keeps its "estimated" flag after save. Owns `backend/internal/domain/shopping/**` and unit conversion code.
- C2. Week templates backend: save a week under a name, list, rename, delete, apply (confirm, replace entire week, new batch IDs, links inside the new week). Owns new `backend/internal/domain/template/**`, its migration and API routes. Write the API shape in `STATUS.md` before Claude starts L1.
- C3 (end). Recipe import of ~100 recipes: pilot 10 first, stable source IDs, no duplicates on retry. Method to agree when the PDFs arrive.

### Claude (frontend, ops, tests)
- L1. Template screens (frontend) on the C2 API.
- L2. Check "Copy as text" works over plain HTTP on Wi-Fi in Safari.
- L3. Hide assistant, discovery, cook mode and the German option.
- L4. Ops: configurable bind (`PLANTRY_BIND`), launchd service, one backup and restore script (database, secret.key, images) to OneDrive/claude/_backups daily 03:00, keep 14.
- L5. Final Safari test: a real household week in under 10 minutes, plus a restore test.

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
