import { expect, it } from 'vitest'
import { loadTheme, PRESET_NAMES } from './theme'

it('offers seven themes', () => {
  expect(PRESET_NAMES).toEqual([
    'Navy', 'Slate', 'Charcoal', 'Forest', 'Ember', 'Cupertino', 'Reading Room',
  ])
})

it('falls back to Navy for unknown saved themes', () => {
  const saved = (value: string | null) => {
    globalThis.localStorage = { getItem: () => value } as unknown as Storage
    return loadTheme()
  }
  const navy = { preset: 'Navy', mode: 'system' }
  for (const bad of [null, '{', '{"preset":"toString","mode":"x"}']) expect(saved(bad)).toEqual(navy)
  expect(saved('{"preset":"Ember","mode":"dark"}')).toEqual({ preset: 'Ember', mode: 'dark' })
})
