import { beforeEach, describe, expect, it } from "vitest"

import i18n from "@/lib/i18n"
import { mockShoppingList } from "@/test/fixtures"

import { quantityText, shoppingText } from "./CopyAsText"

const { sections } = mockShoppingList

beforeEach(async () => {
  await i18n.changeLanguage("en")
})

describe("shoppingText", () => {
  it("writes each section header, then one line per item", () => {
    expect(shoppingText(sections, new Set(), i18n)).toBe(
      "Produce\n- Onion, 3 pcs\n\nCans & jars\n- Kidney beans, 600 g"
    )
  })

  it("leaves out ticked items and the sections they empty", () => {
    expect(shoppingText(sections, new Set(["food:51:unit:piece"]), i18n)).toBe(
      "Cans & jars\n- Kidney beans, 600 g"
    )
    const both = new Set(["food:50:mass", "food:51:unit:piece"])
    expect(shoppingText(sections, both, i18n)).toBe("")
  })

  it("copies only the unticked measure of the same food", () => {
    const beans = sections[1].items[0]
    const cup = {
      ...beans,
      line_id: "food:50:unit:cup",
      total_grams: 0,
      display: { amount: 1, unit: "cup" },
    }
    const mixed = [{ ...sections[1], items: [beans, cup] }]
    expect(shoppingText(mixed, new Set([beans.line_id]), i18n)).toBe(
      "Cans & jars\n- Kidney beans, 1 cup"
    )
    expect(shoppingText(mixed, new Set([cup.line_id]), i18n)).toBe(
      "Cans & jars\n- Kidney beans, 600 g"
    )
    const weight = { ...beans, display: { amount: 553.592, unit: "g" } }
    expect(quantityText(weight, i18n)).toBe("553.592 g")
  })

  it("speaks the active language", async () => {
    await i18n.changeLanguage("de")
    expect(shoppingText(sections, new Set(), i18n)).toBe(
      "Obst & Gemüse\n- Onion, 3 Stk.\n\nKonserven & Gläser\n- Kidney beans, 600 g"
    )
  })
})

describe("quantityText", () => {
  it("prefers the buy quantity over the display quantity", () => {
    const item = {
      ...sections[0].items[0],
      display: { amount: 2.5, unit: "piece" },
      buy: { amount: 3, unit: "piece" },
    }
    expect(quantityText(item, i18n)).toBe("3 pcs")
  })

  it("falls back to the display quantity", () => {
    expect(quantityText(sections[1].items[0], i18n)).toBe("600 g")
  })
})
