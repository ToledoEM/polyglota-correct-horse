import { generateParts, type Part } from './generate'
import type { Options } from './options'
import type { Pool } from './pool'
import { localBytes, mixedBytes, OutOfBytes, Rng, type Bytes, type Reserve } from './rng'

export interface Remote {
  /** Spare bytes from earlier requests. */
  reserve: Reserve
  fetch: (count: number) => Promise<Uint8Array>
}

const MAX_REQUEST = 1024
/**
 * One request covers about this many lists, so pressing Regenerate again does not
 * run into random.org's waiting time. Spare bytes are lost on reload, so not more.
 */
const LISTS_PER_REQUEST = 5

function batch(pool: Pool, options: Options, bytes: Bytes) {
  const rng = new Rng(bytes)
  const list = Array.from({ length: options.count }, () => generateParts(pool, options, rng))
  return { list, used: rng.used }
}

/** Generates the whole list. With `remote`, random.org bytes are mixed into every draw. */
export async function generateBatch(
  pool: Pool,
  options: Options,
  remote?: Remote,
): Promise<Part[][]> {
  const local = batch(pool, options, localBytes)
  if (!remote) return local.list
  // The throwaway local run shows how many bytes this configuration needs.
  const bytesFor = (lists: number) => Math.min(MAX_REQUEST, Math.ceil(local.used * 1.5 * lists) + 32)
  const { reserve } = remote
  if (reserve.size < bytesFor(1)) reserve.add(await remote.fetch(bytesFor(LISTS_PER_REQUEST)))
  try {
    return batch(pool, options, mixedBytes(reserve)).list
  } catch (error) {
    if (error instanceof OutOfBytes) throw new Error('not enough random.org data', { cause: error })
    throw error
  }
}
