import { describe, expect, it } from "vitest"

import type { PlateComponent } from "@/lib/api/plates"

import { plateMacros } from "./plate-macros"

const zero = { kcal: 0, protein: 0, fat: 0, carbs: 0, fiber: 0, sodium: 0 }
const masala = { food_id: 1, macros: zero, kcal_unknown: true }
const rice = { food_id: 2, macros: { ...zero, kcal: 130 } }
const part = (food_id: number) =>
  ({ food_id, kind: "composed", portions: 1 }) as PlateComponent

describe("plateMacros", () => {
  it("is unknown when only recipes without quantities are on the plate", () => {
    expect(plateMacros([part(1)], [masala]).kcalUnknown).toBe(true)
  })

  it("is a sum as soon as another food counts", () => {
    const m = plateMacros([part(1), part(2)], [masala, rice])
    expect(m).toMatchObject({ kcal: 130, kcalUnknown: false })
  })
})
