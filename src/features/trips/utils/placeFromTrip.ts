import { DEFAULT_CATEGORY_ID } from '@/db/schema';
import type { FoodNote } from '@/types';

/**
 * Travel groups that describe somewhere you arrive at and could go back to.
 *
 * `transport` and `other` are left out on purpose: "xe khách 7h sáng" is a leg
 * of a journey, not a venue, and filing it in the notebook would put a bus ride
 * next to a bún bò place. The user can still change the group if they disagree —
 * the group is the question, not a hidden rule.
 */
export const VENUE_CATEGORIES = ['food', 'stay', 'activity', 'shopping'] as const;

/** Whether a new trip item should also become a place in the notebook. */
export function becomesSavedPlace(travelCategory: string): boolean {
  return (VENUE_CATEGORIES as readonly string[]).includes(travelCategory);
}

/**
 * Whether adding this item needs a second step at all.
 *
 * Only a food place has món and bữa to ask about, and only when it is being
 * created here — one picked from the notebook already carries both. A bus leg
 * has neither, so a second screen would ask nothing. The number of steps
 * follows what the thing actually has, instead of being the same for all six
 * groups because the form was written once.
 */
export function needsDishStep(travelCategory: string, linkedPlaceId: string | null): boolean {
  return linkedPlaceId === null && travelCategory === 'food';
}

export interface PlaceDraftFromTrip {
  placeName: string;
  mapsUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** The trip's destination, so the place lands in the right city. */
  destinationId?: string | null;
  note?: string;
  /** Dish tags («loại món»), only meaningful for a food place. */
  tags?: readonly string[];
  /** Which meals it suits, which is what `suggestSlot` later reads. */
  mealTimes?: readonly string[];
  now?: number;
  id?: string;
}

/**
 * Builds the notebook record for a place someone typed into a trip.
 *
 * It starts **private** (`isPublic: false`). The trip is where you note things
 * down in a hurry, often with nothing but a name; publishing that straight into
 * a directory everyone reads would fill the directory with half-finished
 * entries. Private still means it shows in "Quán của tôi" and in the picker
 * right away, which is the part the user is actually asking for — the place
 * they just added should not vanish from the rest of the app.
 */
export function draftPlaceFromTrip(input: PlaceDraftFromTrip): FoodNote {
  const now = input.now ?? Date.now();
  return {
    id: input.id ?? crypto.randomUUID(),
    mapsUrl: input.mapsUrl?.trim() ? input.mapsUrl.trim() : null,
    placeName: input.placeName.trim(),
    categoryId: DEFAULT_CATEGORY_ID,
    locationAlbumId: input.destinationId ?? '',
    status: 'not_visited',
    personalNote: input.note?.trim() ? input.note.trim() : '',
    revisitScore: null,
    images: [],
    mealTimes: [...(input.mealTimes ?? [])],
    tags: [...(input.tags ?? [])],
    isPublic: false,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    createdAt: now,
    updatedAt: now,
  };
}
