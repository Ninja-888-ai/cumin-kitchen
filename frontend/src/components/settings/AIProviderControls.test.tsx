import { screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { TooltipProvider } from "@/components/ui/tooltip"
import { mockSettingsList } from "@/test/fixtures"
import { renderWithRouter } from "@/test/render"

vi.mock("@/lib/api/settings", () => ({
  listSettings: vi.fn(),
  setSetting: vi.fn(),
  clearSetting: vi.fn(),
  listAIModels: vi.fn(),
  getSystemInfo: vi.fn(),
}))

import { ApiError } from "@/lib/api/client"
import { listAIModels, listSettings } from "@/lib/api/settings"

import { AIProviderControls } from "./AIProviderControls"

function renderWithProvider(provider: string, variant?: "wizard") {
  vi.mocked(listSettings).mockResolvedValue(
    mockSettingsList([{ key: "ai.provider", value: provider, source: "db" }])
  )
  return renderWithRouter(
    <TooltipProvider>
      <AIProviderControls variant={variant} />
    </TooltipProvider>
  )
}

const models = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ id: `model-${i}` }))

describe("AIProviderControls key check (plan D17)", () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it.each([
    ["openai", 3, "Key works, 3 models available"],
    ["fake", 1, "Key works, 1 model available"],
    ["anthropic", 4, "Key works, 4 models available"],
  ])("%s shows “%s”", async (provider, count, text) => {
    vi.mocked(listAIModels).mockResolvedValue({
      models: models(count),
      validated: true,
    })
    const user = userEvent.setup()
    renderWithProvider(provider)

    await user.type(await screen.findByTestId("ai-api-key-input"), "sk-test")
    await user.click(screen.getByTestId("ai-test-connection"))

    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it.each([
    [401, "error.settings.invalid_api_key", /Key rejected by the provider/],
    [403, "error.settings.key_not_permitted", /valid but not permitted/],
    [502, "error.settings.provider_unreachable", /Couldn't reach the provider/],
  ])("a %i answer shows its own message", async (status, key, text) => {
    vi.mocked(listAIModels).mockRejectedValue(new ApiError(status, key))
    const user = userEvent.setup()
    renderWithProvider("anthropic")

    await user.type(await screen.findByTestId("ai-api-key-input"), "sk-bad")
    await user.click(screen.getByTestId("ai-test-connection"))

    expect(await screen.findByText(text)).toBeInTheDocument()
  })

  it("Ollama asks for no key and lists the local models", async () => {
    vi.mocked(listAIModels).mockResolvedValue({
      models: models(2),
      validated: true,
    })
    const user = userEvent.setup()
    renderWithProvider("ollama")

    await user.click(await screen.findByTestId("ai-test-connection"))

    expect(screen.queryByTestId("ai-api-key-input")).not.toBeInTheDocument()
    expect(listAIModels).toHaveBeenCalledWith("ollama", undefined)
    expect(
      await screen.findByText("Connected, 2 models installed")
    ).toBeInTheDocument()
    expect(screen.getByText("Check the local model")).toBeInTheDocument()
  })

  it("a key typed for another provider is dropped when Ollama is picked", async () => {
    vi.mocked(listAIModels).mockResolvedValue({
      models: models(1),
      validated: true,
    })
    const user = userEvent.setup()
    renderWithProvider("openai")
    await user.type(await screen.findByTestId("ai-api-key-input"), "sk-test")
    expect(screen.getByTestId("ai-save-api-key")).toBeInTheDocument()

    await user.click(screen.getByTestId("ai-provider-select"))
    await user.click(
      await screen.findByRole("option", {
        name: "Ollama (on the app's computer)",
      })
    )
    expect(screen.queryByTestId("ai-save-api-key")).not.toBeInTheDocument()
    await user.click(screen.getByTestId("ai-test-connection"))
    expect(listAIModels).toHaveBeenCalledWith("ollama", undefined)
  })

  it("the wizard variant keeps every row in one column", async () => {
    renderWithProvider("openai", "wizard")
    const select = await screen.findByTestId("ai-provider-select")
    const row = select.closest(".grid") as HTMLElement
    expect(row.className).toContain("lg:grid-cols-1")
    expect(row.className).not.toContain("lg:grid-cols-[")
  })

  it("in Settings the steps are h4 under the group and show the source", async () => {
    renderWithProvider("openai")
    expect(
      await screen.findByRole("heading", { level: 4, name: "Pick a provider" })
    ).toBeInTheDocument()
    expect(screen.getByText("Database")).toBeInTheDocument()
    expect(screen.getByText(/PLANTRY_SECRET_KEY/)).toBeInTheDocument()
  })

  it("in the wizard the steps are h2 under the step title, without developer details", async () => {
    renderWithProvider("openai", "wizard")
    expect(
      await screen.findByRole("heading", { level: 2, name: "Pick a provider" })
    ).toBeInTheDocument()
    expect(screen.queryAllByRole("heading", { level: 4 })).toHaveLength(0)
    expect(screen.queryByText("Database")).toBeNull()
    expect(screen.queryByTestId("clear-override-ai.provider")).toBeNull()
    expect(screen.queryByText(/PLANTRY_SECRET_KEY/)).toBeNull()
    expect(
      screen.getByText("Your key from the provider. Cumin stores it encrypted.")
    ).toBeInTheDocument()
  })
})
