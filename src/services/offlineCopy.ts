import { readCopy, saveCopy } from '@/db/readCache';

/** On a dead connection a request can hang far longer than anyone will wait. */
const SLOW_MS = 8000;

/** True for "could not reach the server", as opposed to the server saying no. */
export function isNetworkError(error: unknown): boolean {
  if (!navigator.onLine) return true;
  const message = error instanceof Error ? error.message : '';
  // Chrome, Safari and Firefox each word it their own way.
  return /failed to fetch|load failed|networkerror|network request failed/i.test(message);
}

let showingCopy = false;
const listeners = new Set<() => void>();

function setShowingCopy(next: boolean): void {
  if (next === showingCopy) return;
  showingCopy = next;
  for (const listener of listeners) listener();
}

let detail: string | null = null;

/** What the screen has to say about its own copy; the banner says it, so there
 *  is only ever one. Null takes it back. */
export function describeCopy(next: string | null): void {
  if (next === detail) return;
  detail = next;
  for (const listener of listeners) listener();
}

/** Whether the last read had to fall back, for the banner in the layout. */
export const copyStatus = {
  get: () => showingCopy,
  detail: () => detail,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
};

type Outcome<T> = { value: T } | { error: unknown } | 'slow';

/**
 * Loads, and falls back to a copy when the server cannot be reached. Offline the
 * copy comes first: trying would only keep someone waiting for a sure failure.
 * An answer the server did give, a refusal included, is never papered over.
 */
export async function loadOrCopy<T>(
  load: () => Promise<T>,
  copy: () => Promise<T | undefined>
): Promise<T> {
  if (!navigator.onLine) {
    const saved = await copy();
    if (saved !== undefined) return saved;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const loading = load();
  const outcome = await Promise.race<Outcome<T>>([
    loading.then(
      (value) => ({ value }),
      (error: unknown) => ({ error })
    ),
    new Promise<'slow'>((resolve) => {
      timer = setTimeout(() => resolve('slow'), SLOW_MS);
    }),
  ]);
  clearTimeout(timer);

  if (outcome !== 'slow' && 'value' in outcome) {
    setShowingCopy(false);
    return outcome.value;
  }
  if (outcome === 'slow' || isNetworkError(outcome.error)) {
    const saved = await copy();
    if (saved !== undefined) {
      setShowingCopy(true);
      return saved;
    }
  }
  // Nothing to fall back on: the request's own result, or its own error.
  return loading;
}

/** Keyed by person, so a shared phone never shows one account's data to another. */
const keyOf = (userId: string, what: string) => `${userId}:${what}`;

export const savedCopy = <T>(userId: string, what: string) => readCopy<T>(keyOf(userId, what));

/** `loadOrCopy` that also keeps the copy. */
export function withOfflineCopy<T>(
  userId: string,
  what: string,
  load: () => Promise<T>
): Promise<T> {
  return loadOrCopy(
    async () => {
      const value = await load();
      void saveCopy(keyOf(userId, what), value);
      return value;
    },
    () => savedCopy<T>(userId, what)
  );
}
