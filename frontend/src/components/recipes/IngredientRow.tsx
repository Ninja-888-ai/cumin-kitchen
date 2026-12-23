import { memo, useEffect, useState } from "react"
import { useTranslation } from "react-i18next"
import { useWatch, type UseFormReturn } from "react-hook-form"
import { Lightbulb, Trash2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { UnitSelect } from "@/components/ingredients/UnitSelect"
import { cn } from "@/lib/utils"
import { useFood, usePortions, useUpsertPortion } from "@/lib/queries/foods"
import {
  isCountUnit,
  normalizeUnit,
  resolveGrams,
  type GramsSource,
} from "@/lib/domain/units"
import type { LeafFood } from "@/lib/api/foods"
import { isNoQuantity, type ComposedFoodFormValues } from "@/lib/schemas/food"

import { GramsSourceBadge } from "./GramsSourceBadge"
import { IngredientCombobox } from "./IngredientCombobox"

type IngredientRowProps = {
  index: number
  form: UseFormReturn<ComposedFoodFormValues>
  onRemove: (index: number) => void
}

function IngredientRowImpl({ index, form, onRemove }: IngredientRowProps) {
  const { t } = useTranslation()
  const { control } = form

  const foodId = useWatch({
    control,
    name: `children.${index}.child_id`,
  })
  const ingredientName = useWatch({
    control,
    name: `children.${index}.child_name`,
  })
  const unit = useWatch({ control, name: `children.${index}.unit` })
  const rawAmount = useWatch({ control, name: `children.${index}.amount` })
  const rawGrams = useWatch({ control, name: `children.${index}.grams` })
  const gramsSource = useWatch({
    control,
    name: `children.${index}.grams_source`,
  })
  const noQuantity = isNoQuantity(rawAmount)
  const amount = Number(rawAmount) || 0
  const currentGrams = Number(rawGrams) || 0

  const { data: portionsData, isSuccess: portionsLoaded } = usePortions(foodId)
  const portions = portionsData?.items ?? []
  const { data: ingredientDetail } = useFood(foodId)
  const upsertPortion = useUpsertPortion()

  const [addPortionOpen, setAddPortionOpen] = useState(false)
  const [addPortionGrams, setAddPortionGrams] = useState("")
  const [proactiveHintDismissed, setProactiveHintDismissed] = useState(false)

  // The line's own weight per unit: from the saved recipe or typed here. It
  // wins over the food's estimate and scales with the amount. null: none, use
  // the estimate. "typing": the weight box is empty, leave it alone.
  const [ownPerUnit, setOwnPerUnit] = useState<number | "typing" | null>(() =>
    gramsSource && amount > 0 && currentGrams > 0 ? currentGrams / amount : null
  )

  const estimate = resolveGrams(amount, unit, portions)
  const isMass = estimate.source === "direct" || estimate.source === "default"
  const resolved =
    isMass || ownPerUnit === null
      ? estimate
      : {
          ...estimate,
          grams: ownPerUnit === "typing" ? 0 : ownPerUnit * amount,
          source: gramsSource as GramsSource,
        }
  const typedWeight =
    !isMass && typeof ownPerUnit === "number" && gramsSource === "manual"

  useEffect(() => {
    if (!foodId) return
    if (ownPerUnit === "typing" || resolved.source === "unresolved") return
    if (Math.abs(resolved.grams - currentGrams) < 0.001) return
    form.setValue(`children.${index}.grams`, resolved.grams)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolved.grams, resolved.source, foodId])

  useEffect(() => {
    if (!ingredientDetail || ingredientDetail.kind !== "leaf") return
    if ((form.getValues(`children.${index}.kcal_100g`) ?? 0) > 0) return
    form.setValue(
      `children.${index}.kcal_100g`,
      ingredientDetail.kcal_100g ?? 0
    )
    form.setValue(
      `children.${index}.protein_100g`,
      ingredientDetail.protein_100g ?? 0
    )
    form.setValue(`children.${index}.fat_100g`, ingredientDetail.fat_100g ?? 0)
    form.setValue(
      `children.${index}.carbs_100g`,
      ingredientDetail.carbs_100g ?? 0
    )
    form.setValue(
      `children.${index}.fiber_100g`,
      ingredientDetail.fiber_100g ?? 0
    )
    form.setValue(
      `children.${index}.sodium_100g`,
      ingredientDetail.sodium_100g ?? 0
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ingredientDetail])

  function resetToEstimate() {
    setOwnPerUnit(null)
    form.setValue(`children.${index}.grams_source`, "")
    form.setValue(`children.${index}.grams`, 0)
  }

  function handleGramsChange(value: string) {
    form.setValue(`children.${index}.grams_source`, "manual")
    form.setValue(`children.${index}.grams`, value as unknown as number)
    const g = Number(value)
    setOwnPerUnit(g > 0 && amount > 0 ? g / amount : "typing")
  }

  function selectIngredient(ing: LeafFood) {
    if (ing.id !== foodId) resetToEstimate()
    form.setValue(`children.${index}.child_id`, ing.id)
    form.setValue(`children.${index}.child_name`, ing.name)
    form.setValue(`children.${index}.child_kind`, ing.kind)
    form.setValue(`children.${index}.kcal_100g`, ing.kcal_100g ?? 0)
    form.setValue(`children.${index}.protein_100g`, ing.protein_100g ?? 0)
    form.setValue(`children.${index}.fat_100g`, ing.fat_100g ?? 0)
    form.setValue(`children.${index}.carbs_100g`, ing.carbs_100g ?? 0)
    form.setValue(`children.${index}.fiber_100g`, ing.fiber_100g ?? 0)
    form.setValue(`children.${index}.sodium_100g`, ing.sodium_100g ?? 0)
  }

  function handleUnitChange(newUnit: string) {
    const canonical = normalizeUnit(newUnit)
    if (canonical === normalizeUnit(unit)) return
    form.setValue(`children.${index}.unit`, canonical)
    resetToEstimate()
  }

  const gramsEditable = !isMass && amount > 0
  const canAddPortion =
    foodId > 0 &&
    !!resolved.unit &&
    isCountUnit(resolved.unit) &&
    estimate.source === "unresolved"
  // Offer to use a typed weight in new recipes, until the food has it.
  const canShareWeight =
    foodId > 0 &&
    typedWeight &&
    !noQuantity &&
    Math.abs(estimate.grams - resolved.grams) > 0.01

  // Proactive hint: ingredient is selected, portions have loaded and there are
  // none yet, and the user hasn't already switched to a count unit (which
  // triggers the reactive "Portion hinzufügen" CTA below the row). Skips when
  // the user has dismissed it for this row.
  const showProactivePortionHint =
    foodId > 0 &&
    portionsLoaded &&
    portions.every((p) => normalizeUnit(p.unit) === "ml") &&
    !canAddPortion &&
    !proactiveHintDismissed

  function openProactivePortionDialog() {
    // Pre-populate the inline dialog with the canonical count unit so the
    // existing saveInlinePortion flow applies — no new dialog to build.
    form.setValue(`children.${index}.unit`, "piece")
    resetToEstimate()
    setAddPortionOpen(true)
    setProactiveHintDismissed(true)
  }

  async function saveInlinePortion() {
    const g = Number(addPortionGrams)
    if (!Number.isFinite(g) || g <= 0) return
    await upsertPortion.mutateAsync({
      foodId,
      data: { unit: resolved.unit, grams: g },
    })
    resetToEstimate()
    setAddPortionOpen(false)
    setAddPortionGrams("")
  }

  function shareWeight() {
    if (typeof ownPerUnit !== "number") return
    upsertPortion.mutate({
      foodId,
      data: { unit: resolved.unit, grams: ownPerUnit },
    })
  }

  return (
    <div
      className="space-y-3 rounded-xl border border-line/30 bg-panel-sunken/40 p-3"
      data-testid={`ingredient-row-${index}`}
    >
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <IngredientCombobox
            value={foodId}
            selectedName={ingredientName}
            onSelect={selectIngredient}
            testId={`ingredient-row-${index}-combobox`}
          />
        </div>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={() => onRemove(index)}
          aria-label={t("common.delete")}
        >
          <Trash2 className="size-4" />
        </Button>
      </div>

      {showProactivePortionHint && (
        <div
          className="flex flex-wrap items-start gap-2 rounded-lg border border-panel-sunken/60 bg-panel-sunken/30 px-3 py-2 text-xs text-ink"
          data-testid={`ingredient-row-${index}-proactive-hint`}
        >
          <Lightbulb className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          <p className="flex-1">{t("component.portion_hint_proactive")}</p>
          <button
            type="button"
            className="font-semibold text-primary underline-offset-2 hover:underline"
            onClick={openProactivePortionDialog}
            data-testid={`ingredient-row-${index}-proactive-add`}
          >
            {t("component.portion_hint_add")}
          </button>
          <button
            type="button"
            aria-label={t("common.delete")}
            className="text-ink/70 hover:text-ink"
            onClick={() => setProactiveHintDismissed(true)}
          >
            ×
          </button>
        </div>
      )}

      {foodId > 0 && (
        <>
          <div className="grid grid-cols-[minmax(72px,0.7fr)_minmax(0,1.6fr)_minmax(96px,0.9fr)] gap-2">
            <FormField
              control={control}
              name={`children.${index}.amount`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">
                    {t("component.amount")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      min="0.1"
                      className="tabular-nums"
                      placeholder={t("ingredient.to_taste")}
                      {...field}
                      value={field.value ?? ""}
                      data-testid={`ingredient-row-${index}-amount`}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
            <FormItem>
              <FormLabel className="text-xs">{t("component.unit")}</FormLabel>
              <UnitSelect
                value={unit}
                onValueChange={handleUnitChange}
                portions={portions}
                testId={`ingredient-row-${index}-unit`}
              />
            </FormItem>
            <FormField
              control={control}
              name={`children.${index}.grams`}
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">
                    {t("component.grams")}
                  </FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="any"
                      min="0"
                      {...field}
                      value={noQuantity ? "" : field.value}
                      onChange={(e) => handleGramsChange(e.target.value)}
                      onBlur={() => {
                        field.onBlur()
                        if (ownPerUnit === "typing") resetToEstimate()
                      }}
                      disabled={!gramsEditable}
                      className={cn(
                        "tabular-nums",
                        !gramsEditable && "bg-line/40 text-ink/80"
                      )}
                      data-testid={`ingredient-row-${index}-grams`}
                    />
                  </FormControl>
                </FormItem>
              )}
            />
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            {noQuantity ? (
              <Badge
                variant="secondary"
                className="text-caption"
                data-testid={`ingredient-row-${index}-badge`}
              >
                {t("ingredient.to_taste")}
              </Badge>
            ) : (
              <GramsSourceBadge
                source={resolved.source}
                testId={`ingredient-row-${index}-badge`}
              />
            )}
            {canAddPortion && (
              <button
                type="button"
                className="text-primary underline-offset-2 hover:underline"
                onClick={() => setAddPortionOpen(true)}
                data-testid={`ingredient-row-${index}-add-portion`}
              >
                {t("component.add_portion_for_unit", {
                  unit: t(`unit.${resolved.unit}.name`, {
                    defaultValue: resolved.unit,
                  }),
                })}
              </button>
            )}
          </div>
          {typedWeight && !noQuantity && (
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted"
              data-testid={`ingredient-row-${index}-weight-scope`}
            >
              <span>
                {canShareWeight
                  ? t("component.weight_this_recipe")
                  : t("component.weight_new_recipes")}
              </span>
              {canShareWeight && (
                <button
                  type="button"
                  className="text-primary underline-offset-2 hover:underline"
                  onClick={shareWeight}
                  disabled={upsertPortion.isPending}
                  data-testid={`ingredient-row-${index}-share-weight`}
                >
                  {t("component.weight_share")}
                </button>
              )}
              {estimate.source !== "unresolved" && canShareWeight && (
                <button
                  type="button"
                  className="text-primary underline-offset-2 hover:underline"
                  onClick={resetToEstimate}
                  data-testid={`ingredient-row-${index}-use-estimate`}
                >
                  {t("component.weight_use_estimate")}
                </button>
              )}
            </div>
          )}
        </>
      )}

      <Dialog open={addPortionOpen} onOpenChange={setAddPortionOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {t("component.add_portion_title", {
                unit: t(`unit.${resolved.unit}.name`, {
                  defaultValue: resolved.unit,
                }),
              })}
            </DialogTitle>
            <DialogDescription>
              {t("component.add_portion_body", {
                unit: t(`unit.${resolved.unit}.name`, {
                  defaultValue: resolved.unit,
                }),
                ingredient: ingredientName,
              })}
            </DialogDescription>
          </DialogHeader>
          <div>
            <FormLabel className="text-xs">{t("component.grams")}</FormLabel>
            <Input
              type="number"
              min="0.1"
              step="any"
              value={addPortionGrams}
              onChange={(e) => setAddPortionGrams(e.target.value)}
              data-testid={`ingredient-row-${index}-add-portion-grams`}
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAddPortionOpen(false)}
              type="button"
            >
              {t("common.cancel")}
            </Button>
            <Button
              type="button"
              onClick={saveInlinePortion}
              disabled={upsertPortion.isPending || !addPortionGrams}
              data-testid={`ingredient-row-${index}-save-portion`}
            >
              {t("common.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export const IngredientRow = memo(IngredientRowImpl)
