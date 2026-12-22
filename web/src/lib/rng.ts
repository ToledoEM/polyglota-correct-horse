/** Unbiased random integers from bytes. */

export type Bytes = (count: number) => Uint8Array

/** crypto.getRandomValues also works on plain http, unlike crypto.subtle. */
export const localBytes: Bytes = (count) => crypto.getRandomValues(new Uint8Array(count))

export class OutOfBytes extends Error {}

/**
 * Remote bytes XORed with local ones. Knowing either half alone says nothing
 * about the result. Throws OutOfBytes when the remote half is used up, so a
 * passphrase never silently falls back to one source.
 */
export function mixedBytes(remote: Uint8Array, local: Bytes = localBytes): Bytes {
  let used = 0
  return (count) => {
    if (used + count > remote.length) throw new OutOfBytes()
    const out = local(count).map((byte, i) => byte ^ remote[used + i])
    used += count
    return out
  }
}

export class Rng {
  /** Bytes consumed so far. */
  used = 0
  private readonly bytes: Bytes

  constructor(bytes: Bytes = localBytes) {
    this.bytes = bytes
  }

  /** Uniform integer in [0, n), by rejection sampling. */
  below(n: number): number {
    if (!Number.isInteger(n) || n < 1 || n > 2 ** 40) throw new RangeError(`below(${n})`)
    if (n === 1) return 0
    // Enough bytes that at most a quarter of the draws are rejected.
    let size = 1
    while (256 ** size < n * 4) size++
    const limit = Math.floor(256 ** size / n) * n
    for (;;) {
      this.used += size
      const value = this.bytes(size).reduce((total, byte) => total * 256 + byte, 0)
      if (value < limit) return value % n
    }
  }

  pick<T>(items: ArrayLike<T>): T {
    return items[this.below(items.length)]
  }
}
