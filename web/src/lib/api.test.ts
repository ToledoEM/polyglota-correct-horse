import { afterEach, expect, it, vi } from 'vitest'
import { version } from '../../package.json'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.resetModules()
})

it('the web demo has its own config and calls no server', async () => {
  const fetch = vi.fn()
  vi.stubGlobal('fetch', fetch)
  // The mode is read when the module loads, so load it again.
  vi.stubEnv('MODE', 'static')
  vi.resetModules()
  const { fetchConfig } = await import('./api')
  expect(await fetchConfig()).toEqual({ version, randomOrg: false, passwordManagerUrl: '' })
  expect(fetch).not.toHaveBeenCalled()
})
