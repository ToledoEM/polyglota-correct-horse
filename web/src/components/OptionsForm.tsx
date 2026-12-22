import { Field, Segmented, Stepper } from './controls'
import { CAPS, DEFAULTS, LIMITS, MAX_SEPARATOR, type Caps, type Mode, type Options } from '../lib/options'

const MODES = [
  ['none', 'Separator'],
  ['minimal', 'Two symbols'],
  ['random', 'Random'],
  ['math', 'Math'],
] as const satisfies readonly (readonly [Mode, string])[]

const EXAMPLES: Record<Mode, string> = {
  none: 'word1-word2-word3',
  minimal: 'word1-word2!word3-word4?word5',
  random: 'word1-word2=?word3$*word4',
  math: 'word1+word2+(word3/word4)^word3=word5',
}

const CAPS_NAMES: Record<Caps, string> = {
  none: 'none',
  first: 'Title',
  camel: 'camelCase',
  inverse: 'iNVERSE',
  last: 'lasT letteR',
  all: 'ALL CAPS',
  words: 'alternate WORDS',
  letters: 'aLtErNaTe',
  random: 'Random',
}

const CAPS_EXAMPLES: Record<Caps, string> = {
  none: 'correct-horse-battery',
  first: 'Correct-Horse-Battery',
  camel: 'correct-Horse-Battery',
  inverse: 'cORRECT-hORSE-bATTERY',
  last: 'correcT-horsE-batterY',
  all: 'CORRECT-HORSE-BATTERY',
  words: 'correct-HORSE-battery',
  letters: 'cOrReCt-hOrSe-bAtTeRy',
  random: 'correct-Horse-battery',
}

const SEPARATORS = [
  ['-', '-'],
  ['.', '.'],
  ['_', '_'],
  [' ', 'space'],
  ['', 'none'],
] as const

export function OptionsForm(props: { options: Options; onChange: (options: Options) => void }) {
  const { options } = props
  const set = (change: Partial<Options>) => props.onChange({ ...options, ...change })
  const usesSeparator = options.mode === 'none' || options.mode === 'minimal'
  const usesSymbols = options.mode === 'random' || options.mode === 'minimal'

  return (
    <div className="card options">
      <Stepper label="Words" value={options.words} limits={LIMITS.words} onPick={(words) => set({ words })} />
      <Stepper label="Passphrases" value={options.count} limits={LIMITS.count} onPick={(count) => set({ count })} />

      <Field label="Between words" hint={<code>{EXAMPLES[options.mode]}</code>}>
        <Segmented label="Between words" value={options.mode} items={MODES} onPick={(mode) => set({ mode })} />
      </Field>

      <Field
        label="Capitals"
        hint={
          <>
            <code>{CAPS_EXAMPLES[options.caps]}</code>
            {options.caps === 'random' && ', each word has an even chance'}
          </>
        }
      >
        <div className="chips" role="group" aria-label="Capitals">
          {CAPS.map((caps) => (
            <button
              key={caps}
              type="button"
              className={caps === options.caps ? 'chip active' : 'chip'}
              aria-pressed={caps === options.caps}
              onClick={() => set({ caps })}
            >
              {CAPS_NAMES[caps]}
            </button>
          ))}
        </div>
      </Field>

      {usesSeparator && (
        <Field label="Separator">
          <div className="toolbar">
            <Segmented
              label="Separator"
              value={options.separator}
              items={SEPARATORS}
              onPick={(separator) => set({ separator })}
            />
            <input
              type="text"
              aria-label="Other separator"
              size={4}
              maxLength={MAX_SEPARATOR}
              value={options.separator}
              onChange={(event) => set({ separator: event.target.value })}
            />
          </div>
        </Field>
      )}

      {usesSymbols && (
        <Field label="Symbols">
          <div className="toolbar">
            <input
              type="text"
              className="grow mono"
              aria-label="Symbols"
              maxLength={40}
              spellCheck={false}
              autoComplete="off"
              value={options.symbols}
              onChange={(event) => set({ symbols: event.target.value })}
            />
            {options.symbols !== DEFAULTS.symbols && (
              <button type="button" className="link" onClick={() => set({ symbols: DEFAULTS.symbols })}>
                Reset
              </button>
            )}
          </div>
        </Field>
      )}

      {options.mode === 'math' && (
        <Field label="Number">
          <label className="check">
            <input
              type="checkbox"
              checked={options.mathNumber}
              onChange={(event) => set({ mathNumber: event.target.checked })}
            />
            Add a number from 0 to 99
          </label>
        </Field>
      )}
    </div>
  )
}
