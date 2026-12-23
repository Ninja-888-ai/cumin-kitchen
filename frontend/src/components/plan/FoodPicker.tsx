import { Check, ChevronDown, Search, X } from "lucide-react"
import { useDeferredValue, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import {
  defaultQuantityValueForFood,
  QuantityUnitInput,
  type QuantityUnitValue,
} from "@/components/component/QuantityUnitInput"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { Food, FoodListParams, FoodRole } from "@/lib/api/foods"
import type { ComponentInput, Plate } from "@/lib/api/plates"
import { imageURL } from "@/lib/image-url"
import { formatNumber, type Formatter } from "@/lib/plan/format"
import { useAllFoods, useFood, useFoods } from "@/lib/queries/foods"
import {
  useAddComponents,
  useCreatePlate,
  useUpdateComponent,
} from "@/lib/queries/plates"
import { cn } from "@/lib/utils"

import { QuantityStepper } from "./QuantityStepper"
import { useIsPhone } from "./use-is-phone"

/** What the picker does with the chosen foods. */
export type PickerTarget =
  /** An empty cell: the staged foods become one new plate. */
  | { kind: "create"; date: string; slotId: number }
  /** An existing plate: the staged foods are added to it. */
  | { kind: "add"; plateId: number }
  /** One component: the first food picked replaces it. */
  | { kind: "swap"; plateId: number; componentId: number; name: string }

type PickerTab = "recipes" | "ingredients" | "favorites" | "recent"

const TABS: PickerTab[] = ["recipes", "ingredients", "favorites", "recent"]

const ROLES: FoodRole[] = [
  "main",
  "side_starch",
  "side_veg",
  "side_protein",
  "sauce",
  "dessert",
  "drink",
]

/** Ingredients are found by search: one page is enough. */
const LIMIT = 50

const SORTS = ["name", "protein", "light", "fast"] as const
type Sort = (typeof SORTS)[number]

const minutesOf = (f: Food) =>
  f.kind === "composed" ? (f.prep_minutes ?? 0) + (f.cook_minutes ?? 0) : 0

/** Sorts the recipes. Unknown kcal and times come last, not first. */
function sortFoods(foods: Food[], sort: Sort): Food[] {
  const n = (f: Food) => (f.kind === "composed" ? f.per_portion : undefined)
  const known = (f: Food) => (n(f)?.kcal_unknown ? 1 : 0)
  const by: Record<Sort, (a: Food, b: Food) => number> = {
    name: (a, b) => a.name.localeCompare(b.name),
    protein: (a, b) =>
      known(a) - known(b) || (n(b)?.protein ?? 0) - (n(a)?.protein ?? 0),
    light: (a, b) =>
      known(a) - known(b) || (n(a)?.kcal ?? 0) - (n(b)?.kcal ?? 0),
    fast: (a, b) => (minutesOf(a) || 1e9) - (minutesOf(b) || 1e9),
  }
  return [...foods].sort(by[sort])
}

/** The staged quantity: portions per eater, or a leaf amount and unit. */
type StagedQuantity = { portions: number } | QuantityUnitValue

interface Staged {
  food: Food
  quantity: StagedQuantity
}

function listParams(
  tab: PickerTab,
  search: string,
  role: FoodRole | null,
  veg: boolean
): FoodListParams {
  const q = search.trim() || undefined
  switch (tab) {
    case "recipes":
      return {
        kind: "composed",
        search: q,
        role: role ?? undefined,
        diet: veg ? "vegetarian" : undefined,
      }
    case "ingredients":
      return { kind: "leaf", search: q, limit: LIMIT }
    case "favorites":
      return { favorite: 1, search: q }
    case "recent":
      return {
        kind: "composed",
        search: q,
        sort: "last_eaten",
        order: "desc",
      }
  }
}

function toInput({ food, quantity }: Staged): ComponentInput {
  return "portions" in quantity
    ? { food_id: food.id, portions: quantity.portions }
    : { food_id: food.id, amount: quantity.amount, unit: quantity.unit }
}

interface FoodPickerProps {
  target: PickerTarget
  /** The plate (or swap) was written; a new plate comes with the foods'
   *  names. */
  onDone: (created?: { plate: Plate; names: string[] }) => void
  /** Back without writing anything; without it the frame's close button is
   *  the way out. */
  onCancel?: () => void
  /** Foods already on the plate, marked in the list. */
  inMeal?: readonly number[]
  /** More tabs beside the foods (leftovers, routines). */
  panels?: { id: string; label: string; content: ReactNode }[]
  /** A panel's id to open on, instead of the recipes. */
  initialPanel?: string
  /** More buttons beside Add. */
  actions?: ReactNode
}

/**
 * The one screen to add food to a meal, wherever it is opened from: search, tabs for Recipes, Ingredients,
 * Favorites and Recent, and role chips for recipes. Tapping a row stages it
 * with a quantity; the staged foods are written in one go, so a new plate
 * is a single `POST /api/plates {components}`. In swap mode a tap replaces
 * the component at once.
 */
export function FoodPicker({
  target,
  onDone,
  onCancel,
  inMeal = [],
  panels = [],
  initialPanel,
  actions,
}: FoodPickerProps) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<string>(
    panels.some((p) => p.id === initialPanel) ? initialPanel! : "recipes"
  )
  const panel = panels.find((p) => p.id === tab)
  // The foods behind an open panel: the recipes.
  const list = panel ? "recipes" : (tab as PickerTab)
  const [sort, setSort] = useState<Sort>("name")
  const [veg, setVeg] = useState(false)
  // Null: open once an ingredient is picked, as its amount matters.
  const [amounts, setAmounts] = useState<boolean | null>(null)
  const [search, setSearch] = useState("")
  const [role, setRole] = useState<FoodRole | null>(null)
  const [staged, setStaged] = useState<Staged[]>([])
  const deferred = useDeferredValue(search)
  const phone = useIsPhone()
  const searchLabel = t(
    list === "recipes" ? "plan.picker.search_recipes" : "plan.picker.search"
  )
  const params = listParams(list, deferred, role, veg)
  const leaves = list === "ingredients"
  const page = useFoods(leaves ? params : undefined, { enabled: leaves })
  const all = useAllFoods(params, !leaves && !panel)
  const foods = leaves ? page : all
  const createPlate = useCreatePlate()
  const addComponents = useAddComponents()
  const updateComponent = useUpdateComponent()
  const busy =
    createPlate.isPending ||
    addComponents.isPending ||
    updateComponent.isPending

  const found = (foods.data?.items ?? []).filter(
    (f) => list !== "recent" || (f.kind === "composed" && f.last_eaten)
  )
  // A search by name keeps the server's order: recipes with the word in their
  // name come before those that only use the ingredient.
  const items =
    list === "recipes" && !(params.search && sort === "name")
      ? sortFoods(found, sort)
      : found
  const showAmounts = amounts ?? staged.some((s) => s.food.kind === "leaf")
  const swap = target.kind === "swap"

  function toggle(food: Food) {
    if (target.kind === "swap") {
      updateComponent.mutate(
        {
          plateId: target.plateId,
          componentId: target.componentId,
          input: { food_id: food.id },
        },
        { onSuccess: () => onDone() }
      )
      return
    }
    // The next search starts empty, not with the name of the last find.
    if (!staged.some((s) => s.food.id === food.id)) setSearch("")
    setStaged((list) =>
      list.some((s) => s.food.id === food.id)
        ? list.filter((s) => s.food.id !== food.id)
        : [
            ...list,
            {
              food,
              quantity:
                food.kind === "composed"
                  ? { portions: 1 }
                  : defaultQuantityValueForFood(food),
            },
          ]
    )
  }

  function setQuantity(foodId: number, quantity: StagedQuantity) {
    setStaged((list) =>
      list.map((s) => (s.food.id === foodId ? { ...s, quantity } : s))
    )
  }

  async function commit() {
    try {
      if (target.kind === "create") {
        // Not mutate()'s callback: the refetch brings the plate to the cell
        // and may unmount this screen, which drops that callback.
        const plate = await createPlate.mutateAsync({
          date: target.date,
          slot_id: target.slotId,
          components: staged.map(toInput),
        })
        onDone({ plate, names: staged.map((s) => s.food.name) })
      } else if (target.kind === "add") {
        await addComponents.mutateAsync({
          plateId: target.plateId,
          inputs: staged.map(toInput),
          // Saved: a retry after a later failure must not add it again.
          onSaved: (input) =>
            setStaged((list) =>
              list.filter((s) => s.food.id !== input.food_id)
            ),
        })
        onDone()
      }
    } catch {
      // Toasted by the mutation; the unsaved foods stay for another try.
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col" data-testid="food-picker">
      <div className="flex flex-col gap-3 px-4 pb-3">
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList
            variant="line"
            className="h-auto w-full justify-start overflow-x-auto pb-1.5"
          >
            {TABS.map((id) => (
              <TabsTrigger
                key={id}
                value={id}
                className="min-h-11 md:pointer-fine:min-h-8"
              >
                {t(`plan.picker.tab_${id}`)}
              </TabsTrigger>
            ))}
            {panels.map((p) => (
              <TabsTrigger
                key={p.id}
                value={p.id}
                data-testid={`picker-tab-${p.id}`}
                className="min-h-11 md:pointer-fine:min-h-8"
              >
                {p.label}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
        {!panel && (
          <div className="flex gap-2">
            <label className="relative block min-w-0 flex-1">
              <span className="sr-only">{searchLabel}</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.5}
                aria-hidden
              />
              <Input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={searchLabel}
                className="h-11 pl-9 text-body md:pointer-fine:h-9"
                data-testid="food-picker-search"
                // On a phone the keyboard would cover the list.
                autoFocus={!phone}
              />
            </label>
            {list === "recipes" && (
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as Sort)}
                aria-label={t("plan.picker.sort")}
                data-testid="food-picker-sort"
                className="h-11 max-w-[8.5rem] shrink-0 rounded-md border border-line bg-panel px-2 text-small text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none md:pointer-fine:h-9"
              >
                {SORTS.map((x) => (
                  <option key={x} value={x}>
                    {t(`plan.picker.sort_${x}`)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
        {tab === "recipes" && (
          <div
            role="group"
            aria-label={t("component.role")}
            className="-mx-4 flex gap-1.5 overflow-x-auto px-4"
          >
            {[null, ...ROLES].map((r) => (
              <FilterChip
                key={r ?? "all"}
                pressed={role === r}
                onClick={() => setRole(r)}
              >
                {r ? t(`component.role_${r}`) : t("plan.picker.role_all")}
              </FilterChip>
            ))}
            <FilterChip pressed={veg} onClick={() => setVeg((v) => !v)}>
              {t("plan.picker2.filter_veg")}
            </FilterChip>
          </div>
        )}
      </div>

      {panel && (
        <div className="min-h-0 flex-1 overflow-y-auto border-t border-line p-4">
          {panel.content}
        </div>
      )}
      <ul
        hidden={!!panel}
        className="min-h-0 flex-1 overflow-y-auto border-t border-line"
        aria-label={t("plan.picker.results")}
        aria-busy={foods.isFetching || undefined}
      >
        {items.map((food) => {
          const picked = staged.some((s) => s.food.id === food.id)
          const image = imageURL(food.image_path)
          return (
            <li key={food.id}>
              <button
                type="button"
                onClick={() => toggle(food)}
                disabled={busy}
                aria-pressed={swap ? undefined : picked}
                data-testid="food-picker-row"
                className={cn(
                  "flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left transition-colors duration-150 ease-out hover:bg-panel-sunken focus-visible:bg-panel-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent",
                  picked && "bg-panel-sunken"
                )}
              >
                {!swap && (
                  <span
                    aria-hidden
                    className={cn(
                      "grid size-5 shrink-0 place-items-center rounded-[5px] border",
                      picked
                        ? "border-accent bg-accent text-on-accent"
                        : "border-ink-muted/60 bg-panel"
                    )}
                  >
                    {picked && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                )}
                {image && (
                  <img
                    src={image}
                    alt=""
                    loading="lazy"
                    className="size-10 shrink-0 rounded-[8px] object-cover"
                  />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-body text-ink">
                    {food.name}
                  </span>
                  <span className="block truncate text-caption text-ink-muted">
                    {[
                      foodMeta(food, i18n),
                      minutesOf(food) > 0 &&
                        t("plan.picker2.minutes", { n: minutesOf(food) }),
                      inMeal.includes(food.id) && t("plan.picker.in_meal"),
                    ]
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
        {foods.isError && (
          <li className="px-4 py-6 text-small text-ink-muted" role="alert">
            {t("plan.picker2.error")}
          </li>
        )}
        {foods.isSuccess && items.length === 0 && (
          <li className="px-4 py-6 text-small text-ink-muted">
            {t("plan.picker.empty")}
          </li>
        )}
      </ul>

      {swap ? (
        <div className="border-t border-line p-4">
          <Button
            type="button"
            variant="outline"
            className="h-11 w-full md:pointer-fine:h-9"
            onClick={onCancel}
          >
            {t("common.back")}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 border-t border-line p-4">
          {staged.length > 0 && (
            <button
              type="button"
              aria-expanded={showAmounts}
              onClick={() => setAmounts(!showAmounts)}
              data-testid="food-picker-amounts"
              className="flex min-h-11 items-center gap-3 rounded-cell text-left text-small focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none md:pointer-fine:min-h-8"
            >
              <span className="line-clamp-2 min-w-0 flex-1 text-ink">
                {staged.map((s) => s.food.name).join(", ")}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 text-ink-muted">
                {t("plan.picker.amounts")}
                <ChevronDown
                  className={cn("size-4", showAmounts && "rotate-180")}
                  strokeWidth={1.5}
                  aria-hidden
                />
              </span>
            </button>
          )}
          {staged.length > 0 && showAmounts && (
            <ul
              className="flex max-h-64 flex-col gap-3 overflow-y-auto"
              aria-label={t("plan.picker.staged")}
              data-testid="food-picker-staged"
            >
              {staged.map((s) => (
                <StagedRow
                  key={s.food.id}
                  staged={s}
                  onQuantity={(q) => setQuantity(s.food.id, q)}
                  onRemove={() => toggle(s.food)}
                />
              ))}
            </ul>
          )}
          <div className="flex flex-wrap gap-2">
            {onCancel && (
              <Button
                type="button"
                variant="outline"
                className="h-11 md:pointer-fine:h-9"
                onClick={onCancel}
              >
                {t("common.back")}
              </Button>
            )}
            {actions}
            <Button
              type="button"
              className="h-11 min-w-40 flex-1 md:pointer-fine:h-9"
              disabled={staged.length === 0 || busy}
              onClick={() => void commit()}
              data-testid="food-picker-commit"
            >
              {t(
                staged.every((s) => s.food.kind === "composed")
                  ? "plan.picker.commit_recipes"
                  : "plan.picker.commit",
                { count: staged.length }
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function FilterChip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-small transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel focus-visible:outline-none md:pointer-fine:min-h-8",
        pressed
          ? "border-accent bg-accent text-on-accent"
          : "border-line text-ink hover:bg-panel-sunken"
      )}
    >
      {children}
    </button>
  )
}

function foodMeta(food: Food, f: Formatter): string {
  const { t } = f
  if (food.kind === "composed") {
    const role = food.role ? t(`component.role_${food.role}`) : null
    const kcal = food.per_portion.kcal_unknown
      ? t("nutrition_warning.calories_unknown")
      : t("plan.picker.kcal_portion", {
          kcal: formatNumber(food.per_portion.kcal, f),
        })
    return role ? `${role}, ${kcal}` : kcal
  }
  return food.kcal_100g != null
    ? t("plan.picker.kcal_100g", { kcal: formatNumber(food.kcal_100g, f) })
    : t("plan.picker.ingredient")
}

function StagedRow({
  staged,
  onQuantity,
  onRemove,
}: {
  staged: Staged
  onQuantity: (q: StagedQuantity) => void
  onRemove: () => void
}) {
  const { t } = useTranslation()
  const { food, quantity } = staged
  // The list omits a leaf's portion table; the detail has its units.
  const detail = useFood(food.kind === "leaf" ? food.id : 0)
  return (
    <li className="flex flex-col gap-1.5" data-testid="food-picker-staged-row">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-small font-semibold text-ink">
          {food.name}
        </span>
        <Button
          type="button"
          variant="ghost"
          className="size-11 md:pointer-fine:size-8"
          aria-label={t("plan.picker.unstage", { name: food.name })}
          onClick={onRemove}
        >
          <X strokeWidth={1.5} aria-hidden />
        </Button>
      </div>
      {"portions" in quantity ? (
        <QuantityStepper
          label={t("plan.sheet.portions_per_eater_of", { name: food.name })}
          value={quantity.portions}
          min={0.25}
          max={10}
          step={0.25}
          onChange={(portions) => onQuantity({ portions })}
        />
      ) : (
        <QuantityUnitInput
          food={detail.data ?? food}
          value={quantity}
          onChange={onQuantity}
          compact
        />
      )}
    </li>
  )
}
