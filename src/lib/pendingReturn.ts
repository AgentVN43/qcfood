const KEY = 'pendingReturn';
/** Long enough to find the confirmation email, short enough to be forgotten. */
const KEEP_MS = 24 * 60 * 60 * 1000;
/** Only the screens that open signed out; never an address from anywhere else. */
const ALLOWED = /^\/(invite|t)\/[a-z0-9]+$/i;

/**
 * Where someone was when they had to sign in: an invite, or a shared trip they
 * want to copy. Kept on the device because signing in happens on another screen,
 * and the link in a confirmation email may open the app at its front door.
 */
export function rememberReturn(path: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ path, at: Date.now() }));
  } catch {
    // Private mode: they tap the link again.
  }
}

export function pendingReturn(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      path?: unknown;
      at?: unknown;
    } | null;
    if (typeof saved?.path !== 'string' || typeof saved.at !== 'number') return null;
    return Date.now() - saved.at < KEEP_MS && ALLOWED.test(saved.path) ? saved.path : null;
  } catch {
    return null;
  }
}

export function forgetReturn(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
