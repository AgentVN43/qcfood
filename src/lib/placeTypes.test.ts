import { describe, expect, it } from 'vitest';
import { DEFAULT_CATEGORIES } from '@/db/schema';
import { TRAVEL_CATEGORY_IDS } from './travelCategories';
import { defaultTypeOf, placeGroup, placeTypeName, typesOfGroup, groupNamed } from './placeTypes';
import { matchesFilters, NO_FILTERS, withGroups } from './placeFilter';

describe('placeTypes', () => {
  it('leads every type back to the group it is offered in', () => {
    for (const group of TRAVEL_CATEGORY_IDS) {
      for (const type of typesOfGroup(group, DEFAULT_CATEGORIES)) {
        expect(placeGroup(type.id)).toBe(group);
      }
      expect(placeGroup(defaultTypeOf(group))).toBe(group);
    }
  });

  it('treats an admin-made category as food, and an unknown type as unsorted', () => {
    expect(placeGroup('0b1c-new-category')).toBe('food');
    expect(placeGroup('type-from-the-future')).toBe('other');
    expect(placeGroup('')).toBe('other');
  });

  it('names built-in types, categories and unsorted places', () => {
    expect(placeTypeName('type-stay-hotel', [])).toBe('Khách sạn');
    expect(placeTypeName('cat-cafe', DEFAULT_CATEGORIES)).toBe('Cafe');
    expect(placeTypeName('', DEFAULT_CATEGORIES)).toBe('Chưa phân loại');
  });
});

describe('placeFilter', () => {
  const cafe = { categoryId: 'cat-cafe', tags: ['mon-hai-san'], mealTimes: ['breakfast'] };
  const buffet = { categoryId: 'cat-buffet', tags: [], mealTimes: [] };
  const hotel = { categoryId: 'type-stay-hotel', tags: [], mealTimes: [] };
  const shown = (filters: Partial<typeof NO_FILTERS>) =>
    [cafe, buffet, hotel].filter((p) => matchesFilters(p, { ...NO_FILTERS, ...filters }));

  it('is "or" in a row and "and" between rows', () => {
    expect(shown({})).toHaveLength(3);
    expect(shown({ types: ['cat-cafe', 'cat-buffet'] })).toEqual([cafe, buffet]);
    expect(shown({ types: ['cat-cafe', 'cat-buffet'], tags: ['mon-hai-san'] })).toEqual([cafe]);
  });

  it('lets a type narrow only its own group', () => {
    expect(shown({ groups: ['food', 'stay'], types: ['cat-cafe'] })).toEqual([cafe, hotel]);
  });

  it('drops choices whose row disappears with the group', () => {
    const filters = { ...NO_FILTERS, types: ['cat-cafe', 'type-stay-hotel'], tags: ['x'], meals: ['y'] };
    expect(withGroups(filters, ['stay'])).toEqual({
      groups: ['stay'],
      types: ['type-stay-hotel'],
      tags: [],
      meals: [],
    });
  });
});

describe('groupNamed', () => {
  it('spots a food type named after another group', () => {
    expect(groupNamed(' lưu TRÚ')).toBe('Lưu trú');
    expect(groupNamed('di chuyen')).toBe('Di chuyển');
    expect(groupNamed('Nhà hàng')).toBeNull();
  });
});
