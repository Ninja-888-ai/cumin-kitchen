import { LayoutTemplate } from "lucide-react"
import { useId, useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import type { WeekTemplate } from "@/lib/api/templates"
import { weekRange } from "@/lib/plan/week-range"
import { useApplyResultToasts } from "@/lib/queries/presets"
import {
  useApplyTemplate,
  useDeleteTemplate,
  useRenameTemplate,
  useSaveTemplate,
  useTemplates,
} from "@/lib/queries/templates"

interface TemplatesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** First day of the week on screen: saved from, and replaced by Apply. */
  weekStart: string
  /** The week on screen has no plates: Save is off. */
  weekEmpty: boolean
  readOnly: boolean
}

/** Week templates (docs/design/templates.md): save the week on screen under
 *  a name, list, rename, delete, and apply one, which asks first and then
 *  replaces the whole week (Undo in the toast). */
export function TemplatesDialog({
  open,
  onOpenChange,
  weekStart,
  weekEmpty,
  readOnly,
}: TemplatesDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="bg-panel text-ink"
        data-testid="templates-dialog"
      >
        {open && (
          <DialogBody
            key={weekStart}
            weekStart={weekStart}
            weekEmpty={weekEmpty}
            readOnly={readOnly}
            onClose={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}

type Step =
  | { kind: "list" }
  | { kind: "apply"; template: WeekTemplate }
  | { kind: "delete"; template: WeekTemplate }

function DialogBody({
  weekStart,
  weekEmpty,
  readOnly,
  onClose,
}: {
  weekStart: string
  weekEmpty: boolean
  readOnly: boolean
  onClose: () => void
}) {
  const { t, i18n } = useTranslation()
  const [step, setStep] = useState<Step>({ kind: "list" })
  const range = weekRange(weekStart, i18n.language)

  if (step.kind === "apply") {
    return (
      <ApplyStep
        template={step.template}
        weekStart={weekStart}
        range={range}
        onBack={() => setStep({ kind: "list" })}
        onDone={onClose}
      />
    )
  }
  if (step.kind === "delete") {
    return (
      <DeleteStep
        template={step.template}
        onBack={() => setStep({ kind: "list" })}
      />
    )
  }
  return (
    <>
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-h3">
          <LayoutTemplate className="size-4" strokeWidth={1.5} aria-hidden />
          {t("plan.templates.title")}
        </DialogTitle>
        <DialogDescription className="text-small text-ink-muted">
          {t("plan.templates.body")}
        </DialogDescription>
      </DialogHeader>
      <SaveForm weekStart={weekStart} disabled={weekEmpty} range={range} />
      <TemplateList
        readOnly={readOnly}
        onApply={(template) => setStep({ kind: "apply", template })}
        onDelete={(template) => setStep({ kind: "delete", template })}
      />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          {t("common.close")}
        </Button>
      </DialogFooter>
    </>
  )
}

function SaveForm({
  weekStart,
  disabled,
  range,
}: {
  weekStart: string
  disabled: boolean
  range: string
}) {
  const { t } = useTranslation()
  const id = useId()
  const [name, setName] = useState("")
  const save = useSaveTemplate()
  const blank = name.trim() === ""

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (blank || disabled || save.isPending) return
    save.mutate(
      { name: name.trim(), source_start: weekStart },
      { onSuccess: () => setName("") }
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-small text-ink-muted">
        {t("plan.templates.save_label", { range })}
      </label>
      <div className="flex gap-2">
        <Input
          id={id}
          value={name}
          maxLength={80}
          onChange={(e) => setName(e.target.value)}
          placeholder={t("plan.templates.name_placeholder")}
          disabled={disabled}
          className="pointer-coarse:h-11"
          data-testid="template-name"
        />
        <Button
          type="submit"
          disabled={disabled || blank || save.isPending}
          data-testid="template-save"
        >
          {t("plan.templates.save")}
        </Button>
      </div>
      {disabled && (
        <p className="text-small text-ink-muted">
          {t("plan.templates.save_empty")}
        </p>
      )}
    </form>
  )
}

function TemplateList({
  readOnly,
  onApply,
  onDelete,
}: {
  readOnly: boolean
  onApply: (t: WeekTemplate) => void
  onDelete: (t: WeekTemplate) => void
}) {
  const { t } = useTranslation()
  const templates = useTemplates()
  const [editing, setEditing] = useState<number | null>(null)

  if (templates.isPending) {
    return <p className="text-small text-ink-muted">{t("common.loading")}</p>
  }
  if (templates.isError) {
    return <p className="text-small text-ink-muted">{t("error.server")}</p>
  }
  if (templates.data.length === 0) {
    return (
      <p className="text-small text-ink-muted" data-testid="templates-empty">
        {t("plan.templates.none")}
      </p>
    )
  }
  return (
    <ul
      className="flex flex-col divide-y divide-line"
      data-testid="templates-list"
    >
      {templates.data.map((tpl) =>
        editing === tpl.id ? (
          <RenameRow
            key={tpl.id}
            template={tpl}
            onDone={() => setEditing(null)}
          />
        ) : (
          <li
            key={tpl.id}
            className="flex min-h-11 items-center gap-2 py-1"
            data-testid="template-row"
          >
            <span className="min-w-0 flex-1 truncate text-body">
              {tpl.name}
              <span className="ml-2 text-small text-ink-muted">
                {t("plan.templates.meal_count", { count: tpl.meal_count })}
              </span>
            </span>
            <Button
              size="sm"
              disabled={readOnly}
              onClick={() => onApply(tpl)}
              data-testid="template-apply"
            >
              {t("plan.templates.apply")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setEditing(tpl.id)}
              data-testid="template-rename"
            >
              {t("plan.templates.rename")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onDelete(tpl)}
              data-testid="template-delete"
            >
              {t("common.delete")}
            </Button>
          </li>
        )
      )}
    </ul>
  )
}

function RenameRow({
  template,
  onDone,
}: {
  template: WeekTemplate
  onDone: () => void
}) {
  const { t } = useTranslation()
  const [name, setName] = useState(template.name)
  const rename = useRenameTemplate()
  const blank = name.trim() === ""

  function submit(e: React.FormEvent) {
    e.preventDefault()
    if (blank || rename.isPending) return
    if (name.trim() === template.name) return onDone()
    rename.mutate({ id: template.id, name: name.trim() }, { onSuccess: onDone })
  }

  return (
    <li className="py-1">
      <form onSubmit={submit} className="flex gap-2">
        <Input
          value={name}
          maxLength={80}
          autoFocus
          aria-label={t("plan.templates.rename")}
          onChange={(e) => setName(e.target.value)}
          className="pointer-coarse:h-11"
          data-testid="template-rename-input"
        />
        <Button type="submit" size="sm" disabled={blank || rename.isPending}>
          {t("common.save")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onDone}>
          {t("common.cancel")}
        </Button>
      </form>
    </li>
  )
}

function ApplyStep({
  template,
  weekStart,
  range,
  onBack,
  onDone,
}: {
  template: WeekTemplate
  weekStart: string
  range: string
  onBack: () => void
  onDone: () => void
}) {
  const { t } = useTranslation()
  const apply = useApplyTemplate()
  const showResult = useApplyResultToasts()

  function submit() {
    if (apply.isPending) return
    apply.mutate(
      { id: template.id, start: weekStart },
      {
        onSuccess: (result) => {
          showResult(result)
          onDone()
        },
      }
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-h3">
          {t("plan.templates.apply_title")}
        </DialogTitle>
        <DialogDescription
          className="text-body text-ink"
          data-testid="template-apply-confirm"
        >
          {t("plan.templates.apply_body", { range, name: template.name })}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t("common.cancel")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          onClick={submit}
          disabled={apply.isPending}
          data-testid="template-apply-submit"
        >
          {t("plan.templates.apply_submit")}
        </Button>
      </DialogFooter>
    </>
  )
}

function DeleteStep({
  template,
  onBack,
}: {
  template: WeekTemplate
  onBack: () => void
}) {
  const { t } = useTranslation()
  const del = useDeleteTemplate()
  return (
    <>
      <DialogHeader>
        <DialogTitle className="text-h3">
          {t("plan.templates.delete_title")}
        </DialogTitle>
        <DialogDescription className="text-body text-ink">
          {t("plan.templates.delete_body", { name: template.name })}
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onBack}>
          {t("common.cancel")}
        </Button>
        <Button
          type="button"
          variant="destructive"
          disabled={del.isPending}
          onClick={() => del.mutate(template.id, { onSuccess: onBack })}
          data-testid="template-delete-submit"
        >
          {t("common.delete")}
        </Button>
      </DialogFooter>
    </>
  )
}
