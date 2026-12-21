import type { ComposedFood, ComposedFoodInput } from "@/lib/api/foods"

/** Marks a recipe whose source names no servings. `reference_portions` is
 *  then only a placeholder, because the database needs a number. */
export const SERVINGS_MISSING_TAG = "servings missing"

export function servingsMissing(recipe: Pick<ComposedFood, "tags">): boolean {
  return (recipe.tags ?? []).includes(SERVINGS_MISSING_TAG)
}

export function withoutServingsTag(tags: string[]): string[] {
  return tags.filter((tag) => tag !== SERVINGS_MISSING_TAG)
}

/** The full update of `recipe` with its real servings and without the mark.
 *  A recipe update replaces the children, steps and tags, so all are sent. */
export function withServings(
  recipe: ComposedFood,
  servings: number
): ComposedFoodInput {
  return {
    kind: "composed",
    name: recipe.name,
    role: recipe.role ?? undefined,
    reference_portions: servings,
    prep_minutes: recipe.prep_minutes,
    cook_minutes: recipe.cook_minutes,
    keep_days: recipe.keep_days,
    freezable: recipe.freezable,
    notes: recipe.notes,
    children: (recipe.children ?? []).map((c) => ({
      child_id: c.child_id,
      amount: c.amount,
      unit: c.unit,
      grams: c.grams,
      sort_order: c.sort_order,
      to_taste: c.to_taste,
    })),
    instructions: (recipe.instructions ?? []).map((s) => ({
      step_number: s.step_number,
      text: s.text,
    })),
    tags: withoutServingsTag(recipe.tags ?? []),
  }
}
