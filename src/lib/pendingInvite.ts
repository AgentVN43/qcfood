const KEY = 'pendingInvite';
/** Long enough to find the confirmation email, short enough to be forgotten. */
const KEEP_MS = 24 * 60 * 60 * 1000;

/**
 * The invite someone was accepting when they had to sign in. Kept on the device
 * because the link in a confirmation email may open the app at its front door.
 */
export function rememberInvite(code: string): void {
  try {
    localStorage.setItem(KEY, JSON.stringify({ code, at: Date.now() }));
  } catch {
    // Private mode: they tap the invite link again.
  }
}

export function pendingInvite(): string | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as {
      code?: unknown;
      at?: unknown;
    } | null;
    if (typeof saved?.code !== 'string' || typeof saved.at !== 'number') return null;
    return Date.now() - saved.at < KEEP_MS && /^[a-z0-9]+$/i.test(saved.code) ? saved.code : null;
  } catch {
    return null;
  }
}

export function forgetInvite(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
