import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import type { Plan } from "@/lib/api/plan"
import { todayISO } from "@/lib/dates"
import type { Board } from "@/lib/plan/board"
import { formatDate, formatNumber } from "@/lib/plan/format"
import { cn } from "@/lib/utils"

import { WeekSummary } from "./WeekSummary"

/** At most this many dots under a day: one per planned meal. */
const MAX_DOTS = 4

/**
 * The week on a phone, above the board that shows one day at a time: seven
 * day chips (a tap scrolls the board to the day, dots count its meals) and
 * one line for the numbers, which opens the full week summary.
 */
export function PhoneWeek({
  plan,
  board,
  onDay,
  onMark,
  onAsk,
}: {
  plan: Plan
  board: Board
  onDay: (date: string) => void
  onMark: (keys: string[] | null) => void
  onAsk?: (text: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [open, setOpen] = useState(false)
  const today = todayISO()

  const kcal = board.days.flatMap((d) =>
    d.nutrition &&
    !d.nutrition.macros.kcal_unknown &&
    d.cells.some((c) => c.plate)
      ? [d.nutrition.macros.kcal]
      : []
  )
  const free = board.readOnly
    ? 0
    : board.days
        .flatMap((d) => d.cells)
        .filter((c) => !c.plate && c.mode === "plan" && c.date >= today).length
  const line = [
    kcal.length > 0 &&
      t("plan.week.line_kcal", {
        kcal: formatNumber(
          kcal.reduce((sum, v) => sum + v, 0) / kcal.length,
          i18n
        ),
      }),
    free > 0 && t("plan.week.line_open", { count: free }),
  ].filter(Boolean)

  function toggle() {
    // The marks belong to the summary's hints: they go with it.
    if (open) onMark(null)
    setOpen(!open)
  }

  return (
    <div className="flex flex-col gap-1" data-testid="phone-week">
      <div
        role="group"
        aria-label={t("plan.week.days")}
        className="grid grid-cols-7 gap-1.5"
      >
        {board.days.map((day) => {
          const meals = day.cells.filter((c) => c.plate).length
          return (
            <button
              key={day.date}
              type="button"
              onClick={() => onDay(day.date)}
              aria-current={day.isToday ? "date" : undefined}
              aria-label={t("plan.week.day_meals", {
                count: meals,
                day: formatDate(day.date, i18n, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                }),
              })}
              data-testid="day-chip"
              className={cn(
                "flex min-h-14 min-w-0 flex-col items-center justify-center gap-0.5 rounded-cell border py-1.5 focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none",
                day.isToday
                  ? "border-accent bg-accent text-on-accent"
                  : "border-line bg-panel text-ink-muted active:bg-panel-sunken"
              )}
            >
              <span className="text-caption">{day.weekdayShort}</span>
              <span className="text-body leading-none font-semibold tabular-nums">
                {day.dayNumber}
              </span>
              <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                {Array.from({ length: Math.min(meals, MAX_DOTS) }, (_, i) => (
                  <span key={i} className="size-1 rounded-full bg-current" />
                ))}
              </span>
            </button>
          )
        })}
      </div>
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        data-testid="week-details"
        className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-0.5 text-left text-small text-ink-muted tabular-nums focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"
      >
        <span>{line.join(" · ")}</span>
        <span className="inline-flex shrink-0 items-center gap-1">
          {t("plan.week.details")}
          <ChevronDown
            className={cn(
              "size-4 transition-transform duration-150 ease-out",
              open && "rotate-180"
            )}
            strokeWidth={1.5}
            aria-hidden
          />
        </span>
      </button>
      {open && (
        <WeekSummary plan={plan} board={board} onMark={onMark} onAsk={onAsk} />
      )}
    </div>
  )
}
