import { Buffer } from "node:buffer"

import {
  API,
  apiRequest,
  cleanupFood,
  cleanupSlot,
  expect,
  futureWindow,
  openCellSheet,
  seedComposedFood,
  seedLeafFood,
  seedPlateWithComponent,
  seedSlot,
  test,
  uid,
} from "./helpers"

// A saved ingredient weight stays until the user changes it: not on a photo
// upload, not on opening and saving the recipe, not when the food's own
// weight changes. The recipe shows it next to the amount.

const PNG =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=="

test("a recipe keeps and shows its ingredient weights", async ({ page }) => {
  const tag = uid()
  const api = await apiRequest.newContext({ baseURL: API })
  const cabbage = await seedLeafFood({ name: `Cabbage ${tag}`, kcal_100g: 31 })
  const portion = (grams: number) =>
    api.post(`/api/foods/${cabbage.id}/portions`, {
      data: { unit: "piece", grams },
    })
  expect((await portion(1000)).ok()).toBeTruthy()
  const slaw = await seedComposedFood({
    name: `Slaw ${tag}`,
    role: "main",
    reference_portions: 2,
    children: [
      {
        child_id: cabbage.id,
        amount: 0.5,
        unit: "piece",
        grams: 0,
        sort_order: 0,
      },
    ],
  })
  const slot = await seedSlot(`Weights ${tag}`, "utensils", 90)
  const { start } = await futureWindow()
  await seedPlateWithComponent(start, slot.id, {
    food_id: slaw.id,
    portions: 1,
  })
  const line = async () =>
    (await (await api.get(`/api/foods/${slaw.id}`)).json()).children[0]
  const save = async () => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith(`/api/foods/${slaw.id}`) &&
        r.request().method() === "PUT"
    )
    await page.getByRole("button", { name: "Save", exact: true }).click()
    expect((await response).ok()).toBeTruthy()
  }

  try {
    // The food's weight changes later; the recipe keeps its own.
    expect((await portion(454)).ok()).toBeTruthy()
    const upload = await api.post(`/api/foods/${slaw.id}/image`, {
      multipart: {
        image: {
          name: "p.png",
          mimeType: "image/png",
          buffer: Buffer.from(PNG, "base64"),
        },
      },
    })
    expect(upload.ok(), await upload.text()).toBeTruthy()
    expect((await line()).grams).toBe(500)

    const list = page.getByTestId("recipe-ingredients-list")
    await page.goto(`/recipes/${slaw.id}`)
    await expect(list).toContainText(`Cabbage ${tag} (about 500 g)`)

    const edit = `/recipes/${slaw.id}/edit`
    const grams = page.getByTestId("ingredient-row-0-grams")
    await page.goto(edit)
    await expect(grams).toHaveValue("500")
    await save()
    expect((await line()).grams).toBe(500)

    // Another amount scales it.
    await page.goto(edit)
    await page.getByTestId("ingredient-row-0-amount").fill("1")
    await expect(grams).toHaveValue("1000")

    // A typed weight stays, and can go to new recipes.
    await grams.fill("840")
    await page.getByTestId("ingredient-row-0-share-weight").click()
    await expect(page.getByTestId("ingredient-row-0-weight-scope")).toHaveText(
      "Also used in new recipes"
    )
    await save()
    expect(await line()).toMatchObject({
      amount: 1,
      grams: 840,
      grams_source: "manual",
    })
    const portions = await api.get(`/api/foods/${cabbage.id}/portions`)
    expect((await portions.json()).items).toContainEqual(
      expect.objectContaining({ unit: "piece", grams: 840 })
    )
    await page.goto(`/recipes/${slaw.id}`)
    await expect(list).toContainText("(about 840 g)")

    // The open meal shows it for the meal's portions: 1 of 2.
    await page.goto(`/plan?start=${start}`)
    await openCellSheet(page, start, slot.id)
    await expect(page.getByTestId("detail-ingredients")).toContainText(
      "(about 420 g)"
    )
  } finally {
    await cleanupSlot(slot.id)
    await cleanupFood(slaw.id)
    await cleanupFood(cabbage.id)
    await api.dispose()
  }
})
