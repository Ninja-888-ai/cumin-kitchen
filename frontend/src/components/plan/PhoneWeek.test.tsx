import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { Plan } from "@/lib/api/plan"
import i18n from "@/lib/i18n"
import { buildBoard } from "@/lib/plan/board"
import { mockPlan } from "@/test/fixtures"

import { PhoneWeek } from "./PhoneWeek"

vi.mock("@/lib/dates", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/dates")>()),
  todayISO: () => mockPlan.window.today,
}))

function renderWeek(plan: Plan = mockPlan) {
  const onDay = vi.fn()
  const onMark = vi.fn()
  render(
    <PhoneWeek
      plan={plan}
      board={buildBoard(plan, i18n)}
      onDay={onDay}
      onMark={onMark}
    />
  )
  return { onDay, onMark }
}

beforeEach(async () => {
  await i18n.changeLanguage("en")
})

describe("PhoneWeek", () => {
  it("shows a chip per day, marks today and goes to a tapped day", async () => {
    const { onDay } = renderWeek()
    const chips = screen.getAllByTestId("day-chip")
    expect(chips).toHaveLength(7)
    const today = chips.filter((c) => c.getAttribute("aria-current") === "date")
    expect(today).toHaveLength(1)
    await userEvent.click(chips[2])
    expect(onDay).toHaveBeenCalledWith(buildBoard(mockPlan, i18n).days[2].date)
  })

  it("keeps the numbers on one line and opens the summary on request", async () => {
    const { onMark } = renderWeek()
    const line = screen.getByTestId("week-details")
    expect(line).toHaveTextContent(/kcal a day · \d+ meals open/)
    expect(screen.queryByTestId("week-summary")).toBeNull()

    await userEvent.click(line)
    await userEvent.click(screen.getByTestId("week-hint-open"))
    expect(onMark).toHaveBeenLastCalledWith(
      expect.arrayContaining([expect.any(String)])
    )
    // Closing takes the marks off the board.
    await userEvent.click(line)
    expect(screen.queryByTestId("week-summary")).toBeNull()
    expect(onMark).toHaveBeenLastCalledWith(null)
  })
})
