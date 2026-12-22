/** Word lists: parsing, cleaning and merging. */

export interface Pool {
  /** Every different word. */
  words: string[]
  /** What a draw uses: first a group, then a word in it, each with equal chance. */
  groups: string[][]
  /** Number of the language each word counts as, for display only. */
  language: Map<string, number>
  /** Every word changes when its first letter is capitalised. */
  cased: boolean
}

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024
/** Four dice (6^4), the smallest size of the published Diceware lists. */
export const SMALL_LIST = 1296

const DICE = /^[1-6]{4,7}[\s.:,]+/
const WORD = /^\p{L}[\p{L}\p{M}ー]*$/u

export function capitalise(word: string): string {
  const first = String.fromCodePoint(word.codePointAt(0)!)
  return first.toUpperCase() + word.slice(first.length)
}

/** Words equal in capitals are the same word: the "all caps" option would merge them. */
const key = (word: string) => word.toUpperCase().normalize('NFC')

/**
 * Accepts one word per line, plain or dice-numbered. A number after the word is
 * ignored (frequency lists). Skips every other line that is not a single word.
 */
export function parseList(text: string): string[] {
  const lines = text.split(/\r\n|\r|\n/).map((line) => line.replace(/^\uFEFF/, '').trim())
  const filled = lines.filter((line) => line && !line.startsWith('#'))
  const diced = filled.filter((line) => DICE.test(line)).length > filled.length / 2
  const words = filled
    .filter((line) => !diced || DICE.test(line))
    .map((line) => line.replace(DICE, '').replace(/\s+[\d.,]+$/, '').normalize('NFC').toLowerCase())
    .map((word) => word.normalize('NFC'))
    .filter((word) => WORD.test(word))
  return mergeLists([words]).words
}

/** `languages[i]` is the language number of `lists[i]`. A shared word counts as its first language. */
export function mergeLists(lists: string[][], languages = lists.map((_, i) => i)): Pool {
  const unique = new Map<string, string>()
  const language = new Map<string, number>()
  lists.forEach((list, i) => {
    for (const word of list) {
      const id = key(word)
      if (unique.has(id)) continue
      unique.set(id, word)
      language.set(word, languages[i])
    }
  })
  const words = [...unique.values()]
  return {
    words,
    groups: [words],
    language,
    cased: words.length > 0 && words.every((word) => capitalise(word) !== word),
  }
}

/** Every word has the same chance. The input holds the lists of each language. */
export function joinLanguages(languages: string[][][]): Pool {
  return mergeLists(languages.flat(), languages.flatMap((lists, i) => lists.map(() => i)))
}

/**
 * One group per language, so each language has the same chance. A word shared by
 * several languages would be more likely than the rest, so it stays in one group
 * only: the smallest at that moment, because the smallest group limits the entropy.
 */
export function balanceLists(languages: string[][][]): Pool {
  const all = joinLanguages(languages)
  const owners = new Map<string, number[]>(all.words.map((word) => [key(word), []]))
  languages.forEach((lists, i) => {
    for (const word of mergeLists(lists).words) owners.get(key(word))!.push(i)
  })
  const groups = languages.map((): string[] => [])
  const entries = all.words.map((word) => ({ word, choices: owners.get(key(word))! }))
  // Words with a single language first, so the shared ones can even out the sizes.
  entries.sort((a, b) => a.choices.length - b.choices.length)
  for (const { word, choices } of entries) {
    const smallest = choices.reduce((a, b) => (groups[b].length < groups[a].length ? b : a))
    groups[smallest].push(word)
    all.language.set(word, smallest)
  }
  const filled = groups.filter((group) => group.length > 0)
  return { ...all, groups: filled.length ? filled : all.groups }
}
