import { describe, expect, it } from "vitest"

import { stepIngredients } from "./step-ingredients"

/** The names found per step. */
function named(steps: string[], names: string[]) {
  return stepIngredients(steps, names).map((s) => s.map((x) => names[x.index]))
}

describe("stepIngredients", () => {
  it("finds full names in singular and plural, in list order", () => {
    expect(
      named(
        ["Fry the onion, then add the tomatoes and cumin seeds."],
        ["Tomato", "Onions", "Cumin seeds", "Garlic"]
      )
    ).toEqual([["Tomato", "Onions", "Cumin seeds"]])
  })

  it("takes one telling word when only one ingredient has it", () => {
    expect(
      named(["Add the rice and the oil."], ["Basmati rice", "Olive oil"])
    ).toEqual([["Basmati rice", "Olive oil"]])
    // Two oils: "the oil" could be either, so neither is named.
    expect(named(["Heat the oil."], ["Olive oil", "Sesame oil"])).toEqual([[]])
  })

  it("does not take a part of a longer name for another ingredient", () => {
    expect(
      named(["Pour in the coconut milk."], ["Milk", "Coconut milk"])
    ).toEqual([["Coconut milk"]])
  })

  it("does not match on words for form or colour", () => {
    expect(
      named(
        ["Add the powder and stir until red."],
        ["Chilli powder", "Red onion"]
      )
    ).toEqual([[]])
  })

  it("ignores what follows a comma or stands in brackets", () => {
    expect(
      named(["Add the tomatoes."], ["Tomatoes, canned, drained (400 g)"])
    ).toEqual([["Tomatoes, canned, drained (400 g)"]])
  })

  it("does not match inside a word", () => {
    expect(named(["Slice the eggplant."], ["Egg", "Eggplant"])).toEqual([
      ["Eggplant"],
    ])
  })

  it("lists every step that names an ingredient", () => {
    const [first, second] = stepIngredients(
      ["Salt the water.", "Boil.", "Add salt again."],
      ["Salt"]
    )
    expect(first).toEqual([{ index: 0, steps: [0, 2] }])
    expect(second).toEqual([])
  })
})
