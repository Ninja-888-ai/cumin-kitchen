import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import i18n from "@/lib/i18n"
import { renderWithRouter } from "@/test/render"

vi.mock("@/lib/api/foods", async (original) => ({
  ...(await original<typeof import("@/lib/api/foods")>()),
  listFoods: vi.fn(),
  getFood: vi.fn(),
  updateFood: vi.fn(),
}))

import {
  getFood,
  listFoods,
  updateFood,
  type ComposedFood,
} from "@/lib/api/foods"
import type { Plan } from "@/lib/api/plan"

import { MissingServings } from "./MissingServings"

const rajma = {
  id: 7,
  kind: "composed",
  name: "Rajma",
  role: "main",
  reference_portions: 4,
  notes: "Soak the beans.",
  tags: ["Indian food", "servings missing"],
  children: [
    {
      id: 1,
      child_id: 3,
      amount: 2,
      unit: "cup",
      grams: 360,
      sort_order: 0,
      to_taste: false,
    },
  ],
  instructions: [{ id: 1, step_number: 1, text: "Cook." }],
} as unknown as ComposedFood

const planWith = (ids: number[], cooked: number[] = []) =>
  ({
    sessions: cooked.map((food_id) => ({ food_id })),
    cells: [
      { plate: null },
      { plate: { components: ids.map((food_id) => ({ food_id })) } },
    ],
  }) as unknown as Plan

describe("MissingServings", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await i18n.changeLanguage("en")
    vi.mocked(listFoods).mockResolvedValue({ items: [rajma], total: 1 })
    vi.mocked(getFood).mockResolvedValue(rajma)
    vi.mocked(updateFood).mockResolvedValue(rajma)
  })

  it("stays hidden when no marked recipe is in the week", async () => {
    renderWithRouter(<MissingServings plan={planWith([99])} />)
    await waitFor(() => expect(listFoods).toHaveBeenCalled())
    expect(screen.queryByTestId("missing-servings")).not.toBeInTheDocument()
  })

  it("starts folded to one line and opens on Add servings", async () => {
    const user = userEvent.setup()
    renderWithRouter(<MissingServings plan={planWith([7])} />)
    expect(
      await screen.findByText("1 recipe this week has no servings yet.")
    ).toBeInTheDocument()
    expect(
      screen.queryByText("How many servings does Rajma make?")
    ).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Add servings" }))
    expect(
      screen.getByText("How many servings does Rajma make?")
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Later" }))
    expect(
      screen.queryByText("How many servings does Rajma make?")
    ).not.toBeInTheDocument()
  })

  it("asks one recipe at a time", async () => {
    const user = userEvent.setup()
    vi.mocked(listFoods).mockResolvedValue({
      items: [rajma, { ...rajma, id: 8, name: "Dal" }],
      total: 2,
    })
    renderWithRouter(<MissingServings plan={planWith([7, 8])} />)
    await user.click(
      await screen.findByRole("button", { name: "Add servings" })
    )
    expect(
      screen.getByText("How many servings does Rajma make?")
    ).toBeInTheDocument()
    expect(
      screen.queryByText("How many servings does Dal make?")
    ).not.toBeInTheDocument()
  })

  it("saves the servings, keeps the recipe and removes the mark", async () => {
    const user = userEvent.setup()
    renderWithRouter(<MissingServings plan={planWith([7])} />)
    await user.click(
      await screen.findByRole("button", { name: "Add servings" })
    )
    expect(
      await screen.findByText("How many servings does Rajma make?")
    ).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /more|increase/i }))
    await user.click(
      screen.getByRole("button", { name: "Save servings of Rajma" })
    )
    await waitFor(() => expect(updateFood).toHaveBeenCalledTimes(1))
    const [id, input] = vi.mocked(updateFood).mock.calls[0]
    expect(id).toBe(7)
    expect(input).toMatchObject({
      reference_portions: 5,
      notes: "Soak the beans.",
      tags: ["Indian food"],
      children: [{ child_id: 3, amount: 2, unit: "cup", grams: 360 }],
      instructions: [{ step_number: 1, text: "Cook." }],
    })
  })

  it("asks for a recipe that is only cooked in the week", async () => {
    renderWithRouter(<MissingServings plan={planWith([], [7])} />)
    expect(await screen.findByTestId("missing-servings")).toBeInTheDocument()
  })

  it("keeps servings that were entered on another device", async () => {
    const user = userEvent.setup()
    vi.mocked(getFood).mockResolvedValue({ ...rajma, tags: ["Indian food"] })
    renderWithRouter(<MissingServings plan={planWith([7])} />)
    await user.click(
      await screen.findByRole("button", { name: "Add servings" })
    )
    await user.click(
      screen.getByRole("button", { name: "Save servings of Rajma" })
    )
    await waitFor(() => expect(listFoods).toHaveBeenCalledTimes(2))
    expect(updateFood).not.toHaveBeenCalled()
  })
})
