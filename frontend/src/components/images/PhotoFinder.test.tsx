import { beforeEach, describe, expect, it, vi } from "vitest"
import { screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"

import { ApiError } from "@/lib/api/client"
import type { PhotoOption } from "@/lib/api/photos"
import { mockSettingsList } from "@/test/fixtures"
import { renderWithRouter } from "@/test/render"

import { PhotoCreditLine } from "./PhotoCreditLine"
import { PhotoFinder } from "./PhotoFinder"

vi.mock("@/lib/api/photos", () => ({
  findPhotos: vi.fn(),
  suggestPhotoWords: vi.fn(),
  pickPhoto: vi.fn(),
  getPhotoCredit: vi.fn(),
}))
vi.mock("@/lib/api/settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/settings")>()),
  listSettings: vi.fn(),
}))

import {
  findPhotos,
  getPhotoCredit,
  pickPhoto,
  suggestPhotoWords,
} from "@/lib/api/photos"
import { listSettings } from "@/lib/api/settings"

const photo = (n: number, author = `Author ${n}`): PhotoOption => ({
  source: "Wikimedia Commons",
  source_page: `https://commons.wikimedia.org/wiki/File:${n}.jpg`,
  title: `Photo ${n}`,
  ref: `commons:File:${n}.jpg`,
  author,
  license: "CC BY 4.0",
  license_url: "https://creativecommons.org/licenses/by/4.0",
  thumb_url: `https://upload.wikimedia.org/${n}.jpg`,
})

function settings(provider: string) {
  vi.mocked(listSettings).mockResolvedValue(
    mockSettingsList([{ key: "ai.provider", value: provider, source: "db" }])
  )
}

const onOpenChange = vi.fn()
const onSaved = vi.fn()

async function openFinder() {
  await renderWithRouter(
    <PhotoFinder
      recipe={{ id: 7, name: "Lentil soup (Ann's)" }}
      open
      onOpenChange={onOpenChange}
      onSaved={onSaved}
      ownPhotoLink
    />
  )
  return userEvent.setup()
}

describe("PhotoFinder", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    settings("ollama")
    vi.mocked(findPhotos).mockImplementation((_id, q) =>
      Promise.resolve({
        query: q || "Lentil soup",
        photos: [photo(1), photo(2, "")],
      })
    )
  })

  it("searches the recipe's name and saves the tapped photo", async () => {
    vi.mocked(pickPhoto).mockResolvedValue({ image_path: "foods/7.jpg" })
    const user = await openFinder()

    expect(await screen.findAllByTestId("photo-option")).toHaveLength(2)
    expect(findPhotos).toHaveBeenCalledWith(7, "")
    expect(screen.getByTestId("photo-query")).toHaveValue("Lentil soup")
    expect(screen.getByTestId("photo-save")).toBeDisabled()

    await user.click(
      screen.getByRole("radio", {
        name: "Photo by unknown author, CC BY 4.0",
      })
    )
    expect(pickPhoto).not.toHaveBeenCalled()
    await user.click(screen.getByTestId("photo-save"))

    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(pickPhoto).toHaveBeenCalledWith(7, "commons:File:2.jpg")
    expect(onSaved).toHaveBeenCalledWith("foods/7.jpg")
  })

  it("stays open when saving fails", async () => {
    vi.mocked(pickPhoto).mockRejectedValue(
      new ApiError(502, "error.photo.source_failed")
    )
    const user = await openFinder()
    await user.click((await screen.findAllByRole("radio"))[0])
    await user.click(screen.getByTestId("photo-save"))
    await waitFor(() => expect(screen.getByTestId("photo-save")).toBeEnabled())
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it("searches other words and forgets the tapped photo", async () => {
    const user = await openFinder()
    await user.click((await screen.findAllByRole("radio"))[0])
    const field = screen.getByTestId("photo-query")
    await user.clear(field)
    await user.type(field, " red dal {Enter}")

    await waitFor(() => expect(findPhotos).toHaveBeenCalledWith(7, "red dal"))
    await screen.findAllByTestId("photo-option")
    expect(field).toHaveValue("red dal")
    expect(screen.getByTestId("photo-save")).toBeDisabled()
  })

  it("does not submit a form around it", async () => {
    const onSubmit = vi.fn((e: React.FormEvent) => e.preventDefault())
    await renderWithRouter(
      <form onSubmit={onSubmit}>
        <PhotoFinder
          recipe={{ id: 7, name: "Dal" }}
          open
          onOpenChange={onOpenChange}
        />
      </form>
    )
    await screen.findAllByTestId("photo-option")
    await userEvent.type(screen.getByTestId("photo-query"), " rice{Enter}")
    await waitFor(() =>
      expect(findPhotos).toHaveBeenCalledWith(7, "Lentil soup rice")
    )
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it("offers the assistant's words", async () => {
    vi.mocked(suggestPhotoWords).mockResolvedValue({
      words: ["dal", "lentil stew"],
    })
    const user = await openFinder()
    await user.click(await screen.findByTestId("photo-suggest"))
    await user.click(await screen.findByRole("button", { name: "dal" }))
    await waitFor(() => expect(findPhotos).toHaveBeenCalledWith(7, "dal"))
    expect(screen.getByRole("button", { name: "dal" })).toHaveAttribute(
      "aria-pressed",
      "true"
    )
  })

  it("says so when the assistant does not answer", async () => {
    vi.mocked(suggestPhotoWords).mockRejectedValue(
      new ApiError(502, "error.ai.provider_error")
    )
    const user = await openFinder()
    await user.click(await screen.findByTestId("photo-suggest"))
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The assistant did not answer. Type other words yourself."
    )
  })

  it("works without an assistant", async () => {
    settings("")
    await openFinder()
    await screen.findAllByTestId("photo-option")
    await waitFor(() => expect(listSettings).toHaveBeenCalled())
    expect(screen.queryByTestId("photo-suggest")).not.toBeInTheDocument()
  })

  it("explains an empty result and a failed search", async () => {
    vi.mocked(findPhotos).mockResolvedValueOnce({ query: "x", photos: [] })
    const user = await openFinder()
    expect(await screen.findByTestId("photo-empty")).toBeInTheDocument()

    vi.mocked(findPhotos).mockRejectedValueOnce(
      new ApiError(502, "error.photo.source_failed")
    )
    await user.type(screen.getByTestId("photo-query"), "y{Enter}")
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The photo library is busy."
    )
    await user.click(screen.getByRole("button", { name: "Try again" }))
    expect(await screen.findAllByTestId("photo-option")).toHaveLength(2)
  })
})

describe("PhotoCreditLine", () => {
  beforeEach(() => vi.clearAllMocks())

  it("names the author and links the license and the source", async () => {
    vi.mocked(getPhotoCredit).mockResolvedValue({ credit: photo(1) })
    await renderWithRouter(<PhotoCreditLine recipeId={7} />)
    expect(await screen.findByTestId("photo-credit")).toHaveTextContent(
      "Photo: Author 1, CC BY 4.0"
    )
    expect(screen.getByRole("link", { name: /CC BY 4.0/ })).toHaveAttribute(
      "href",
      "https://creativecommons.org/licenses/by/4.0"
    )
    expect(
      screen.getByRole("link", { name: /Wikimedia Commons/ })
    ).toHaveAttribute("href", "https://commons.wikimedia.org/wiki/File:1.jpg")
  })

  it("shows plain text without links and nothing for an own photo", async () => {
    vi.mocked(getPhotoCredit).mockResolvedValue({
      credit: { ...photo(1, ""), license_url: "", source_page: "" },
    })
    const { unmount } = await renderWithRouter(<PhotoCreditLine recipeId={7} />)
    expect(await screen.findByTestId("photo-credit")).toHaveTextContent(
      "Photo: unknown author, CC BY 4.0, Wikimedia Commons"
    )
    expect(screen.queryByRole("link")).not.toBeInTheDocument()
    unmount()

    vi.mocked(getPhotoCredit).mockResolvedValue({ credit: null })
    await renderWithRouter(<PhotoCreditLine recipeId={8} />)
    await waitFor(() => expect(getPhotoCredit).toHaveBeenCalledWith(8))
    expect(screen.queryByTestId("photo-credit")).not.toBeInTheDocument()
  })
})
