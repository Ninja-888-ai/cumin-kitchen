# Household meal planner · continuity notes
Design goal: an attractive laptop planner for two household members, variable attendance and guests. Use the MacBook in Safari and the Mac mini as the intended private host. No mobile UI, pantry accounting or public hosting requested.

Week starts Monday. Breakfast, lunch, dinner, out and open slots. Named templates. Schedule one cooking session for multiple meals, default preference for eating twice. Scale from all linked portions once. Keep source recipes separate from batch allocations. Grocery list combines all required quantities, allows overrides, exports to email or clipboard. Plan a MacBook Shortcut for Reminders. Prep should consolidate identical components when safe, with food-specific storage checks. Current prototype groups repeated ingredients for review only.

## Coordinate with the mini session
1. Identify the existing project folder and backend work before changing anything. This prototype is a separate UI and reference implementation. No cloud access to the mini was available.
2. Previous source review considered MIT Plantry at https://github.com/brokdar/Plantry/tree/8d95fea . Go, SQLite, React, plate batches and shopping by cooking sessions. Verify the mini session's choice and importer support. Avoid parallel permanent recipe databases.
3. Integrate stable IDs, recipe versions, original ingredient text, USDA IDs, gram weights, manual overrides, and nutrient coverage. Enforce private access, backups and tested recovery. Keep the URL reader restricted, with rate limits and controlled egress if exposed beyond loopback.
4. Discover installed Inkling 2 API and image support on mini. Pilot ten representative PDFs before a one-time migration of approximately 100 typed, handwritten and scanned recipes. Keep originals and stable source IDs. Review uncertain amounts and yields. Test retry without duplicates. No permanent scan UI requested.
5. Acceptance case: 3 dinners plus 2 leftover lunches with 75 g dry rice per serving and 150 g in another dish total 525 g. Cancel one lunch portion and expect 450 g. Grocery edits do not change nutrition. Preserve schedule exceptions on template application in production.

