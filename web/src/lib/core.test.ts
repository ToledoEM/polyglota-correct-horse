import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { generateBatch } from './batch'
import { entropy } from './entropy'
import { generate } from './generate'
import { DEFAULTS, problem, type Options } from './options'
import { mergeLists, parseList } from './pool'
import { mixedBytes, OutOfBytes, Rng } from './rng'
import { crackSeconds, duration, rating } from './strength'

/** Replays every possible sequence of draws and collects the distinct outputs. */
function enumerate(run: (rng: Rng) => string): Set<string> {
  const outputs = new Set<string>()
  const path: { value: number; n: number }[] = []
  for (;;) {
    let depth = 0
    const rng = new Rng()
    rng.below = (n) => {
      if (depth === path.length) path.push({ value: 0, n })
      return path[depth++].value
    }
    outputs.add(run(rng))
    while (path.length && path[path.length - 1].value === path[path.length - 1].n - 1) path.pop()
    if (!path.length) return outputs
    path[path.length - 1].value++
  }
}

const pool = mergeLists([['ape', 'bee', 'cat']])
const base: Options = { ...DEFAULTS, words: 3, symbols: '!?' }

describe('entropy equals log2 of the number of possible outputs', () => {
  const exact: [string, Partial<Options>][] = [
    ['separator only', {}],
    ['four words', { words: 4 }],
    ['random capitals', { caps: 'random' }],
    ['camel case without separator', { caps: 'first', separator: '' }],
    ['camelCase without separator', { caps: 'camel', separator: '' }],
    ['inverse without separator', { caps: 'inverse', separator: '' }],
    ['alternating words without separator', { caps: 'words', separator: '' }],
    ['last letter', { caps: 'last' }],
    ['alternating letters', { caps: 'letters' }],
    ['all caps', { caps: 'all' }],
    ['random symbols', { mode: 'random' }],
    ['random symbols and capitals', { mode: 'random', caps: 'random', symbols: '!' }],
    ['minimal, 2 gaps', { mode: 'minimal' }],
    ['minimal, 3 gaps', { mode: 'minimal', words: 4 }],
  ]
  it.each(exact)('%s', (_name, change) => {
    const options = { ...base, ...change }
    const figure = entropy(pool, options)
    const outputs = enumerate((rng) => generate(pool, options, rng))
    expect(figure.upperBound).toBe(false)
    expect(figure.total).toBeCloseTo(Math.log2(outputs.size), 9)
  })

  it.each([{ words: 3 }, { words: 4 }, { words: 3, mathNumber: true }])(
    'math never claims too much: %o',
    (change) => {
      const small = mergeLists([['ape', 'bee']])
      const options: Options = { ...base, mode: 'math', ...change }
      const outputs = enumerate((rng) => generate(small, options, rng))
      const real = Math.log2(outputs.size)
      expect(entropy(small, options).total).toBeLessThanOrEqual(real + 1e-9)
      expect(real - entropy(small, options).total).toBeLessThan(1)
    },
  )

  it('flags text that can be split in more than one way', () => {
    const tricky = mergeLists([['ab', 'abc', 'cab', 'c']])
    const options: Options = { ...base, separator: '' }
    const outputs = enumerate((rng) => generate(tricky, options, rng))
    const figure = entropy(tricky, options)
    expect(Math.log2(outputs.size)).toBeLessThan(figure.total)
    expect(figure.upperBound).toBe(true)
    expect(entropy(tricky, { ...options, separator: 'x' }).upperBound).toBe(true)
    expect(entropy(tricky, { ...options, caps: 'letters' }).upperBound).toBe(true)
    expect(entropy(tricky, { ...options, mode: 'random' }).upperBound).toBe(false)
  })

  it('counts no capitals for scripts without case', () => {
    const chinese = mergeLists([['的', '一', '是']])
    expect(chinese.cased).toBe(false)
    const plain = entropy(chinese, base).total
    expect(entropy(chinese, { ...base, caps: 'random' }).total).toBe(plain)
  })
})

describe('output shape', () => {
  it.each([
    ['none', 'correct-horse-staple'],
    ['first', 'Correct-Horse-Staple'],
    ['camel', 'correct-Horse-Staple'],
    ['inverse', 'cORRECT-hORSE-sTAPLE'],
    ['last', 'correcT-horsE-staplE'],
    ['all', 'CORRECT-HORSE-STAPLE'],
    ['words', 'correct-HORSE-staple'],
    ['letters', 'cOrReCt-hOrSe-sTaPlE'],
  ] as const)('capitals: %s', (caps, expected) => {
    const words = mergeLists([['correct', 'horse', 'staple']])
    const rng = new Rng()
    let next = 0
    rng.below = () => next++
    expect(generate(words, { ...base, caps }, rng)).toBe(expected)
  })

  it('writes math like the design', () => {
    const rng = new Rng()
    // words 0..4, bracket on the third pair, exponent c, operators + + /
    const draws = [0, 1, 2, 3, 4, 2, 0, 0, 0, 3]
    rng.below = () => draws.shift()!
    const five = mergeLists([['word1', 'word2', 'word3', 'word4', 'word5']])
    const options: Options = { ...base, mode: 'math', words: 5 }
    expect(generate(five, options, rng)).toBe('word1+word2+(word3/word4)^word3=word5')
  })

  it('puts exactly two symbols in minimal mode', () => {
    const options: Options = { ...base, mode: 'minimal', words: 6, symbols: '-!?' }
    for (let i = 0; i < 200; i++) {
      const text = generate(pool, options, new Rng())
      expect(text.match(/[!?]/g)).toHaveLength(2)
      expect(text.match(/-/g)).toHaveLength(3)
    }
  })

  it('rejects unusable options', () => {
    expect(problem(base, 0)).toMatch(/word list/)
    expect(problem({ ...base, mode: 'random', symbols: 'a1 ' }, 9)).toMatch(/symbol/)
    expect(problem({ ...base, mode: 'minimal', symbols: '-' }, 9)).toMatch(/symbol/)
    expect(problem(base, 9)).toBeNull()
  })
})

describe('randomness', () => {
  it.each([3, 7, 100, 7776])('below(%i) is uniform', (n) => {
    const rng = new Rng()
    const draws = Math.max(60_000, n * 20)
    const counts = new Uint32Array(n)
    for (let i = 0; i < draws; i++) counts[rng.below(n)]++
    const expected = draws / n
    const chi2 = counts.reduce((sum, c) => sum + (c - expected) ** 2 / expected, 0)
    // Five standard deviations: fails by chance about once in a million runs.
    expect(Math.abs(chi2 - (n - 1))).toBeLessThan(5 * Math.sqrt(2 * (n - 1)) + 10)
  })

  it('rejects values past the last full multiple', () => {
    const feed = [255, 254, 7]
    expect(new Rng(() => Uint8Array.of(feed.shift()!)).below(6)).toBe(1)
    expect(feed).toHaveLength(0)
  })

  it('XORs both sources and refuses to run past the remote bytes', () => {
    const bytes = mixedBytes(Uint8Array.of(0xff, 0x0f, 0x01), () => Uint8Array.of(0xf0, 0xf0))
    expect([...bytes(2)]).toEqual([0x0f, 0xff])
    expect(() => bytes(2)).toThrow(OutOfBytes)
  })

  it('never returns a list when random.org data is missing', async () => {
    const options = { ...base, count: 3 }
    expect(await generateBatch(pool, options)).toHaveLength(3)
    let asked = 0
    const good = (n: number) => ((asked = n), Promise.resolve(new Uint8Array(n)))
    expect(await generateBatch(pool, options, good)).toHaveLength(3)
    expect(asked).toBeGreaterThan(9)
    await expect(generateBatch(pool, options, async () => new Uint8Array(2))).rejects.toThrow()
    await expect(generateBatch(pool, options, () => Promise.reject(new Error('x')))).rejects.toThrow()
  })

  it('needs one request even for the largest settings', async () => {
    const big = mergeLists([Array.from({ length: 70_000 }, (_, i) => `w${i}`)])
    const options: Options = { ...base, words: 12, count: 10, caps: 'random', mode: 'random' }
    const zeros = async (n: number) => new Uint8Array(n)
    for (let i = 0; i < 20; i++) expect(await generateBatch(big, options, zeros)).toHaveLength(10)
  })
})

describe('lists', () => {
  it('reads plain and dice-numbered text', () => {
    expect(parseList('\uFEFFUno\r\ndos\n\n# note\nuno\ntres 3\nx-y\n42\ntwo words\nbad word-x\n')).toEqual(['uno', 'dos', 'tres'])
    expect(parseList('My list\n11111\tárbol\n11112 b\n11113. casa')).toEqual(['árbol', 'b', 'casa'])
    expect(parseList('cafe\u0301\ncafé')).toEqual(['café'])
  })

  it('merges lists without counting shared words twice', () => {
    expect(mergeLists([['no', 'si'], ['no', 'ja']]).words).toEqual(['no', 'si', 'ja'])
    expect(mergeLists([['straße', 'strasse']]).words).toHaveLength(1)
  })

  it('reads every bundled list completely', () => {
    const dir = new URL('../../public/wordlists/', import.meta.url)
    const index = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'))
    expect(index.length).toBeGreaterThan(20)
    for (const { id, words } of index) {
      const parsed = parseList(readFileSync(new URL(`${id}.txt`, dir), 'utf8'))
      expect([id, parsed.length]).toEqual([id, words])
    }
  })
})

describe('strength', () => {
  it('matches XKCD 936: 44 bits at 1,000 guesses/s is about 550 years', () => {
    expect(entropy({ words: Array(2048).fill('x'), cased: true }, { ...base, words: 4 }).total).toBe(44)
    expect(duration(crackSeconds(44, 1000))).toBe('557 years')
  })

  it('formats and rates', () => {
    expect(duration(0.1)).toBe('under a second')
    expect(duration(60)).toBe('1 minute')
    expect(duration(31_557_600 * 3e9)).toBe('3 billion years')
    expect([44, 64.6, 77, 90].map((bits) => rating(bits).label)).toEqual([
      'Weak', 'Fair', 'Strong', 'Very strong',
    ])
  })
})
