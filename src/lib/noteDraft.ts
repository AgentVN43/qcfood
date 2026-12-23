const PREFIX = 'trip-note-draft:';

/** What someone typed into a trip's shared notes but has not saved. */
export interface NoteDraft {
  text: string;
  /** The saved notes they started from, to notice someone else's change. */
  base: string;
}

export function readNoteDraft(tripId: string): NoteDraft | null {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFIX + tripId) ?? 'null') as NoteDraft | null;
    return typeof saved?.text === 'string' && typeof saved.base === 'string' ? saved : null;
  } catch {
    return null;
  }
}

export function keepNoteDraft(tripId: string, draft: NoteDraft | null): void {
  try {
    if (draft) localStorage.setItem(PREFIX + tripId, JSON.stringify(draft));
    else localStorage.removeItem(PREFIX + tripId);
  } catch {
    // Storage denied: the text is still in the box, as before.
  }
}

export function clearNoteDrafts(): void {
  try {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(PREFIX)) localStorage.removeItem(key);
    }
  } catch {
    // Nothing was kept.
  }
}
