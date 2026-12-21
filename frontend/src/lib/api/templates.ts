import { apiFetch } from "./client"
import type { ApplyResult } from "./presets"

/** A saved week of meals (no absences, guests or attendance). */
export interface WeekTemplate {
  id: number
  name: string
  meal_count: number
}

export function listTemplates(): Promise<WeekTemplate[]> {
  return apiFetch(`/templates`)
}

export function saveTemplate(input: {
  name: string
  source_start: string
}): Promise<WeekTemplate> {
  return apiFetch(`/templates`, {
    method: "POST",
    body: JSON.stringify(input),
  })
}

export function renameTemplate(
  id: number,
  name: string
): Promise<WeekTemplate> {
  return apiFetch(`/templates/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ name }),
  })
}

export function deleteTemplate(id: number): Promise<void> {
  return apiFetch(`/templates/${id}`, { method: "DELETE" })
}

/** Replaces all seven days from `target_start` with the template. Undo is
 *  the same as copy week's: the result has every created plate and the
 *  full removed week. */
export function applyTemplate(
  id: number,
  target_start: string
): Promise<ApplyResult> {
  return apiFetch(`/templates/${id}/apply`, {
    method: "POST",
    body: JSON.stringify({ target_start, confirm: true }),
  })
}
