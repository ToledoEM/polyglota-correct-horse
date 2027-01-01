/** Same-origin calls. URLs are relative because of Home Assistant ingress. */
import { version } from '../../package.json'

/** The web demo on GitHub Pages: files only, no server and so no random.org. */
export const STATIC = import.meta.env.MODE === 'static'

export interface Config {
  version: string
  randomOrg: boolean
  passwordManagerUrl: string
}

export async function fetchConfig(): Promise<Config> {
  if (STATIC) return { version, randomOrg: false, passwordManagerUrl: '' }
  const response = await fetch('api/config')
  if (!response.ok) throw new Error(`config: ${response.status}`)
  return response.json()
}

async function randomOrg(path: string, key: string, data: object) {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  // Without a key of its own the browser relies on the server's.
  if (key) headers['X-Random-Org-Key'] = key
  const response = await fetch(path, { method: 'POST', headers, body: JSON.stringify(data) })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(body.error ?? `error ${response.status}`)
  return body
}

/** Tests a key. Uses none of the quota. */
export async function fetchUsage(key: string): Promise<{ requestsLeft: number }> {
  return randomOrg('api/random/usage', key, {})
}

export async function fetchRandomBytes(count: number, key: string): Promise<Uint8Array> {
  const body = await randomOrg('api/random', key, { count })
  if (!Array.isArray(body.bytes) || body.bytes.length !== count) throw new Error('bad answer')
  return Uint8Array.from(body.bytes)
}
