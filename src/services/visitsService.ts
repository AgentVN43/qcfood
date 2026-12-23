import { isMarkedVisitedBy } from '@/lib/visited';
import type { FoodNote } from '@/types';
import * as checkins from './checkinsService';
import * as places from './placesService';

/**
 * Turns «Đã đến» on or off for the signed-in person, the same way for everyone.
 *
 * Whoever added a place is only its first visitor. Their form also keeps a
 * switch on the place, so turning the visit off clears that too — otherwise the
 * place would still read as visited. Note, score and photos are left alone.
 * Returns the place as it now stands.
 */
export async function setVisited(
  place: FoodNote,
  userId: string | null,
  visited: boolean
): Promise<FoodNote> {
  if (visited) {
    await checkins.checkIn(place.id);
    return place;
  }
  await checkins.unCheckIn(place.id);
  if (!isMarkedVisitedBy(place, userId)) return place;
  const cleared: FoodNote = { ...place, status: 'not_visited', updatedAt: Date.now() };
  await places.pushNote(cleared);
  return cleared;
}
