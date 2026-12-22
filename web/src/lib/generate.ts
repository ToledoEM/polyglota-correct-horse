import { OPERATORS, usableSymbols, type Options } from './options'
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

/** a+b+(c/d)^c=e. The last word is the "result"; the exponent repeats a bracketed word. */
function math(words: string[], options: Options, rng: Rng): string {
  const operands = words.slice(0, -1)
  const bracket = rng.below(operands.length - 1)
  const exponent = operands[bracket + rng.below(2)]
  let text = ''
  operands.forEach((word, i) => {
    if (i > 0) text += rng.pick(OPERATORS)
    if (i === bracket) text += '('
    text += word
    if (i === bracket + 1) text += `)^${exponent}`
  })
  if (options.mathNumber) text += rng.pick(OPERATORS) + rng.below(100)
  return `${text}=${words[words.length - 1]}`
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

export function generate(pool: Pool, options: Options, rng: Rng): string {
  const words = Array.from({ length: options.words }, (_, i) =>
    styled(rng.pick(pool.words), i, options, rng),
  )
  if (options.mode === 'math') return math(words, options, rng)
  const between = gaps(options, rng)
  return words.map((word, i) => word + (between[i] ?? '')).join('')
}
