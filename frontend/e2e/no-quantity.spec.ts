import {
  cleanupFood,
  cleanupSlot,
  expect,
  futureWindow,
  planCell,
  seedComposedFood,
  seedLeafFood,
  seedPlateWithComponent,
  seedSlot,
  test,
  uid,
} from "./helpers"

// Recipes made by estimate: ingredients without a quantity show "no qty", the
// recipe says "calories unknown", and a typed amount makes the line count.

test("a recipe without quantities says so until an amount is typed", async ({
  page,
}) => {
  const tag = uid()
  const pasta = await seedLeafFood({
    name: `Pasta ${tag}`,
    kcal_100g: 300,
    protein_100g: 10,
    fat_100g: 1,
    carbs_100g: 60,
  })
  const salad = await seedComposedFood({
    name: `Pasta salad ${tag}`,
    role: "main",
    reference_portions: 2,
    children: [
      {
        child_id: pasta.id,
        amount: 1,
        unit: "g",
        grams: 1,
        sort_order: 0,
        to_taste: true,
      },
    ],
  })
  const slot = await seedSlot(`NoQty ${tag}`, "utensils", 90)
  const { start } = await futureWindow()
  await seedPlateWithComponent(start, slot.id, {
    food_id: salad.id,
    portions: 1,
  })
  const saved = () =>
    page.waitForResponse(
      (r) =>
        r.url().endsWith(`/api/foods/${salad.id}`) &&
        r.request().method() === "PUT"
    )
  try {
    await page.goto(`/plan?start=${start}`)
    const numbers = planCell(page, start, slot.id).getByTestId("tile-numbers")
    await expect(numbers).toContainText("calories unknown")
    await expect(page.getByTestId("week-verdict")).toContainText(
      "Calories unknown"
    )

    await page.goto(`/recipes/${salad.id}`)
    const list = page.getByTestId("recipe-ingredients-list")
    const facts = page.getByTestId("recipe-facts")
    await expect(list).toContainText("no qty")
    await expect(facts.getByText("unknown", { exact: true })).toHaveCount(2)

    // Save without a change: the line stays without a quantity.
    await page.goto(`/recipes/${salad.id}/edit`)
    const amount = page.getByTestId("ingredient-row-0-amount")
    await expect(amount).toHaveValue("")
    await expect(page.getByTestId("nutrition-empty")).toHaveText(
      "Calories unknown"
    )
    const save = page.getByRole("button", { name: "Save", exact: true })
    let response = saved()
    await save.click()
    expect((await (await response).json()).children[0].to_taste).toBe(true)

    await page.goto(`/recipes/${salad.id}/edit`)
    await amount.fill("200")
    response = saved()
    await save.click()
    expect((await (await response).json()).children[0]).toMatchObject({
      amount: 200,
      grams: 200,
      to_taste: false,
    })
    await page.goto(`/recipes/${salad.id}`)
    await expect(list).toContainText("200 g")
    await expect(facts).toContainText("300")

    // Empty again: back to no qty.
    await page.goto(`/recipes/${salad.id}/edit`)
    await amount.fill("")
    response = saved()
    await save.click()
    expect((await (await response).json()).children[0].to_taste).toBe(true)
  } finally {
    await cleanupSlot(slot.id)
    await cleanupFood(salad.id)
    await cleanupFood(pasta.id)
  }
})
