import { screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ApiError } from "@/lib/api/client"
import {
  applyTemplate,
  deleteTemplate,
  listTemplates,
  renameTemplate,
  saveTemplate,
} from "@/lib/api/templates"
import { weekRange } from "@/lib/plan/week-range"
import { toast } from "@/lib/toast"
import { renderWithRouter } from "@/test/render"

import { TemplatesDialog } from "./TemplatesDialog"

vi.mock("@/lib/api/templates", () => ({
  listTemplates: vi.fn(),
  saveTemplate: vi.fn(),
  renameTemplate: vi.fn(),
  deleteTemplate: vi.fn(),
  applyTemplate: vi.fn(),
}))
vi.mock("@/lib/toast", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/toast")>()
  return {
    ...mod,
    toast: Object.assign(vi.fn(), {
      error: vi.fn(),
      warning: vi.fn(),
      success: vi.fn(),
    }),
  }
})

const busy = { id: 1, name: "Busy week", meal_count: 5 }
const result = {
  created_plate_ids: [11, 12],
  removed: { plates: [], sessions: [] },
  skipped_occupied: [],
  skipped_unavailable: [],
  skipped_no_slot: [],
  created_overrides: [],
  skipped_overrides: [],
}

function open(
  props: Partial<React.ComponentProps<typeof TemplatesDialog>> = {}
) {
  const onOpenChange = vi.fn()
  renderWithRouter(
    <TemplatesDialog
      open
      onOpenChange={onOpenChange}
      weekStart="2027-01-04"
      weekEmpty={false}
      readOnly={false}
      {...props}
    />
  )
  return { onOpenChange }
}

describe("TemplatesDialog", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    vi.mocked(listTemplates).mockResolvedValue([busy])
  })

  it("weekRange covers seven days", () => {
    expect(weekRange("2027-01-04", "en")).toMatch(/4.*10/)
  })

  it("saves the week on screen under a trimmed name", async () => {
    const user = userEvent.setup()
    vi.mocked(saveTemplate).mockResolvedValue({ ...busy, id: 2, name: "Quick" })
    open()
    await user.type(await screen.findByTestId("template-name"), "  Quick  ")
    await user.click(screen.getByTestId("template-save"))
    await waitFor(() =>
      expect(saveTemplate).toHaveBeenCalledWith({
        name: "Quick",
        source_start: "2027-01-04",
      })
    )
  })

  it("an empty week cannot be saved", async () => {
    open({ weekEmpty: true })
    expect(await screen.findByTestId("template-save")).toBeDisabled()
    expect(screen.getByText("This week has no meals to save.")).toBeVisible()
  })

  it("Apply asks first; Cancel sends nothing", async () => {
    const user = userEvent.setup()
    open()
    await user.click(await screen.findByTestId("template-apply"))
    expect(screen.getByTestId("template-apply-confirm")).toHaveTextContent(
      /Replace all meals for .*4.*10.* with “Busy week”/
    )
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(applyTemplate).not.toHaveBeenCalled()
    expect(await screen.findByTestId("templates-list")).toBeVisible()
  })

  it("Replace week applies once to the week on screen and closes", async () => {
    const user = userEvent.setup()
    let finish: (v: typeof result) => void = () => {}
    vi.mocked(applyTemplate).mockReturnValue(
      new Promise((r) => {
        finish = r
      })
    )
    const { onOpenChange } = open()
    await user.click(await screen.findByTestId("template-apply"))
    const submit = screen.getByTestId("template-apply-submit")
    await user.click(submit)
    await waitFor(() => expect(submit).toBeDisabled())
    await user.click(submit)
    finish(result)
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(applyTemplate).toHaveBeenCalledTimes(1)
    expect(applyTemplate).toHaveBeenCalledWith(1, "2027-01-04")
  })

  it("a No plate conflict names the meal", async () => {
    const user = userEvent.setup()
    vi.mocked(applyTemplate).mockRejectedValue(
      new ApiError(409, "error.plate.cell_unavailable", undefined, {
        date: "2027-01-04",
        day: "Monday",
        slot_id: "3",
        meal: "dinner",
      })
    )
    open()
    await user.click(await screen.findByTestId("template-apply"))
    await user.click(screen.getByTestId("template-apply-submit"))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "Monday dinner is marked No plate. Plan that meal first, then apply the template."
      )
    )
  })

  it("an inactive meal conflict names the day and meal", async () => {
    const user = userEvent.setup()
    vi.mocked(applyTemplate).mockRejectedValue(
      new ApiError(409, "error.template.slot_inactive", undefined, {
        date: "2027-01-05",
        day: "Tuesday",
        slot_id: "4",
        meal: "lunch",
      })
    )
    const { onOpenChange } = open()
    await user.click(await screen.findByTestId("template-apply"))
    await user.click(screen.getByTestId("template-apply-submit"))
    await waitFor(() =>
      expect(toast.error).toHaveBeenCalledWith(
        "The template uses a meal that is not active on Tuesday (lunch). Turn the meal on in Settings, then apply."
      )
    )
    expect(onOpenChange).not.toHaveBeenCalledWith(false)
  })

  it("a read-only week cannot apply", async () => {
    open({ readOnly: true })
    expect(await screen.findByTestId("template-apply")).toBeDisabled()
  })

  it("renames and deletes after confirming", async () => {
    const user = userEvent.setup()
    vi.mocked(renameTemplate).mockResolvedValue({ ...busy, name: "Calm" })
    vi.mocked(deleteTemplate).mockResolvedValue(undefined)
    open()
    await user.click(await screen.findByTestId("template-rename"))
    const input = screen.getByTestId("template-rename-input")
    await user.clear(input)
    await user.type(input, "Calm{Enter}")
    await waitFor(() => expect(renameTemplate).toHaveBeenCalledWith(1, "Calm"))

    await user.click(await screen.findByTestId("template-delete"))
    expect(screen.getByText(/Delete the template “Busy week”/)).toBeVisible()
    await user.click(screen.getByTestId("template-delete-submit"))
    await waitFor(() => expect(deleteTemplate).toHaveBeenCalledWith(1))
  })

  it("shows when there are no templates", async () => {
    vi.mocked(listTemplates).mockResolvedValue([])
    open()
    expect(await screen.findByTestId("templates-empty")).toHaveTextContent(
      "No templates yet."
    )
    expect(
      within(screen.getByTestId("templates-dialog")).queryByTestId(
        "template-row"
      )
    ).toBeNull()
  })
})
