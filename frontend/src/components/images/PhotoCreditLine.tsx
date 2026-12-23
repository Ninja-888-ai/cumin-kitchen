import { useTranslation } from "react-i18next"

import { usePhotoCredit } from "@/lib/queries/images"

const link =
  "rounded-sm underline underline-offset-2 hover:text-ink focus-visible:ring-2 focus-visible:ring-accent focus-visible:outline-none"

/** Author and license under a photo from the photo look-up; the free
 *  licenses ask for it. Nothing for the household's own photo. */
export function PhotoCreditLine({ recipeId }: { recipeId: number }) {
  const { t } = useTranslation()
  const credit = usePhotoCredit(recipeId).data?.credit
  if (!credit) return null
  const by = t("photo_finder.credit", {
    author: credit.author || t("photo_finder.unknown_author"),
  })
  return (
    <p
      className="mt-2 text-caption break-words text-ink-muted"
      data-testid="photo-credit"
    >
      {by}
      {", "}
      <CreditLink href={credit.license_url}>{credit.license}</CreditLink>
      {", "}
      <CreditLink href={credit.source_page}>{credit.source}</CreditLink>
    </p>
  )
}

function CreditLink({ href, children }: { href: string; children: string }) {
  const { t } = useTranslation()
  if (!href) return children
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={link}>
      {children}
      <span className="sr-only"> {t("common.opens_new_tab")}</span>
    </a>
  )
}
