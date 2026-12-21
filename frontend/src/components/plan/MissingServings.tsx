import { useState } from "react"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { CircleHelp } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { getFood, updateFood } from "@/lib/api/foods"
import type { Plan } from "@/lib/api/plan"
import { useFoods } from "@/lib/queries/foods"
import { foodKeys, planKeys, shoppingKeys } from "@/lib/queries/keys"
import {
  SERVINGS_MISSING_TAG,
  servingsMissing,
  withServings,
} from "@/lib/recipes/servings"
import { toastError } from "@/lib/toast"

import { QuantityStepper } from "./QuantityStepper"

const FIRST_GUESS = 4

/** Asks for the servings of each recipe in the shown week that has none, so
 *  the amounts to cook and buy are right. It reads the plan, so it covers
 *  every way a recipe gets there: by hand, a template or a generated week. */
export function MissingServings({ plan }: { plan: Plan }) {
  const { t } = useTranslation()
  const marked = useFoods({
    kind: "composed",
    tag: SERVINGS_MISSING_TAG,
    limit: 200,
  })
  // Sessions add what is cooked this week for a later one.
  const planned = new Set([
    ...plan.cells.flatMap(
      (c) => c.plate?.components.map((pc) => pc.food_id) ?? []
    ),
    ...plan.sessions.map((s) => s.food_id),
  ])
  const recipes = (marked.data?.items ?? []).filter((f) => planned.has(f.id))
  // Folded to one line so the week stays at the top; opened, it asks one
  // recipe at a time and moves on as each answer is saved.
  const [open, setOpen] = useState(false)
  if (recipes.length === 0) return null
  const first = recipes[0]
  return (
    <section
      aria-label={t("plan.servings.title")}
      data-testid="missing-servings"
      data-open={open ? "" : undefined}
      className="mb-4 flex flex-col gap-3 rounded-cell border border-line bg-panel px-4 py-2.5 text-ink shadow-card"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <CircleHelp
          className="size-4 shrink-0 text-warning"
          strokeWidth={2}
          aria-hidden
        />
        <p className="min-w-0 flex-1 basis-64 text-small">
          <span className="font-semibold">
            {t("plan.servings.summary", { count: recipes.length })}
          </span>{" "}
          <span className="text-ink-muted">{t("plan.servings.hint")}</span>
        </p>
        <Button
          type="button"
          variant={open ? "ghost" : "outline"}
          className="min-h-11 md:pointer-fine:min-h-8"
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
        >
          {open ? t("plan.servings.later") : t("plan.servings.open")}
        </Button>
      </div>
      {open && (
        <div className="border-t border-line pt-3">
          <ServingsRow key={first.id} id={first.id} name={first.name} />
        </div>
      )}
    </section>
  )
}

function ServingsRow({ id, name }: { id: number; name: string }) {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const [servings, setServings] = useState(FIRST_GUESS)
  const save = useMutation({
    mutationFn: async () => {
      // The list has no ingredients or steps, and an update replaces them.
      const recipe = await getFood(id)
      // Already answered on the other device: keep that answer.
      if (recipe.kind !== "composed" || !servingsMissing(recipe)) return
      await updateFood(id, withServings(recipe, servings))
    },
    onSuccess: () =>
      Promise.all([
        qc.invalidateQueries({ queryKey: foodKeys.all }),
        qc.invalidateQueries({ queryKey: planKeys.all }),
        qc.invalidateQueries({ queryKey: shoppingKeys.all }),
      ]),
    onError: (err) => toastError(err, t),
  })
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <span className="min-w-0 flex-1 basis-56 text-body font-semibold">
        {t("plan.servings.question", { name })}
      </span>
      <QuantityStepper
        label={t("plan.servings.label", { name })}
        value={servings}
        min={1}
        max={50}
        step={1}
        onChange={setServings}
        disabled={save.isPending}
        testId={`servings-${id}`}
      />
      <Button
        type="button"
        className="min-h-11 md:pointer-fine:min-h-9"
        disabled={save.isPending}
        aria-label={t("plan.servings.save_label", { name })}
        onClick={() => save.mutate()}
      >
        {t("common.save")}
      </Button>
    </div>
  )
}
