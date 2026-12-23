import {
  Link,
  useCanGoBack,
  useNavigate,
  useRouter,
} from "@tanstack/react-router"
import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import type { Food } from "@/lib/api/foods"
import { useFood, useScaled } from "@/lib/queries/foods"

import { CookMode } from "./CookMode"

function stepsOf(food: Food): string[] {
  if (food.kind !== "composed") return []
  return [...(food.instructions ?? [])]
    .sort((a, b) => a.step_number - b.step_number)
    .map((s) => s.text)
}

function CookShell({ message }: { message?: string }) {
  const { t } = useTranslation()
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col gap-4 bg-ground px-4 py-6 md:px-8"
    >
      {message ? (
        <>
          <p className="text-h3 text-ink">{message}</p>
          <Button asChild className="h-11 self-start px-4">
            <Link to="/recipes">{t("recipe_detail.back")}</Link>
          </Button>
        </>
      ) : (
        <div
          role="status"
          aria-label={t("cook.loading")}
          className="flex flex-col gap-4"
        >
          <div className="h-10 w-2/3 animate-pulse rounded-cell bg-panel-sunken" />
          <div className="h-11 w-1/2 animate-pulse rounded-cell bg-panel-sunken" />
          <div className="h-56 w-full animate-pulse rounded-cell bg-panel-sunken" />
        </div>
      )}
    </main>
  )
}

/**
 * `/recipes/$id/cook?portions=`: cook mode, opened from Today (with the
 * portions of the batch) or from the recipe. The stepper is local and nothing
 * is written. Close goes back to where cooking started.
 */
export function CookRecipePage({
  id,
  portions: initial,
}: {
  id: number
  portions?: number
}) {
  const { t } = useTranslation()
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const navigate = useNavigate()
  const food = useFood(id)
  const [chosen, setChosen] = useState<number | null>(initial ?? null)
  const reference =
    food.data?.kind === "composed" ? (food.data.reference_portions ?? 1) : 1
  const portions = chosen ?? reference
  const scaled = useScaled(food.data?.kind === "composed" ? id : 0, portions)

  if (food.isError || (food.data && food.data.kind !== "composed")) {
    return <CookShell message={t("cook.recipe_missing")} />
  }
  if (!food.data) return <CookShell />

  function close() {
    if (canGoBack) router.history.back()
    else void navigate({ to: "/recipes/$id", params: { id: String(id) } })
  }

  return (
    <CookMode
      name={food.data.name}
      steps={stepsOf(food.data)}
      ingredients={scaled.data?.ingredients}
      portions={portions}
      onPortionsChange={setChosen}
      onClose={close}
    />
  )
}
