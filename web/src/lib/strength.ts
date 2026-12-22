/** Turning bits into something readable, plus the zxcvbn second opinion. */

export const ATTACKS = [
  { label: 'Online attack', hint: '1,000 guesses/s', rate: 1e3 },
  { label: 'Stolen hash', hint: '10 billion guesses/s', rate: 1e10 },
] as const

/** Seconds to try every combination, as in XKCD 936. */
export const crackSeconds = (bits: number, rate: number) => 2 ** bits / rate

const YEAR = 31_557_600
const UNITS: [number, string][] = [
  [YEAR, 'year'],
  [86_400, 'day'],
  [3_600, 'hour'],
  [60, 'minute'],
  [1, 'second'],
]

export function duration(seconds: number): string {
  if (seconds < 1) return 'under a second'
  const years = seconds / YEAR
  if (years >= 1e6) {
    const power = Math.floor(Math.log10(years))
    if (power >= 15) return `10^${power} years`
    const [size, name] = years >= 1e12 ? [1e12, 'trillion'] : years >= 1e9 ? [1e9, 'billion'] : [1e6, 'million']
    return `${Math.round(years / size)} ${name} years`
  }
  const [size, name] = UNITS.find(([unit]) => seconds >= unit)!
  const value = Math.round(seconds / size)
  return `${value.toLocaleString('en')} ${name}${value === 1 ? '' : 's'}`
}

export function rating(bits: number): { level: 1 | 2 | 3 | 4; label: string } {
  if (bits < 50) return { level: 1, label: 'Weak' }
  if (bits < 65) return { level: 2, label: 'Fair' }
  if (bits < 80) return { level: 3, label: 'Strong' }
  return { level: 4, label: 'Very strong' }
}

export type Checker = (passphrase: string) => { score: number; bits: number }

let checker: Promise<Checker> | undefined

/** Loads zxcvbn-ts and its dictionaries on first use. Everything runs in this browser. */
export function loadChecker(): Promise<Checker> {
  checker ??= Promise.all([
    import('@zxcvbn-ts/core'),
    import('@zxcvbn-ts/language-common'),
    import('@zxcvbn-ts/language-en'),
  ]).then(([core, common, en]) => {
    const zxcvbn = new core.ZxcvbnFactory({
      graphs: common.adjacencyGraphs,
      dictionary: { ...common.dictionary, ...en.dictionary },
    })
    return (passphrase: string) => {
      const result = zxcvbn.check(passphrase)
      return { score: result.score, bits: result.guessesLog10 * Math.log2(10) }
    }
  })
  checker.catch(() => (checker = undefined))
  return checker
}
