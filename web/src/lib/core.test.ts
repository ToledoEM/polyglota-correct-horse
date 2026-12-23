import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { generateBatch, type Remote } from './batch'
import { entropy } from './entropy'
import { generate, generateParts } from './generate'
import { byLanguage, type ListInfo } from './lists'
import { DEFAULTS, problem, type Options } from './options'
import { balanceLists, joinLanguages, mergeLists, parseList } from './pool'
import { mixedBytes, OutOfBytes, Reserve, Rng } from './rng'
import { parseSettings } from './settings'
import { crackSeconds, duration, rating } from './strength'

/** Replays every possible sequence of draws and gives the chance of each distinct output. */
function enumerate(run: (rng: Rng) => string): Map<string, number> {
  const outputs = new Map<string, number>()
  const path: { value: number; n: number }[] = []
  for (;;) {
    let depth = 0
    const rng = new Rng()
    rng.below = (n) => {
      if (depth === path.length) path.push({ value: 0, n })
      return path[depth++].value
    }
    const text = run(rng)
    const chance = path.reduce((product, { n }) => product / n, 1)
    outputs.set(text, (outputs.get(text) ?? 0) + chance)
    while (path.length && path[path.length - 1].value === path[path.length - 1].n - 1) path.pop()
    if (!path.length) return outputs
    path[path.length - 1].value++
  }
}

const highest = (chances: Iterable<number>) => [...chances].reduce((a, b) => Math.max(a, b), 0)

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
    ['math', { mode: 'math' }],
    ['math, 4 words', { mode: 'math', words: 4 }],
  ]
  it.each(exact)('%s', (_name, change) => {
    const options = { ...base, ...change }
    const figure = entropy(pool, options)
    const outputs = enumerate((rng) => generate(pool, options, rng))
    expect(figure.upperBound).toBe(false)
    expect(figure.total).toBeCloseTo(Math.log2(outputs.size), 9)
  })

  it.each([3, 4])('math with a number, %i words', (words) => {
    const small = mergeLists([['ape', 'bee']])
    const options: Options = { ...base, mode: 'math', words, mathNumber: true }
    // Two of the 99 numbers stand for all of them, or there would be millions of outputs.
    const outputs = enumerate((rng) => {
      const below = rng.below
      rng.below = (n) => below(n === 99 ? 2 : n)
      return generate(small, options, rng)
    })
    expect(entropy(small, options).total).toBeCloseTo(Math.log2((outputs.size / 2) * 99), 9)
  })

  const uneven = balanceLists([[['ape', 'bee', 'cat']], [['oso', 'pez']]])
  it.each(exact)('equal share per language, worst case: %s', (_name, change) => {
    const options = { ...base, ...change }
    const outputs = enumerate((rng) => generate(uneven, options, rng))
    const figure = entropy(uneven, options)
    expect(figure.upperBound).toBe(false)
    expect(figure.total).toBeCloseTo(-Math.log2(highest(outputs.values())), 9)
    // The words are not equally likely here, so counting outputs would claim too much.
    expect(figure.total).toBeLessThan(Math.log2(outputs.size))
  })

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
    rng.below = (n) => (n === 1 ? 0 : next++)
    expect(generate(words, { ...base, caps }, rng)).toBe(expected)
  })

  it.each([
    // The layout, then the operators (+ - * /) and functions (MOD DIV MIN MAX) from left to right.
    [0, [0, 1, 2], 'a=b+c-d*e'],
    [10, [3, 0, 2], 'a=MAX(b,c)+MIN(d,e)'],
    [51, [0, 1, 3], 'MOD(a,b)-MAX(c,d)=e'],
  ])('math layout %i', (layout, gaps, expected) => {
    const rng = new Rng()
    const draws = [0, 1, 2, 3, 4, layout, ...gaps]
    rng.below = (n) => (n === 1 ? 0 : draws.shift()!)
    const five = mergeLists([['a', 'b', 'c', 'd', 'e']])
    expect(generate(five, { ...base, mode: 'math', words: 5 }, rng)).toBe(expected)
    expect(draws).toEqual([])
  })

  it('varies every piece of the math style', () => {
    const options: Options = { ...base, mode: 'math', words: 4, mathNumber: true }
    const texts = Array.from({ length: 5000 }, () => generate(pool, options, new Rng()))
    const seen = (pattern: RegExp) => new Set(texts.flatMap((text) => text.match(pattern) ?? []))
    expect(seen(/[A-Z]+/g)).toEqual(new Set(['MOD', 'DIV', 'MIN', 'MAX']))
    expect(seen(/[-+*/]/g)).toEqual(new Set(['+', '-', '*', '/']))
    const numbers = [...seen(/\d+/g)].map(Number).sort((a, b) => a - b)
    expect(numbers).toEqual(Array.from({ length: 99 }, (_, i) => i + 1))
    const items = texts.map((text) => text.match(/[a-z]+|\d+/g)!)
    expect(new Set(items.map((all) => all.findIndex((item) => /\d/.test(item))))).toEqual(new Set([0, 1, 2, 3, 4]))
    const left = texts.map((text) => text.split('=')[0].match(/[a-z]+|\d+/g)!.length)
    expect(new Set(left)).toEqual(new Set([1, 2, 3, 4]))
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

const remote = (fetch: Remote['fetch']): Remote => ({ reserve: new Reserve(), fetch })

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
    const reserve = new Reserve()
    reserve.add(Uint8Array.of(0xff, 0x0f, 0x01))
    const bytes = mixedBytes(reserve, () => Uint8Array.of(0xf0, 0xf0))
    expect([...bytes(2)]).toEqual([0x0f, 0xff])
    expect(() => bytes(2)).toThrow(OutOfBytes)
  })

  it('hands out every spare byte once, in order', () => {
    const reserve = new Reserve()
    reserve.add(Uint8Array.of(1, 2, 3))
    expect([...reserve.take(2)]).toEqual([1, 2])
    reserve.add(Uint8Array.of(4, 5))
    expect(() => reserve.take(4)).toThrow(OutOfBytes)
    expect([...reserve.take(3)]).toEqual([3, 4, 5])
    expect(reserve.size).toBe(0)
  })

  it('makes one request for several lists and never uses a byte twice', async () => {
    // Large enough for two bytes per word, like the bundled lists.
    const words = mergeLists([Array.from({ length: 7776 }, (_, i) => `w${i}`)])
    const options: Options = { ...DEFAULTS }
    const fetched: number[] = []
    const taken: number[] = []
    let requests = 0
    const source = remote(async (n) => {
      requests++
      const bytes = crypto.getRandomValues(new Uint8Array(n))
      fetched.push(...bytes)
      return bytes
    })
    const take = source.reserve.take.bind(source.reserve)
    source.reserve.take = (count) => {
      const out = take(count)
      taken.push(...out)
      return out
    }
    for (let i = 0; i < 4; i++) await generateBatch(words, options, source)
    expect(requests).toBe(1)
    for (let i = 0; i < 60; i++) await generateBatch(words, options, source)
    expect(requests).toBeGreaterThan(1)
    expect(requests).toBeLessThanOrEqual(16)
    // What was drawn is exactly the start of what was fetched: nothing repeated or skipped.
    expect(taken).toEqual(fetched.slice(0, taken.length))
    expect(taken.length + source.reserve.size).toBe(fetched.length)
  })

  it('needs random.org only when the spare bytes run low', async () => {
    const source = remote(async (n) => crypto.getRandomValues(new Uint8Array(n)))
    await generateBatch(pool, base, source)
    source.fetch = () => Promise.reject(new Error('random.org asked to wait'))
    expect(await generateBatch(pool, base, source)).toHaveLength(base.count)
    source.reserve.take(source.reserve.size)
    await expect(generateBatch(pool, base, source)).rejects.toThrow('asked to wait')
  })

  it('never returns a list when random.org data is missing', async () => {
    const options = { ...base, count: 3 }
    expect(await generateBatch(pool, options)).toHaveLength(3)
    let asked = 0
    const good = (n: number) => ((asked = n), Promise.resolve(new Uint8Array(n)))
    expect(await generateBatch(pool, options, remote(good))).toHaveLength(3)
    expect(asked).toBeGreaterThan(9)
    await expect(generateBatch(pool, options, remote(async () => new Uint8Array(2)))).rejects.toThrow()
    await expect(generateBatch(pool, options, remote(() => Promise.reject(new Error('x'))))).rejects.toThrow()
  })

  it('needs one request even for the largest settings', async () => {
    const list = (letter: string) => Array.from({ length: 70_000 }, (_, i) => `${letter}${i}`)
    const options: Options = { ...base, words: 12, count: 10, caps: 'random', mode: 'random' }
    const zeros = async (n: number) => new Uint8Array(n)
    for (const big of [mergeLists([list('w')]), balanceLists([[list('w')], [list('v')], [list('u')]])]) {
      for (let i = 0; i < 20; i++) expect(await generateBatch(big, options, remote(zeros))).toHaveLength(10)
    }
  })

  it('uses no random bytes to pick between one group', () => {
    expect(new Rng(() => expect.fail('asked for bytes')).below(1)).toBe(0)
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

  it('gives every language the same share', () => {
    const three = [['ape', 'bee', 'cat', 'dog', 'eel'], ['oso', 'pez'], ['чай']]
    const mixed = balanceLists(three.map((list) => [list]))
    const chances = enumerate((rng) => rng.pick(rng.pick(mixed.groups)))
    for (const list of three) {
      const share = list.reduce((sum, word) => sum + chances.get(word)!, 0)
      expect(share).toBeCloseTo(1 / 3, 12)
    }
  })

  it('keeps a shared word in one language only, the smallest', () => {
    const mixed = balanceLists([[['no', 'ape', 'bee', 'cat']], [['oso', 'no']]])
    expect(mixed.groups).toEqual([['ape', 'bee', 'cat'], ['oso', 'no']])
    expect(mixed.words).toHaveLength(5)
  })

  it('splits a large overlap evenly and drops empty languages', () => {
    const shared = Array.from({ length: 10 }, (_, i) => `s${i}`)
    const mixed = balanceLists([[['a', ...shared]], [['b', ...shared]]])
    expect(mixed.groups.map((group) => group.length)).toEqual([6, 6])
    expect(new Set(mixed.groups.flat()).size).toBe(12)
    expect(balanceLists([[['a']], [['a']]]).groups).toEqual([['a']])
    expect(balanceLists([]).groups).toEqual([[]])
  })

  it('counts two lists of one language once', () => {
    const index = [['en-1', 'English'], ['en-2', 'English'], ['es', 'Español']].map(
      ([id, language]) => ({ id, language }) as ListInfo,
    )
    expect(byLanguage(['en-1', 'es', 'en-2', 'mine'], index)).toEqual([['en-1', 'en-2'], ['es'], ['mine']])
    expect(balanceLists([[['ape', 'bee'], ['bee', 'cat']], [['oso']]]).groups).toHaveLength(2)
  })

  const dir = new URL('../../public/wordlists/', import.meta.url)
  const read = (id: string) => parseList(readFileSync(new URL(`${id}.txt`, dir), 'utf8'))

  it.each([
    ['en-eff', 'es-bip39', 66, 60],
    ['en-bip39', 'es-bip39', 60, 60],
    ['zh-hans-bip39', 'zh-hant-bip39', 57, 57],
  ])('%s with %s: %i bits by size, %i bits with equal shares', (a, b, bySize, equal) => {
    const lists = [read(a), read(b)]
    const bits = (from: ReturnType<typeof mergeLists>) => Math.floor(entropy(from, { ...base, words: 5 }).total)
    expect(bits(mergeLists(lists))).toBe(bySize)
    expect(bits(balanceLists(lists.map((list) => [list])))).toBe(equal)
  })

  it('reads every bundled list completely', () => {
    const index = JSON.parse(readFileSync(new URL('index.json', dir), 'utf8'))
    expect(index.length).toBeGreaterThan(20)
    for (const { id, words, sha256 } of index) {
      const data = readFileSync(new URL(`${id}.txt`, dir))
      expect([id, parseList(data.toString()).length]).toEqual([id, words])
      expect([id, createHash('sha256').update(data).digest('hex')]).toEqual([id, sha256])
    }
  })
})

describe('language of each word', () => {
  const languages = [[['ape', 'no'], ['bee']], [['oso', 'no', 'pez', 'sol']]]

  it.each(['none', 'minimal', 'random', 'math'] as const)('marks the words only, mode %s', (mode) => {
    const options: Options = { ...base, mode, words: 6, caps: 'random', mathNumber: true }
    for (const from of [joinLanguages(languages), balanceLists(languages)]) {
      for (let i = 0; i < 100; i++) {
        const words = generateParts(from, options, new Rng()).filter((part) => part.language !== undefined)
        expect(words).toHaveLength(6)
        for (const { text, language } of words) expect(languages[language!].flat()).toContain(text.toLowerCase())
      }
    }
  })

  it('gives a shared word one language: the first, or the one it is drawn from', () => {
    expect(joinLanguages(languages).language.get('no')).toBe(0)
    const balanced = balanceLists(languages)
    for (const [i, group] of balanced.groups.entries()) {
      for (const word of group) expect(balanced.language.get(word)).toBe(i)
    }
  })
})

describe('settings', () => {
  it('shares by list size unless the user chose equal shares', () => {
    expect(parseSettings(null).balance).toBe(false)
    expect(parseSettings('{"lists":["en-eff"]}').balance).toBe(false)
    expect(parseSettings('{"balance":"yes"}').balance).toBe(false)
    expect(parseSettings('{"balance":true}').balance).toBe(true)
  })

  it('underlines only when asked', () => {
    expect(parseSettings(null).underline).toBe(false)
    expect(parseSettings('{"underline":1}').underline).toBe(false)
    expect(parseSettings('{"underline":true}').underline).toBe(true)
  })
})

describe('strength', () => {
  it('matches XKCD 936: 44 bits at 1,000 guesses/s is about 550 years', () => {
    expect(entropy(mergeLists([Array.from({ length: 2048 }, (_, i) => `w${i}`)]), { ...base, words: 4 }).total).toBe(44)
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
