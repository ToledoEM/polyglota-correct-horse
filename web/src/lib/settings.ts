/** Settings kept in localStorage. Passphrases are never stored. */
import { CAPS, DEFAULTS, LIMITS, MAX_SEPARATOR, type Mode, type Options } from './options'

export interface Settings {
  lists: string[]
  /** Every language gets the same share, whatever the size of its lists. */
  balance: boolean
  /** Underline each word in the colour of its language. Display only. */
  underline: boolean
  options: Options
  source: 'local' | 'random.org'
  zxcvbn: boolean
  /** null: use the server's default. */
  managerUrl: string | null
}

const KEY = 'polyglota.settings'
const MODES: Mode[] = ['none', 'random', 'minimal', 'math']

const clamp = (value: unknown, [low, high]: readonly [number, number], fallback: number) =>
  Number.isInteger(value) ? Math.min(high, Math.max(low, value as number)) : fallback

const text = (value: unknown, max: number, fallback: string) =>
  typeof value === 'string' ? value.slice(0, max) : fallback

export function parseSettings(raw: string | null): Settings {
  let saved: Partial<Settings> = {}
  try {
    saved = (JSON.parse(raw ?? '{}') as Partial<Settings>) ?? {}
  } catch {
    // Unreadable settings: start from the defaults.
  }
  const options: Partial<Options> = saved.options ?? {}
  const lists = Array.isArray(saved.lists)
    ? saved.lists.filter((id) => typeof id === 'string')
    : ['en-eff']
  return {
    lists,
    balance: saved.balance === true,
    underline: saved.underline === true,
    options: {
      words: clamp(options.words, LIMITS.words, DEFAULTS.words),
      count: clamp(options.count, LIMITS.count, DEFAULTS.count),
      separator: text(options.separator, MAX_SEPARATOR, DEFAULTS.separator),
      caps: CAPS.includes(options.caps!) ? options.caps! : DEFAULTS.caps,
      mode: MODES.includes(options.mode!) ? options.mode! : DEFAULTS.mode,
      symbols: text(options.symbols, 40, DEFAULTS.symbols),
      mathNumber: options.mathNumber === true,
    },
    source: saved.source === 'random.org' ? 'random.org' : 'local',
    zxcvbn: saved.zxcvbn === true,
    managerUrl: typeof saved.managerUrl === 'string' ? saved.managerUrl : null,
  }
}

export function loadSettings(): Settings {
  try {
    return parseSettings(localStorage.getItem(KEY))
  } catch {
    return parseSettings(null)
  }
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings))
  } catch {
    // Storage blocked or full: settings last for this visit only.
  }
}

const API_KEY = 'polyglota.randomOrgKey'

/** The random.org key typed by the user. It stays in this browser. */
export function loadApiKey(): string {
  try {
    return localStorage.getItem(API_KEY) ?? ''
  } catch {
    return ''
  }
}

export function saveApiKey(key: string): void {
  try {
    if (key) localStorage.setItem(API_KEY, key)
    else localStorage.removeItem(API_KEY)
  } catch {
    // Storage blocked: the key lasts for this visit only.
  }
}

/** Only http(s): the value ends up in a link. */
export function httpUrl(value: string): string | null {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null
  } catch {
    return null
  }
}
