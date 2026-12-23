import { describe, expect, it } from 'vitest'
import { example } from './example'
import { textOf } from './generate'
import { DEFAULTS, type Options } from './options'

const show = (change: Partial<Options>) => {
  const parts = example({ ...DEFAULTS, ...change })
  return parts && textOf(parts)
}

describe('examples follow the options', () => {
  it('uses the separator and capitals', () => {
    expect(show({})).toBe('correct-horse-battery-staple')
    expect(show({ separator: '.', caps: 'camel', words: 12 })).toBe('correct.Horse.Battery.Staple')
    expect(show({ separator: '' })).toBe('correcthorsebatterystaple')
  })

  it('uses only the chosen symbols', () => {
    expect(show({ mode: 'minimal', symbols: '!' })!.replace(/[a-z]/g, '').split('').sort().join('')).toBe('!!-')
    expect(show({ mode: 'random', symbols: '#' })).toMatch(/^correct#{1,2}horse#{1,2}battery#{1,2}staple$/)
  })

  it('writes math with and without the number', () => {
    const plain = show({ mode: 'math' })!
    expect(plain.match(/[a-z]+/g)).toEqual(['correct', 'horse', 'battery', 'staple'])
    expect(plain).toMatch(/^[^=]+=[^=]+$/)
    expect(plain).toMatch(/(MOD|DIV|MIN|MAX)\(/)
    expect(plain).not.toMatch(/\d/)
    expect(show({ mode: 'math', mathNumber: true })!.match(/\d+/g)).toHaveLength(1)
  })

  it('is the same every time, and null without usable symbols', () => {
    expect(show({ mode: 'random' })).toBe(show({ mode: 'random' }))
    expect(show({ mode: 'random', symbols: '' })).toBeNull()
    expect(show({ mode: 'minimal', symbols: '-' })).toBeNull()
  })
})
