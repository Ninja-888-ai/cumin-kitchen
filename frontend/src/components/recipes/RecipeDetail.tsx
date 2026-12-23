import { useEffect, useState } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import {
  ArrowLeft,
  CalendarPlus,
  CookingPot,
  ExternalLink,
  Eye,
  EyeOff,
  GitBranch,
  Heart,
  ImagePlus,
  MoreHorizontal,
  PencilLine,
  ThumbsDown,
} from "lucide-react"

import { PhotoCreditLine } from "@/components/images/PhotoCreditLine"
import { PhotoFinder } from "@/components/images/PhotoFinder"
import { NotForMe, NotForMeReasons } from "@/components/recipes/NotForMe"
import { PrepAheadNote } from "@/components/recipes/PrepAheadNote"
import { QuantityStepper } from "@/components/plan/QuantityStepper"
import { useIsPhone } from "@/components/plan/use-is-phone"
import { useSettingField } from "@/components/settings/setting-field"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import type { ComposedFood, ScaledIngredient } from "@/lib/api/foods"
import { todayISO } from "@/lib/dates"
import { imageURL } from "@/lib/image-url"
import { MAX_PORTIONS } from "@/lib/portions"
import { formatQuantity, formatWeight, type Formatter } from "@/lib/plan/format"
import {
  useCreateVariant,
  useFoodNutrition,
  useScaled,
  useSetFoodArchived,
  useMarkTrialSeen,
  useSetFoodFavorite,
} from "@/lib/queries/foods"
import { useSettingItems } from "@/lib/queries/settings"
import { servingsMissing } from "@/lib/recipes/servings"
import { lastEatenAgo, rememberedLibrarySearch } from "@/lib/recipes/library"
import { sourceLink } from "@/lib/recipes/source-link"
import { cn } from "@/lib/utils"

import { AddToPlanSheet } from "./AddToPlanSheet"
import { FoodDietSelect } from "./DietClassSelect"
import { DietUnknownWarning } from "./DietUnknownWarning"
import { NutritionCompletenessWarning } from "./NutritionCompletenessWarning"
import { AskRecipe } from "./AskRecipe"
import { RecipeAttributes } from "./RecipeAttributes"

type RecipeDetailProps = {
  recipe: ComposedFood
  /** `?portions`; the stepper starts here, else at `reference_portions`. */
  portions?: number
  /** The stepper changed; the route keeps it in `?portions`. */
  onPortionsChange?: (portions: number) => void
}

/** Reading view of a recipe (UX §5.8, D6): photo, name, source, facts with
 *  a portion stepper and the diet class (with its override), the attribute
 *  chips, Add to plan,
 *  the scaled ingredients, the cook history, steps, My
 *  notes and the imported description. On a phone the ingredients and steps
 *  come right after the name and the stepper, the facts after them. Changing
 *  portions never writes the recipe. */
export function RecipeDetail({
  recipe,
  portions: initial,
  onPortionsChange,
}: RecipeDetailProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { data: nutrition } = useFoodNutrition(recipe.id)
  const markSeen = useMarkTrialSeen()
  const { mutate: markTrialSeen } = markSeen
  useEffect(() => {
    if (recipe.to_try) markTrialSeen(recipe.id)
  }, [recipe.id, recipe.to_try, markTrialSeen])
  const phone = useIsPhone()
  const setFavorite = useSetFoodFavorite()
  const setArchived = useSetFoodArchived()
  const createVariant = useCreateVariant()
  const defaultKeep = useSettingField("plan.default_keep_days", "3")
  const settings = useSettingItems().data
  const chatOn =
    settings?.["chef.enabled"]?.value === "true" &&
    Boolean(settings?.["ai.provider"]?.value)
  const chefOn = settings?.["chef.enabled"]?.value === "true"
  const [today] = useState(todayISO)
  const [portions, setPortions] = useState(
    initial ?? recipe.reference_portions ?? 1
  )
  const scaled = useScaled(recipe.id, portions)
  const [backSearch] = useState(rememberedLibrarySearch)
  const [addOpen, setAddOpen] = useState(false)
  const [finderOpen, setFinderOpen] = useState(false)
  const [rejecting, setRejecting] = useState(false)

  function makeVariant() {
    createVariant.mutate(recipe.id, {
      onSuccess: (variant) =>
        void navigate({
          to: "/recipes/$id/edit",
          params: { id: String(variant.id) },
        }),
    })
  }

  function toggleArchived() {
    setArchived.mutate({ id: recipe.id, archived: !recipe.archived })
  }

  function changePortions(next: number) {
    setPortions(next)
    onPortionsChange?.(next)
  }

  const whole = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 0,
  })
  const source = sourceLink(recipe.source_url)
  const steps = (recipe.instructions ?? [])
    .slice()
    .sort((a, b) => a.step_number - b.step_number)
  const notes = recipe.notes?.trim()
  const description = recipe.description?.trim()
  const minutes = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0)
  const keepDays = recipe.keep_days ?? Number(defaultKeep.value)
  const ago = lastEatenAgo(recipe.last_eaten, today, i18n.language)
  const history =
    recipe.times_cooked === 0
      ? t("recipe_detail.history_never")
      : ago
        ? t("recipe_detail.history", { count: recipe.times_cooked, when: ago })
        : t("recipe_detail.history_count", { count: recipe.times_cooked })

  // The parts of the page; a phone and a wide screen order them differently.
  const backLink = (
    <Link
      to="/recipes"
      search={backSearch}
      className="inline-flex items-center gap-1.5 rounded-md text-sm whitespace-nowrap text-ink-muted hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none max-md:min-h-11"
    >
      <ArrowLeft className="size-4" strokeWidth={1.5} aria-hidden />
      {t("recipe_detail.back")}
    </Link>
  )
  const favorite = (
    <Button
      type="button"
      variant="outline"
      aria-pressed={recipe.favorite}
      disabled={setFavorite.isPending}
      onClick={() =>
        setFavorite.mutate({ id: recipe.id, favorite: !recipe.favorite })
      }
      className="max-md:size-11"
      data-testid="recipe-favorite"
    >
      <Heart
        data-icon="inline-start"
        strokeWidth={1.5}
        className={cn(recipe.favorite && "fill-current text-accent")}
        aria-hidden
      />
      <span className="max-md:sr-only">{t("recipe_detail.favorite")}</span>
    </Button>
  )
  const addToPlan = (
    <Button
      type="button"
      variant="outline"
      onClick={() => setAddOpen(true)}
      className="max-md:size-11"
      data-testid="recipe-add-to-plan"
    >
      <CalendarPlus data-icon="inline-start" strokeWidth={1.5} aria-hidden />
      <span className="max-md:sr-only">{t("add_to_plan.action")}</span>
    </Button>
  )
  const startCooking = steps.length > 0 && (
    <Button asChild className="max-md:h-12 max-md:w-full">
      <Link
        to="/recipes/$id/cook"
        params={{ id: String(recipe.id) }}
        search={{ portions }}
        data-testid="recipe-start-cooking"
      >
        <CookingPot data-icon="inline-start" strokeWidth={1.5} aria-hidden />
        {t("cook.start")}
      </Link>
    </Button>
  )
  const stepper = (
    <QuantityStepper
      label={t("recipe_detail.portions")}
      value={portions}
      min={1}
      max={MAX_PORTIONS}
      step={1}
      onChange={changePortions}
      testId="recipe-portions"
    />
  )
  const notices = (
    <>
      {recipe.archived && (
        <p
          className="text-small text-ink-muted"
          data-testid="recipe-hidden-note"
        >
          {t("recipe_detail.hidden_note")}
        </p>
      )}
      {servingsMissing(recipe) && (
        <p
          className="text-small text-ink-muted"
          data-testid="recipe-servings-missing"
        >
          {t("recipe_detail.servings_missing")}
        </p>
      )}
    </>
  )
  const sourceLine = (
    <>
      {source && (
        <a
          href={source.href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-1.5 rounded-md text-sm text-accent underline-offset-2 hover:underline focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none max-md:min-h-11"
          data-testid="recipe-source"
        >
          <span>{t("recipe_detail.source", { host: source.host })}</span>
          <span className="sr-only">{t("common.opens_new_tab")}</span>
          <ExternalLink className="size-3.5" strokeWidth={1.5} aria-hidden />
        </a>
      )}
    </>
  )
  const facts = (
    <dl
      className="flex flex-wrap items-start gap-x-8 gap-y-4 border-t border-line pt-4"
      data-testid="recipe-facts"
    >
      {!phone && (
        <>
          {(minutes > 0 || recipe.prep_ahead) && (
            <Fact label={t("recipe_detail.time")}>
              {minutes > 0 && t("recipe_detail.minutes", { count: minutes })}
              {recipe.prep_ahead && (
                <PrepAheadNote
                  prepAhead={recipe.prep_ahead}
                  className="block text-small text-ink-muted"
                />
              )}
            </Fact>
          )}
          <div className="flex flex-col gap-0.5">
            <dt className="text-small text-ink-muted">
              {t("recipe_detail.portions")}
            </dt>
            <dd>{stepper}</dd>
          </div>
          <Fact label={t("recipe_detail.kcal_per_portion")}>
            {!nutrition
              ? "–"
              : nutrition.kcal_unknown
                ? t("nutrition_warning.unknown")
                : whole.format(nutrition.kcal)}
          </Fact>
        </>
      )}
      <Fact label={t("recipe_detail.protein_per_portion")}>
        {!nutrition
          ? "–"
          : nutrition.kcal_unknown
            ? t("nutrition_warning.unknown")
            : t("recipe_detail.grams", {
                value: whole.format(nutrition.protein),
              })}
      </Fact>
      <div className="flex flex-col gap-0.5">
        <dt className="text-small text-ink-muted">{t("diet.label")}</dt>
        <dd>
          <FoodDietSelect
            food={recipe}
            label={t("diet.for", { name: recipe.name })}
            className="md:pointer-fine:min-h-9"
            testId="recipe-diet"
          />
        </dd>
      </div>
      <Fact label={t("recipe_detail.keeps")}>
        {t("recipe_detail.days", { count: keepDays })}
      </Fact>
      {recipe.freezable != null && (
        <Fact label={t("recipe_detail.freezable")}>
          {recipe.freezable ? t("common.yes") : t("common.no")}
        </Fact>
      )}
    </dl>
  )
  const historyLine = (
    <p className="text-small text-ink-muted" data-testid="recipe-history">
      {history}
    </p>
  )
  const warnings = (
    <>
      {nutrition && !nutrition.complete && (
        <NutritionCompletenessWarning
          missing={nutrition.missing}
          noQuantity={nutrition.no_quantity}
          kcalUnknown={nutrition.kcal_unknown}
        />
      )}
      {recipe.diet_class === "unknown" && scaled.data && (
        <DietUnknownWarning
          unknown={scaled.data.ingredients.filter(
            (i) => i.diet_class === "unknown"
          )}
        />
      )}
    </>
  )
  const ingredients = (
    <section
      aria-labelledby="recipe-ingredients"
      className="flex flex-col gap-3 md:col-span-4"
    >
      <h2
        id="recipe-ingredients"
        className="font-heading text-h2 font-semibold"
      >
        {t("component.ingredients")}
      </h2>
      {(recipe.children ?? []).length === 0 ? (
        <p className="text-sm text-ink-muted">
          {t("recipe_detail.no_ingredients")}
        </p>
      ) : !scaled.data && scaled.isError ? (
        <div
          role="alert"
          className="flex flex-col items-start gap-2 rounded-lg border border-line bg-panel p-4"
          data-testid="recipe-ingredients-error"
        >
          <p className="text-body text-ink">
            {t("recipe_detail.ingredients_error")}
          </p>
          <Button
            type="button"
            variant="outline"
            className="max-md:min-h-11"
            onClick={() => void scaled.refetch()}
          >
            {t("common.retry")}
          </Button>
        </div>
      ) : !scaled.data ? (
        <div
          className="flex flex-col gap-2"
          data-testid="recipe-ingredients-loading"
        >
          {(recipe.children ?? []).map((c) => (
            <Skeleton key={c.id} className="h-6 w-full" />
          ))}
        </div>
      ) : (
        <ul
          className={cn(
            "flex flex-col divide-y divide-line border-y border-line transition-opacity",
            scaled.isPlaceholderData && "opacity-60"
          )}
          aria-busy={scaled.isFetching}
          data-testid="recipe-ingredients-list"
        >
          {scaled.data.ingredients.map((ing) => (
            <IngredientLine
              key={ing.child_id}
              ing={ing}
              f={i18n}
              tickable={phone}
            />
          ))}
        </ul>
      )}
    </section>
  )
  const stepList = (
    <section aria-labelledby="recipe-steps" className="flex flex-col gap-3">
      <h2 id="recipe-steps" className="font-heading text-h2 font-semibold">
        {t("recipe_detail.steps")}
      </h2>
      {steps.length === 0 ? (
        <p className="text-sm text-ink-muted">{t("recipe_detail.no_steps")}</p>
      ) : (
        <ol className="flex max-w-[68ch] flex-col gap-4">
          {steps.map((step, i) => (
            <li key={step.id} className="flex gap-4">
              <span className="w-6 shrink-0 pt-px text-right font-semibold text-ink-muted tabular-nums">
                {i + 1}
              </span>
              <p className="leading-relaxed whitespace-pre-line">{step.text}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
  const ownNotes = (
    <>
      {notes && (
        <section
          aria-labelledby="recipe-notes-title"
          className="flex max-w-[68ch] flex-col gap-2 rounded-lg bg-panel-sunken px-5 py-4"
          data-testid="recipe-notes"
        >
          <h2
            id="recipe-notes-title"
            className="font-heading text-h3 font-semibold"
          >
            {t("recipe_detail.my_notes")}
          </h2>
          <p className="leading-relaxed whitespace-pre-line">{notes}</p>
        </section>
      )}
    </>
  )
  const sourceText = (
    <>
      {description && (
        <section
          aria-label={t("recipe_detail.description")}
          className="max-w-[68ch] text-sm leading-relaxed whitespace-pre-line text-ink-muted"
          data-testid="recipe-description"
        >
          {description}
        </section>
      )}
    </>
  )
  const sheets = (
    <>
      <AddToPlanSheet
        recipe={recipe}
        open={addOpen}
        onOpenChange={setAddOpen}
      />
      <PhotoFinder
        recipe={recipe}
        open={finderOpen}
        onOpenChange={setFinderOpen}
        ownPhotoLink
      />
    </>
  )

  if (phone) {
    const energy = !nutrition
      ? null
      : nutrition.kcal_unknown
        ? t("nutrition_warning.calories_unknown")
        : t("recipe_detail.kcal_a_portion", {
            kcal: whole.format(nutrition.kcal),
          })
    const line = [
      minutes > 0 && t("recipe_detail.minutes", { count: minutes }),
      energy,
    ].filter(Boolean)
    // At the stove: what to weigh and what to do come first; what helps to
    // choose or manage the recipe comes after the steps.
    return (
      <article className="flex flex-col gap-6 px-4 py-4 text-ink">
        <div className="flex items-center justify-between gap-2">
          {backLink}
          <div className="flex items-center gap-2" data-testid="recipe-actions">
            {favorite}
            {addToPlan}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  className="size-11"
                  aria-label={t("recipe_detail.more")}
                  data-testid="recipe-more"
                >
                  <MoreHorizontal strokeWidth={1.5} aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-56">
                <DropdownMenuItem asChild>
                  <Link
                    to="/recipes/$id/edit"
                    params={{ id: String(recipe.id) }}
                    data-testid="recipe-edit"
                  >
                    <PencilLine strokeWidth={1.5} aria-hidden />
                    {t("common.edit")}
                  </Link>
                </DropdownMenuItem>
                {!recipe.image_path && (
                  <DropdownMenuItem
                    onSelect={() => setFinderOpen(true)}
                    data-testid="find-photo"
                  >
                    <ImagePlus strokeWidth={1.5} aria-hidden />
                    {t("photo_finder.open")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  disabled={createVariant.isPending}
                  onSelect={makeVariant}
                  data-testid="recipe-create-variant"
                >
                  <GitBranch strokeWidth={1.5} aria-hidden />
                  {t("component.create_variant")}
                </DropdownMenuItem>
                {chefOn && !recipe.archived && (
                  <DropdownMenuItem
                    onSelect={() => setRejecting(true)}
                    data-testid="recipe-not-for-me"
                  >
                    <ThumbsDown strokeWidth={1.5} aria-hidden />
                    {t("recipe_detail.not_for_me.button")}
                  </DropdownMenuItem>
                )}
                <DropdownMenuItem
                  disabled={setArchived.isPending}
                  onSelect={toggleArchived}
                  data-testid="recipe-archive"
                >
                  {recipe.archived ? (
                    <Eye strokeWidth={1.5} aria-hidden />
                  ) : (
                    <EyeOff strokeWidth={1.5} aria-hidden />
                  )}
                  {recipe.archived
                    ? t("recipe_detail.restore")
                    : t("recipe_detail.hide")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {rejecting && !recipe.archived && <NotForMeReasons id={recipe.id} />}
        <header className="flex flex-col gap-3">
          <div className="flex items-center gap-4">
            {recipe.image_path && (
              <img
                src={imageURL(recipe.image_path, recipe.updated_at)}
                alt=""
                className="size-24 shrink-0 rounded-lg border border-line object-cover"
              />
            )}
            <div className="flex min-w-0 flex-col gap-1">
              <h1 className="font-display text-h1 leading-tight [overflow-wrap:anywhere]">
                {recipe.name}
              </h1>
              {line.length > 0 && (
                <p
                  className="text-small text-ink-muted tabular-nums"
                  data-testid="recipe-line"
                >
                  {line.join(" · ")}
                </p>
              )}
            </div>
          </div>
          <PrepAheadNote
            prepAhead={recipe.prep_ahead}
            className="text-small text-ink-muted"
          />
          {notices}
        </header>
        <div className="flex items-center justify-between gap-4 border-y border-line py-2">
          <span className="font-semibold" aria-hidden>
            {t("recipe_detail.portions")}
          </span>
          {stepper}
        </div>
        {startCooking}
        {ingredients}
        {stepList}
        {ownNotes}
        <section
          aria-labelledby="recipe-about"
          className="flex flex-col gap-4 border-t border-line pt-6"
          data-testid="recipe-about"
        >
          <h2 id="recipe-about" className="font-heading text-h2 font-semibold">
            {t("recipe_detail.about")}
          </h2>
          {facts}
          {historyLine}
          {warnings}
          <RecipeAttributes recipe={recipe} />
          {sourceLine}
          {sourceText}
          {recipe.image_path && <PhotoCreditLine recipeId={recipe.id} />}
        </section>
        {chatOn && <AskRecipe recipeId={recipe.id} />}
        {sheets}
      </article>
    )
  }

  return (
    <article className="mx-auto flex max-w-5xl flex-col gap-8 px-4 py-6 text-ink md:px-8 md:py-10">
      <div className="flex items-center justify-between gap-3">
        {backLink}
        <div
          className="flex flex-wrap items-center justify-end gap-2"
          data-testid="recipe-actions"
        >
          {startCooking}
          {favorite}
          <Button
            type="button"
            variant="outline"
            disabled={setArchived.isPending}
            onClick={toggleArchived}
            className="max-md:size-11"
            data-testid="recipe-archive"
          >
            {recipe.archived ? (
              <Eye data-icon="inline-start" strokeWidth={1.5} aria-hidden />
            ) : (
              <EyeOff data-icon="inline-start" strokeWidth={1.5} aria-hidden />
            )}
            <span className="max-md:sr-only">
              {recipe.archived
                ? t("recipe_detail.restore")
                : t("recipe_detail.hide")}
            </span>
          </Button>
          {chefOn && !recipe.archived && <NotForMe id={recipe.id} />}
          <Button
            type="button"
            variant="outline"
            disabled={createVariant.isPending}
            onClick={makeVariant}
            className="max-md:size-11"
            data-testid="recipe-create-variant"
          >
            <GitBranch data-icon="inline-start" strokeWidth={1.5} aria-hidden />
            <span className="max-md:sr-only">
              {t("component.create_variant")}
            </span>
          </Button>
          {addToPlan}
          <Button asChild variant="outline" className="max-md:size-11">
            <Link
              to="/recipes/$id/edit"
              params={{ id: String(recipe.id) }}
              data-testid="recipe-edit"
            >
              <PencilLine
                data-icon="inline-start"
                strokeWidth={1.5}
                aria-hidden
              />
              <span className="max-md:sr-only">{t("common.edit")}</span>
            </Link>
          </Button>
        </div>
      </div>

      <header className="grid gap-6 md:grid-cols-12 md:items-start md:gap-8">
        {/* No photo: no stand-in picture; the title takes the full width. */}
        {recipe.image_path && (
          <div className="md:col-span-5">
            <img
              src={imageURL(recipe.image_path, recipe.updated_at)}
              alt=""
              className="aspect-[4/3] w-full rounded-lg border border-line object-cover"
            />
            <PhotoCreditLine recipeId={recipe.id} />
          </div>
        )}
        <div
          className={cn(
            "flex flex-col gap-4",
            recipe.image_path ? "md:col-span-7" : "md:col-span-12"
          )}
        >
          <h1 className="font-display text-h1 leading-tight text-balance">
            {recipe.name}
          </h1>
          {!recipe.image_path && (
            <Button
              type="button"
              variant="outline"
              className="w-fit max-md:min-h-11"
              onClick={() => setFinderOpen(true)}
              data-testid="find-photo"
            >
              <ImagePlus
                data-icon="inline-start"
                strokeWidth={1.5}
                aria-hidden
              />
              {t("photo_finder.open")}
            </Button>
          )}
          {notices}
          {sourceLine}
          {facts}
          {historyLine}
          <RecipeAttributes recipe={recipe} />
          {warnings}
        </div>
      </header>

      {chatOn && <AskRecipe recipeId={recipe.id} />}

      <div className="grid gap-10 md:grid-cols-12 md:gap-8">
        {ingredients}
        <div className="flex flex-col gap-10 md:col-span-8">
          {stepList}
          {ownNotes}
          {sourceText}
        </div>
      </div>
      {sheets}
    </article>
  )
}

/** One scaled ingredient. `tickable`: a tap on the line marks it as done
 *  while cooking; the marks are not saved. */
function IngredientLine({
  ing,
  f,
  tickable,
}: {
  ing: ScaledIngredient
  f: Formatter
  tickable: boolean
}) {
  const { t } = useTranslation()
  const [done, setDone] = useState(false)
  const shown = ing.to_taste
    ? t("ingredient.to_taste")
    : formatQuantity(ing.display.amount, ing.display.unit, f)
  const buy =
    ing.buy &&
    (ing.buy.amount !== ing.display.amount || ing.buy.unit !== ing.display.unit)
      ? formatQuantity(ing.buy.amount, ing.buy.unit, f)
      : null
  const weight = formatWeight(ing.weight, f)
  const line = (
    <>
      <span className="w-20 shrink-0 text-right text-ink-muted tabular-nums">
        {shown}
      </span>
      <span className="flex flex-col">
        <span>
          {ing.name}
          {weight && <span className="text-ink-muted"> ({weight})</span>}
        </span>
        {buy && (
          <span className="text-small text-ink-muted">
            {t("recipe_detail.buy", { quantity: buy })}
          </span>
        )}
      </span>
    </>
  )
  if (!tickable) return <li className="flex gap-3 py-2.5">{line}</li>
  return (
    <li>
      <label
        className={cn(
          "flex min-h-11 cursor-pointer items-start gap-3 py-2.5",
          done && "opacity-50"
        )}
      >
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => setDone(e.target.checked)}
          aria-label={t("recipe_detail.tick", { name: ing.name })}
          className="mt-0.5 size-5 shrink-0 cursor-pointer accent-accent dark:scheme-dark"
        />
        {line}
      </label>
    </li>
  )
}

function Fact({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-small text-ink-muted">{label}</dt>
      {/* As tall as the portion stepper, so values line up with it. */}
      <dd className="flex min-h-11 items-center text-h3 font-semibold tabular-nums md:pointer-fine:min-h-9">
        {children}
      </dd>
    </div>
  )
}
