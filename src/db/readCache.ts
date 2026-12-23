import { openDB, type DBSchema, type IDBPDatabase } from 'idb';

/**
 * The last good answer to each read, for when there is no network. A database of
 * its own: adding a store to the main one means a version upgrade, and an older
 * tab still holding it open would leave the new one waiting.
 */
interface ReadCacheDB extends DBSchema {
  copies: { key: string; value: { value: unknown; savedAt: number } };
}

let dbPromise: Promise<IDBPDatabase<ReadCacheDB>> | null = null;

function open(): Promise<IDBPDatabase<ReadCacheDB>> {
  dbPromise ??= openDB<ReadCacheDB>('food-notebook-read-cache', 1, {
    upgrade(db) {
      db.createObjectStore('copies');
    },
  });
  return dbPromise;
}

/** Undefined when there is none, or storage is denied. */
export async function readCopy<T>(key: string): Promise<T | undefined> {
  try {
    return (await (await open()).get('copies', key))?.value as T | undefined;
  } catch {
    return undefined;
  }
}

export async function saveCopy(key: string, value: unknown): Promise<void> {
  try {
    await (await open()).put('copies', { value, savedAt: Date.now() }, key);
  } catch {
    // Only a cache: the app still works online.
  }
}

export async function clearCopies(): Promise<void> {
  await (await open()).clear('copies');
}
