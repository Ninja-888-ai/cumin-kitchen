import { cleanup, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import { Dialog, DialogContent } from "@/components/ui/dialog"
import i18n from "@/lib/i18n"
import { buildBoard, type BoardCell } from "@/lib/plan/board"
import type { Plate } from "@/lib/api/plates"
import { mockPlan, mockPlate, mockPlateComponent } from "@/test/fixtures"
import { createHookWrapper, renderWithRouter } from "@/test/render"

import { DetailHero, RecipeColumn } from "./MealDetail"

beforeEach(async () => {
  await i18n.changeLanguage("en")
})

describe("RecipeColumn", () => {
  it("says there is nothing to cook for a meal of single foods", () => {
    render(<RecipeColumn plate={mockPlate({ components: [] })} />, {
      wrapper: createHookWrapper(),
    })
    expect(screen.getByTestId("detail-no-recipe")).toHaveTextContent(
      "No recipe"
    )
  })

  it("shows the main dish until another recipe of the meal is picked", async () => {
    const plate = mockPlate({
      components: [
        mockPlateComponent({
          id: 2,
          food_name: "Rice",
          position: "side",
          sort_order: 0,
        }),
        mockPlateComponent({
          id: 1,
          food_name: "Curry",
          position: "main",
          sort_order: 1,
        }),
      ],
    })
    renderWithRouter(<RecipeColumn plate={plate} />)
    expect(await screen.findByTestId("detail-recipe-name")).toHaveTextContent(
      "Curry"
    )
    cleanup()
    renderWithRouter(<RecipeColumn plate={plate} componentId={2} />)
    expect(await screen.findByTestId("detail-recipe-name")).toHaveTextContent(
      "Rice"
    )
  })
})

describe("DetailHero", () => {
  it("counts recipes, not single foods, in the title", () => {
    const cell = buildBoard(mockPlan, i18n)
      .days.flatMap((d) => d.cells)
      .find((c) => c.plate)!
    const part = (id: number, food_name: string, kind: "composed" | "leaf") =>
      mockPlateComponent({ id, food_name, kind, sort_order: id })
    const title = (components: Plate["components"]) => {
      const { unmount } = render(
        <Dialog open>
          <DialogContent aria-describedby={undefined}>
            <DetailHero
              cell={{
                ...cell,
                mainName: components[0].food_name,
                plate: { ...(cell.plate as Plate), components },
              }}
              where="Sun"
              readOnly
            />
          </DialogContent>
        </Dialog>,
        { wrapper: createHookWrapper() }
      )
      const text = screen.getByRole("heading").textContent
      unmount()
      return text
    }
    const pizza = part(1, "Pizza", "composed")
    const milk = part(3, "Almond milk", "leaf")
    expect(title([pizza, part(2, "Corn salad", "composed"), milk])).toBe(
      "Pizza and 1 more"
    )
    expect(title([pizza, milk])).toBe("Pizza")
    expect(title([milk, part(4, "Bread", "leaf")])).toBe(
      "Almond milk and 1 more"
    )
  })

  function renderNewDish(warnings: BoardCell["warnings"]) {
    const cell = buildBoard(mockPlan, i18n)
      .days.flatMap((d) => d.cells)
      .find((c) => c.plate)!
    render(
      <Dialog open>
        <DialogContent aria-describedby={undefined}>
          <DetailHero
            cell={{
              ...cell,
              warnings,
              plate: { ...(cell.plate as Plate), reason_code: "new" },
            }}
            where="Sun"
            readOnly
          />
        </DialogContent>
      </Dialog>,
      { wrapper: createHookWrapper() }
    )
  }

  it("calls a dish new", () => {
    renderNewDish([])
    expect(screen.getByTestId("detail-reason")).toHaveTextContent(/^New/)
  })

  it("does not call a dish new when it was on the plan recently", () => {
    renderNewDish([
      {
        code: "variety_repeat",
        severity: "warning",
        issue: {
          rule: "H8",
          code: "variety_repeat",
          severity: "warning",
          params: { food_id: 42, last_eaten: "2026-10-18" },
        },
      },
    ])
    expect(screen.queryByTestId("detail-reason")).not.toBeInTheDocument()
  })
})
