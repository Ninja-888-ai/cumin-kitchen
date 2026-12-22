import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"

import {
  addPlateComponent,
  createPlate,
  deletePlate,
  deletePlateComponent,
  updatePlate,
  updatePlateComponent,
  type ComponentInput,
  type CreatePlateInput,
  type UpdatePlateComponentInput,
  type UpdatePlateInput,
} from "@/lib/api/plates"
import type { Undo } from "@/lib/api/meal"
import { restorePlan } from "@/lib/api/plan"
import { toastError } from "@/lib/toast"

import { invalidatePlanViews, useRevertUndo } from "./plan"

// ── Plate mutations for the new screens (§3.1) ───────────────────────
// Each invalidates exactly the plan views (planKeys, todayKeys, shoppingKeys).

export function useCreatePlate() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: (input: CreatePlateInput) => createPlate(input),
    onSuccess: () => invalidatePlanViews(qc),
    onError: (err) => toastError(err, t),
  })
}

/** Replace a meal from Add to plan: deletes it, then creates the new plate
 *  in its cell. If the create fails, the old meal is restored, so the
 *  cell is never left empty by a failed replace. */
export function useReplacePlate() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: async ({
      plateId,
      input,
    }: {
      plateId: number
      input: CreatePlateInput
    }) => {
      const { removed } = await deletePlate(plateId)
      try {
        return await createPlate(input)
      } catch (err) {
        await restorePlan(removed)
        throw err
      }
    },
    onSuccess: () => invalidatePlanViews(qc),
    onError: (err) => {
      void invalidatePlanViews(qc)
      toastError(err, t)
    },
  })
}

/** Move (date, slot), eaters and note. */
export function useUpdatePlate() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UpdatePlateInput }) =>
      updatePlate(id, input),
    onSuccess: () => invalidatePlanViews(qc),
    onError: (err) => toastError(err, t),
  })
}

/** Deletes the plate and offers Undo through the revert token. */
export function useDeletePlate() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const offerRevert = useRevertUndo()
  return useMutation({
    mutationFn: (id: number) => deletePlate(id),
    onSuccess: (res) => {
      offerRevert(res.undo, t("plan.undo.plate_removed"))
      return invalidatePlanViews(qc)
    },
    onError: (err) => toastError(err, t),
  })
}

export function useAddComponent() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const offerRevert = useRevertUndo()
  return useMutation({
    mutationFn: ({
      plateId,
      input,
    }: {
      plateId: number
      input: ComponentInput
    }) => addPlateComponent(plateId, input),
    onSuccess: (res) => {
      offerRevert(res.undo, t("plan.meal.undo.component_added"))
      return invalidatePlanViews(qc)
    },
    onError: (err) => toastError(err, t),
  })
}

/** Adds several foods to one plate, in order, with one Undo for all of them.
 *  When one fails, the ones before it stay (`onSaved` named each) and keep
 *  their Undo. */
export function useAddComponents() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const offerRevert = useRevertUndo()
  return useMutation({
    mutationFn: async ({
      plateId,
      inputs,
      onSaved,
    }: {
      plateId: number
      inputs: ComponentInput[]
      onSaved?: (input: ComponentInput) => void
    }) => {
      const undos: Undo[] = []
      try {
        for (const input of inputs) {
          const res = await addPlateComponent(plateId, input)
          if (res.undo) undos.unshift(res.undo)
          onSaved?.(input)
        }
      } finally {
        offerRevert(
          undos,
          t("plan.meal.undo.components_added", { count: undos.length })
        )
      }
    },
    onError: (err) => toastError(err, t),
    onSettled: () => invalidatePlanViews(qc),
  })
}

/** Swap (`food_id`) or quantity (`portions` | `amount` + `unit`). */
export function useUpdateComponent() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const offerRevert = useRevertUndo()
  return useMutation({
    mutationFn: ({
      plateId,
      componentId,
      input,
    }: {
      plateId: number
      componentId: number
      input: UpdatePlateComponentInput
    }) => updatePlateComponent(plateId, componentId, input),
    onSuccess: (res) => {
      offerRevert(res.undo, t("plan.meal.undo.component_changed"))
      return invalidatePlanViews(qc)
    },
    onError: (err) => toastError(err, t),
  })
}

export function useRemoveComponent() {
  const qc = useQueryClient()
  const { t } = useTranslation()
  const offerRevert = useRevertUndo()
  return useMutation({
    mutationFn: ({
      plateId,
      componentId,
    }: {
      plateId: number
      componentId: number
    }) => deletePlateComponent(plateId, componentId),
    onSuccess: (res) => {
      offerRevert(res.undo, t("plan.meal.undo.component_removed"))
      return invalidatePlanViews(qc)
    },
    onError: (err) => toastError(err, t),
  })
}
