import { MEAL_TIMES } from '@/types';
import type { FoodNote } from '@/types';

/**
 * Ranking and grouping for the trip's saved-place picker.
 *
 * The goal is one tap: open the picker, see the place you want near the top of
 * the right meal, tap it, done. So the order is not alphabetical and not newest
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

export interface MealGroup {
  mealId: string;
  label: string;
  places: RankedPlace[];
}

/**
 * Splits ranked places into one group per meal they suit.
 *
 * A place that suits breakfast, lunch and afternoon appears in all three — that
 * is the point, not a bug: when you are filling the morning you want to see it,
 * and when you are filling the afternoon you want to see it then too. Places
 * that name no meal are returned separately rather than hidden, because "chưa
 * ghi bữa" is missing information, not a statement that the place suits none.
 */
export function groupByMeal(ranked: readonly RankedPlace[]): {
  groups: MealGroup[];
  noMeal: RankedPlace[];
} {
  const groups: MealGroup[] = [];
  for (const meal of MEAL_TIMES) {
    const places = ranked.filter((r) => r.place.mealTimes.includes(meal.id));
    if (places.length > 0) groups.push({ mealId: meal.id, label: meal.label, places });
  }
  return { groups, noMeal: ranked.filter((r) => r.place.mealTimes.length === 0) };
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
 * The places this person already marked "Muốn đi", in rank order.
 *
 * This is the join between the two layers of the app. The notebook is where
 * someone collects places long before any trip exists; the trip's inbox is
 * where a group decides. Without this, a place you had already said you wanted
 * to visit arrived in the picker as an anonymous row and had to be hunted for
 * again — the app forgetting the one thing the user told it most explicitly.
 *
 * Wanted places are NOT removed from their meal groups below. The group here is
 * a shortcut to the top of the list, not a filter, and the picker's existing
 * rule is that a place shows up under every heading it belongs to.
 */
export function pickWishlisted(
  ranked: readonly RankedPlace[],
  wishlistIds: ReadonlySet<string>
): RankedPlace[] {
  if (wishlistIds.size === 0) return [];
  return ranked.filter((entry) => wishlistIds.has(entry.place.id));
}
