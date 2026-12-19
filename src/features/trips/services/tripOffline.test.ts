import { describe, expect, it } from 'vitest';
import { cacheAgeLabel, fromSnapshot, isStale, TRIP_CACHE_FRESH_MS } from './tripOffline';
import type { TripSnapshot } from '@/db/schema';

const NOW = new Date('2026-01-09T12:00:00Z').getTime();

const snapshot = (over: Partial<TripSnapshot> = {}): TripSnapshot => ({
  tripId: 't1',
  savedAt: NOW,
  trip: { id: 't1', name: 'Đà Lạt', notes: '' },
  members: [{ id: 'm1' }],
  items: [{ id: 'i1' }],
  expenses: [{ id: 'e1' }],
  places: [],
  destinations: [],
  ...over,
});

describe('isStale', () => {
  it('is fresh inside the window', () => {
    expect(isStale(NOW - 60_000, NOW)).toBe(false);
    expect(isStale(NOW - TRIP_CACHE_FRESH_MS + 1000, NOW)).toBe(false);
  });

  it('is stale past the window', () => {
    expect(isStale(NOW - TRIP_CACHE_FRESH_MS - 1000, NOW)).toBe(true);
  });

  it('treats a missing or impossible timestamp as stale', () => {
    expect(isStale(0, NOW)).toBe(true);
    expect(isStale(Number.NaN, NOW)).toBe(true);
    expect(isStale(-5, NOW)).toBe(true);
  });

  it('does not punish a clock that jumped backwards', () => {
    // Device clock behind the saved time: the data is new, not a year old.
    expect(isStale(NOW + 60_000, NOW)).toBe(false);
  });
});

describe('cacheAgeLabel', () => {
  it('describes the age in words', () => {
    expect(cacheAgeLabel(NOW, NOW)).toBe('vừa xong');
    expect(cacheAgeLabel(NOW - 5 * 60_000, NOW)).toBe('5 phút trước');
    expect(cacheAgeLabel(NOW - 3 * 3_600_000, NOW)).toBe('3 giờ trước');
    expect(cacheAgeLabel(NOW - 2 * 86_400_000, NOW)).toBe('2 ngày trước');
  });

  it('never shows a negative age', () => {
    expect(cacheAgeLabel(NOW + 60_000, NOW)).toBe('vừa xong');
  });
});

describe('fromSnapshot', () => {
  it('restores the lists it stored', () => {
    const bundle = fromSnapshot(snapshot())!;
    expect(bundle.members).toHaveLength(1);
    expect(bundle.items).toHaveLength(1);
    expect(bundle.expenses).toHaveLength(1);
    expect(bundle.savedAt).toBe(NOW);
  });

  it('refuses a snapshot with no trip in it', () => {
    expect(fromSnapshot(snapshot({ trip: null }))).toBeNull();
    expect(fromSnapshot(snapshot({ trip: 'broken' }))).toBeNull();
  });

  it('survives an older snapshot missing whole fields', () => {
    // A snapshot written before expenses existed must not crash the screen.
    const bundle = fromSnapshot(snapshot({ expenses: undefined as never, places: null as never }))!;
    expect(bundle.expenses).toEqual([]);
    expect(bundle.places).toEqual([]);
  });

  it('treats a missing savedAt as unknown age, which reads as stale', () => {
    const bundle = fromSnapshot(snapshot({ savedAt: undefined as never }))!;
    expect(bundle.savedAt).toBe(0);
    expect(isStale(bundle.savedAt, NOW)).toBe(true);
  });
});
