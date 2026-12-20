# Changes from Plantry 8d95fea

Cumin Kitchen started as a copy of Plantry at 8d95fea. This file lists what we removed or changed, and why.

| Date | Change | Why |
|---|---|---|
| 2026-12-20 | Server binds to 127.0.0.1 only | Reached from the MacBook through Tailscale only |
| 2026-12-20 | Removed upstream agent tooling, release, health and CodeQL workflows | Not used by this household fork |
| 2026-12-20 | English only: removed the language picker (Settings and the setup wizard) and browser language detection. The German copy stays as dormant data for the upstream tests; the tests that picked German in Settings or the wizard are removed | Household recipes and use are in English |
| 2026-12-20 | Removed cook mode (cook pages, step pager, timers, cooking help) and its links; the substitute dialog moved to the shop | Not needed for the household; fewer screens |
| 2026-12-20 | The app opens on the week plan instead of Today | Spec: open on Week |
