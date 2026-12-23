import { FUNCTIONS, MAX_NUMBER, OPERATORS, usableSymbols, type Options } from './options'
import { capitalise, type Pool } from './pool'
import type { Rng } from './rng'

/** Every style keeps different words different, since the pool has no two words equal in capitals. */
function styled(word: string, index: number, options: Options, rng: Rng): string {
  const letters = [...word]
  switch (options.caps) {
    case 'none':
      return word
    case 'first':
      return capitalise(word)
    case 'camel':
      return index === 0 ? word : capitalise(word)
    case 'inverse':
      return letters[0] + letters.slice(1).join('').toUpperCase()
    case 'last':
      return letters.slice(0, -1).join('') + letters[letters.length - 1].toUpperCase()
    case 'words':
      return index % 2 ? word.toUpperCase() : word
    case 'letters':
      return letters.map((letter, i) => (i % 2 ? letter.toUpperCase() : letter)).join('')
    case 'all':
      return word.toUpperCase()
    case 'random':
      return rng.below(2) ? capitalise(word) : word
  }
}

/** A word with the number of its language, or the text between two words. */
export interface Part {
  text: string
  language?: number
}

export const textOf = (parts: Part[]) => parts.map((part) => part.text).join('')

/**
 * Ways to split m items into terms: a single item, or a pair written as (a+b) or MOD(a,b).
 * Operators and function names are not counted here.
 */
function sideLayouts(m: number): number {
  let [previous, count] = [0, 1]
  for (let i = 0; i < m; i++) [previous, count] = [count, count + 2 * previous]
  return count
}

/** Layouts of a whole expression: the "=" goes between any two items. */
export function mathLayouts(items: number): number {
  let total = 0
  for (let left = 1; left < items; left++) total += sideLayouts(left) * sideLayouts(items - left)
  return total
}

/** One side of the "=". `layout` is below sideLayouts(items.length). */
function side(items: Part[], layout: number, rng: Rng): Part[] {
  const parts: Part[] = []
  let rest = items
  while (rest.length) {
    if (parts.length) parts.push({ text: rng.pick(OPERATORS) })
    const single = sideLayouts(rest.length - 1)
    if (layout < single) {
      parts.push(rest[0])
      rest = rest.slice(1)
      continue
    }
    layout -= single
    const pairs = sideLayouts(rest.length - 2)
    const [open, middle] =
      layout < pairs ? ['(', rng.pick(OPERATORS)] : [`${rng.pick(FUNCTIONS)}(`, ',']
    layout %= pairs
    parts.push({ text: open }, rest[0], { text: middle }, rest[1], { text: ')' })
    rest = rest.slice(2)
  }
  return parts
}

/**
 * Pseudocode such as MOD(a,b)*c=d or a=(b/42)-c. Every expression has the same chance:
 * one draw for the layout, then one of four for each gap except the "=".
 */
function math(words: Part[], options: Options, rng: Rng): Part[] {
  const items = [...words]
  if (options.mathNumber) {
    const position = rng.below(words.length + 1)
    items.splice(position, 0, { text: String(1 + rng.below(MAX_NUMBER)) })
  }
  let layout = rng.below(mathLayouts(items.length))
  let left = 1
  for (;;) {
    const count = sideLayouts(left) * sideLayouts(items.length - left)
    if (layout < count) break
    layout -= count
    left++
  }
  const right = sideLayouts(items.length - left)
  return [
    ...side(items.slice(0, left), Math.floor(layout / right), rng),
    { text: '=' },
    ...side(items.slice(left), layout % right, rng),
  ]
}

function gaps(options: Options, rng: Rng): string[] {
  const count = options.words - 1
  const out = Array<string>(count).fill(options.separator)
  const symbols = usableSymbols(options)
  if (options.mode === 'random') {
    // Uniform over every 1- and 2-symbol string, not "length first".
    const k = symbols.length
    return out.map(() => {
      const n = rng.below(k + k * k)
      return n < k ? symbols[n] : symbols[Math.floor((n - k) / k)] + symbols[(n - k) % k]
    })
  }
  if (options.mode === 'minimal') {
    const first = rng.below(count)
    const second = (first + 1 + rng.below(count - 1)) % count
    out[first] = rng.pick(symbols)
    out[second] = rng.pick(symbols)
  }
  return out
}

export function generateParts(pool: Pool, options: Options, rng: Rng): Part[] {
  const words = Array.from({ length: options.words }, (_, i): Part => {
    const word = rng.pick(rng.pick(pool.groups))
    return { text: styled(word, i, options, rng), language: pool.language.get(word) }
  })
  const parts =
    options.mode === 'math'
      ? math(words, options, rng)
      : gaps(options, rng).flatMap((text, i) => [{ text }, words[i + 1]])
  if (options.mode !== 'math') parts.unshift(words[0])
  return parts.filter((part) => part.text !== '')
}

export const generate = (pool: Pool, options: Options, rng: Rng) =>
  textOf(generateParts(pool, options, rng))
