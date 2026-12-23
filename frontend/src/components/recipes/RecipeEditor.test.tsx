import { beforeEach, describe, it, expect, vi } from "vitest"
import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { renderWithRouter } from "@/test/render"
import { RecipeEditor } from "./RecipeEditor"
import { mockChickenCurry } from "@/test/fixtures"
import type { ComposedFood, ComposedFoodInput } from "@/lib/api/foods"
import { initUnitsVocabulary } from "@/lib/domain/units"

vi.mock("@/lib/api/foods", () => ({
  listFoods: vi.fn().mockResolvedValue({ items: [], total: 0 }),
  createFood: vi.fn(),
  updateFood: vi.fn(),
  deleteFood: vi.fn(),
  upsertPortion: vi.fn(),
  listPortions: vi.fn().mockResolvedValue({ items: [] }),
  listVariants: vi.fn().mockResolvedValue({ items: [] }),
  createVariant: vi.fn(),
  setDietClass: vi.fn(),
  setNoCook: vi.fn(),
  getFoodNutrition: vi.fn().mockResolvedValue({
    kcal: 0,
    protein: 0,
    fat: 0,
    carbs: 0,
    fiber: 0,
    sodium: 0,
    complete: true,
    missing: [],
  }),
}))

import {
  createFood,
  getFoodNutrition,
  listPortions,
  setDietClass,
  setNoCook,
  updateFood,
  upsertPortion,
} from "@/lib/api/foods"

describe("RecipeEditor", () => {
  it("renders empty form in create mode with role selector", async () => {
    renderWithRouter(<RecipeEditor />)

    expect(await screen.findByLabelText(/^name/i)).toBeInTheDocument()
    expect(screen.getAllByText("Main").length).toBeGreaterThan(0) // default role in select
    expect(screen.getByLabelText(/servings/i)).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /save/i })).toBeInTheDocument()
  })

  it("renders populated form in edit mode", async () => {
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    const nameInput = await screen.findByLabelText(/^name/i)
    expect(nameInput).toHaveValue("Chicken Curry")
    expect(screen.getByText("spicy")).toBeInTheDocument()
    expect(screen.getByText("thai")).toBeInTheDocument()
  })

  it("shows instruction fields when component has instructions", async () => {
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    expect(await screen.findByDisplayValue("Cook chicken")).toBeInTheDocument()
    expect(screen.getByDisplayValue("Add curry paste")).toBeInTheDocument()
  })

  it("links Cancel to the recipe detail in edit mode", async () => {
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    expect(await screen.findByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      `/recipes/${mockChickenCurry.id}`
    )
  })

  it("links Cancel to the recipe list in create mode", async () => {
    renderWithRouter(<RecipeEditor />)

    expect(await screen.findByRole("link", { name: "Cancel" })).toHaveAttribute(
      "href",
      "/recipes"
    )
  })

  it("saves the source URL and description", async () => {
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    await user.type(
      await screen.findByLabelText("Source URL"),
      "https://example.com/curry"
    )
    await user.type(
      screen.getByLabelText("Description"),
      "Imported blurb about the dish."
    )
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(vi.mocked(updateFood).mock.calls[0]).toEqual([
      mockChickenCurry.id,
      expect.objectContaining({
        source_url: "https://example.com/curry",
        description: "Imported blurb about the dish.",
      }),
    ])
  })

  it("sends empty strings to clear the source URL and description", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(
      <RecipeEditor
        component={{
          ...mockChickenCurry,
          source_url: "https://example.com/old",
          description: "Old blurb",
        }}
      />
    )

    await user.clear(await screen.findByLabelText("Source URL"))
    await user.clear(screen.getByLabelText("Description"))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(vi.mocked(updateFood).mock.calls[0][1]).toEqual(
      expect.objectContaining({ source_url: "", description: "" })
    )
  })

  it("F9-AC2: keep days above 4 warns, and keep days and freezable save", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    const keep = await screen.findByLabelText("Keeps (days)")
    expect(keep).toHaveAttribute("placeholder", "Default (3 days)")
    await user.type(keep, "4")
    expect(screen.queryByTestId("recipe-keep-days-warning")).toBeNull()
    await user.clear(keep)
    await user.type(keep, "5")
    expect(screen.getByTestId("recipe-keep-days-warning")).toHaveTextContent(
      "Only go above 4"
    )

    await user.click(screen.getByLabelText("Freezable"))
    await user.click(await screen.findByRole("option", { name: "No" }))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(vi.mocked(updateFood).mock.calls[0][1]).toEqual(
      expect.objectContaining({ keep_days: 5, freezable: false })
    )
  })

  it("F6: the diet override saves through the diet-class endpoint", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    vi.mocked(setDietClass).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    const diet = await screen.findByRole("combobox", { name: "Diet" })
    expect(diet).toHaveTextContent("With meatauto")
    await user.click(diet)
    await user.click(await screen.findByRole("option", { name: "Pescetarian" }))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() =>
      expect(setDietClass).toHaveBeenCalledWith(
        mockChickenCurry.id,
        "pescetarian"
      )
    )
    expect(vi.mocked(updateFood).mock.calls[0][1]).not.toHaveProperty(
      "diet_class"
    )
  })

  it("an unchanged diet class makes no diet-class call", async () => {
    vi.mocked(setDietClass).mockClear()
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(
      <RecipeEditor
        component={{
          ...mockChickenCurry,
          diet_class: "vegan",
          diet_class_source: "user",
          no_cook: false,
          no_cook_source: "derived",
        }}
      />
    )

    expect(
      await screen.findByRole("combobox", { name: "Diet" })
    ).toHaveTextContent(/^Vegan$/)
    await user.click(screen.getByRole("button", { name: /save/i }))
    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(setDietClass).not.toHaveBeenCalled()
  })

  it("a new recipe with a diet override sets it after create", async () => {
    vi.mocked(createFood).mockResolvedValue({ ...mockChickenCurry, id: 77 })
    vi.mocked(setDietClass).mockClear()
    vi.mocked(setDietClass).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor />)

    await user.type(await screen.findByLabelText(/^name/i), "Lentil soup")
    const diet = screen.getByRole("combobox", { name: "Diet" })
    expect(diet).toHaveTextContent(/^Automatic$/)
    await user.click(diet)
    await user.click(await screen.findByRole("option", { name: "Vegan" }))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() =>
      expect(setDietClass).toHaveBeenCalledWith(77, "vegan")
    )
  })

  it("a failed diet override on create still finishes the save", async () => {
    vi.mocked(createFood).mockResolvedValue({ ...mockChickenCurry, id: 78 })
    vi.mocked(setDietClass).mockRejectedValue(new Error("boom"))
    const onSuccess = vi.fn()
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor onSuccess={onSuccess} />)

    await user.type(await screen.findByLabelText(/^name/i), "Bean chili")
    await user.click(screen.getByRole("combobox", { name: "Diet" }))
    await user.click(await screen.findByRole("option", { name: "Vegan" }))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(onSuccess).toHaveBeenCalled())
  })

  it("an overridden recipe shows no derived class in the editor", async () => {
    renderWithRouter(
      <RecipeEditor
        component={{
          ...mockChickenCurry,
          diet_class: "vegan",
          diet_class_source: "user",
          no_cook: false,
          no_cook_source: "derived",
        }}
      />
    )
    const user = userEvent.setup()
    const diet = await screen.findByRole("combobox", { name: "Diet" })
    await user.click(diet)
    await user.click(await screen.findByRole("option", { name: "Automatic" }))
    expect(diet).toHaveTextContent(/^Automatic$/)
  })

  it("changing the no-cook tri-state saves through its own endpoint", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    vi.mocked(setNoCook).mockClear()
    vi.mocked(setNoCook).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    const noCook = await screen.findByRole("combobox", {
      name: "Needs no cooking",
    })
    expect(noCook).toHaveTextContent(/^Automatic/)
    await user.click(noCook)
    await user.click(await screen.findByRole("option", { name: "Yes" }))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() =>
      expect(setNoCook).toHaveBeenCalledWith(
        mockChickenCurry.id,
        true,
        undefined
      )
    )
    expect(vi.mocked(updateFood).mock.calls[0][1]).not.toHaveProperty("no_cook")
  })

  it("an unchanged no-cook flag makes no no-cook call", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    vi.mocked(setNoCook).mockClear()
    const user = userEvent.setup()
    renderWithRouter(
      <RecipeEditor
        component={{
          ...mockChickenCurry,
          no_cook: true,
          no_cook_source: "user",
        }}
      />
    )
    expect(
      await screen.findByRole("combobox", { name: "Needs no cooking" })
    ).toHaveTextContent(/^Yes$/)
    await user.click(screen.getByRole("button", { name: /save/i }))
    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(setNoCook).not.toHaveBeenCalled()
  })

  it("an empty keep days field saves null (use the default)", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(
      <RecipeEditor
        component={{ ...mockChickenCurry, keep_days: 2, freezable: true }}
      />
    )

    const keep = await screen.findByLabelText("Keeps (days)")
    expect(keep).toHaveValue(2)
    await user.clear(keep)
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(vi.mocked(updateFood).mock.calls[0][1]).toEqual(
      expect.objectContaining({ keep_days: null, freezable: true })
    )
  })

  it("empty prep and cook minutes save null, not 0", async () => {
    vi.mocked(updateFood).mockClear()
    vi.mocked(updateFood).mockResolvedValue(mockChickenCurry)
    const user = userEvent.setup()
    renderWithRouter(
      <RecipeEditor
        component={{
          ...mockChickenCurry,
          prep_minutes: null,
          cook_minutes: 30,
        }}
      />
    )

    const prep = await screen.findByLabelText("Prep (min)")
    expect(prep).toHaveValue(null)
    await user.clear(screen.getByLabelText("Cook (min)"))
    await user.click(screen.getByRole("button", { name: /save/i }))

    await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
    expect(vi.mocked(updateFood).mock.calls[0][1]).toEqual(
      expect.objectContaining({ prep_minutes: null, cook_minutes: null })
    )
  })

  it("shows the completeness warning for incomplete saved nutrition", async () => {
    vi.mocked(getFoodNutrition).mockResolvedValueOnce({
      kcal: 0,
      protein: 0,
      fat: 0,
      carbs: 0,
      fiber: 0,
      sodium: 0,
      complete: false,
      missing: [{ id: 1, name: "Chicken breast" }],
    })
    renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

    const warning = await screen.findByTestId("nutrition-completeness-warning")
    expect(
      within(warning).getByRole("link", { name: "Chicken breast" })
    ).toHaveAttribute("href", "/recipes/ingredients/1/edit")
  })

  describe("ingredients without a quantity", () => {
    const line = mockChickenCurry.children![0]
    const noQuantity = {
      ...mockChickenCurry,
      children: [{ ...line, amount: 1, unit: "g", grams: 1, to_taste: true }],
    }

    async function savedChild(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole("button", { name: /save/i }))
      await vi.waitFor(() => expect(updateFood).toHaveBeenCalled())
      const input = vi.mocked(updateFood).mock.calls[0][1] as ComposedFoodInput
      return input.children?.[0]
    }

    beforeEach(() => {
      vi.mocked(updateFood).mockReset().mockResolvedValue(mockChickenCurry)
      initUnitsVocabulary([{ id: "g", group: "mass", grams: 1 }])
    })

    it("shows an empty amount and keeps the line without one on save", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={noQuantity} />)

      expect(await screen.findByTestId("ingredient-row-0-amount")).toHaveValue(
        null
      )
      expect(screen.getByTestId("ingredient-row-0-grams")).toHaveValue(null)
      expect(screen.getByTestId("ingredient-row-0-badge")).toHaveTextContent(
        "no qty"
      )
      expect(screen.getByTestId("nutrition-empty")).toHaveTextContent(
        "Calories unknown"
      )
      expect(await savedChild(user)).toMatchObject({
        amount: 1,
        unit: "g",
        grams: 1,
        to_taste: true,
      })
    })

    it("a typed amount makes the line count", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={noQuantity} />)

      await user.type(
        await screen.findByTestId("ingredient-row-0-amount"),
        "250"
      )
      expect(screen.queryByTestId("nutrition-empty")).toBeNull()
      expect(await savedChild(user)).toMatchObject({
        amount: 250,
        unit: "g",
        grams: 250,
        to_taste: false,
      })
    })

    it("a cleared amount makes the line no qty", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={mockChickenCurry} />)

      await user.clear(await screen.findByTestId("ingredient-row-0-amount"))
      expect(await savedChild(user)).toMatchObject({
        amount: 1,
        unit: "g",
        grams: 1,
        to_taste: true,
      })
    })
  })

  describe("ingredient weights", () => {
    const cabbage: ComposedFood = {
      ...mockChickenCurry,
      children: [
        {
          ...mockChickenCurry.children![0],
          child_id: 7,
          child_name: "Red cabbage",
          amount: 0.5,
          unit: "piece",
          grams: 500,
          grams_source: "portion",
          to_taste: false,
        },
      ],
    }
    const amount = () => screen.findByTestId("ingredient-row-0-amount")
    const grams = () => screen.getByTestId("ingredient-row-0-grams")

    async function savedChild(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole("button", { name: "Save" }))
      await waitFor(() => expect(updateFood).toHaveBeenCalled())
      const input = vi.mocked(updateFood).mock.calls[0][1] as ComposedFoodInput
      return input.children?.[0]
    }

    beforeEach(() => {
      vi.mocked(updateFood).mockReset().mockResolvedValue(mockChickenCurry)
      vi.mocked(upsertPortion).mockReset()
      // The food's own portion disagrees with the saved 500 g.
      vi.mocked(listPortions).mockResolvedValue({
        items: [{ food_id: 7, unit: "piece", grams: 454 }],
      })
      initUnitsVocabulary([
        { id: "g", group: "mass", grams: 1 },
        { id: "piece", group: "count" },
      ])
    })

    it("opening and saving a recipe keeps the saved weight", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={cabbage} />)

      await amount()
      await waitFor(() => expect(listPortions).toHaveBeenCalled())
      expect(grams()).toHaveValue(500)
      expect(await savedChild(user)).toMatchObject({ amount: 0.5, grams: 500 })
    })

    it("another amount scales the saved weight", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={cabbage} />)

      await user.clear(await amount())
      await user.type(await amount(), "2")
      expect(grams()).toHaveValue(2000)
    })

    it("a typed weight is saved as the user's and can go to new recipes", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={cabbage} />)

      await amount()
      await user.clear(grams())
      expect(grams()).toHaveValue(null)
      await user.type(grams(), "420")
      expect(
        screen.getByTestId("ingredient-row-0-weight-scope")
      ).toHaveTextContent("For this recipe only")
      await user.click(screen.getByTestId("ingredient-row-0-share-weight"))
      await waitFor(() =>
        expect(upsertPortion).toHaveBeenCalledWith(7, {
          unit: "piece",
          grams: 840,
        })
      )
      expect(await savedChild(user)).toMatchObject({
        grams: 420,
        grams_source: "manual",
      })
    })

    it("the app's estimate replaces a typed weight on request", async () => {
      const user = userEvent.setup()
      renderWithRouter(<RecipeEditor component={cabbage} />)

      await amount()
      await user.clear(grams())
      await user.type(grams(), "420")
      await user.click(
        await screen.findByTestId("ingredient-row-0-use-estimate")
      )
      await waitFor(() => expect(grams()).toHaveValue(227))
      // 0 grams asks the server for its estimate.
      expect(await savedChild(user)).toMatchObject({ amount: 0.5, grams: 0 })
    })
  })
})
