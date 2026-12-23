import { useState, type FormEvent } from "react"
import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { Loader2, Search, Sparkles, X } from "lucide-react"

import { useIsPhone } from "@/components/plan/use-is-phone"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError } from "@/lib/api/client"
import {
  usePhotoOptions,
  usePickPhoto,
  useSuggestPhotoWords,
} from "@/lib/queries/images"
import { useSettingItems } from "@/lib/queries/settings"
import { toast } from "@/lib/toast"
import { cn } from "@/lib/utils"

type PhotoFinderProps = {
  recipe: { id: number; name: string }
  open: boolean
  onOpenChange: (open: boolean) => void
  onSaved?: (path: string) => void
  /** Links to the editor, where the user adds a photo of their own. */
  ownPhotoLink?: boolean
}

/** Find photo: up to five free photos for the recipe. The user taps one and
 *  saves it, tries other words, or closes the sheet and keeps what is there. */
export function PhotoFinder({ open, onOpenChange, ...body }: PhotoFinderProps) {
  const { t } = useTranslation()
  const phone = useIsPhone()
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={phone ? "bottom" : "right"}
        showCloseButton={false}
        className={cn(
          "flex flex-col gap-0 bg-panel p-0 text-ink shadow-sheet",
          phone
            ? "max-h-[90dvh] rounded-t-sheet"
            : "w-full sm:max-w-md md:max-w-md"
        )}
        data-testid="photo-finder"
      >
        <SheetClose asChild>
          <Button
            type="button"
            variant="ghost"
            className="absolute top-3 right-3 size-11 md:pointer-fine:size-8"
            aria-label={t("common.close")}
          >
            <X strokeWidth={1.5} aria-hidden />
          </Button>
        </SheetClose>
        <SheetHeader className="px-4 pt-5 pr-14 pb-3 md:px-6">
          <SheetTitle className="font-heading text-h2 font-normal text-ink">
            {t("photo_finder.title")}
          </SheetTitle>
          <SheetDescription className="text-small text-ink-muted">
            {t("photo_finder.description", { name: body.recipe.name })}
          </SheetDescription>
        </SheetHeader>
        <PhotoFinderBody {...body} onDone={() => onOpenChange(false)} />
      </SheetContent>
    </Sheet>
  )
}

/** Mounted only while the sheet is open, so nothing is searched before. */
function PhotoFinderBody({
  recipe,
  onSaved,
  ownPhotoLink,
  onDone,
}: Omit<PhotoFinderProps, "open" | "onOpenChange"> & { onDone: () => void }) {
  const { t } = useTranslation()
  const [query, setQuery] = useState("") // "" searches the recipe's name
  const [typed, setTyped] = useState<string | null>(null)
  const [picked, setPicked] = useState<string | null>(null)
  const options = usePhotoOptions(recipe.id, query)
  const words = useSuggestPhotoWords()
  const pick = usePickPhoto()
  const assistant = Boolean(useSettingItems().data?.["ai.provider"]?.value)

  const field = typed ?? options.data?.query ?? query
  const photos = options.data?.photos ?? []

  function search(next: string) {
    setPicked(null)
    setTyped(next)
    if (next === query) void options.refetch()
    else setQuery(next)
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    // The editor around the field is a form too.
    e.stopPropagation()
    if (field.trim()) search(field.trim())
  }

  function save() {
    if (!picked) return
    pick.mutate(
      { id: recipe.id, ref: picked },
      {
        onSuccess: ({ image_path }) => {
          toast.success(t("photo_finder.saved"))
          onSaved?.(image_path)
          onDone()
        },
      }
    )
  }

  return (
    <>
      <form onSubmit={submit} className="flex gap-2 px-4 pb-4 md:px-6">
        <Input
          value={field}
          onChange={(e) => setTyped(e.target.value)}
          maxLength={100}
          aria-label={t("photo_finder.search_label")}
          className="max-md:h-11"
          data-testid="photo-query"
        />
        <Button
          type="submit"
          variant="outline"
          className="max-md:min-h-11"
          disabled={!field.trim() || options.isFetching}
        >
          <Search data-icon="inline-start" strokeWidth={1.5} aria-hidden />
          {t("photo_finder.search")}
        </Button>
      </form>
      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pt-1 pb-4 md:px-6">
        {assistant && (
          <div className="flex flex-wrap items-center gap-2" aria-live="polite">
            {words.data?.words.map((w) => (
              <Button
                key={w}
                type="button"
                variant="outline"
                className="min-h-11 md:pointer-fine:min-h-8"
                aria-pressed={query === w}
                onClick={() => search(w)}
              >
                {w}
              </Button>
            ))}
            {!words.data && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 md:pointer-fine:min-h-8"
                disabled={words.isPending}
                onClick={() => words.mutate(recipe.id)}
                data-testid="photo-suggest"
              >
                {words.isPending ? (
                  <Loader2
                    data-icon="inline-start"
                    className="animate-spin"
                    aria-hidden
                  />
                ) : (
                  <Sparkles
                    data-icon="inline-start"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                )}
                {t(
                  words.isPending
                    ? "photo_finder.suggesting"
                    : "photo_finder.suggest"
                )}
              </Button>
            )}
            {words.isError && (
              <p role="alert" className="text-small text-ink-muted">
                {t("photo_finder.suggest_error")}
              </p>
            )}
            {words.data?.words.length === 0 && (
              <p className="text-small text-ink-muted">
                {t("photo_finder.suggest_none")}
              </p>
            )}
          </div>
        )}

        {options.isFetching ? (
          <div className="flex flex-col gap-3" data-testid="photo-loading">
            <p role="status" className="text-small text-ink-muted">
              {t("photo_finder.searching")}
            </p>
            <div className="grid grid-cols-2 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="aspect-[4/3] w-full rounded-lg" />
              ))}
            </div>
          </div>
        ) : options.isError ? (
          <div role="alert" className="flex flex-col items-start gap-3">
            <p className="text-body text-ink">
              {t(
                options.error instanceof ApiError
                  ? options.error.messageKey
                  : "error.server"
              )}
            </p>
            <Button
              type="button"
              variant="outline"
              className="min-h-11 md:pointer-fine:min-h-8"
              onClick={() => void options.refetch()}
            >
              {t("common.retry")}
            </Button>
          </div>
        ) : photos.length === 0 ? (
          <div data-testid="photo-empty">
            <h3 className="text-h3 font-semibold text-ink">
              {t("photo_finder.empty_title")}
            </h3>
            <p className="text-body text-ink-muted">
              {t("photo_finder.empty_body")}
            </p>
          </div>
        ) : (
          <>
            <fieldset>
              <legend className="sr-only">{t("photo_finder.options")}</legend>
              <div className="grid grid-cols-2 gap-3">
                {photos.map((p) => {
                  const author = p.author || t("photo_finder.unknown_author")
                  return (
                    <label
                      key={p.ref}
                      className="relative flex min-w-0 cursor-pointer flex-col gap-1"
                      data-testid="photo-option"
                    >
                      <input
                        type="radio"
                        name="photo-option"
                        checked={picked === p.ref}
                        onChange={() => setPicked(p.ref)}
                        aria-label={t("photo_finder.option", {
                          author,
                          license: p.license,
                        })}
                        className="peer sr-only"
                      />
                      <img
                        src={p.thumb_url}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="aspect-[4/3] w-full rounded-lg border border-line bg-line object-cover peer-checked:outline-3 peer-checked:outline-offset-2 peer-checked:outline-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent"
                      />
                      <span className="truncate text-caption text-ink-muted">
                        {author}
                      </span>
                      <span className="truncate text-caption text-ink-muted">
                        {p.license}
                      </span>
                    </label>
                  )
                })}
              </div>
            </fieldset>
            <p className="text-small text-ink-muted">
              {t("photo_finder.none_good")}
            </p>
          </>
        )}
      </div>
      <SheetFooter className="flex-row items-center justify-between gap-3 border-t border-line px-4 py-3 md:px-6">
        {ownPhotoLink ? (
          <Button asChild variant="ghost" className="max-md:min-h-11">
            <Link to="/recipes/$id/edit" params={{ id: String(recipe.id) }}>
              {t("photo_finder.own")}
            </Link>
          </Button>
        ) : (
          <span />
        )}
        <Button
          type="button"
          className="max-md:min-h-11"
          disabled={!picked || pick.isPending}
          onClick={save}
          data-testid="photo-save"
        >
          {t(pick.isPending ? "photo_finder.saving" : "photo_finder.save")}
        </Button>
      </SheetFooter>
    </>
  )
}
