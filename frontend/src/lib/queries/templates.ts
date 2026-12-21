import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import { ApiError } from "@/lib/api/client"
import {
  applyTemplate,
  deleteTemplate,
  listTemplates,
  renameTemplate,
  saveTemplate,
} from "@/lib/api/templates"
import { toast, toastError } from "@/lib/toast"

import { templateKeys } from "./keys"
import { invalidatePlanViews } from "./plan"

export function useTemplates(enabled = true) {
  return useQuery({
    queryKey: templateKeys.all,
    queryFn: listTemplates,
    enabled,
  })
}

/** Shows a template error; a No plate or slot conflict names the meal. */
function useTemplateError() {
  const { t } = useTranslation()
  return (err: unknown) => {
    if (
      err instanceof ApiError &&
      (err.messageKey === "error.plate.cell_unavailable" ||
        err.messageKey === "error.template.slot_inactive") &&
      err.params?.date
    ) {
      const key =
        err.messageKey === "error.plate.cell_unavailable"
          ? "plan.templates.conflict_no_plate"
          : "plan.templates.conflict_slot"
      toast.error(t(key, err.params))
      return
    }
    toastError(err, t)
  }
}

export function useSaveTemplate() {
  const qc = useQueryClient()
  const onError = useTemplateError()
  return useMutation({
    mutationFn: (input: { name: string; source_start: string }) =>
      saveTemplate(input),
    onSuccess: () => qc.invalidateQueries({ queryKey: templateKeys.all }),
    onError,
  })
}

export function useRenameTemplate() {
  const qc = useQueryClient()
  const onError = useTemplateError()
  return useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      renameTemplate(id, name),
    onSuccess: () => qc.invalidateQueries({ queryKey: templateKeys.all }),
    onError,
  })
}

export function useDeleteTemplate() {
  const qc = useQueryClient()
  const onError = useTemplateError()
  return useMutation({
    mutationFn: (id: number) => deleteTemplate(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: templateKeys.all }),
    onError,
  })
}

export function useApplyTemplate() {
  const qc = useQueryClient()
  const onError = useTemplateError()
  return useMutation({
    mutationFn: ({ id, start }: { id: number; start: string }) =>
      applyTemplate(id, start),
    onSettled: () => {
      void invalidatePlanViews(qc)
    },
    onError,
  })
}
