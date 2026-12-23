const MAX = 6;
/** Per account: the next person to sign in on this phone starts with none. */
const keyOf = (userId: string | null) => `qcfood.recent-searches.${userId ?? 'local'}`;

export function getRecentSearches(userId: string | null): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(keyOf(userId)) ?? '[]');
    return Array.isArray(saved) ? saved.filter((q): q is string => typeof q === 'string') : [];
  } catch {
    return [];
  }
}

/** Puts a search first, once, whatever its letter case was before. */
export function rememberSearch(userId: string | null, query: string): string[] {
  const text = query.trim();
  const others = getRecentSearches(userId).filter((q) => q.toLowerCase() !== text.toLowerCase());
  const next = text ? [text, ...others].slice(0, MAX) : others;
  try {
    localStorage.setItem(keyOf(userId), JSON.stringify(next));
  } catch {
    // Storage full or blocked: only a convenience is lost.
  }
  return next;
}

export function clearRecentSearches(userId: string | null): void {
  try {
    localStorage.removeItem(keyOf(userId));
  } catch {
    // Nothing was stored, then.
  }
}
