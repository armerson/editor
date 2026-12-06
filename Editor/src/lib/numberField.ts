/**
 * What a number box's text becomes when the coach finishes typing: the number
 * kept within min–max, or the previous value if it isn't a number.
 */
export function commitNumber(text: string, previous: number, min: number, max?: number): number {
  const v = parseFloat(text.replace(",", "."))
  if (!Number.isFinite(v)) return previous
  return Math.max(min, max != null ? Math.min(max, v) : v)
}

/** One − or + press: a step from the current value, kept within min–max (and tidy to the step). */
export function stepNumber(value: number, delta: number, min: number, max?: number): number {
  const next = Math.round((value + delta) * 1000) / 1000
  return Math.max(min, max != null ? Math.min(max, next) : next)
}
