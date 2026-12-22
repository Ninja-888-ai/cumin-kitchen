import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { listFoods, type Food } from "@/lib/api/foods"
import { getAlternatives } from "@/lib/api/meal"
import { createPlate } from "@/lib/api/plates"
import i18n from "@/lib/i18n"
import { buildBoard, type BoardCell } from "@/lib/plan/board"
import { mockPlan } from "@/test/fixtures"
import { toast } from "@/lib/toast"
import { createHookWrapper } from "@/test/render"

import { PickerDialog } from "./PickerDialog"

vi.mock("@/lib/toast", () => ({ toast: vi.fn(), toastError: vi.fn() }))
vi.mock("@/lib/api/foods", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/foods")>()),
  listFoods: vi.fn(),
}))
vi.mock("@/lib/api/meal", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/meal")>()),
  getAlternatives: vi.fn(),
}))
vi.mock("@/lib/api/plates", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/plates")>()),
  createPlate: vi.fn(() => Promise.resolve({ id: 99 })),
}))

function food(
  id: number,
  name: string,
  kcal: number,
  protein: number,
  minutes: number
): Food {
  return {
    id,
    name,
    kind: "composed",
    role: "main",
    image_path: null,
    favorite: false,
    archived: false,
    diet_class: id === 3 ? "vegetarian" : "omnivore",
    diet_class_source: "auto",
    no_cook: false,
    no_cook_source: "derived",
    created_at: "",
    updated_at: "",
    prep_minutes: minutes,
    cook_minutes: 0,
    last_eaten: null,
    times_cooked: 0,
    per_portion: { kcal, protein, complete: true },
  } as Food
}

function cell(key: string): BoardCell {
  const found = buildBoard(mockPlan, i18n)
    .days.flatMap((d) => d.cells)
    .find((c) => c.key === key)
  if (!found) throw new Error(key)
  return found
}

function renderPicker(c: BoardCell, replace = false) {
  const onNone = vi.fn()
  const Wrapper = createHookWrapper()
  render(
    <Wrapper>
      <PickerDialog
        plan={mockPlan}
        cell={c}
        where={() => "Sat Breakfast"}
        tab="recipe"
        replace={replace}
        onClose={vi.fn()}
        onNone={onNone}
      />
    </Wrapper>
  )
  return onNone
}

const rowOf = (name: string) =>
  screen.findByRole("button", { name: new RegExp(`^${name}`) })

beforeEach(async () => {
  vi.clearAllMocks()
  await i18n.changeLanguage("en")
  vi.mocked(listFoods).mockResolvedValue({
    items: [
      food(1, "Pancakes", 600, 20, 15),
      food(2, "Chicken pan", 440, 31, 30),
      food(3, "Falafel", 338, 16, 40),
    ],
    total: 3,
  })
})

describe("PickerDialog", () => {
  it("adds several recipes to an empty slot at once", async () => {
    renderPicker(cell("2026-10-31|1"))
    expect(
      screen.getByRole("dialog", { name: "Sat Breakfast: add recipes" })
    ).toBeInTheDocument()
    await userEvent.click(await rowOf("Chicken pan"))
    await userEvent.click(await rowOf("Falafel"))
    expect(createPlate).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole("button", { name: "Add 2 recipes" }))
    await waitFor(() =>
      expect(createPlate).toHaveBeenCalledWith({
        date: "2026-10-31",
        slot_id: 1,
        components: [
          { food_id: 2, portions: 1 },
          { food_id: 3, portions: 1 },
        ],
      })
    )
    await waitFor(() =>
      expect(toast).toHaveBeenCalledWith(
        "Chicken pan, Falafel planned",
        expect.anything()
      )
    )
  })

  it("loads every page of a library past one page", async () => {
    vi.mocked(listFoods)
      .mockResolvedValueOnce({
        items: [food(1, "Pancakes", 600, 20, 15)],
        total: 2,
      })
      .mockResolvedValueOnce({
        items: [food(2, "Chicken pan", 440, 31, 30)],
        total: 2,
      })
    renderPicker(cell("2026-10-31|1"))
    await rowOf("Chicken pan")
    await rowOf("Pancakes")
    expect(vi.mocked(listFoods).mock.calls.map(([p]) => p?.offset)).toEqual([
      0, 1,
    ])
  })

  it("keeps the picks while the leftovers are open", async () => {
    renderPicker(cell("2026-10-31|1"))
    await userEvent.click(await rowOf("Pancakes"))
    await userEvent.click(screen.getByRole("tab", { name: "Leftover" }))
    expect(screen.queryByTestId("food-picker-search")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Add 1 recipe" })).toBeEnabled()
  })

  it("marks the empty slot as not eating", async () => {
    const c = cell("2026-10-31|1")
    const onNone = renderPicker(c)
    await userEvent.click(screen.getByRole("button", { name: "Not eating" }))
    expect(onNone).toHaveBeenCalledWith(c)
  })

  it("lists a meal's verified alternatives", async () => {
    vi.mocked(getAlternatives).mockResolvedValue({
      alternatives: [
        {
          food_id: 2,
          name: "Chicken pan",
          source: "fresh",
          total_minutes: 30,
          plate_kcal: 440,
          plate_protein_g: 31,
          day_kcal: 1500,
          day_pct: 68,
          cook_occasions_day: 1,
          ops: [],
        },
      ],
    })
    renderPicker(cell("2026-11-01|3"), true)
    expect(
      screen.getByRole("dialog", { name: "Sat Breakfast: something else" })
    ).toBeInTheDocument()
    const row = await screen.findByTestId("picker-row")
    expect(row).toHaveTextContent("Chicken pan")
    expect(row).toHaveTextContent("day after: 68 % of target")
    expect(getAlternatives).toHaveBeenCalledWith(
      "2026-10-31",
      expect.objectContaining({ what: "meal", limit: 10 })
    )
  })
})
