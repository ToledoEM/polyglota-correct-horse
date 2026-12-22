import { useRef, useState, type ChangeEvent } from 'react'
import type { CustomList } from '../lib/lists'
import { MAX_IMPORT_BYTES, parseList, SMALL_LIST } from '../lib/pool'

export function ImportList({ onImport }: { onImport: (list: CustomList) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState('')

  const read = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (file.size > MAX_IMPORT_BYTES) return setMessage('The file is larger than 5 MB.')
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
      const words = parseList(text)
      if (words.length < 2) return setMessage('No words found. Use one word per line.')
      const name = file.name.replace(/\.txt$/i, '') || 'My list'
      await onImport({ id: `custom-${Date.now()}`, name, words })
      const count = `Imported ${words.length.toLocaleString('en')} words.`
      setMessage(
        words.length < SMALL_LIST
          ? `${count} That is a small list: each word adds only ${Math.log2(words.length).toFixed(1)} bits, so use more words.`
          : count,
      )
    } catch (error) {
      setMessage(
        error instanceof TypeError
          ? 'The file is not UTF-8 text.'
          : 'The list could not be saved in this browser.',
      )
    }
  }

  return (
    <div className="card import">
      <button type="button" onClick={() => input.current?.click()}>
        Import a .txt list
      </button>
      <input ref={input} type="file" accept=".txt,text/plain" hidden onChange={read} />
      <span className="muted small">
        One word per line, with or without dice numbers. It stays in this browser.
      </span>
      {message && <p role="status">{message}</p>}
    </div>
  )
}
