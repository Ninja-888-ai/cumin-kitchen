import { Users } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import type { Plate } from "@/lib/api/plates"
import { formatAmount } from "@/lib/plan/format"
import { useUndoToast } from "@/lib/queries/plan"
import { useUpdatePlate } from "@/lib/queries/plates"
import { tip } from "@/lib/tip"
import { cn } from "@/lib/utils"

/** The people menu offers 1 to 25 (the server allows up to 25 per meal). */
const PEOPLE_MIN = 1
export const PEOPLE_MAX = 25

const CHOICES = Array.from(
  { length: PEOPLE_MAX - PEOPLE_MIN + 1 },
  (_, i) => PEOPLE_MIN + i
)

/**
 * How many people eat this meal, on the tile's side line (right). A native
 * select, so phones show their own picker. A change saves at once and offers
 * Undo. A count the menu does not list (a half from the meal's stepper)
 * stays as its own option. Past weeks show the count without the menu.
 */
export function PeopleMenu({
  plate,
  where,
  readOnly,
}: {
  plate: Plate
  /** "Mon Dinner": names the meal in the label and the toast. */
  where: string
  readOnly: boolean
}) {
  const { t, i18n } = useTranslation()
  const update = useUpdatePlate()
  const offerUndo = useUndoToast()
  // The picked count until the plan reloads, so the pill does not jump back.
  const [pending, setPending] = useState<number | null>(null)
  const value = pending ?? plate.eaters
  const shown = formatAmount(value, i18n)
  const choices = CHOICES.includes(value)
    ? CHOICES
    : [...CHOICES, value].sort((a, b) => a - b)
  const label = t("plan.tile.people", { where })

  const change = (next: number) => {
    const before = plate.eaters
    if (next === before) return
    const id = plate.id
    setPending(next)
    update.mutate(
      { id, input: { eaters: next } },
      {
        onSettled: () => setPending(null),
        onSuccess: () =>
          offerUndo(
            t("plan.tile.people_set", {
              where,
              before: formatAmount(before, i18n),
              after: formatAmount(next, i18n),
            }),
            () => update.mutate({ id, input: { eaters: before } }),
            undefined,
            { id: `people-${id}` }
          ),
      }
    )
  }

  return (
    <label
      data-testid="tile-people"
      data-tip={tip(t("plan.tile.people_title"), t("plan.tile.people_tip"))}
      className={cn(
        "relative z-[2] inline-flex h-5 shrink-0 items-center gap-1 rounded-full bg-panel-sunken px-1.5 text-[12px] font-semibold whitespace-nowrap text-ink-muted tabular-nums",
        "focus-within:ring-2 focus-within:ring-accent",
        !readOnly && "hover:bg-line hover:text-ink",
        // On touch an invisible 44 px hit area around the pill.
        !readOnly &&
          "pointer-coarse:after:absolute pointer-coarse:after:-inset-3 pointer-coarse:after:content-['']"
      )}
    >
      <Users className="size-3.5" strokeWidth={2} aria-hidden="true" />
      <span aria-hidden={readOnly ? undefined : "true"}>{shown}</span>
      {readOnly ? (
        <span className="sr-only">{label}</span>
      ) : (
        <select
          aria-label={label}
          data-testid="tile-people-select"
          value={String(value)}
          disabled={update.isPending}
          onChange={(e) => change(Number(e.target.value))}
          // Invisible over the whole pill (and its touch area): the pill
          // shows the count, the select takes the tap.
          className="absolute inset-0 z-[1] cursor-pointer appearance-none opacity-0 disabled:cursor-wait pointer-coarse:-inset-3"
        >
          {choices.map((n) => (
            <option key={n} value={String(n)}>
              {formatAmount(n, i18n)}
            </option>
          ))}
        </select>
      )}
    </label>
  )
}
