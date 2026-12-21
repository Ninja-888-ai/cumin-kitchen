import { useMemo } from "react"
import { useTranslation } from "react-i18next"

import type { ShoppingList, ShoppingSection } from "@/lib/api/shopping"
import { useLocalStorageState } from "@/lib/hooks/useLocalStorageState"
import { colourBatches } from "@/lib/plan/batch-colours"
import { UNDO_MS, usePlan } from "@/lib/queries/plan"
import { slotLabel } from "@/lib/slot-label"
import { toast } from "@/lib/toast"

import type { ShopBatch, UsedInContext } from "./ShoppingRow"

// The list logic /shop and the plan's shopping overlay (D3) share.

/** Splits the sections into what to buy and the basics at home, keeping walk
 *  order and dropping sections left empty. */
export function splitAtHome(
  sections: readonly ShoppingSection[],
  basics: readonly number[] = [],
  lines: Readonly<Record<string, boolean>> = {}
): { buy: ShoppingSection[]; home: ShoppingSection[] } {
  const atHome = new Set(basics)
  const part = (wantHome: boolean) =>
    sections
      .map((s) => ({
        ...s,
        items: s.items.filter(
          (i) => (lines[i.line_id] ?? atHome.has(i.food_id)) === wantHome
        ),
      }))
      .filter((s) => s.items.length > 0)
  return { buy: part(false), home: part(true) }
}

export function countItems(sections: readonly ShoppingSection[]): number {
  return sections.reduce((n, s) => n + s.items.length, 0)
}

/**
 * Ticked lines are saved per range. Preserve ticks for lines temporarily
 * off the list. Legacy food IDs are safe only for an unsplit food.
 */
export function useTicked(
  list: ShoppingList
): [ReadonlySet<string>, (lineId: string) => void, () => void] {
  const { t } = useTranslation()
  const key = `plantry:purchased:range:${list.range.from}:${list.range.to}`
  const [raw, setRaw] = useLocalStorageState<string>(key, "[]")

  const saved = useMemo(() => parseIds(raw, list), [raw, list])
  const ticked = useMemo(() => {
    const onList = new Set(
      list.sections.flatMap((s) => s.items.map((i) => i.line_id))
    )
    return new Set(saved.filter((id) => onList.has(id)))
  }, [saved, list])

  function write(ids: Iterable<string>) {
    setRaw(JSON.stringify([...ids]))
  }

  function toggle(lineId: string) {
    const next = new Set(saved)
    if (next.has(lineId)) next.delete(lineId)
    else next.add(lineId)
    write(next)
  }

  function clear() {
    const before = saved
    write([])
    toast(t("shop.cleared"), {
      duration: UNDO_MS,
      action: { label: t("common.undo"), onClick: () => write(before) },
    })
  }

  return [ticked, toggle, clear]
}

function parseIds(raw: string, list: ShoppingList): string[] {
  try {
    const value: unknown = JSON.parse(raw)
    if (!Array.isArray(value)) return []
    return value.flatMap((id: unknown) => {
      if (typeof id === "string") return [id]
      if (typeof id !== "number") return []
      const matches = list.sections.flatMap((s) =>
        s.items.filter((i) => i.food_id === id)
      )
      return matches.length === 1 ? [matches[0].line_id] : []
    })
  } catch {
    return []
  }
}

/** Batch colours and slot names of the window the range starts in. Until
 *  the plan loads, and for batches outside that window, rows show no badge. */
export function useUsedIn(windowStart: string): UsedInContext {
  const { t } = useTranslation()
  const plan = usePlan(windowStart).data
  return useMemo(() => {
    const batches = new Map<number, ShopBatch>()
    const slots = new Map<number, string>()
    if (plan) {
      for (const { session, colour } of colourBatches(
        plan.sessions,
        plan.slots
      )) {
        batches.set(session.id, { colour, portions: session.portions })
      }
      for (const slot of plan.slots) {
        slots.set(slot.id, slotLabel(t, slot.name_key))
      }
    }
    return { batches, slotName: (id) => slots.get(id) ?? null }
  }, [plan, t])
}
