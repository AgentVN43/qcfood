import type { FoodNote } from '@/types';

export interface Viewer {
  /** False in local mode, where every place is the user's own. */
  configured: boolean;
  userId: string | null;
  role: string | null;
}

/**
 * Who may change a place: whoever added it, and an admin once it is public.
 * Mirrors the RLS in 21-admin-edit-reports.sql. `isMine` is separate because an
 * admin edits what everyone sees, never the adder's own note, score or visit.
 */
export function placeAccess(place: FoodNote, viewer: Viewer): { isMine: boolean; canEdit: boolean } {
  const isMine = !viewer.configured || !place.ownerId || place.ownerId === viewer.userId;
  return { isMine, canEdit: isMine || (viewer.role === 'admin' && place.isPublic) };
}

/**
 * Public, or the viewer's own. Anything else they can open is a trip-mate's
 * private place: it shows inside that trip and nowhere else.
 */
export function inDirectory(
  place: Pick<FoodNote, 'isPublic' | 'ownerId'>,
  userId: string | null
): boolean {
  return place.isPublic || place.ownerId === undefined || place.ownerId === userId;
}
