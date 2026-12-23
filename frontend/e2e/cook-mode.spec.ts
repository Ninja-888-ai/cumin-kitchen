import {
  cleanupFood,
  expect,
  seedComposedFood,
  seedLeafFood,
  test,
  uid,
} from "./helpers"

// Cook mode from the recipe page: the scaled ingredients, one step at a time
// with the amounts it needs, a timer, and the way back.
test("cook mode shows the amounts beside each step and leads back", async ({
  page,
}) => {
  const tag = uid()
  const beans = await seedLeafFood({ name: `Beans${tag}` })
  const onion = await seedLeafFood({ name: `Onion${tag}` })
  const chili = await seedComposedFood({
    name: `Chili ${tag}`,
    role: "main",
    reference_portions: 4,
    children: [
      { child_id: beans.id, amount: 400, unit: "g", grams: 400, sort_order: 0 },
      { child_id: onion.id, amount: 200, unit: "g", grams: 200, sort_order: 1 },
    ],
    instructions: [
      { step_number: 1, text: `Fry the Onion${tag} for 5 min.` },
      { step_number: 2, text: `Add the Beans${tag}.` },
    ],
  })
  try {
    await page.setViewportSize({ width: 375, height: 812 })
    await page.goto(`/recipes/${chili.id}?portions=6`)
    await page.getByTestId("recipe-start-cooking").click()
    await expect(page).toHaveURL(
      new RegExp(`/recipes/${chili.id}/cook\\?portions=6$`)
    )
    await expect(page.getByTestId("cook-ingredients")).toContainText("600 g")

    await page.getByRole("tab", { name: "Steps" }).click()
    await expect(page.getByTestId("step-amounts")).toContainText("300 g")
    await page.getByRole("button", { name: "Next" }).click()
    await expect(page.getByTestId("step-amounts")).toContainText("600 g")
    await expect(page.getByTestId("step-amounts")).not.toContainText("300 g")

    // A running timer asks before cook mode closes.
    await page.getByRole("button", { name: "Previous" }).click()
    await page.getByRole("button", { name: "Start timer: 5 min" }).click()
    await page.getByRole("button", { name: "Close cook mode" }).click()
    await page.getByRole("button", { name: "Leave", exact: true }).click()
    await expect(page).toHaveURL(
      new RegExp(`/recipes/${chili.id}\\?portions=6$`)
    )
  } finally {
    await cleanupFood(chili.id)
    await cleanupFood(beans.id)
    await cleanupFood(onion.id)
  }
})
