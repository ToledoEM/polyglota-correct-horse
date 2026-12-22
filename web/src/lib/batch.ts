import { generateParts, type Part } from './generate'
import type { Options } from './options'
import type { Pool } from './pool'
import { localBytes, mixedBytes, OutOfBytes, Rng, type Bytes } from './rng'

export type FetchBytes = (count: number) => Promise<Uint8Array>

const MAX_REQUEST = 1024

function batch(pool: Pool, options: Options, bytes: Bytes) {
  const rng = new Rng(bytes)
  const list = Array.from({ length: options.count }, () => generateParts(pool, options, rng))
  return { list, used: rng.used }
}

/** Generates the whole list. With `remote`, random.org bytes are mixed into every draw. */
export async function generateBatch(
  pool: Pool,
  options: Options,
  remote?: FetchBytes,
): Promise<Part[][]> {
  const local = batch(pool, options, localBytes)
  if (!remote) return local.list
  // The throwaway local run shows how many bytes this configuration needs.
  const needed = Math.min(MAX_REQUEST, Math.ceil(local.used * 1.5) + 32)
  const bytes = await remote(needed)
  try {
    return batch(pool, options, mixedBytes(bytes)).list
  } catch (error) {
    if (error instanceof OutOfBytes) throw new Error('not enough random.org data', { cause: error })
    throw error
  }
}
