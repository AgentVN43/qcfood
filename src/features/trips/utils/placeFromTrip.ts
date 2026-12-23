import { DEFAULT_CATEGORY_ID } from '@/db/schema';
import { defaultTypeOf, placeGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import type { FoodNote } from '@/types';

/** Travel groups that always describe somewhere you arrive at and could go back to. */
export const VENUE_CATEGORIES = ['food', 'stay', 'activity', 'shopping'] as const;

/**
 * Whether a new trip item should also become a place in the notebook.
 *
 * "Xe khách 7h sáng" is a leg of a journey, not a venue, and filing it would put
 * a bus ride next to a bún bò place. An airport or a scooter rental is a venue,
 * so transport is saved only once someone says which kind of place it is.
 */
export function becomesSavedPlace(group: string, categoryId = ''): boolean {
  if ((VENUE_CATEGORIES as readonly string[]).includes(group)) return true;
  return (
    group === 'transport' &&
    placeGroup(categoryId) === 'transport' &&
    categoryId !== defaultTypeOf('transport')
  );
}

/** Whether a new item needs a second step: only a place to eat has món and bữa. */
export function needsDishStep(group: string): boolean {
  return group === 'food';
}

/**
 * The travel group for a saved place going into a trip. What the place says it
 * is wins; `picked` only fills in for one that was never sorted.
 */
export function groupForSavedPlace(
  place: Pick<FoodNote, 'categoryId'>,
  picked?: TravelCategoryId
): TravelCategoryId {
  const own = placeGroup(place.categoryId);
  return own === 'other' ? (picked ?? 'other') : own;
}

export interface PlaceDraftFromTrip {
  placeName: string;
  mapsUrl?: string | null;
  lat?: number | null;
  lng?: number | null;
  /** The trip's destination, so the place lands in the right city. */
  destinationId?: string | null;
  /** Type of place; empty for one that has not been sorted. */
  categoryId?: string;
  isPublic?: boolean;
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
 * It starts **private** unless the user says otherwise. The trip is where you note things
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
    categoryId: input.categoryId ?? DEFAULT_CATEGORY_ID,
    locationAlbumId: input.destinationId ?? '',
    status: 'not_visited',
    personalNote: input.note?.trim() ? input.note.trim() : '',
    revisitScore: null,
    images: [],
    mealTimes: [...(input.mealTimes ?? [])],
    tags: [...(input.tags ?? [])],
    isPublic: input.isPublic ?? false,
    lat: input.lat ?? null,
    lng: input.lng ?? null,
    createdAt: now,
    updatedAt: now,
  };
}
