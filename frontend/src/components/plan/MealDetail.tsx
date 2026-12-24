import { Link } from "@tanstack/react-router"
import { ExternalLink, Heart, Info, Lock } from "lucide-react"
import { useTranslation } from "react-i18next"

import { Skeleton } from "@/components/ui/skeleton"
import { DialogTitle } from "@/components/ui/dialog"
import type { ComposedFood, ScaledIngredient } from "@/lib/api/foods"
import type { Plate, PlateComponent } from "@/lib/api/plates"
import { imageURL } from "@/lib/image-url"
import { mainComponent, type BoardCell } from "@/lib/plan/board"
import { formatQuantity, formatWeight, type Formatter } from "@/lib/plan/format"
import { sourceLink } from "@/lib/recipes/source-link"
import { useFood, useScaled } from "@/lib/queries/foods"
import { cn } from "@/lib/utils"

import { useTileActions } from "./use-tile-actions"

type PlateCellT = BoardCell & { plate: Plate }

/**
 * The detail overlay's head (plan redesign D15): the photo with the
 * favourite heart, "Di Abendessen, 29. Dez." with a lock when pinned, the
 * dish's name (the overlay's title) and the reason line (D19).
 */
export function DetailHero({
  cell,
  where,
  readOnly,
}: {
  cell: PlateCellT
  where: string
  readOnly: boolean
}) {
  const { t } = useTranslation()
  const actions = useTileActions()
  const src = imageURL(cell.mainImage)
  const pinned = cell.plate.state === "confirmed"
  // "and 2 more" counts recipes; single foods count only in a meal of them.
  const main = mainComponent(cell.plate.components)
  const recipes = mealRecipes(cell.plate)
  const more = (recipes.length > 0 ? recipes : cell.plate.components).filter(
    (c) => c !== main
  ).length
  const name =
    more > 0
      ? t("plan.detail.title_more", { name: cell.mainName, count: more })
      : (cell.mainName ?? t("plan.cell.empty_plate"))
  // "New: never eaten yet" was true when the week was planned; a warning
  // that the dish was on the plan recently takes its place.
  const repeated = cell.warnings.some((w) =>
    w.issue?.code.startsWith("variety_")
  )
  const reason =
    cell.plate.reason_code === "new" && repeated ? null : cell.plate.reason_code
  const heart = cell.mainFoodId !== null && !readOnly && (
    <button
      type="button"
      aria-pressed={cell.favorite}
      aria-label={t("plan.tile.fav")}
      data-testid="detail-fav"
      disabled={actions.pending}
      onClick={() => actions.setFavorite(cell.mainFoodId!, !cell.favorite)}
      className="grid size-9 place-items-center rounded-full bg-white/94 text-[#18201b] shadow-sm hover:bg-white focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-60 pointer-coarse:size-11"
    >
      <Heart
        className={cn("size-[18px]", cell.favorite && "fill-current")}
        strokeWidth={2}
        aria-hidden
      />
    </button>
  )
  return (
    <header className="flex flex-col gap-3">
      {/* Without a photo there is no empty box: the heart sits at the name. */}
      {src && (
        <div className="relative h-[200px] overflow-hidden rounded-[12px] bg-panel-sunken max-sm:h-[168px]">
          <img src={src} alt="" className="size-full object-cover" />
          {heart && <span className="absolute top-3 left-3">{heart}</span>}
        </div>
      )}
      {/* On one column the close button sits over the first line. */}
      <div className={cn("flex flex-col gap-1", !src && "max-md:pr-12")}>
        <p
          className="flex items-center gap-1.5 text-[13px] text-ink-muted"
          data-testid="detail-when"
        >
          {where}
          {pinned && (
            <span className="inline-flex items-center gap-1 text-ink">
              <Lock className="size-3.5" strokeWidth={2} aria-hidden />
              {t("plan.detail.pinned")}
            </span>
          )}
        </p>
        <div className="flex items-start gap-3">
          <DialogTitle className="min-w-0 flex-1 text-[24px] leading-tight font-bold text-ink max-sm:text-[21px]">
            {name}
          </DialogTitle>
          {!src && heart}
        </div>
        {reason && (
          <p
            className="flex items-start gap-1.5 text-[13px] text-ink-muted"
            data-testid="detail-reason"
          >
            <Info
              className="mt-0.5 size-3.5 shrink-0"
              strokeWidth={2}
              aria-hidden
            />
            {t(`plan.reason.${reason}`)}
          </p>
        )}
      </div>
    </header>
  )
}

/** The meal's recipes in plate order, the main first: what the detail can
 *  show ingredients and steps for. */
export function mealRecipes(plate: Plate): PlateComponent[] {
  const recipes = [...plate.components]
    .sort((a, b) => a.sort_order - b.sort_order)
    .filter((c) => c.kind === "composed")
  const main = recipes.find((c) => c.position === "main")
  return main ? [main, ...recipes.filter((c) => c !== main)] : recipes
}

/**
 * The detail overlay's recipe (D15): the picked recipe's ingredients scaled
 * to its portions on this plate (portions per eater × eaters), its steps
 * with the total time, and links to the recipe page and the original. The
 * main dish until another one is picked in the meal's list.
 */
export function RecipeColumn({
  plate,
  componentId,
}: {
  plate: Plate
  componentId?: number | null
}) {
  const { t } = useTranslation()
  const recipes = mealRecipes(plate)
  const shown = recipes.find((c) => c.id === componentId) ?? recipes[0]
  // A meal of single foods has nothing to cook: say so, not a blank column.
  if (!shown)
    return (
      <p className="text-[14px] text-ink-muted" data-testid="detail-no-recipe">
        {t("plan.detail.no_recipe")}
      </p>
    )
  const portions = (shown.portions ?? 1) * plate.eaters
  return (
    <div className="flex flex-col gap-4">
      {recipes.length > 1 && (
        <h2
          className="font-sans text-[20px] leading-tight font-bold text-ink"
          data-testid="detail-recipe-name"
        >
          {shown.food_name}
        </h2>
      )}
      <Recipe key={shown.id} foodId={shown.food_id} portions={portions} />
    </div>
  )
}

function Recipe({ foodId, portions }: { foodId: number; portions: number }) {
  const { t, i18n } = useTranslation()
  const food = useFood(foodId)
  const scaled = useScaled(foodId, portions)
  const recipe = food.data?.kind === "composed" ? food.data : null
  const steps = [...(recipe?.instructions ?? [])].sort(
    (a, b) => a.step_number - b.step_number
  )
  const minutes = recipe ? totalMinutes(recipe) : 0
  const source = sourceLink(recipe?.source_url)
  const heading = "text-[15px] font-semibold text-ink"
  return (
    <div className="flex flex-col gap-6" data-testid="detail-recipe">
      <section aria-labelledby="detail-ingredients" className="flex flex-col">
        <h3 id="detail-ingredients" className={heading}>
          {t("plan.detail.ingredients", {
            count: portions,
            portions: portions.toLocaleString(i18n.language, {
              maximumFractionDigits: 2,
            }),
          })}
        </h3>
        {!scaled.data ? (
          <div className="mt-2 flex flex-col gap-2">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-6 w-full" />
            ))}
          </div>
        ) : (
          <ul
            className="mt-2 flex flex-col divide-y divide-line border-y border-line"
            data-testid="detail-ingredients"
          >
            {/* A recipe may list the same ingredient twice. */}
            {scaled.data.ingredients.map((ing, i) => (
              <Ingredient key={`${ing.child_id}:${i}`} ing={ing} f={i18n} />
            ))}
          </ul>
        )}
      </section>
      {steps.length > 0 && (
        <section aria-labelledby="detail-steps" className="flex flex-col gap-3">
          <h3 id="detail-steps" className={heading}>
            {minutes > 0
              ? t("plan.detail.steps_time", { minutes })
              : t("recipe_detail.steps")}
          </h3>
          <ol className="flex flex-col gap-3">
            {steps.map((step, i) => (
              <li key={step.id} className="flex gap-3 text-[14px]">
                <span className="w-5 shrink-0 text-right font-semibold text-ink-muted tabular-nums">
                  {i + 1}
                </span>
                <p className="leading-relaxed whitespace-pre-line">
                  {step.text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[14px] font-semibold">
        <Link
          to="/recipes/$id"
          params={{ id: String(foodId) }}
          className="text-accent underline-offset-4 hover:underline"
          data-testid="detail-open-recipe"
        >
          {t("plan.detail.open_recipe")}
        </Link>
        {source && (
          <a
            href={source.href}
            target="_blank"
            rel="noreferrer noopener"
            className="inline-flex items-center gap-1 text-ink-muted underline-offset-4 hover:text-ink hover:underline"
          >
            {t("plan.detail.original")}
            <ExternalLink className="size-3.5" strokeWidth={2} aria-hidden />
          </a>
        )}
      </div>
    </div>
  )
}

function totalMinutes(recipe: ComposedFood) {
  return (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
}

function Ingredient({ ing, f }: { ing: ScaledIngredient; f: Formatter }) {
  const { t } = useTranslation()
  const shown = ing.to_taste
    ? t("ingredient.to_taste")
    : formatQuantity(ing.display.amount, ing.display.unit, f)
  const weight = formatWeight(ing.weight, f)
  return (
    <li className="flex gap-3 py-2 text-[14px]">
      <span className="w-[5.5rem] shrink-0 text-right text-ink-muted tabular-nums">
        {shown}
      </span>
      <span>
        {ing.name}
        {weight && <span className="text-ink-muted"> ({weight})</span>}
      </span>
    </li>
  )
}
