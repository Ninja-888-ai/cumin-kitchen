import type { Locator, Page } from "@playwright/test"

import {
  API,
  apiRequest,
  cleanupFood,
  cleanupSlot,
  expect,
  futureWindow,
  planCell,
  seedLeafFood,
  seedPlateWithComponent,
  seedSlot,
  test,
  uid,
} from "./helpers"

// L6: week templates (Plan → week menu → Week templates). Templates are
// global and every spec sees every template, so a test only looks at rows
// named with its own tag. Apply replaces all seven days for every slot: each
// test uses weeks from futureWindow(), which no other worker plans in.

function waitForWrite(page: Page, path: RegExp, method: string) {
  return page.waitForResponse(
    (r) => path.test(r.url()) && r.request().method() === method && r.ok()
  )
}

async function openTemplates(page: Page, start: string): Promise<Locator> {
  await page.goto(`/plan?start=${start}`)
  await page.getByRole("button", { name: "More plan actions" }).click()
  await page.getByTestId("plan-templates").click()
  const dialog = page.getByTestId("templates-dialog")
  await expect(dialog).toBeVisible()
  return dialog
}

function row(dialog: Locator, name: string): Locator {
  // The row text is the name plus its meal count. A string filter is a
  // case-insensitive substring match; every name here carries a unique tag.
  return dialog.getByTestId("template-row").filter({ hasText: name })
}

/** Saves the week on screen under `name` and returns the new template's id. */
async function saveFromDialog(dialog: Locator, name: string): Promise<number> {
  const page = dialog.page()
  const saved = page.waitForResponse(
    (r) =>
      /\/api\/templates$/.test(r.url()) &&
      r.request().method() === "POST" &&
      r.status() === 201
  )
  await dialog.getByTestId("template-name").fill(name)
  await dialog.getByTestId("template-save").click()
  const body = (await (await saved).json()) as { id: number }
  await expect(row(dialog, name)).toBeVisible()
  return body.id
}

/** Template ids are never reused (AUTOINCREMENT), so delete by id. A 404
 *  (the test deleted it already) is fine. */
async function cleanupTemplates(ids: number[]) {
  const ctx = await apiRequest.newContext({ baseURL: API })
  for (const id of ids) await ctx.delete(`/api/templates/${id}`)
  await ctx.dispose()
}

interface PlanCell {
  date: string
  slot_id: number
  plate: { components: { food_id: number }[] } | null
}

/** Food ids planned in `slotId` for the week at `start`, by date. */
async function plannedFoods(start: string, slotId: number) {
  const ctx = await apiRequest.newContext({ baseURL: API })
  const res = await ctx.get(`/api/plan?start=${start}`)
  expect(res.ok(), await res.text()).toBeTruthy()
  const { cells } = (await res.json()) as { cells: PlanCell[] }
  await ctx.dispose()
  const out: Record<string, number[]> = {}
  for (const c of cells) {
    if (c.slot_id !== slotId || !c.plate) continue
    out[c.date] = c.plate.components.map((p) => p.food_id)
  }
  return out
}

test.describe("Week templates", () => {
  test("save a week; Save is off on an empty week", async ({ page }) => {
    const tag = uid()
    const slot = await seedSlot(`slot.dinner_${tag}`, "Moon", 971)
    const food = await seedLeafFood({ name: `Dal ${tag}` })
    const a = await futureWindow()
    const empty = await futureWindow()
    const ids: number[] = []
    try {
      const portion = { food_id: food.id, amount: 150, unit: "g" }
      await seedPlateWithComponent(a.days[0]!, slot.id, portion)
      await seedPlateWithComponent(a.days[3]!, slot.id, portion)

      const dialog = await openTemplates(page, a.start)
      const name = `Busy week ${tag}`
      ids.push(await saveFromDialog(dialog, name))
      await expect(row(dialog, name)).toContainText("2 meals")
      // The name field is cleared for the next one.
      await expect(dialog.getByTestId("template-name")).toHaveValue("")

      const emptyDialog = await openTemplates(page, empty.start)
      await expect(emptyDialog.getByTestId("template-name")).toBeDisabled()
      await expect(emptyDialog.getByTestId("template-save")).toBeDisabled()
      await expect(
        emptyDialog.getByText("This week has no meals to save.")
      ).toBeVisible()
    } finally {
      await cleanupTemplates(ids)
      await cleanupSlot(slot.id)
      await cleanupFood(food.id)
    }
  })

  test("rename a template; a duplicate name in other case is refused", async ({
    page,
  }) => {
    const tag = uid()
    const slot = await seedSlot(`slot.dinner_${tag}`, "Moon", 972)
    const food = await seedLeafFood({ name: `Rajma ${tag}` })
    const a = await futureWindow()
    const ids: number[] = []
    try {
      await seedPlateWithComponent(a.days[1]!, slot.id, {
        food_id: food.id,
        amount: 150,
        unit: "g",
      })
      const dialog = await openTemplates(page, a.start)
      const alpha = `Alpha ${tag}`
      const beta = `Beta ${tag}`
      ids.push(await saveFromDialog(dialog, alpha))
      ids.push(await saveFromDialog(dialog, beta))

      // Rename Beta to Gamma.
      const gamma = `Gamma ${tag}`
      await row(dialog, beta).getByTestId("template-rename").click()
      const input = dialog.getByTestId("template-rename-input")
      await expect(input).toHaveValue(beta)
      const renamed = waitForWrite(page, /\/api\/templates\/\d+$/, "PATCH")
      await input.fill(gamma)
      await input.press("Enter")
      await renamed
      await expect(row(dialog, gamma)).toBeVisible()
      await expect(row(dialog, beta)).toHaveCount(0)

      // Gamma → "ALPHA <tag>" clashes with Alpha (case-insensitive): the
      // error shows, the editor stays open, Cancel leaves both names.
      await row(dialog, gamma).getByTestId("template-rename").click()
      const refused = page.waitForResponse(
        (r) =>
          /\/api\/templates\/\d+$/.test(r.url()) &&
          r.request().method() === "PATCH"
      )
      await input.fill(`ALPHA ${tag}`)
      await input.press("Enter")
      expect((await refused).status()).toBe(409)
      await expect(
        page.getByText("A template with this name already exists.")
      ).toBeVisible()
      await expect(input).toBeVisible()
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await expect(row(dialog, alpha)).toBeVisible()
      await expect(row(dialog, gamma)).toBeVisible()
    } finally {
      await cleanupTemplates(ids)
      await cleanupSlot(slot.id)
      await cleanupFood(food.id)
    }
  })

  test("delete asks first; Cancel keeps the template, Delete removes it", async ({
    page,
  }) => {
    const tag = uid()
    const slot = await seedSlot(`slot.dinner_${tag}`, "Moon", 973)
    const food = await seedLeafFood({ name: `Poha ${tag}` })
    const a = await futureWindow()
    const ids: number[] = []
    try {
      await seedPlateWithComponent(a.days[2]!, slot.id, {
        food_id: food.id,
        amount: 150,
        unit: "g",
      })
      const dialog = await openTemplates(page, a.start)
      const name = `Old week ${tag}`
      ids.push(await saveFromDialog(dialog, name))

      await row(dialog, name).getByTestId("template-delete").click()
      await expect(
        dialog.getByText(`Delete the template “${name}”?`)
      ).toBeVisible()
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await expect(row(dialog, name)).toBeVisible()

      await row(dialog, name).getByTestId("template-delete").click()
      const deleted = page.waitForResponse(
        (r) =>
          /\/api\/templates\/\d+$/.test(r.url()) &&
          r.request().method() === "DELETE" &&
          r.status() === 204
      )
      await dialog.getByTestId("template-delete-submit").click()
      await deleted
      // The confirm step hid the list: wait for it (or its empty text) to be
      // back before checking the row is gone.
      await expect(
        dialog
          .getByTestId("templates-list")
          .or(dialog.getByTestId("templates-empty"))
      ).toBeVisible()
      await expect(row(dialog, name)).toHaveCount(0)

      const ctx = await apiRequest.newContext({ baseURL: API })
      const list = (await (await ctx.get("/api/templates")).json()) as {
        id: number
      }[]
      await ctx.dispose()
      expect(list.map((t) => t.id)).not.toContain(ids[0])
    } finally {
      await cleanupTemplates(ids)
      await cleanupSlot(slot.id)
      await cleanupFood(food.id)
    }
  })

  test("apply asks first and replaces the whole week, pinned meals too; Undo puts it back", async ({
    page,
  }) => {
    const tag = uid()
    const slot = await seedSlot(`slot.dinner_${tag}`, "Moon", 974)
    const dal = await seedLeafFood({ name: `Dal ${tag}` })
    const pasta = await seedLeafFood({ name: `Pasta ${tag}` })
    const a = await futureWindow()
    const b = await futureWindow()
    const ids: number[] = []
    try {
      // Week A (the template): Dal on day 0 and day 2.
      for (const d of [0, 2]) {
        await seedPlateWithComponent(a.days[d]!, slot.id, {
          food_id: dal.id,
          amount: 150,
          unit: "g",
        })
      }
      // Week B: one user plate (pinned) on day 1, where the template has none.
      await seedPlateWithComponent(b.days[1]!, slot.id, {
        food_id: pasta.id,
        amount: 120,
        unit: "g",
      })

      const name = `Dal week ${tag}`
      ids.push(await saveFromDialog(await openTemplates(page, a.start), name))

      const dialog = await openTemplates(page, b.start)
      const old = planCell(page, b.days[1]!, slot.id)
      await expect(old).toContainText(pasta.name)
      await expect(old.getByTestId("cell-padlock")).toBeVisible()

      // Cancel on the confirm changes nothing.
      await row(dialog, name).getByTestId("template-apply").click()
      await expect(dialog.getByTestId("template-apply-confirm")).toContainText(
        `“${name}”`
      )
      await dialog.getByRole("button", { name: "Cancel" }).click()
      await expect(row(dialog, name)).toBeVisible()
      expect(await plannedFoods(b.start, slot.id)).toEqual({
        [b.days[1]!]: [pasta.id],
      })

      // Apply: the dialog closes, the week is the template's.
      await row(dialog, name).getByTestId("template-apply").click()
      const applied = waitForWrite(
        page,
        /\/api\/templates\/\d+\/apply$/,
        "POST"
      )
      await dialog.getByTestId("template-apply-submit").click()
      await applied
      await expect(dialog).toBeHidden()
      // Undo the toast right away (it lasts a few seconds); check the board
      // and the API for the applied week in between.
      const undo = page.getByRole("button", { name: "Undo", exact: true })
      await expect(undo).toBeVisible()
      await expect(planCell(page, b.days[0]!, slot.id)).toContainText(dal.name)
      await expect(planCell(page, b.days[2]!, slot.id)).toContainText(dal.name)
      await expect(old).not.toContainText(pasta.name)
      expect(await plannedFoods(b.start, slot.id)).toEqual({
        [b.days[0]!]: [dal.id],
        [b.days[2]!]: [dal.id],
      })

      const restored = waitForWrite(page, /\/api\/plan\/restore$/, "POST")
      await undo.click()
      await restored
      await expect(old).toContainText(pasta.name)
      await expect(planCell(page, b.days[0]!, slot.id)).not.toContainText(
        dal.name
      )
      await expect(planCell(page, b.days[2]!, slot.id)).not.toContainText(
        dal.name
      )
      expect(await plannedFoods(b.start, slot.id)).toEqual({
        [b.days[1]!]: [pasta.id],
      })
    } finally {
      await cleanupTemplates(ids)
      await cleanupSlot(slot.id)
      await cleanupFood(dal.id)
      await cleanupFood(pasta.id)
    }
  })
})
