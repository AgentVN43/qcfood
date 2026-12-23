const KEY = 'kivoy.reloaded-at';
/** Long enough for the reloaded page to fail again, so it can never loop. */
const ONCE_PER_MS = 60_000;
const UPDATE_WAIT_MS = 8_000;

/** Records the reload; false when one just happened or cannot be remembered. */
function claimReload(now: number): boolean {
  try {
    if (now - Number(sessionStorage.getItem(KEY) ?? 0) < ONCE_PER_MS) return false;
    sessionStorage.setItem(KEY, String(now));
    return true;
  } catch {
    return false;
  }
}

/** Resolves when the newer worker, if there is one, has taken over. */
async function installUpdate(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return;
  await registration.update();
  const next = registration.installing ?? registration.waiting;
  if (!next) return;
  await new Promise<void>((resolve) => {
    const check = () => {
      if (next.state === 'activated' || next.state === 'redundant') resolve();
    };
    next.addEventListener('statechange', check);
    check();
  });
}

/**
 * Swaps an out-of-date app for the current one, at most once a minute.
 *
 * An installed app opens from its saved copy, so right after a release it can be
 * asked for a screen it has never heard of, or for a file the release removed.
 * Both looked like a blank or broken page until the next visit.
 *
 * Returns false when no reload is coming and the caller should show its error.
 */
export async function reloadLatestApp(): Promise<boolean> {
  if (!navigator.onLine || !claimReload(Date.now())) return false;
  if (navigator.serviceWorker?.controller) {
    await Promise.race([
      installUpdate().catch(() => undefined),
      new Promise<void>((resolve) => window.setTimeout(resolve, UPDATE_WAIT_MS)),
    ]);
  }
  window.location.reload();
  return true;
}
