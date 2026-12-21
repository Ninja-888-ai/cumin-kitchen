/** "4–10 January" for the seven days from `start` (YYYY-MM-DD). */
export function weekRange(start: string, lng: string): string {
  const [y, m, d] = start.split("-").map(Number)
  const from = new Date(y, m - 1, d)
  const to = new Date(y, m - 1, d + 6)
  return new Intl.DateTimeFormat(lng, {
    day: "numeric",
    month: "long",
  }).formatRange(from, to)
}
