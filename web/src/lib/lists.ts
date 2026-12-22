/** Bundled lists (static files) and imported ones (IndexedDB of this browser). */
import { parseList } from './pool'

export interface ListInfo {
  id: string
  language: string
  name: string
  words: number
  licence: string
  attribution: string
  homepage: string
}

export interface CustomList {
  id: string
  name: string
  words: string[]
}

/** Ids grouped by language. An imported list has no language, so it is its own group. */
export function byLanguage(ids: string[], index: ListInfo[]): string[][] {
  const groups = new Map<string, string[]>()
  for (const id of ids) {
    const language = index.find((list) => list.id === id)?.language ?? id
    groups.set(language, [...(groups.get(language) ?? []), id])
  }
  return [...groups.values()]
}

const cache = new Map<string, Promise<string[]>>()

export async function fetchIndex(): Promise<ListInfo[]> {
  const response = await fetch('wordlists/index.json')
  if (!response.ok) throw new Error(`word list index: ${response.status}`)
  return response.json()
}

export function fetchList(id: string): Promise<string[]> {
  let words = cache.get(id)
  if (!words) {
    words = fetch(`wordlists/${id}.txt`).then(async (response) => {
      if (!response.ok) throw new Error(`word list ${id}: ${response.status}`)
      return parseList(await response.text())
    })
    words.catch(() => cache.delete(id))
    cache.set(id, words)
  }
  return words
}

function transaction<T>(
  mode: IDBTransactionMode,
  run: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('polyglota', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('lists', { keyPath: 'id' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction('lists', mode)
      const request = run(tx.objectStore('lists'))
      tx.oncomplete = () => {
        db.close()
        resolve(request.result)
      }
      tx.onerror = tx.onabort = () => {
        db.close()
        reject(tx.error)
      }
    }
  })
}

export const customLists = {
  all: () => transaction<CustomList[]>('readonly', (store) => store.getAll()),
  save: (list: CustomList) => transaction('readwrite', (store) => store.put(list)),
  remove: (id: string) => transaction('readwrite', (store) => store.delete(id)),
}
