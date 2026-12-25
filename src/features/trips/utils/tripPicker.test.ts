import { describe, expect, it } from 'vitest';
import type { Trip, TripPlaceItem } from '@/types';
import {
  currentTrip,
  dayNumberOn,
  daysUntil,
  rankTripsForPicker,
  stopsOnDay,
  tripPhase,
} from './tripPicker';

function trip(partial: Partial<Trip> & Pick<Trip, 'id' | 'startDate' | 'endDate'>): Trip {
  return {
    name: 'Chuyến',
    destinationId: 'dalat',
    placeIds: [],
    mode: 'planned',
    slots: [],
    budget: null,
    notes: '',
    shareCode: null,
    isShared: false,
    createdAt: 0,
    updatedAt: 0,
    ...partial,
  };
}

const TODAY = '2026-02-02';

describe('tripPhase', () => {
  it('counts the first and last day as part of the trip', () => {
    expect(tripPhase(trip({ id: 'a', startDate: '2026-02-02', endDate: '2026-02-05' }), TODAY)).toBe(
      'ongoing'
    );
    expect(tripPhase(trip({ id: 'b', startDate: '2026-01-30', endDate: '2026-02-02' }), TODAY)).toBe(
      'ongoing'
    );
  });

  it('separates what is coming from what is over', () => {
    expect(tripPhase(trip({ id: 'c', startDate: '2026-02-03', endDate: '2026-02-04' }), TODAY)).toBe(
      'upcoming'
    );
    expect(tripPhase(trip({ id: 'd', startDate: '2026-01-01', endDate: '2026-02-01' }), TODAY)).toBe(
      'past'
    );
  });
});

describe('rankTripsForPicker', () => {
  const ongoing = trip({ id: 'ongoing', startDate: '2026-02-01', endDate: '2026-02-04' });
  const soon = trip({ id: 'soon', startDate: '2026-02-10', endDate: '2026-02-12' });
  const later = trip({ id: 'later', startDate: '2026-03-01', endDate: '2026-03-03' });
  const recent = trip({ id: 'recent', startDate: '2026-01-20', endDate: '2026-01-22' });
  const old = trip({ id: 'old', startDate: '2025-05-01', endDate: '2025-05-03' });

  it('puts the trip being travelled first, then the soonest, then the latest finished', () => {
    const order = rankTripsForPicker([old, later, ongoing, recent, soon], TODAY).map(
      (r) => r.trip.id
    );
    expect(order).toEqual(['ongoing', 'soon', 'later', 'recent', 'old']);
  });

  it('keeps a stable order for two trips starting the same day', () => {
    const a = trip({ id: 'a', startDate: '2026-02-20', endDate: '2026-02-21' });
    const b = trip({ id: 'b', startDate: '2026-02-20', endDate: '2026-02-21' });
    expect(rankTripsForPicker([b, a], TODAY).map((r) => r.trip.id)).toEqual(['a', 'b']);
    expect(rankTripsForPicker([a, b], TODAY).map((r) => r.trip.id)).toEqual(['a', 'b']);
  });

  it('returns nothing for an empty list', () => {
    expect(rankTripsForPicker([], TODAY)).toEqual([]);
  });
});

describe('currentTrip', () => {
  it('prefers the trip happening now', () => {
    const ongoing = trip({ id: 'ongoing', startDate: '2026-02-01', endDate: '2026-02-04' });
    const soon = trip({ id: 'soon', startDate: '2026-02-10', endDate: '2026-02-12' });
    expect(currentTrip([soon, ongoing], TODAY)?.trip.id).toBe('ongoing');
  });

  it('falls back to the next one coming up', () => {
    const soon = trip({ id: 'soon', startDate: '2026-02-10', endDate: '2026-02-12' });
    const result = currentTrip([soon], TODAY);
    expect(result?.trip.id).toBe('soon');
    expect(result?.phase).toBe('upcoming');
  });

  it('shows nothing when every trip is over', () => {
    expect(currentTrip([trip({ id: 'x', startDate: '2026-01-01', endDate: '2026-01-02' })], TODAY)).toBeNull();
    expect(currentTrip([], TODAY)).toBeNull();
  });
});

describe('dayNumberOn', () => {
  it('counts from one on the first day', () => {
    const t = trip({ id: 'a', startDate: '2026-02-01', endDate: '2026-02-05' });
    expect(dayNumberOn(t, '2026-02-01')).toBe(1);
    expect(dayNumberOn(t, '2026-02-02')).toBe(2);
    expect(dayNumberOn(t, '2026-02-05')).toBe(5);
  });

  it('counts across a month and a leap day', () => {
    const t = trip({ id: 'a', startDate: '2024-02-27', endDate: '2024-03-02' });
    expect(dayNumberOn(t, '2024-03-01')).toBe(4);
  });

  it('is null outside the trip', () => {
    const t = trip({ id: 'a', startDate: '2026-02-01', endDate: '2026-02-05' });
    expect(dayNumberOn(t, '2026-01-31')).toBeNull();
    expect(dayNumberOn(t, '2026-02-06')).toBeNull();
  });
});

describe('daysUntil', () => {
  it('is zero on the day it starts and never negative', () => {
    expect(daysUntil(trip({ id: 'a', startDate: TODAY, endDate: TODAY }), TODAY)).toBe(0);
    expect(daysUntil(trip({ id: 'b', startDate: '2026-01-01', endDate: '2026-01-02' }), TODAY)).toBe(
      0
    );
  });

  it('counts whole days ahead', () => {
    expect(daysUntil(trip({ id: 'c', startDate: '2026-02-09', endDate: '2026-02-10' }), TODAY)).toBe(
      7
    );
  });
});

describe('stopsOnDay', () => {
  const item = (
    partial: Partial<TripPlaceItem> & Pick<TripPlaceItem, 'id'>
  ): TripPlaceItem => ({
    tripId: 'trip-1',
    placeId: null,
    status: 'planned',
    travelCategory: 'food',
    title: partial.id,
    lat: null,
    lng: null,
    sourceUrl: null,
    note: '',
    dayNumber: 1,
    timeSlot: null,
    sortOrder: 0,
    votes: {},
    noExpense: false,
    addedBy: null,
    createdAt: 0,
    ...partial,
  });

  it('runs the day in order and ignores other days', () => {
    const items = [
      item({ id: 'tối', timeSlot: 'evening' }),
      item({ id: 'sáng', timeSlot: 'morning' }),
      item({ id: 'ngày 2', timeSlot: 'morning', dayNumber: 2 }),
      item({ id: 'trưa', timeSlot: 'noon' }),
    ];
    expect(stopsOnDay(items, 1).map((i) => i.id)).toEqual(['sáng', 'trưa', 'tối']);
  });

  it('puts a stop with no slot at the end, then follows sortOrder', () => {
    const items = [
      item({ id: 'chưa rõ B', sortOrder: 2 }),
      item({ id: 'chưa rõ A', sortOrder: 1 }),
      item({ id: 'sáng', timeSlot: 'morning' }),
    ];
    expect(stopsOnDay(items, 1).map((i) => i.id)).toEqual(['sáng', 'chưa rõ A', 'chưa rõ B']);
  });

  it('leaves out anything still waiting in the inbox', () => {
    const items = [item({ id: 'đã chốt' }), item({ id: 'đang gom', status: 'inbox' })];
    expect(stopsOnDay(items, 1).map((i) => i.id)).toEqual(['đã chốt']);
  });

  it('has nothing to show outside the trip', () => {
    expect(stopsOnDay([item({ id: 'a' })], null)).toEqual([]);
  });
});
