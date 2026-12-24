/** Sound arrives in blocks of a tenth of a second. Each is known by its loudest moment. */
export const BLOCKS_A_SECOND = 10

export const NOTHING = 0.004 // softer than this is no voice, whatever the microphone
const PAUSE = 6
const LONGEST = 15 * BLOCKS_A_SECOND

/** Where to cut what was heard so far, so that words stay whole. `words` is false when nobody spoke in it. Null: not yet. */
export function cut(loudness: number[], ended = false): { at: number; words: boolean } | null {
  if (!loudness.length) return null
  const seen = loudness.slice(0, LONGEST)
  const loudest = seen.reduce((most, n) => Math.max(most, n), 0)
  if (loudest < NOTHING) return ended || seen.length > 20 ? { at: ended ? seen.length : seen.length - 3, words: false } : null

  const quiet = Math.max(loudest * 0.15, NOTHING)
  let spoke = 0
  let pause = 0
  for (let i = 0; i < seen.length; i++) {
    if (seen[i] >= quiet) {
      spoke++
      pause = 0
    } else if (++pause >= PAUSE && spoke >= 3 && i >= BLOCKS_A_SECOND) return { at: i - 2, words: true }
  }
  if (seen.length >= LONGEST) {
    // Somebody who never pauses: between two words, as late as possible.
    let at = LONGEST - 1
    for (let i = LONGEST - 1; i > LONGEST - 50; i--) if (seen[i] < seen[at]) at = i
    return { at, words: true }
  }
  return ended ? { at: seen.length, words: spoke > 0 } : null
}
