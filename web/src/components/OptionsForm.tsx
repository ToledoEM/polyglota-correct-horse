import { Field, Segmented, Stepper } from './controls'
import { Phrase } from './ResultList'
import { example } from '../lib/example'
import { CAPS, DEFAULTS, LIMITS, MAX_NUMBER, MAX_SEPARATOR, type Caps, type Mode, type Options } from '../lib/options'

const MODES = [
  ['none', 'Separator only'],
  ['minimal', 'Separator and two symbols'],
  ['random', 'Random symbols'],
  ['math', 'Math'],
] as const satisfies readonly (readonly [Mode, string])[]

const SYMBOL_HINTS = {
  minimal: 'Two gaps, chosen at random, get one of these instead of the separator.',
  random: 'Every gap gets one or two of these, chosen at random.',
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
  const symbolHint = options.mode === 'random' || options.mode === 'minimal' ? SYMBOL_HINTS[options.mode] : null

  return (
    <div className="card options">
      <Stepper label="Words" value={options.words} limits={LIMITS.words} onPick={(words) => set({ words })} />
      <Stepper label="Passphrases" value={options.count} limits={LIMITS.count} onPick={(count) => set({ count })} />

      <div className="field modes" role="radiogroup" aria-label="Between words">
        <span>Between words</span>
        <span className="muted small">Examples with four words and your settings</span>
        {MODES.map(([mode, name]) => {
          const parts = example({ ...options, mode })
          return (
            <label key={mode} className={mode === options.mode ? 'mode active' : 'mode'}>
              <input
                type="radio"
                name="mode"
                aria-label={name}
                checked={mode === options.mode}
                onChange={() => set({ mode })}
              />
              <span>{name}</span>
              {parts ? (
                <Phrase parts={parts} underline={false} />
              ) : (
                <span className="muted small">{mode === 'minimal' ? 'Needs a symbol that differs from the separator' : 'Needs a symbol'}</span>
              )}
            </label>
          )
        })}
      </div>

      {usesSeparator && (
        <Field label="Separator" hint={options.mode === 'minimal' ? 'Goes in the gaps that get no symbol.' : 'Goes in every gap between words.'}>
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

      {symbolHint && (
        <Field label="Symbols to pick from" hint={symbolHint}>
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
        <Field label="Number" hint="Goes before or after any word, chosen at random.">
          <label className="check">
            <input
              type="checkbox"
              checked={options.mathNumber}
              onChange={(event) => set({ mathNumber: event.target.checked })}
            />
            Add a number from 1 to {MAX_NUMBER}
          </label>
        </Field>
      )}

      <Field
        label="Capitals"
        hint={options.caps === 'random' ? 'Each word has an even chance of a capital.' : undefined}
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
    </div>
  )
}
