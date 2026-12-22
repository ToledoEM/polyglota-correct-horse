/** Word lists: parsing, cleaning and merging. */

export interface Pool {
  words: string[]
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

export function mergeLists(lists: string[][]): Pool {
  const unique = new Map<string, string>()
  for (const list of lists) {
    for (const word of list) {
      const id = key(word)
      if (!unique.has(id)) unique.set(id, word)
    }
  }
  const words = [...unique.values()]
  return { words, cased: words.length > 0 && words.every((word) => capitalise(word) !== word) }
}
