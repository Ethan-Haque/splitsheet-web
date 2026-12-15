/**
 * A tiny key-value store over IndexedDB, for what the app keeps across
 * offline launches: the last copy of each trip and the queue of unsent adds.
 * Every call resolves (to undefined on a read) when IndexedDB is unavailable,
 * as in private windows on some browsers, so callers never need a fallback.
 */
const DB_NAME = 'splitsheet'
const STORE = 'kv'

let opening: Promise<IDBDatabase | null> | null = null

function open(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  opening ??= new Promise((resolve) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => resolve(null)
    req.onblocked = () => resolve(null)
  })
  return opening
}

function run<T>(mode: IDBTransactionMode, op: (store: IDBObjectStore) => IDBRequest): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve) => {
        if (!db) return resolve(undefined)
        try {
          const req = op(db.transaction(STORE, mode).objectStore(STORE))
          req.onsuccess = () => resolve(req.result as T)
          req.onerror = () => resolve(undefined)
        } catch {
          resolve(undefined)
        }
      }),
  )
}

export function kvGet<T>(key: string): Promise<T | undefined> {
  return run<T>('readonly', (s) => s.get(key))
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  await run('readwrite', (s) => s.put(value, key))
}

export async function kvDel(key: string): Promise<void> {
  await run('readwrite', (s) => s.delete(key))
}

/** Wipes everything, e.g. on sign-out so the next person on the device sees nothing. */
export async function kvClear(): Promise<void> {
  await run('readwrite', (s) => s.clear())
}
