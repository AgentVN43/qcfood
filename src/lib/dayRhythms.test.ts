import { describe, expect, it } from 'vitest';
import {
  DAY_RHYTHMS,
  emptySlots,
  rhythmById,
  slotForMeal,
  slotIndex,
  slotLabel,
  slotsOf,
  suggestSlot,
} from './dayRhythms';

const standard = rhythmById('standard').slots;
const foodTour = rhythmById('food_tour').slots;

describe('rhythmById', () => {
  it('falls back to the standard four for anything unknown', () => {
    expect(rhythmById('food_tour').id).toBe('food_tour');
    expect(rhythmById('nonsense').id).toBe('standard');
    expect(rhythmById(null).id).toBe('standard');
    expect(rhythmById(undefined).id).toBe('standard');
  });

  it('ships every rhythm with a label, a hint and at least four slots', () => {
    for (const r of DAY_RHYTHMS) {
      expect(r.label.length).toBeGreaterThan(0);
      expect(r.hint.length).toBeGreaterThan(0);
      expect(r.slots.length).toBeGreaterThanOrEqual(4);
      // Ids must be unique inside a rhythm, or two rows collapse into one.
      expect(new Set(r.slots.map((s) => s.id)).size).toBe(r.slots.length);
    }
  });

  it('never gives two rhythms a different label for the same slot id', () => {
    const seen = new Map<string, string>();
    for (const r of DAY_RHYTHMS) {
      for (const s of r.slots) {
        const known = seen.get(s.id);
        if (known !== undefined) expect(s.label).toBe(known);
        seen.set(s.id, s.label);
      }
    }
  });
});

describe('slotsOf', () => {
  it('uses the standard four when a trip has no list of its own', () => {
    expect(slotsOf(null).map((s) => s.id)).toEqual(['morning', 'noon', 'afternoon', 'evening']);
    expect(slotsOf([]).map((s) => s.id)).toEqual(['morning', 'noon', 'afternoon', 'evening']);
    expect(slotsOf(undefined).map((s) => s.id)).toEqual(['morning', 'noon', 'afternoon', 'evening']);
  });

  it('keeps the trip’s own order and resolves each label', () => {
    expect(slotsOf(['dinner', 'breakfast'])).toEqual([
      { id: 'dinner', label: 'Ăn tối' },
      { id: 'breakfast', label: 'Ăn sáng' },
    ]);
  });

  it('reads an id from a rhythm we no longer ship as itself', () => {
    expect(slotsOf(['brunch'])).toEqual([{ id: 'brunch', label: 'brunch' }]);
  });

  it('drops junk rather than rendering a blank row', () => {
    const slots = slotsOf(['morning', '', null as unknown as string, 'evening']);
    expect(slots.map((s) => s.id)).toEqual(['morning', 'evening']);
  });
});

describe('slotLabel', () => {
  it('names a slot, and says nothing for none', () => {
    expect(slotLabel('late_night')).toBe('Ăn khuya');
    expect(slotLabel(null)).toBe('');
    expect(slotLabel('')).toBe('');
  });
});

describe('slotIndex', () => {
  it('orders slots as the day runs', () => {
    expect(slotIndex('morning', standard)).toBe(0);
    expect(slotIndex('evening', standard)).toBe(3);
  });

  it('puts an unset slot after everything', () => {
    expect(slotIndex(null, standard)).toBeGreaterThan(slotIndex('evening', standard));
  });

  it('keeps a slot left over from another rhythm at the end, not hidden', () => {
    expect(slotIndex('late_night', standard)).toBe(standard.length);
    expect(slotIndex('late_night', standard)).toBeLessThan(slotIndex(null, standard));
  });
});

describe('slotForMeal', () => {
  it('uses the meal’s own slot on a food tour', () => {
    expect(slotForMeal('breakfast', foodTour)).toBe('breakfast');
    expect(slotForMeal('dinner', foodTour)).toBe('dinner');
    expect(slotForMeal('snack', foodTour)).toBe('snack');
  });

  it('falls back to the nearest part of a standard day', () => {
    expect(slotForMeal('breakfast', standard)).toBe('morning');
    expect(slotForMeal('lunch', standard)).toBe('noon');
    expect(slotForMeal('dinner', standard)).toBe('evening');
    expect(slotForMeal('snack', standard)).toBe('afternoon');
  });

  it('finds the late start of a relaxed day for breakfast', () => {
    expect(slotForMeal('breakfast', rhythmById('relax').slots)).toBe('late_morning');
  });

  it('has nowhere to put a meal it does not know', () => {
    expect(slotForMeal('brunch', standard)).toBeNull();
  });
});

describe('suggestSlot', () => {
  it('picks the earliest meal a place is marked for', () => {
    expect(suggestSlot(['dinner', 'breakfast'], foodTour)).toBe('breakfast');
    expect(suggestSlot(['dinner', 'lunch'], foodTour)).toBe('lunch');
  });

  it('suggests nothing when the place says nothing', () => {
    expect(suggestSlot([], standard)).toBeNull();
    expect(suggestSlot(null, standard)).toBeNull();
    expect(suggestSlot(undefined, standard)).toBeNull();
  });

  it('skips a meal the rhythm cannot place and tries the next', () => {
    const oddRhythm = [{ id: 'evening', label: 'Tối' }];
    // No morning of any kind here, so breakfast is skipped for dinner.
    expect(suggestSlot(['breakfast', 'dinner'], oddRhythm)).toBe('evening');
  });
});

describe('emptySlots', () => {
  it('lists the slots nothing has been put in yet', () => {
    const items = [{ timeSlot: 'morning' }, { timeSlot: 'evening' }];
    expect(emptySlots(items, standard).map((s) => s.id)).toEqual(['noon', 'afternoon']);
  });

  it('says every slot is empty for a day with nothing in it', () => {
    expect(emptySlots([], foodTour).length).toBe(foodTour.length);
  });

  it('ignores items with no slot — they fill nothing', () => {
    expect(emptySlots([{ timeSlot: null }, { timeSlot: undefined }], standard).length).toBe(4);
  });

  it('is empty once every slot is used', () => {
    const items = standard.map((s) => ({ timeSlot: s.id }));
    expect(emptySlots(items, standard)).toEqual([]);
  });
});
