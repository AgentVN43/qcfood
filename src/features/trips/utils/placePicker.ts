import { placeGroup, typesOfGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import type { FoodNote } from '@/types';

/**
 * Ranking for the trip's place picker.
 *
 * The goal is one tap: open the picker, see the place you want near the top, tap
 * it, done. Every place is listed once. So the order is not alphabetical and not newest
 * first — it is "most likely to be worth going back to".
 */

/** What `reviewsService.getRatingSummaries()` returns per place. */
export interface Rating {
  /** Mean of the community's revisit scores, 0–100. */
  avg: number;
  count: number;
}

export interface RankedPlace {
  place: FoodNote;
  /** 0–100. The community's score when there is one, else the owner's own. */
  score: number;
  /** How many people rated it; 0 means the score came from the owner alone. */
  voters: number;
  /** True when nobody has rated it and the owner left no revisit score either. */
  unrated: boolean;
}

/**
 * Orders places by how strongly they invite a return visit.
 *
 * Early on there is almost no community data, so a place with no reviews falls
 * back to the owner's own revisit score rather than sinking to the bottom: a
 * place you personally marked "chắc chắn quay lại" is a better suggestion than
 * one nobody has said anything about. The voter count only breaks ties between
 * equal scores, so a single enthusiastic review cannot outrank a well-liked
 * place — but it is not silently discarded either.
 */
export function rankPlaces(
  places: readonly FoodNote[],
  ratings: Readonly<Record<string, Rating>>
): RankedPlace[] {
  return places
    .map((place) => {
      const rating = ratings[place.id];
      const own = place.revisitScore ?? null;
      const score = rating ? rating.avg : (own ?? 0);
      return {
        place,
        score,
        voters: rating?.count ?? 0,
        unrated: !rating && own === null,
      };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.voters - a.voters ||
        a.place.placeName.localeCompare(b.place.placeName, 'vi')
    );
}

export interface DestinationSplit {
  /** Saved in this trip's destination. */
  here: FoodNote[];
  /** Saved with no destination at all — shown on request, never counted as "here". */
  unplaced: FoodNote[];
  /** Saved under some other destination. */
  elsewhere: FoodNote[];
}

/**
 * Splits saved places by how they relate to the trip's destination.
 *
 * Kept separate from "filter" on purpose: a place with no destination used to
 * make the picker fall back to showing everything, which looked exactly like
 * the filter being broken. Three named buckets let the screen say which case it
 * is in instead of guessing.
 */
export function splitByDestination(
  places: readonly FoodNote[],
  destinationId: string | null
): DestinationSplit {
  if (!destinationId) return { here: [...places], unplaced: [], elsewhere: [] };
  const here: FoodNote[] = [];
  const unplaced: FoodNote[] = [];
  const elsewhere: FoodNote[] = [];
  for (const place of places) {
    if (place.locationAlbumId === destinationId) here.push(place);
    else if (!place.locationAlbumId) unplaced.push(place);
    else elsewhere.push(place);
  }
  return { here, unplaced, elsewhere };
}

/**
 * Puts the places marked "Muốn đi" ahead of the rest, each half still in rank
 * order. It is the clearest thing the user told the app, so a place they already
 * wanted must not have to be hunted for again.
 */
export function wantedFirst(
  ranked: readonly RankedPlace[],
  wishlistIds: ReadonlySet<string>
): RankedPlace[] {
  const wanted = (entry: RankedPlace) => wishlistIds.has(entry.place.id);
  return [...ranked.filter(wanted), ...ranked.filter((entry) => !wanted(entry))];
}

/** One tag to pick inside a group, with how many places it leads to. */
export interface PickerTag {
  id: string;
  label: string;
  count: number;
}

/** Places to eat that carry no món yet: still reachable, never silently hidden. */
export const NO_DISH = 'no-dish';

/** Whether a place belongs under a tag of its group: a món for food, else the type. */
export function hasPickerTag(
  place: Pick<FoodNote, 'categoryId' | 'tags'>,
  group: TravelCategoryId,
  tagId: string,
  dishNames: Readonly<Record<string, string>>
): boolean {
  if (placeGroup(place.categoryId) !== group) return false;
  if (group !== 'food') return place.categoryId === tagId;
  if (tagId === NO_DISH) return !place.tags.some((id) => id in dishNames);
  return place.tags.includes(tagId);
}

/**
 * The second question of the picker: which món, or which kind of hotel, station,
 * sight… Empty when a group has nothing to ask, so that step is skipped.
 */
export function pickerTags(
  places: readonly FoodNote[],
  group: TravelCategoryId,
  dishNames: Readonly<Record<string, string>>
): PickerTag[] {
  const withCount = (id: string, label: string): PickerTag => ({
    id,
    label,
    count: places.filter((p) => hasPickerTag(p, group, id, dishNames)).length,
  });
  if (group === 'food') {
    const dishes = Object.entries(dishNames).map(([id, label]) => withCount(id, label));
    if (dishes.length === 0) return [];
    const none = withCount(NO_DISH, 'Chưa gắn món');
    return none.count > 0 ? [...dishes, none] : dishes;
  }
  // The catch-all ("Lưu trú khác") comes first where a type is chosen; here it goes last.
  const [catchAll, ...types] = typesOfGroup(group, []).map((t) => withCount(t.id, t.name));
  if (!catchAll) return [];
  return catchAll.count > 0 ? [...types, catchAll] : types;
}
