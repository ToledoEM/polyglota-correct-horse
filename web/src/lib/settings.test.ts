import { expect, it } from 'vitest'
import { DEFAULTS } from './options'
import { httpUrl, parseSettings } from './settings'

it('survives damaged or hostile saved settings', () => {
  for (const raw of [null, '', '{', 'null', '[]', '"x"']) {
    expect(parseSettings(raw).options).toEqual(DEFAULTS)
  }
  const odd = parseSettings(
    JSON.stringify({ lists: [1, 'x'], options: { words: 99, count: 0, caps: 'zzz', separator: 'abcdef' } }),
  )
  expect(odd.lists).toEqual(['x'])
  expect(odd.options).toMatchObject({ words: 12, count: 1, caps: 'none', separator: 'abc' })
})

it('accepts only web addresses for the password manager', () => {
  expect(httpUrl(' https://vault.example ')).toBe('https://vault.example/')
  expect(httpUrl('http://192.168.1.5:8080')).toBe('http://192.168.1.5:8080/')
  for (const bad of ['javascript:alert(1)', 'data:text/html,x', 'vault', '']) expect(httpUrl(bad)).toBeNull()
})
