# Household meal planner · Product spec v0.3

## Scope and success criteria

A private, self-hosted web app for laptop browsers. Starting from a saved template, two household members should be able to plan a week, adjust attendance and export groceries in under ten minutes using existing recipes. Measure this with a real household week before calling the design complete.

The first release covers a one-time migration of roughly 100 recipes, editable recipes, templates, flexible attendance, linked leftovers, groceries and meal nutrition. Include a small shared-prep feature for identical components. Defer automatic menu generation, complex prep scheduling and external calendar sync. Exclude phone layouts, store mode, pantry inventory, stock deductions and two-way shopping sync.

## The laptop experience

Open on **Week**. Keep **Recipes**, **Prep** and **Groceries** one click away. Use warm ivory, dark green type, restrained terracotta accents and generous food photography in the library. Keep calendar cards compact with small crops and typographic fallbacks for recipes without photos. Distinguish states with words and icons as well as color.

- Aim to show all seven days and three meal rows at 1366 × 768 without horizontal scrolling. Use a collapsible recipe picker that opens over the grid on smaller laptops. Test with long titles and browser zoom.
- Start with a template or copy last week. Mark individual people away and add guests by slot. A whole slot can be Out, Skip or Open. Show Open slots in the review summary so intentional absences are clear.
- Click a cell and type to find a recipe. Filter by favorites, time, meal type and last cooked. Drag to move or use a keyboard-accessible Move command. Support undo.
- Default to “Eat twice” for suitable dishes. Highlight valid second slots and preview the cooking quantity before saving. For example, “Cook 5 · 3 Monday dinner · 2 Tuesday lunch”. Selecting a leftover highlights the original batch.
- Show a recipe's photo, ingredients, instructions, serving quantities and nutrition in a detail panel. Permit quick ideas without recipes and flag them in grocery review as needing manual items.
- Save a named week with relative days, attendance defaults and linked meals. Applying it makes fresh batches, retains existing absences and shows conflicts before replacing occupied slots. Editing a week never changes its template.

## Hosting on the Mac mini

Keep the app, database and original PDFs on the mini. Use Safari on the MacBook over home Wi-Fi. Give the mini a stable local name, enable household authentication and restrict access to the home network. Use trusted HTTPS for browser clipboard access or provide manual text selection. Keep model access local to the mini. If Docker runs the app, test host connectivity separately. No public port forwarding.

Verify CPU architecture, available memory, sleep settings and service recovery after reboot. Back up the database using the application's supported snapshot procedure plus scans, configuration and required keys. Test restoration to a separate folder. If the mini is asleep, the planner will be unavailable. Previously exported reminders remain usable.

## One-time migration of roughly 100 recipes

Keep the ongoing interface to manual entry, editing and URL import. Use a temporary conversion workflow outside the planner.

1. Prefer one PDF per recipe including all pages. Keep existing multi-recipe scans with page ranges. Assign stable IDs such as R001. Retain originals unchanged.
2. Pilot ten recipes covering typed pages, handwriting, fractions, both measurement systems, multiple pages and faint print. On the mini identify the running app, exact model identifier, API format and whether image input works. Test a nonprivate sample before processing family material. A model name alone does not establish PDF support.
3. Extract selectable text or render scanned pages for a vision model. If necessary use local OCR plus a text model. Manually transcribe difficult exceptions. External processing requires a separate decision.
4. Produce one structured draft per recipe with source ID, pages, title, yield, ingredient sections, original lines, quantities, units, preparation notes, instructions, times and uncertainties. Preserve handwritten changes separately. Mark unreadable values unknown. Never give the model database credentials.
5. Check every pilot draft against its source, especially amounts, temperatures and yield. Test import into a disposable library through a supported importer or API. Verify a second run creates no duplicates. If no suitable importer exists, assess a temporary adapter before choosing the app.
6. Process the remainder in batches of 15–20. Track each ID as pending, approved, imported or exception. Review quantities and unresolved items before publishing. Snapshot before import and reconcile source IDs against saved recipes. Retain approved drafts for portability.

## Mixed measurements

Preserve the cookbook wording. Store a parsed quantity, unit, measurement convention and ingredient state alongside it. Default grocery totals to metric where unambiguous, with original contributions visible. Preserve fractions until display. Combine compatible weights or volumes only. Flag ambiguous cup sizes, fluid ounces and tablespoon conventions. Never infer density from the ingredient name alone. Example — 1 lb plus 250 g of the same chicken becomes about 704 g. A cup of flour and 100 g of flour stay separate without an approved conversion.

## Calculations and changes

| Record | Responsibility |
|---|---|
| Recipe version | Yield, ingredient lines, instructions, source and nutrition matches |
| Meal slot | Date, meal, attendees, guests, state and dishes |
| Cooking batch | Recipe version, cooking time, total yield and allocations |
| Allocation | Portions from one batch assigned to one eating occasion |
| Template | Relative slots and links copied into a new week |
| Grocery adjustment | Manual addition, exclusion or override retained across recalculation |

A meal can contain several dishes. Scale each batch by total required portions divided by recipe yield. Sum shopping quantities from cooking batches once. Count nutrition from portions eaten in each slot. Carryovers cooked last week contribute nutrition only this week. Pin recipe versions so later edits do not silently rewrite planned weeks.

When attendance changes, preview the updated batch. If already cooked, keep its yield fixed and show any shortage or surplus. If a cook slot disappears, offer to move cooking, reassign portions or remove linked meals. Prevent consumption before cooking. Flag storage conflicts using reviewed food-specific guidance. Do not invent shelf lives.

### Groceries and export

Combine identical foods in compatible units, group by aisle and show contributing recipes. Keep dry and cooked quantities separate unless a verified conversion exists. Treat “to taste” as a visible unquantified line. Round purchase quantities only after aggregation.

Show calculated and edited quantities separately. Support delete, edit, add, restore and undo. If a plan change affects an overridden item, flag it for review. No household inventory setup.

- Primary export on MacBook — copy plain text, one item per line without headers. Launch a user-installed Shortcut via `shortcuts://run-shortcut?name=Weekly%20Groceries&input=clipboard`. Preview the item count and destination, split by line, trim blanks and add each as a reminder in a dedicated iCloud Groceries list. Use Apple’s grocery categorization where available. Compare against incomplete items and skip exact duplicates. Prompt on changed amounts rather than removing existing reminders. Test cancel, denied access and repeat export.
- Fallback — email draft with aisle headings, plus plain text copy for Keep. No server mail account required.

- Every export is a snapshot. Subsequent changes require a fresh export. No background messages.

### Nutrition and prep

Use verified ingredient data such as USDA FoodData Central or product labels. Show kcal, protein, carbohydrate, fat and fiber per portion and combined meal. Flag missing matches and label partial totals. Never interpret missing values as zero. External food lookups should send only a food query, never recipe scans.

Start prep with explicit common components. Combine only matching ingredient, preparation method and compatible dates. Show the quantity reserved for each dish and let the user accept or dismiss. Keep grocery totals unchanged. If storage suitability is uncertain, keep tasks separate. Later use Inkling to suggest potential matches from prose instructions for human approval. All arithmetic stays in application code.

## Delivery plan and decision points

1. **Prove the foundation.** Run Plantry locally with sample data. Inspect its batch relationships, template support, recipe write interface, license at the selected revision, backups and restore. Test Inkling with one scan and a structured response. Compare Mealie's image import on the same sample. No live server details assumed.
2. **Prove one complete week.** Import two recipes, schedule a batch across different headcounts, change an attendance, generate groceries and export. Extend Plantry if it preserves these relationships and accepts reviewed imports cleanly. Otherwise prototype a small custom planner before committing to a fork. Avoid operating two permanent recipe databases.
3. **Complete the household workflow.** Finish migration, reusable weeks, nutrition coverage, manual shopping edits and shared-component suggestions. Test the ten-minute planning goal and keyboard navigation.
4. **Harden for household use.** Keep API keys server-side, restrict access to the household, back up originals and database together, test restore, and verify manual planning during model outages. Verify the Mac Shortcut on the household MacBook.

### Acceptance scenario

A scanned four-serving curry uses 300 g dry rice. Plan three dinners and two leftover lunches from one batch. A separate compatible dish requires 150 g of the same dry rice. Expected total is 525 g. Mark one lunch guest away and the total becomes 450 g. The prep suggestion allocates 300 g and 150 g if timing permits. Accepting it leaves groceries at 450 g. Changing the shopping line to 500 g affects export only. The template, source recipe and nutrition remain unchanged. Reapply the template to another week and confirm all links point to new batches.

## Evidence and limits

- [Apple Shortcut URLs](https://support.apple.com/guide/shortcuts-mac/run-a-shortcut-from-a-url-apd624386f42/mac) and [Reminders grocery lists](https://support.apple.com/guide/reminders/create-grocery-lists-remn175e6897/mac) support the proposed MacBook handoff. The Shortcut needs local setup and testing.


Documentation review only. No installation, code audit, server connection or scan accuracy test has been performed.

- [Plantry](https://github.com/brokdar/Plantry) and [MIT license](https://github.com/brokdar/Plantry/blob/main/LICENSE) — household planning, batch cooking, component meals and nutrition. Full-week templates, local image ingestion and automatic cross-recipe prep remain unverified.
- [Mealie AI providers](https://github.com/mealie-recipes/mealie/blob/mealie-next/docs/docs/documentation/getting-started/installation/ai-providers.md) — image recipe creation and compatible local providers.
- [NVIDIA Inkling 2 Mini](https://docs.nvidia.com/nim/large-language-models/get-started/advanced/get-started-inkling-2-mini) — example deployment with image support. The installed model and serving configuration remain unknown.
- [Recipe Keeper](https://www.recipekeeperonline.com/features) — cookbook, handwritten recipe and PDF scanning.
- [Plan to Eat](https://learn.plantoeat.com/help/using-menus-with-the-meal-planner), [Eat This Much](https://help.eatthismuch.com/help/how-do-i-automate-leftovers) and [Prep Dish](https://prepdish.com/how-it-works/) — reusable menus, leftover patterns and prep sessions.
- [Google Keep API](https://developers.google.com/workspace/keep/api/guides) and [Apple Shortcuts for Mac](https://support.apple.com/guide/shortcuts-mac/run-shortcuts-from-the-command-line-apd455c82f02/mac) — export constraints and local automation.
