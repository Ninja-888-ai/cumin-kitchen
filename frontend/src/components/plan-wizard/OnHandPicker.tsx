import { Plus, X } from "lucide-react"
import { useDeferredValue, useId, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useFoods } from "@/lib/queries/foods"

export interface OnHandItem {
  id: number
  name: string
}

/** The backend's limit (planning.MaxOnHand). */
export const MAX_ON_HAND = 50

interface OnHandPickerProps {
  items: OnHandItem[]
  onChange: (next: OnHandItem[]) => void
}

/** "Already on hand" (Cumin Kitchen): ingredients the household has this
 *  week. The plan prefers recipes that use them; nothing is saved. */
export function OnHandPicker({ items, onChange }: OnHandPickerProps) {
  const { t } = useTranslation()
  const labelId = useId()
  const [search, setSearch] = useState("")
  const query = useDeferredValue(search.trim())
  const found = useFoods(
    { kind: "leaf", search: query, limit: 8 },
    { staleTime: 30_000 }
  )
  const picked = new Set(items.map((i) => i.id))
  const matches = (found.data?.items ?? []).filter((f) => !picked.has(f.id))
  const full = items.length >= MAX_ON_HAND

  return (
    <div className="flex flex-col gap-3" role="group" aria-labelledby={labelId}>
      <div className="flex flex-col gap-0.5">
        <span id={labelId} className="text-body font-semibold text-ink">
          {t("plan.wizard.special.on_hand")}
        </span>
        <p className="text-small text-ink-muted">
          {t("plan.wizard.special.on_hand_hint")}
        </p>
      </div>
      {items.length > 0 && (
        <ul className="flex flex-wrap gap-2" data-testid="wizard-on-hand">
          {items.map((i) => (
            <li
              key={i.id}
              className="flex items-center gap-1 rounded-cell border border-line bg-panel py-0.5 pr-0.5 pl-2 text-body text-ink"
            >
              {i.name}
              <button
                type="button"
                onClick={() => onChange(items.filter((x) => x.id !== i.id))}
                className="flex size-6 items-center justify-center rounded-cell text-ink-muted hover:text-danger pointer-coarse:size-11"
                aria-label={t("plan.wizard.special.on_hand_remove", {
                  name: i.name,
                })}
              >
                <X className="size-4" strokeWidth={1.5} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {!full && (
        <Input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={t("plan.wizard.special.on_hand_search")}
          aria-label={t("plan.wizard.special.on_hand_search")}
          className="max-w-xs bg-panel pointer-coarse:h-11"
          data-testid="wizard-on-hand-search"
        />
      )}
      {!full &&
        query !== "" &&
        (matches.length === 0 ? (
          !found.isPending && (
            <p className="text-small text-ink-muted">
              {t("plan.wizard.special.on_hand_no_match")}
            </p>
          )
        ) : (
          <ul className="flex flex-wrap gap-2">
            {matches.map((f) => (
              <li key={f.id}>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    onChange([...items, { id: f.id, name: f.name }])
                    setSearch("")
                  }}
                  aria-label={t("plan.wizard.special.on_hand_add", {
                    name: f.name,
                  })}
                  className="pointer-coarse:h-11"
                >
                  <Plus
                    data-icon="inline-start"
                    strokeWidth={1.5}
                    aria-hidden
                  />
                  {f.name}
                </Button>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}
