# Named week templates

## What the user sees

1. In Plan, open **Templates** beside **Copy week**. Choose **Save week as
   template**, enter a name and select **Save**. The app saves the meals
   shown for those seven days. Later edits to that week leave the template alone.
2. List templates by name with a meal count and **Apply**, **Rename** and
   **Delete** actions. Confirm deletion by name. Renaming or deleting a
   template leaves every planned week alone.
3. **Apply** targets the week on screen. Disable it for read-only weeks.
   Show the template name and dates before sending the request. For example,
   “Replace all meals for 4–10 January with ‘Busy week’? This removes existing
   meals, including pinned ones, even where the template is blank. New meals
   use your usual household size.”
4. **Cancel** changes nothing. **Replace week** sends one request. Disable
   the button while it runs. There is no option to merge or skip meals.

## What gets saved

1. The next numbered Goose migration adds an empty SQLite table,
   `week_templates`, with an integer primary key `id`, a unique text `name`
   and a versioned JSON document in `meals_json`. Existing plans and presets
   need no changes. Add sqlc queries and a service in `internal/domain/template`.
2. In one transaction, read the seven days with `plate.Service.Range`, load
   their cook sessions and save the template.
   Reuse `preset.CopySnapshot` with zero shift to group linked meals. Save
   only the fields below. Copy week's separate step for absences never runs.
3. Store one plate per day number (0–6) and slot ID. Keep its foods in order,
   with each food ID and quantity per person (recipe portions or an ingredient
   amount, unit and grams). Recipe edits carry through by food ID.
4. For each batch cooked that week, keep a local label such as `s1`, recipe ID,
   cook day and slot. Meals sharing it use the same label. As in Copy week,
   a meal cooked outside the week gets a fresh batch when applied.
5. Omit absences, guests, attendance, notes, availability overrides, batch
   totals, frozen portions and live plate or batch IDs. Never save a shopping list.

## Proposed API

1. `POST /api/templates` with `{name, source_start}` saves the week and returns
   `201` with `{id, name, meal_count}`. Count each plate once.
2. `GET /api/templates` returns an array of those summaries in name order.
3. `PATCH /api/templates/{id}` with `{name}` returns the renamed summary.
4. `DELETE /api/templates/{id}` returns `204`.
5. `POST /api/templates/{id}/apply` with `{target_start, confirm: true}`
   returns Copy week's `ApplyResult`. Include every new plate ID and the
   full removed week for the existing Undo action. Skip and override lists stay empty.
6. Both starts are `YYYY-MM-DD` dates on the configured shopping day.
   Trim names. Return `400` for bad input, missing confirmation, a blank name
   or an empty source week, `404` for a missing template and `409` for a
   duplicate name or a conflict that prevents replacement.

## How replacement works

1. Use one server transaction (`InTx`) for the entire operation. Load the
   template and validate the target. Report missing foods, inactive slots or
   a meal or cook time marked **No plate**. Leave the week intact on any error.
2. Build a `plate.PlanSnapshot`. Add each day number to `target_start` using
   calendar days. Keep each meal and cook time in its original slot. If the week
   starts Saturday, day 0 is Saturday and day 2 is Monday.
3. Use the current household size for each new plate. Sum the portions per
   person across each batch's linked meals and multiply by household size.
   Dinner and leftover lunch at one portion each for two people need four
   portions, even if guests ate the original dinner.
4. Call `plate.Service.ClearRange` from `target_start` through day 6, with
   slot ID 0 for all slots. Keep the returned snapshot for Undo.
   Copy week's overwrite alone would leave old plates in template gaps.
   Keep target availability settings. Old batches with no links disappear.
   The plate service adjusts shared batches for meals left outside the week.
5. Call `plate.Service.Apply` with `ConflictFail`. It creates new plates and
   fresh batch IDs on every apply. The labels link leftovers only within the
   new week. Return any error to roll back both the clear and the apply.
6. On success call `invalidatePlanViews` to refresh Plan, Today and Shopping.
   Shopping counts each batch once on its cook date and scales loose ingredients
   by headcount. Ticks stay local to each device and date range.

## Tests to add

1. In disposable SQLite, migrate a populated database and check old plans
   survive. Save, reload, list, rename and delete. Check blank and duplicate
   names, bad dates, missing IDs, empty weeks and unconfirmed requests.
2. Extend the scenario in `TestCuminStep2CopyWeek` with a template test.
   Apply twice to different weeks. Check day 0 and day 6, linked lunch,
   fresh IDs, outside-week leftovers, no copied absences or guests, correct
   grocery totals and an unchanged source week.
3. Replace a week with extra pinned plates and a batch shared across weeks.
   Check empty slots and surviving links. Force a failure after clearing and
   verify the original plates, batches and shopping totals survive.
4. In Vitest and Playwright, cover all five actions, the target dates, Cancel
   sending no request, double taps, conflict messages, list refresh and Undo.

## Open questions for Neeraj

1. Should “Busy week” and “Busy Week” count as the same name?
2. If a target meal is marked **No plate**, should we stop and show the
   conflict as proposed, or let you clear the absence in the confirmation dialog?
3. Should the confirmation show a day-by-day preview as well as the date range?

## Decisions (Neeraj, 2026-12-20)

1. Names are compared without case: "Busy week" and "Busy Week" are the same name (409).
2. A target meal marked **No plate** stops the apply and shows the conflict. The dialog never clears an absence.
3. No day-by-day preview in v1. The confirmation shows the template name and date range; Undo covers a wrong apply.
