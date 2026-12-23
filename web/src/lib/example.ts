/** Examples for the options form: fixed words and fixed "random" numbers, never a real passphrase. */
import { generateParts, type Part } from './generate'
import { problem, type Options } from './options'
import { mergeLists } from './pool'
import { Rng } from './rng'

const pool = mergeLists([['correct', 'horse', 'battery', 'staple']])

class ExampleRng extends Rng {
  private next = 0

  constructor() {
    let state = 951
    super((count) =>
      Uint8Array.from({ length: count }, () => {
        state = (Math.imul(state, 1103515245) + 12345) >>> 0
        return (state >>> 16) & 255
      }),
    )
  }

  /** The words come in order; everything else follows the fixed numbers. */
  pick<T>(items: ArrayLike<T>): T {
    if ((items as unknown) === pool.words) return items[this.next++]
    return super.pick(items)
  }
}

/** Four words written with these options, the same every time. Null if the options cannot be used. */
export function example(options: Options): Part[] | null {
  if (problem(options, pool.words.length)) return null
  return generateParts(pool, { ...options, words: pool.words.length }, new ExampleRng())
}
