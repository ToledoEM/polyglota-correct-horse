export const CAPS = [
  'none',
  'first',
  'camel',
  'inverse',
  'last',
  'all',
  'words',
  'letters',
  'random',
] as const
export type Caps = (typeof CAPS)[number]
export type Mode = 'none' | 'random' | 'minimal' | 'math'

export interface Options {
  words: number
  count: number
  separator: string
  caps: Caps
  mode: Mode
  symbols: string
  mathNumber: boolean
}

export const LIMITS = { words: [3, 12], count: [1, 10] } as const
export const OPERATORS = ['+', '-', '*', '/'] as const
/** As many as the operators, so a function and a pair in brackets are equally likely. */
export const FUNCTIONS = ['MOD', 'DIV', 'MIN', 'MAX'] as const
/** The extra number in math mode goes from 1 to this. No 0, so nothing is divided by it. */
export const MAX_NUMBER = 99
export const MAX_SEPARATOR = 3

export const DEFAULTS: Options = {
  words: 5,
  count: 5,
  separator: '-',
  caps: 'none',
  mode: 'none',
  symbols: '-!?@#$%&*+=_',
  mathNumber: false,
}

/**
 * Distinct usable symbols. Letters, digits and spaces could be mistaken for
 * part of a word, which would make the entropy figure too high.
 */
export function usableSymbols(options: Options): string[] {
  const unique = [...new Set(options.symbols)].filter((ch) => /^[\p{P}\p{S}]$/u.test(ch))
  // In minimal mode a symbol equal to the separator would be invisible.
  return options.mode === 'minimal' ? unique.filter((ch) => ch !== options.separator) : unique
}

/** Reason the options cannot be used, or null. */
export function problem(options: Options, poolSize: number): string | null {
  if (poolSize < 2) return 'Select at least one word list.'
  const symbolic = options.mode === 'random' || options.mode === 'minimal'
  if (symbolic && usableSymbols(options).length === 0) {
    return 'Add at least one symbol that differs from the separator.'
  }
  return null
}
