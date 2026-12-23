import { mathLayouts } from './generate'
import { MAX_NUMBER, OPERATORS, usableSymbols, type Options } from './options'
import type { Pool } from './pool'

export interface Entropy {
  /** Bits for each word: how hard the most likely word is to guess. */
  perWord: number
  /** Bits from capitals, symbols, operators and numbers. */
  extra: number
  total: number
  /** Different draws can give the same text, so the real figure may be lower. */
  upperBound: boolean
}

/**
 * Assumes the attacker knows the word lists and every setting (Kerckhoffs).
 * Choices that may not change the text are left out, so the figure is never
 * too high unless upperBound says so.
 */
export function entropy(pool: Pool, options: Options): Entropy {
  // Words of the smallest group are the most likely ones. With one group this is log2(N).
  const smallest = Math.min(...pool.groups.map((group) => group.length))
  const perWord = Math.log2(pool.groups.length * smallest)
  const gapCount = options.words - 1
  const k = usableSymbols(options).length
  let extra = 0
  if (options.caps === 'random' && pool.cased) extra += options.words
  switch (options.mode) {
    case 'random':
      extra += gapCount * Math.log2(k + k * k)
      break
    case 'minimal':
      extra += Math.log2(((gapCount * (gapCount - 1)) / 2) * k * k)
      break
    case 'math': {
      const items = options.words + (options.mathNumber ? 1 : 0)
      // Each gap except the "=" holds one of four operators or one of four functions.
      extra += Math.log2(mathLayouts(items)) + (items - 2) * Math.log2(OPERATORS.length)
      if (options.mathNumber) extra += Math.log2(items * MAX_NUMBER)
      break
    }
  }
  const usesSeparator = options.mode === 'none' || options.mode === 'minimal'
  const blurry = options.separator === '' || /[\p{L}\p{M}]/u.test(options.separator)
  // "correctHorse", "cORRECThORSE", "correctHORSE": the case marks where each word starts.
  const marked = ['first', 'camel', 'inverse', 'words'].includes(options.caps)
  const caseSplits = options.separator === '' && marked && pool.cased
  return {
    perWord,
    extra,
    total: options.words * perWord + extra,
    upperBound: usesSeparator && blurry && !caseSplits,
  }
}
