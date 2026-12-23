import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import { setFoodFavorite } from "@/lib/api/foods"
import { foodKeys } from "@/lib/queries/keys"
import { invalidatePlanViews, UNDO_MS } from "@/lib/queries/plan"
import { toast, toastError } from "@/lib/toast"

interface FavoriteChange {
  foodId: number
  favorite: boolean
}

/**
 * The tile's quick action (D12): the recipe's favourite. The change says what
 * it did in a toast with Undo, which applies the opposite change.
 */
export function useTileActions() {
  const { t } = useTranslation()
  const qc = useQueryClient()
  const change = useMutation({
    mutationFn: ({ next }: { next: FavoriteChange; undo: boolean }) =>
      setFoodFavorite(next.foodId, next.favorite),
    onSuccess: (_res, { next, undo }) => {
      void invalidatePlanViews(qc)
      void qc.invalidateQueries({ queryKey: foodKeys.all })
      toast(t(next.favorite ? "plan.tile.fav_set" : "plan.tile.fav_unset"), {
        duration: UNDO_MS,
        action: undo
          ? {
              label: t("common.undo"),
              onClick: () =>
                change.mutate({
                  next: { ...next, favorite: !next.favorite },
                  undo: false,
                }),
            }
          : undefined,
      })
    },
    onError: (err) => toastError(err, t),
  })

  return {
    pending: change.isPending,
    setFavorite(foodId: number, favorite: boolean) {
      change.mutate({ next: { foodId, favorite }, undo: true })
    },
  }
}
