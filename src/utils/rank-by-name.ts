/** Named candidate accepted by {@link rankByName}. */
export interface RankableName {
  readonly name: string
  readonly label?: string
}

function boundaryBonus(name: string, index: number): number {
  return index === 0 || name.charAt(index - 1) === '-' || name.charAt(index - 1) === '_' ? 8 : 0
}

/**
 * Score the strongest ordered-subsequence alignment in O(name × query).
 * Boundary and adjacent matches earn weight; skipped and leading characters cost weight.
 */
function alignmentScore(name: string, query: string): number | undefined {
  if (query.length > name.length)
    return undefined
  const noMatch = Number.NEGATIVE_INFINITY
  let previous: number[] = Array.from(name, () => noMatch)
  for (let index = 0; index < name.length; index++) {
    if (name.charAt(index) === query.charAt(0))
      previous[index] = 1 + boundaryBonus(name, index) - index
  }
  for (let queryIndex = 1; queryIndex < query.length; queryIndex++) {
    const current: number[] = Array.from(name, () => noMatch)
    let left = noMatch
    let leftLeft = noMatch
    let bestGapped = noMatch
    for (let index = 0; index < previous.length; index++) {
      if (leftLeft !== noMatch)
        bestGapped = Math.max(bestGapped, leftLeft + index - 2)
      if (name.charAt(index) === query.charAt(queryIndex)) {
        const bonus = 1 + boundaryBonus(name, index)
        let score = noMatch
        if (left !== noMatch)
          score = left + bonus + 4
        if (bestGapped !== noMatch)
          score = Math.max(score, bestGapped + bonus + 1 - index)
        current[index] = score
      }
      leftLeft = left
      left = previous[index]!
    }
    previous = current
  }
  let best = noMatch
  for (const score of previous)
    best = Math.max(best, score)
  return best === noMatch ? undefined : best
}

/**
 * Rank named items by a menu query: prefix hits first, then alignment score, then source order.
 * @param items - candidates in source order; an item's optional `label` is a second search key.
 * @param rawQuery - the text typed after the trigger, matched case-insensitively.
 * @returns the matching items, or the input list for an empty query.
 */
export function rankByName<T extends RankableName>(items: readonly T[], rawQuery: string): readonly T[] {
  const query = rawQuery.toLowerCase()
  if (query === '')
    return items
  const ranked: { item: T, index: number, prefix: boolean, score: number }[] = []
  items.forEach((item, index) => {
    const keys = item.label === undefined ? [item.name] : [item.name, item.label]
    let prefix = false
    let score: number | undefined
    for (const key of keys) {
      const lower = key.toLowerCase()
      const keyScore = alignmentScore(lower, query)
      if (keyScore === undefined)
        continue
      prefix ||= lower.startsWith(query)
      score = score === undefined ? keyScore : Math.max(score, keyScore)
    }
    if (score !== undefined)
      ranked.push({ item, index, prefix, score })
  })
  ranked.sort((left, right) => Number(right.prefix) - Number(left.prefix) || right.score - left.score || left.index - right.index)
  return ranked.map(match => match.item)
}
