import { FitPhrase } from "@/components/tips/Tips"
import {
  ArrowLeftRight,
  Bookmark,
  MoreHorizontal,
  Sparkles,
  ThumbsDown,
  Trash2,
  Lock,
  LockOpen,
  Plus,
  Copy,
  MoveRight,
  Repeat,
  TriangleAlert,
  X,
} from "lucide-react"
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react"
import { useTranslation } from "react-i18next"

import { BatchBadge } from "@/components/batch/BatchBadge"
import { ChangedBanner } from "./ChangedBanner"
import {
  QuantityUnitInput,
  type QuantityUnitValue,
} from "@/components/component/QuantityUnitInput"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import type { PlateFeedbackStatus } from "@/lib/api/feedback"
import { KNOWN_ISSUE_CODES, type Plan } from "@/lib/api/plan"
import type { Plate, PlateComponent } from "@/lib/api/plates"
import type { Session, SessionWarning } from "@/lib/api/sessions"
import { todayISO } from "@/lib/dates"
import { colourBatches } from "@/lib/plan/batch-colours"
import { closureCells, type BoardCell } from "@/lib/plan/board"
import { formatAmount, formatDate, formatNumber } from "@/lib/plan/format"
import { plateMacros } from "@/lib/plan/plate-macros"
import { useClearFeedback, useRecordFeedback } from "@/lib/queries/feedback"
import type { NotForMeReason } from "@/lib/api/foods"
import { useFood, useFoodMacros, useNotForMe } from "@/lib/queries/foods"
import { useConfirm, useUndoToast, useUnlock } from "@/lib/queries/plan"
import {
  useDeletePlate,
  useRemoveComponent,
  useUpdateComponent,
  useUpdatePlate,
} from "@/lib/queries/plates"
import { useUpdateSession } from "@/lib/queries/sessions"
import { cn } from "@/lib/utils"

import { AlternativesPanel, type AlternativesTarget } from "./AlternativesPanel"
import { BatchSection } from "./BatchSection"
import { PEOPLE_MAX } from "./PeopleMenu"
import { usePlanCommands, type TileCommand } from "./plan-commands"
import { useAlsoChangedConfirm } from "./MealActions"
import type { PickerTarget } from "./FoodPicker"
import { PrepAheadNote } from "@/components/recipes/PrepAheadNote"
import { ToTryBadge } from "@/components/recipes/ToTryBadge"
import { QuantityStepper } from "./QuantityStepper"

const actionButton = "h-11 text-small md:pointer-fine:h-8"

const FEEDBACK: PlateFeedbackStatus[] = ["loved", "disliked"]
const NOT_FOR_ME: NotForMeReason[] = [
  "taste",
  "ingredients",
  "too_long",
  "looks_wrong",
]

interface PlateSheetProps {
  cell: BoardCell & { plate: Plate }
  plan: Plan
  /** Past windows: only feedback. */
  readOnly: boolean
  /** A generation runs for this window: regenerating waits for it. */
  running: boolean
  /** `plan.freezing_enabled`. */
  freezing: boolean
  slotName: (slotId: number) => string
  onPick: (target: PickerTarget) => void
  onOpenCell: (key: string) => void
  /** Open straight on an alternatives list (keyboard R and S, the cell's
   *  quick actions): the meal's, or its side's. */
  initialAlt?: "meal" | "side"
  /** The component whose recipe shows beside the meal. */
  recipeId?: number | null
  onShowRecipe?: (componentId: number) => void
  /** That recipe, when it has no column of its own (a phone). */
  recipe?: ReactNode
  onClose: () => void
}

function sorted(plate: Plate) {
  return [...plate.components].sort((a, b) => a.sort_order - b.sort_order)
}

/**
 * The plate sheet (UX §5.5, D33): the plate's issues; its foods as a list
 * that picks the recipe to read, each with its controls (quantity, batch,
 * change, swap, remove) behind ⋯; eaters; macros for one eater; feedback;
 * note; the review actions
 * (Confirm or Unlock, Replace, Different side, Regenerate day); and Mark as
 * No plate, Save as routine and Delete plate.
 */
export function PlateSheet({
  cell,
  plan,
  readOnly,
  running,
  freezing,
  slotName,
  onPick,
  onOpenCell,
  initialAlt,
  recipeId = null,
  onShowRecipe,
  recipe,
  onClose,
}: PlateSheetProps) {
  const { t } = useTranslation()
  const plate = cell.plate
  const components = sorted(plate)
  const colours = new Map(
    colourBatches(plan.sessions, plan.slots).map((b) => [
      b.session.id,
      b.colour,
    ])
  )
  const sessions = new Map(plan.sessions.map((s) => [s.id, s]))
  const updatePlate = useUpdatePlate()
  const removeComponent = useRemoveComponent()
  // The foods whose controls were opened or closed by hand.
  const [open, setOpen] = useState<ReadonlyMap<number, boolean>>(new Map())
  const [eaters, setEaters] = useState<number | null>(null)
  const offerUndo = useUndoToast()
  // The eaters before a run of stepper clicks: one Undo restores them.
  const eatersBefore = useRef<number | null>(null)
  // Feedback is asked only once the plate's day has come.
  const [today] = useState(todayISO)
  const [alt, setAlt] = useState<AlternativesTarget | null>(() => {
    if (initialAlt === "meal")
      return { what: "meal", title: t("plan.alt.something_else") }
    const side = components.find((c) => c.id === cell.sideComponentId)
    return initialAlt === "side" && side
      ? {
          what: "side",
          componentId: side.id,
          title: t("plan.alt.change_side_of", { name: side.food_name }),
        }
      : null
  })
  const { describe } = useAlsoChangedConfirm(plan, slotName)
  // The alternatives work on unpinned meals only (pinned: unpin first).
  const canAlt = !readOnly && plate.state === "draft"

  if (alt) {
    return (
      <div className="flex flex-col gap-5">
        <AlternativesPanel
          plan={plan}
          plateId={plate.id}
          date={plate.date}
          target={alt}
          describe={describe}
          onBack={() => setAlt(null)}
          onDone={onClose}
        />
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <ChangedBanner cell={cell} />
      {cell.badge && (
        <div>
          <BatchBadge {...cell.badge} />
        </div>
      )}

      <SessionWarnings plate={plate} sessions={plan.sessions} />
      <IssueList cell={cell} />
      {/* The reason is the head's line (D19). */}

      <section
        className="flex flex-col gap-3"
        aria-labelledby="sheet-components"
      >
        <div className="flex items-center justify-between gap-3">
          <h3
            id="sheet-components"
            className="font-sans text-small font-semibold text-ink"
          >
            {t("plan.sheet.components")}
          </h3>
          {!readOnly && (
            <Button
              type="button"
              variant="outline"
              className="h-11 md:pointer-fine:h-9"
              onClick={() => onPick({ kind: "add", plateId: plate.id })}
            >
              <Plus strokeWidth={1.5} aria-hidden />
              {t("plan.sheet.add_food")}
            </Button>
          )}
        </div>
        <ul className="flex flex-col divide-y divide-line border-y border-line">
          {components.map((c) => {
            const session =
              c.cook_session_id != null
                ? sessions.get(c.cook_session_id)
                : undefined
            const batch = session && (
              <BatchSection
                session={session}
                componentId={c.id}
                colour={colours.get(session.id) ?? null}
                slotName={slotName}
                freezing={freezing}
                readOnly={readOnly}
                plan={plan}
                onOpenCell={onOpenCell}
                onClose={onClose}
              />
            )
            // One food: its controls are open, there is no list to keep short.
            const single = components.length === 1
            const expanded = !readOnly && (open.get(c.id) ?? single)
            return (
              <li key={c.id} data-testid="sheet-component">
                <ComponentRow
                  component={c}
                  shown={!single && c.id === recipeId}
                  onShow={
                    !single && c.kind === "composed" && onShowRecipe
                      ? () => onShowRecipe(c.id)
                      : undefined
                  }
                  expanded={expanded}
                  onExpand={
                    readOnly
                      ? undefined
                      : () => setOpen((m) => new Map(m).set(c.id, !expanded))
                  }
                />
                {readOnly && batch}
                {expanded && (
                  <div className="flex flex-col gap-3 pt-2 pb-4">
                    <ComponentQuantity plate={plate} component={c} />
                    {batch}
                    <div className="flex flex-wrap gap-2">
                      {canAlt && (
                        <Button
                          type="button"
                          variant="outline"
                          className={actionButton}
                          data-testid="change-component"
                          onClick={() =>
                            setAlt(
                              c.position === "main"
                                ? {
                                    what: "main",
                                    title: t("plan.alt.change_main"),
                                  }
                                : {
                                    what: "side",
                                    componentId: c.id,
                                    title: t("plan.alt.change_side_of", {
                                      name: c.food_name,
                                    }),
                                  }
                            )
                          }
                        >
                          <Repeat strokeWidth={1.5} aria-hidden />
                          {c.position === "main"
                            ? t("plan.alt.change_main")
                            : t("plan.alt.change_side")}
                        </Button>
                      )}
                      <Button
                        type="button"
                        variant="outline"
                        className={actionButton}
                        aria-label={t("plan.sheet.swap", { name: c.food_name })}
                        onClick={() =>
                          onPick({
                            kind: "swap",
                            plateId: plate.id,
                            componentId: c.id,
                            name: c.food_name,
                          })
                        }
                      >
                        <ArrowLeftRight strokeWidth={1.5} aria-hidden />
                        {t("plan.sheet.swap_short")}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        className={actionButton}
                        aria-label={t("plan.sheet.remove", {
                          name: c.food_name,
                        })}
                        disabled={removeComponent.isPending}
                        onClick={() =>
                          removeComponent.mutate({
                            plateId: plate.id,
                            componentId: c.id,
                          })
                        }
                      >
                        <X strokeWidth={1.5} aria-hidden />
                        {t("plan.sheet.remove_short")}
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
        {canAlt && (
          <Button
            type="button"
            variant="outline"
            className="h-11 self-start md:pointer-fine:h-9"
            onClick={() => setAlt({ what: "add", title: t("plan.alt.add") })}
          >
            <Plus strokeWidth={1.5} aria-hidden />
            {t("plan.alt.add")}
          </Button>
        )}
      </section>

      {recipe && (
        <div className="border-y border-line py-5" data-testid="sheet-recipe">
          {recipe}
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <span className="font-sans text-small font-semibold text-ink">
          {t("plan.sheet.eaters")}
        </span>
        <QuantityStepper
          label={t("plan.sheet.eaters")}
          value={eaters ?? plate.eaters}
          min={0.5}
          max={PEOPLE_MAX}
          step={0.5}
          disabled={readOnly}
          testId="sheet-eaters"
          onChange={(next) => {
            setEaters(next)
            const before = eatersBefore.current ?? plate.eaters
            eatersBefore.current = before
            const id = plate.id
            updatePlate.mutate(
              { id, input: { eaters: next } },
              {
                onSettled: () => setEaters(null),
                onSuccess: () =>
                  offerUndo(
                    t("plan.meal.undo.eaters"),
                    () => updatePlate.mutate({ id, input: { eaters: before } }),
                    undefined,
                    {
                      id: `eaters-${id}`,
                      onClose: () => (eatersBefore.current = null),
                    }
                  ),
              }
            )
          }}
        />
      </div>

      <FitPhrase plateId={plate.id} handMade={plate.ai_run_id === null} />
      <Macros components={components} />

      <FeedbackBox plate={plate} canRate={plate.date <= today} />

      <NoteField key={plate.id} plate={plate} readOnly={readOnly} />

      {!readOnly && (
        <DetailActions
          cell={cell}
          plan={plan}
          running={running}
          onSomethingElse={() =>
            setAlt({ what: "meal", title: t("plan.alt.something_else") })
          }
          onClose={onClose}
        />
      )}
    </div>
  )
}

/** The checker's issues on this cell (D22): `plan.issue.<code>` with its
 *  params, a generic line for codes the UI has no copy for. */
function IssueList({ cell }: { cell: BoardCell }) {
  const { t, i18n } = useTranslation()
  const issues = cell.warnings.flatMap((w) => (w.issue ? [w.issue] : []))
  if (issues.length === 0) return null
  return (
    <ul className="flex flex-col gap-2" data-testid="sheet-issues">
      {issues.map((issue, i) => (
        <li
          key={`${issue.code}-${i}`}
          className={cn(
            "flex items-start gap-2 rounded-cell border p-3 text-small text-ink",
            issue.severity === "violation" ? "border-warning/60" : "border-line"
          )}
        >
          <TriangleAlert
            className={cn(
              "mt-0.5 size-4 shrink-0",
              issue.severity === "violation" ? "text-warning" : "text-ink-muted"
            )}
            strokeWidth={2}
            aria-hidden
          />
          {(KNOWN_ISSUE_CODES as readonly string[]).includes(issue.code)
            ? t(`plan.issue.${issue.code}`, {
                ...issue.params,
                ...(typeof issue.params.last_eaten === "string" && {
                  last_eaten: formatDate(issue.params.last_eaten, i18n, {
                    day: "numeric",
                    month: "long",
                  }),
                }),
              })
            : t(`plan.rule.${issue.code}`, {
                defaultValue: t("plan.issue.other"),
              })}
        </li>
      ))}
    </ul>
  )
}

/**
 * The detail's actions (D15): Etwas anderes, Assistent fragen, Festhalten
 * or Lösen (pinned meals stay when the plan is re-planned or the assistant
 * changes it; both with Undo) and ⋯ with Verschieben, Kopieren, Als Routine
 * speichern, Nicht mein Ding and Aus dem Plan entfernen. Each closes the
 * overlay first: its Undo toast, the move grid or the assistant comes next.
 */
function DetailActions({
  cell,
  plan,
  running,
  onSomethingElse,
  onClose,
}: {
  cell: BoardCell & { plate: Plate }
  plan: Plan
  running: boolean
  onSomethingElse: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const confirm = useConfirm()
  const unlock = useUnlock()
  const deletePlate = useDeletePlate()
  const notForMe = useNotForMe()
  const commands = usePlanCommands()
  const plate = cell.plate
  const pinned = plate.state === "confirmed"
  const target = { kind: "plate", id: plate.id } as const
  const run = (command: TileCommand) => {
    onClose()
    commands?.run(cell, command)
  }

  // Pinning acts on the whole batch closure (D34).
  const closureSize = closureCells(plan, plate.id).length + 1

  const button = "h-11 md:pointer-fine:h-9"
  const icon = "size-4 text-ink-muted"
  return (
    <section
      className="flex flex-col gap-2 border-t border-line pt-4"
      data-testid="sheet-review"
    >
      <p className="flex items-center gap-1.5 text-small text-ink-muted">
        {pinned && (
          <Lock className="size-3 shrink-0" strokeWidth={2} aria-hidden />
        )}
        {t(pinned ? "plan.review.pinned_note" : "plan.review.unpinned_note")}
      </p>
      {closureSize > 1 && (
        <p className="text-small text-ink-muted" data-testid="closure-hint">
          {t(pinned ? "plan.review.unpin_closure" : "plan.review.pin_closure", {
            count: closureSize,
          })}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {!pinned && (
          <Button
            type="button"
            variant="outline"
            className={button}
            disabled={running}
            onClick={onSomethingElse}
          >
            <Repeat strokeWidth={1.5} aria-hidden />
            {t("plan.alt.something_else")}
          </Button>
        )}
        {commands?.canAsk && (
          <Button
            type="button"
            variant="outline"
            className={button}
            onClick={() => run("ask")}
          >
            <Sparkles strokeWidth={1.5} aria-hidden />
            {t("plan.detail.ask")}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          className={button}
          onClick={() => {
            ;(pinned ? unlock : confirm).mutate(target)
            onClose()
          }}
        >
          {pinned ? (
            <LockOpen strokeWidth={1.5} aria-hidden />
          ) : (
            <Lock strokeWidth={1.5} aria-hidden />
          )}
          {t(pinned ? "plan.review.unpin" : "plan.review.pin")}
        </Button>
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="outline"
              className={cn(button, "w-11 px-0 md:pointer-fine:w-9")}
              aria-label={t("plan.detail.more")}
              data-testid="detail-more"
            >
              <MoreHorizontal strokeWidth={1.5} aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="min-w-[230px] rounded-[12px] p-1.5"
          >
            {commands && (
              <>
                <DropdownMenuItem onSelect={() => run("move")}>
                  <MoveRight className={icon} strokeWidth={1.75} aria-hidden />
                  {t("plan.meal.move_to")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run("copy")}>
                  <Copy className={icon} strokeWidth={1.75} aria-hidden />
                  {t("plan.meal.copy_to")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run("routine")}>
                  <Bookmark className={icon} strokeWidth={1.75} aria-hidden />
                  {t("plan.sheet.save_routine")}
                </DropdownMenuItem>
              </>
            )}
            {cell.mainFoodId !== null && (
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <ThumbsDown className={icon} strokeWidth={1.75} aria-hidden />
                  {t("plan.detail.not_mine")}
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent className="rounded-[12px] p-1.5">
                  {NOT_FOR_ME.map((reason) => (
                    <DropdownMenuItem
                      key={reason}
                      onSelect={() => {
                        notForMe.mutate({ id: cell.mainFoodId!, reason })
                        onClose()
                      }}
                    >
                      {t(`recipe_detail.not_for_me.${reason}`)}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            )}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              variant="destructive"
              onSelect={() => {
                deletePlate.mutate(plate.id)
                onClose()
              }}
            >
              <Trash2 className="size-4" strokeWidth={1.75} aria-hidden />
              {t("plan.detail.remove")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </section>
  )
}

/** One food of the meal: its name and amount, which picks the recipe to
 *  read, and the button that opens its controls. */
function ComponentRow({
  component: c,
  shown,
  onShow,
  expanded,
  onExpand,
}: {
  component: PlateComponent
  /** Its recipe is the one beside the list. */
  shown: boolean
  onShow?: () => void
  expanded: boolean
  onExpand?: () => void
}) {
  const { t, i18n } = useTranslation()
  const recipe = useFood(c.kind === "composed" ? c.food_id : 0).data
  const prepAhead = recipe?.kind === "composed" ? recipe.prep_ahead : undefined
  const amount =
    c.kind === "composed"
      ? t("plan.sheet.portions_each", {
          count: c.portions ?? 1,
          amount: formatAmount(c.portions ?? 1, i18n),
        })
      : `${formatAmount(c.amount ?? 1, i18n)} ${t(`units.${c.unit ?? "g"}`, { defaultValue: c.unit ?? "g" })}`
  const text = (
    <>
      <span className={cn("text-[16px] text-ink", shown && "font-semibold")}>
        {c.food_name}
        {c.to_try && <ToTryBadge className="ml-2 align-middle" />}
      </span>
      {!expanded && (
        <span className="text-small text-ink-muted tabular-nums">{amount}</span>
      )}
      <PrepAheadNote
        prepAhead={prepAhead}
        className="block text-small font-normal text-ink-muted"
      />
    </>
  )
  const textClass =
    "flex min-h-12 min-w-0 flex-1 flex-col justify-center py-1.5"
  return (
    <div
      className={cn(
        "flex items-center gap-1 rounded-cell",
        shown && "bg-panel-sunken"
      )}
    >
      {onShow ? (
        <button
          type="button"
          aria-pressed={shown}
          onClick={onShow}
          data-testid="sheet-show-recipe"
          className={cn(
            textClass,
            "rounded-cell px-2 text-left hover:bg-panel-sunken focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
          )}
        >
          {text}
        </button>
      ) : (
        <div className={cn(textClass, "px-2")}>{text}</div>
      )}
      {onExpand && (
        <Button
          type="button"
          variant="ghost"
          className="size-11 md:pointer-fine:size-8"
          aria-expanded={expanded}
          aria-label={t("plan.sheet.options", { name: c.food_name })}
          data-testid="component-options"
          onClick={onExpand}
        >
          <MoreHorizontal strokeWidth={1.5} aria-hidden />
        </Button>
      )}
    </div>
  )
}

/** Portions per eater of a recipe, or a single food's amount. */
function ComponentQuantity({
  plate,
  component: c,
}: {
  plate: Plate
  component: PlateComponent
}) {
  const { t } = useTranslation()
  const update = useUpdateComponent()
  const [portions, setPortions] = useState<number | null>(null)
  if (c.kind !== "composed")
    return (
      <LeafQuantity
        // A saved amount remounts the draft from the server's value.
        key={`${c.amount}|${c.unit}`}
        plate={plate}
        component={c}
      />
    )
  return (
    <div className="flex items-center justify-between gap-3 pl-2">
      <span className="text-small text-ink-muted">
        {t("plan.sheet.portions_per_eater")}
      </span>
      <QuantityStepper
        label={t("plan.sheet.portions_per_eater_of", { name: c.food_name })}
        value={portions ?? c.portions ?? 1}
        min={0.25}
        max={10}
        step={0.25}
        testId="sheet-portions"
        onChange={(next) => {
          setPortions(next)
          update.mutate(
            {
              plateId: plate.id,
              componentId: c.id,
              input: { portions: next },
            },
            { onSettled: () => setPortions(null) }
          )
        }}
      />
    </div>
  )
}

/** A leaf's amount and unit per eater: edited as a draft, then saved. */
function LeafQuantity({
  plate,
  component: c,
}: {
  plate: Plate
  component: PlateComponent
}) {
  const { t, i18n } = useTranslation()
  const food = useFood(c.food_id)
  const update = useUpdateComponent()
  const saved: QuantityUnitValue = {
    amount: c.amount ?? 1,
    unit: c.unit ?? "g",
  }
  const [draft, setDraft] = useState(saved)
  const dirty = draft.amount !== saved.amount || draft.unit !== saved.unit

  if (!food.data) {
    return (
      <span className="text-small text-ink-muted tabular-nums">
        {formatAmount(saved.amount, i18n)}{" "}
        {t(`units.${saved.unit}`, { defaultValue: saved.unit })}
      </span>
    )
  }
  return (
    <div className="flex flex-col gap-2">
      <QuantityUnitInput food={food.data} value={draft} onChange={setDraft} />
      {dirty && (
        <Button
          type="button"
          className="h-11 self-start md:pointer-fine:h-9"
          disabled={update.isPending}
          onClick={() =>
            update.mutate({
              plateId: plate.id,
              componentId: c.id,
              input: { amount: draft.amount, unit: draft.unit },
            })
          }
        >
          {t("plan.sheet.update_amount")}
        </Button>
      )}
    </div>
  )
}

/** Inline warnings for this plate's batches, with "Cook N more" for a
 *  deficit (D13). */
function SessionWarnings({
  plate,
  sessions,
}: {
  plate: Plate
  sessions: Session[]
}) {
  const { t, i18n } = useTranslation()
  const update = useUpdateSession()
  const items: { session: Session; warning: SessionWarning }[] = []
  for (const s of sessions) {
    const onPlate = s.links.filter((l) => l.plate_id === plate.id)
    if (onPlate.length === 0) continue
    const cooksHere = onPlate.some((l) => l.kind === "fresh")
    for (const w of s.warnings) {
      if (w.plate_id === plate.id || (w.plate_id === null && cooksHere)) {
        items.push({ session: s, warning: w })
      }
    }
  }
  if (items.length === 0) return null

  return (
    <ul className="flex flex-col gap-2" data-testid="sheet-warnings">
      {items.map(({ session, warning }) => {
        const short = session.consumed - session.portions
        return (
          <li
            key={`${session.id}-${warning.code}-${warning.plate_id}`}
            className="flex flex-col gap-2 rounded-cell border border-warning/60 p-3"
          >
            <span className="flex items-start gap-2 text-small text-ink">
              <TriangleAlert
                className="mt-0.5 size-4 shrink-0 text-warning"
                strokeWidth={2}
                aria-hidden
              />
              {t(`plan.warning.${warning.code}`, {
                name: session.food_name,
                count: short,
                amount: formatAmount(short, i18n),
              })}
            </span>
            {warning.code === "deficit" && short > 0 && (
              <Button
                type="button"
                variant="outline"
                className="h-11 self-start md:pointer-fine:h-9"
                disabled={update.isPending}
                onClick={() =>
                  update.mutate({
                    id: session.id,
                    input: {
                      portions: session.consumed,
                      frozen_portions: Math.min(
                        session.frozen_portions,
                        session.consumed
                      ),
                      note: session.note,
                    },
                  })
                }
              >
                {t("plan.warning.cook_more", {
                  count: formatAmount(short, i18n),
                })}
              </Button>
            )}
          </li>
        )
      })}
    </ul>
  )
}

/** kcal, protein, fat and carbs for one eater: composed foods per portion
 *  × portions, leaves per 100 g × grams. Eaters do not change it. */
function Macros({ components }: { components: PlateComponent[] }) {
  const { t, i18n } = useTranslation()
  const ids = [...new Set(components.map((c) => c.food_id))]
  const macros = useFoodMacros(ids)
  if (!macros.data) return null
  const total = plateMacros(components, macros.data.foods)
  const g = t("units.g")
  const cells = [
    { value: total.kcal, unit: t("units.kcal"), label: null, id: "sheet-kcal" },
    { value: total.protein, unit: g, label: t("plan.sheet.protein") },
    { value: total.carbs, unit: g, label: t("plan.sheet.carbs") },
    { value: total.fat, unit: g, label: t("plan.sheet.fat") },
  ]
  return (
    <section aria-labelledby="sheet-macros" className="flex flex-col gap-2">
      <h3
        id="sheet-macros"
        className="font-sans text-small font-semibold text-ink"
      >
        {t("plan.sheet.macros")}
      </h3>
      {total.kcalUnknown ? (
        <p className="text-small text-ink-muted" data-testid="sheet-kcal">
          {t("nutrition_warning.no_quantity_title")}
        </p>
      ) : (
        <dl className="grid grid-cols-4 gap-2 max-sm:grid-cols-2">
          {cells.map((c) => (
            <div
              key={c.unit + (c.label ?? "")}
              className="flex flex-col rounded-[10px] border border-line px-3 py-2"
            >
              <dt className="order-last text-[12px] text-ink-muted">
                {c.label ?? t("plan.sheet.energy")}
              </dt>
              <dd
                className="text-[17px] font-semibold whitespace-nowrap text-ink tabular-nums"
                data-testid={c.id}
              >
                {formatNumber(c.value, i18n)}
                <span className="text-[13px] font-normal text-ink-muted">
                  {" "}
                  {c.unit}
                </span>
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}

/** The plate note, saved on blur and, if still unsaved, when the sheet
 *  closes: Escape unmounts the sheet without a blur. */
function NoteField({ plate, readOnly }: { plate: Plate; readOnly: boolean }) {
  const { t } = useTranslation()
  const { mutate } = useUpdatePlate()
  const [draft, setDraft] = useState(plate.note ?? "")
  // What the server holds, or the last value sent: never send it twice.
  const saved = useRef(plate.note)
  const latest = useRef({ draft, readOnly })
  useEffect(() => {
    latest.current = { draft, readOnly }
  })

  const save = useCallback(
    (text: string) => {
      const note = text.trim() || null
      if (note === saved.current) return
      saved.current = note
      mutate({ id: plate.id, input: { note } })
    },
    [mutate, plate.id]
  )

  useEffect(
    () => () => {
      if (!latest.current.readOnly) save(latest.current.draft)
    },
    [save]
  )

  return (
    <label className="flex flex-col gap-1">
      <span className="font-sans text-small font-semibold text-ink">
        {t("plan.sheet.note")}
      </span>
      <Textarea
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        readOnly={readOnly}
        rows={2}
        placeholder={t("plan.sheet.note_placeholder")}
        data-testid="sheet-note"
        onBlur={() => save(draft)}
      />
    </label>
  )
}

/** "Wie war's?" (D15): Lecker or Nicht nochmal from the meal's day on (a
 *  second press takes it back); before that a hint. */
function FeedbackBox({ plate, canRate }: { plate: Plate; canRate: boolean }) {
  const { t } = useTranslation()
  const record = useRecordFeedback()
  const clear = useClearFeedback()
  const current = plate.feedback?.status ?? null
  const busy = record.isPending || clear.isPending
  return (
    <section
      aria-labelledby="sheet-feedback"
      className="flex flex-col gap-2 rounded-[12px] bg-panel-sunken px-4 py-3"
    >
      <h3
        id="sheet-feedback"
        className="font-sans text-small font-semibold text-ink"
      >
        {t("plan.sheet.feedback")}
      </h3>
      {!canRate ? (
        <p className="text-small text-ink-muted" data-testid="feedback-later">
          {t("plan.detail.rate_later")}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {FEEDBACK.map((status) => {
            const active = current === status
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                disabled={busy}
                data-testid={`feedback-${status}`}
                onClick={() =>
                  active
                    ? clear.mutate(plate.id)
                    : record.mutate({ plateId: plate.id, input: { status } })
                }
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-4 text-small transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-panel focus-visible:outline-none disabled:opacity-60 md:pointer-fine:min-h-9",
                  active
                    ? "border-accent bg-accent text-on-accent"
                    : "border-line bg-panel text-ink hover:bg-panel-sunken"
                )}
              >
                {t(`plan.feedback.${status}`)}
              </button>
            )
          })}
        </div>
      )}
    </section>
  )
}
