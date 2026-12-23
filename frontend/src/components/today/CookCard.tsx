import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"

import { BatchBadge } from "@/components/batch/BatchBadge"
import { Button } from "@/components/ui/button"
import { BATCH_CLASSES } from "@/lib/plan/batch-colours"
import { formatAmount, formatNumber } from "@/lib/plan/format"
import { plateMacros } from "@/lib/plan/plate-macros"
import type { TodayCookCard, TodayLeftoverCard } from "@/lib/plan/today"
import { linkPortions } from "@/lib/portions"
import { useFoodMacros } from "@/lib/queries/foods"
import { cn } from "@/lib/utils"

/**
 * A batch cooked today (UX §5.2): on the batch tint, the cook badge, the
 * recipe, what it covers, the time estimate, **Start cooking** (cook mode)
 * and **Open recipe**, both with the amounts for the batch.
 */
export function CookCard({ card }: { card: TodayCookCard }) {
  const { t, i18n } = useTranslation()
  const { session, colour } = card
  const facts = [
    card.minutes !== null &&
      t("today.cook.minutes", { minutes: formatNumber(card.minutes, i18n) }),
    card.coverage,
  ].filter(Boolean)
  return (
    <article
      aria-labelledby={`today-cook-${session.id}`}
      className={cn(
        "flex flex-col gap-2 rounded-lg border border-line p-4",
        BATCH_CLASSES[colour].tint
      )}
      data-testid="today-cook-card"
    >
      <div className="flex flex-wrap items-center gap-2">
        <BatchBadge
          variant="cook"
          portions={session.portions}
          sessionId={session.id}
          colour={colour}
        />
        <span className="text-small text-ink-muted">{card.slotName}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h2
          id={`today-cook-${session.id}`}
          className="font-heading text-h2 font-semibold text-ink"
        >
          {session.food_name}
        </h2>
        <p className="text-small text-ink-muted tabular-nums">
          {facts.join(" · ")}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button asChild className="h-11 px-4 md:pointer-fine:h-9">
          <Link
            to="/recipes/$id/cook"
            params={{ id: String(session.food_id) }}
            search={{ portions: session.portions }}
            aria-label={t("cook.start_of", { name: session.food_name })}
            data-testid="today-start-cooking"
          >
            {t("cook.start")}
          </Link>
        </Button>
        <OpenRecipe
          id={session.food_id}
          name={session.food_name}
          portions={session.portions}
        />
      </div>
    </article>
  )
}

/** To the recipe, with the amounts for `portions`. */
function OpenRecipe({
  id,
  name,
  portions,
}: {
  id: number
  name: string
  portions: number
}) {
  const { t } = useTranslation()
  return (
    <Button
      asChild
      variant="outline"
      className="h-11 w-fit px-4 md:pointer-fine:h-9"
    >
      <Link
        to="/recipes/$id"
        params={{ id: String(id) }}
        search={{ portions: linkPortions(portions) }}
        aria-label={t("today.open_recipe_of", { name })}
        data-testid="today-open-recipe"
      >
        {t("today.open_recipe")}
      </Link>
    </Button>
  )
}

/**
 * The day's first leftover, as the main card on a day without cooking: the
 * badge with its use-by day, the meal, and "Reheat 2 portions · 520 kcal
 * each" (kcal for one eater, as on the board).
 */
export function LeftoverCard({ card }: { card: TodayLeftoverCard }) {
  const { t, i18n } = useTranslation()
  const { cell, badge } = card
  const components = cell.plate?.components ?? []
  const macros = useFoodMacros([...new Set(components.map((c) => c.food_id))])
  const total = macros.data ? plateMacros(components, macros.data.foods) : null
  const kcal = total ? formatNumber(total.kcal, i18n) : null
  const reheat = t("today.leftover.reheat", {
    count: card.portions,
    portions: formatAmount(card.portions, i18n),
  })
  const energy =
    kcal === null
      ? null
      : total?.kcalUnknown
        ? t("nutrition_warning.calories_unknown")
        : card.portions === 1
          ? `${kcal} ${t("units.kcal")}`
          : t("today.leftover.kcal_each", { kcal })

  return (
    <article
      aria-labelledby="today-leftover"
      className="flex flex-col gap-3 rounded-lg border border-line bg-panel p-4"
      data-testid="today-leftover-card"
    >
      <div className="flex flex-wrap items-center gap-2">
        <BatchBadge {...badge} suffix={card.useBy ?? undefined} />
        <span className="text-small text-ink-muted">{card.slotName}</span>
      </div>
      <div className="flex flex-col gap-1">
        <h2
          id="today-leftover"
          className="font-heading text-h2 font-semibold text-ink"
        >
          {t("today.leftover.title", { name: cell.mainName })}
        </h2>
        {cell.sideText && (
          <p className="text-small text-ink-muted">{cell.sideText}</p>
        )}
        <p className="text-body text-ink tabular-nums">
          {energy ? `${reheat} · ${energy}` : reheat}
        </p>
      </div>
      {cell.mainRecipeId !== null && (
        <OpenRecipe
          id={cell.mainRecipeId}
          name={cell.mainName ?? ""}
          portions={card.portions}
        />
      )}
    </article>
  )
}
