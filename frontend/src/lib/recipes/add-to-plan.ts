import type { Plan, PlanSlot } from "@/lib/api/plan"

/** A cell a recipe can be added to: a `plan` cell, free or with a meal that
 *  the recipe joins or replaces. */
export interface OpenCell {
  /** `date|slotId`, as in the board's `?cell`. */
  key: string
  date: string
  slot: PlanSlot
  /** The window holding the cell, for "Open plan". */
  windowStart: string
  /** The meal already there, its foods in plate order; null when free. */
  meal: { plateId: number; names: string[] } | null
}

interface OpenDay {
  date: string
  cells: OpenCell[]
}

/** The `plan` cells of the given windows from today on, free or with a meal,
 *  grouped by day in date and meal order (D36). No-plate and routine cells
 *  are skipped. */
export function openCells(plans: readonly Plan[]): OpenDay[] {
  const days = new Map<string, OpenCell[]>()
  for (const plan of plans) {
    const slots = new Map(plan.slots.map((s) => [s.id, s]))
    for (const cell of plan.cells) {
      const slot = slots.get(cell.slot_id)
      if (!slot || cell.mode !== "plan" || cell.date < plan.window.today)
        continue
      const list = days.get(cell.date) ?? []
      list.push({
        key: `${cell.date}|${cell.slot_id}`,
        date: cell.date,
        slot,
        windowStart: plan.window.start,
        meal: cell.plate
          ? {
              plateId: cell.plate.id,
              names: [...cell.plate.components]
                .sort((a, b) => a.sort_order - b.sort_order)
                .map((c) => c.food_name),
            }
          : null,
      })
      days.set(cell.date, list)
    }
  }
  return [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, cells]) => ({
      date,
      cells: cells.sort((a, b) => a.slot.sort_order - b.slot.sort_order),
    }))
}
