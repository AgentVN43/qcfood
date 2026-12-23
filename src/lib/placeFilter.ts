import { placeGroup } from '@/lib/placeTypes';
import type { TravelCategoryId } from '@/lib/travelCategories';
import type { FoodNote } from '@/types';

/** An empty list means that row is not filtering. */
export interface PlaceFilters {
  groups: TravelCategoryId[];
  types: string[];
  tags: string[];
  meals: string[];
}

export const NO_FILTERS: PlaceFilters = { groups: [], types: [], tags: [], meals: [] };

export const countFilters = (f: PlaceFilters): number =>
  f.groups.length + f.types.length + f.tags.length + f.meals.length;

/** Món and bữa only mean something while places to eat are in the results. */
export const asksAboutFood = (groups: readonly TravelCategoryId[]): boolean =>
  groups.length === 0 || groups.includes('food');

/** Changes the groups and drops choices in rows that are no longer on screen. */
export function withGroups(filters: PlaceFilters, groups: TravelCategoryId[]): PlaceFilters {
  const food = asksAboutFood(groups);
  return {
    groups,
    types:
      groups.length === 0
        ? filters.types
        : filters.types.filter((type) => groups.includes(placeGroup(type))),
    tags: food ? filters.tags : [],
    meals: food ? filters.meals : [],
  };
}

const hitsAny = (wanted: readonly string[], has: readonly string[]) =>
  wanted.length === 0 || wanted.some((id) => has.includes(id));

/**
 * "Or" inside a row, "and" between rows. A type narrows only its own group:
 * Ăn uống + Lưu trú + Cafe means cafés and every place to stay, since asking
 * for "a café that is also a hotel" would always come back empty.
 */
export function matchesFilters(
  place: Pick<FoodNote, 'categoryId' | 'tags' | 'mealTimes'>,
  filters: PlaceFilters
): boolean {
  const group = placeGroup(place.categoryId);
  if (filters.groups.length > 0 && !filters.groups.includes(group)) return false;
  const types =
    filters.groups.length > 0
      ? filters.types.filter((type) => placeGroup(type) === group)
      : filters.types;
  if (types.length > 0 && !types.includes(place.categoryId)) return false;
  return hitsAny(filters.tags, place.tags) && hitsAny(filters.meals, place.mealTimes);
}
