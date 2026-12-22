import { EXPONENTS, OPERATORS, usableSymbols, type Options } from './options'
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

/** a+b+(c/d)^3=e. The last word is the "result"; the exponent is a number from 2 to 9. */
function math(words: Part[], options: Options, rng: Rng): Part[] {
  const operands = words.slice(0, -1)
  const bracket = rng.below(operands.length - 1)
  const exponent = 2 + rng.below(EXPONENTS)
  const parts: Part[] = []
  let between = ''
  operands.forEach((word, i) => {
    if (i > 0) between += rng.pick(OPERATORS)
    if (i === bracket) between += '('
    parts.push({ text: between }, word)
    between = i === bracket + 1 ? `)^${exponent}` : ''
  })
  if (options.mathNumber) between += rng.pick(OPERATORS) + rng.below(100)
  parts.push({ text: `${between}=` }, words[words.length - 1])
  return parts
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
