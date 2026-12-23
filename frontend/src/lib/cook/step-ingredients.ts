/** An ingredient named in a step, and the other steps that name it too. */
export interface StepIngredient {
  /** Its place in the ingredient list. */
  index: number
  /** 0-based steps that name it, this one included. */
  steps: number[]
}

/** Words that say how or in what form, not which ingredient: they never
 *  identify one on their own ("ground", "leaves", "powder"). */
const GENERIC = new Set(
  (
    "a an and or of the in to for with without fresh freshly dried dry frozen canned tinned raw cooked " +
    "ground whole chopped diced sliced grated crushed minced shredded peeled large medium small " +
    "red green yellow black white brown light dark hot cold sweet extra virgin plain all purpose " +
    "powder seed leaf paste sauce piece clove stick bunch baby unsalted salted low fat free " +
    "optional taste about other more half quarter baking"
  ).split(" ")
)

/** A word in lower case without accents and without its plural ending. */
function stem(word: string): string {
  const w = word.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase()
  if (w === "leaves") return "leaf"
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`
  if (w.length > 4 && /(?:oes|ches|shes|sses|xes)$/.test(w))
    return w.slice(0, -2)
  if (w.length > 3 && w.endsWith("s") && !/(?:ss|us|is)$/.test(w))
    return w.slice(0, -1)
  return w
}

function wordsOf(text: string): string[] {
  return (text.match(/[\p{L}\p{M}]+/gu) ?? []).map(stem)
}

/** The name without what follows a comma or stands in brackets:
 *  "Tomatoes, canned (400 g)" is "Tomatoes". */
function coreName(name: string): string {
  return name.replace(/\([^)]*\)/g, " ").split(",")[0]
}

/**
 * Which ingredients each step names, so cook mode can show their amounts
 * beside the step. A full name wins and takes its words ("coconut milk" is
 * not also "milk"); else one telling word is enough ("basmati rice" for "add
 * the rice") when no other ingredient has that word. When it is not clear
 * which ingredient a word means, none is named: a missing amount is one tap
 * away in the list, a wrong one spoils the dish.
 */
export function stepIngredients(
  steps: readonly string[],
  names: readonly string[]
): StepIngredient[][] {
  const phrases = names.map((n) => wordsOf(coreName(n)))
  const owners = new Map<string, Set<number>>()
  phrases.forEach((phrase, i) => {
    for (const w of phrase) {
      if (GENERIC.has(w) || w.length < 3) continue
      owners.set(w, (owners.get(w) ?? new Set()).add(i))
    }
  })
  const longestFirst = phrases
    .map((phrase, index) => ({ phrase, index }))
    .filter((p) => p.phrase.length > 0)
    .sort((a, b) => b.phrase.length - a.phrase.length)
  // Two lines with one name ("Salt" twice) are both meant, or neither.
  const count = new Map<string, number>()
  for (const p of phrases)
    count.set(p.join(" "), (count.get(p.join(" ")) ?? 0) + 1)

  const found = steps.map((text) => {
    const words: (string | null)[] = wordsOf(text)
    const hit = new Set<number>()
    for (const { phrase, index } of longestFirst) {
      if (count.get(phrase.join(" "))! > 1) continue
      for (let at = 0; at + phrase.length <= words.length; at++) {
        if (!phrase.every((w, k) => words[at + k] === w)) continue
        hit.add(index)
        words.fill(null, at, at + phrase.length)
      }
    }
    for (const w of words) {
      const who = w === null ? undefined : owners.get(w)
      if (who?.size === 1) hit.add([...who][0])
    }
    return hit
  })

  return found.map((hit) =>
    [...hit]
      .sort((a, b) => a - b)
      .map((index) => ({
        index,
        steps: found.flatMap((h, i) => (h.has(index) ? [i] : [])),
      }))
  )
}
