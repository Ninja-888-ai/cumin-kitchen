/** The most portions `GET /api/foods/{id}/scaled` accepts (0 < p ≤ 100):
 *  the recipe stepper's ceiling and the `?portions` route bound. */
export const MAX_PORTIONS = 100

/** Portions for a link to a recipe (`?portions`), which takes whole numbers:
 *  rounded up, so the amounts never fall short of the meal. */
export function linkPortions(portions: number): number {
  return Math.min(MAX_PORTIONS, Math.max(1, Math.ceil(portions)))
}
