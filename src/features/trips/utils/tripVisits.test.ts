import { describe, expect, it } from 'vitest';
import type { TripExpense, TripMember, TripPlaceItem } from '@/types';
import type { TripVisit } from '../services/tripVisitsService';
import { joinNames, missedStops, reachedByMe, stopsWithoutExpense } from './tripVisits';

const trip = { startDate: '2026-06-12', endDate: '2026-06-14' };
const days = ['2026-06-12', '2026-06-13', '2026-06-14'];
const at = (iso: string) => new Date(iso).getTime();
const item = (id: string, over: Partial<TripPlaceItem> = {}) =>
  ({ id, placeId: `p-${id}`, status: 'planned', dayNumber: 1, noExpense: false, ...over }) as TripPlaceItem;
const visit = (tripPlaceId: string, userId: string, over: Partial<TripVisit> = {}): TripVisit => ({
  tripPlaceId,
  userId,
  skipped: false,
  createdAt: at('2026-06-12T10:00:00'),
  ...over,
});
const member = (userId: string | null, displayName: string) =>
  ({ id: displayName, userId, displayName }) as TripMember;
const members = [member('me', 'Tôi'), member('an', 'An'), member('binh', 'Bình'), member(null, 'Bé Na')];

describe('reachedByMe', () => {
  it('counts a check-in made during the trip, not one from before it', () => {
    const items = [item('a'), item('b')];
    const mine = [
      { placeId: 'p-a', createdAt: at('2026-06-13T09:00:00') },
      { placeId: 'p-b', createdAt: at('2025-01-01T09:00:00') },
    ];
    expect([...reachedByMe(items, [], mine, trip, 'me')]).toEqual(['a']);
  });

  it('ticks one of two stops at the same place, on the day it happened', () => {
    const items = [
      item('sáng 1', { placeId: 'cafe', dayNumber: 1 }),
      item('sáng 2', { placeId: 'cafe', dayNumber: 2 }),
    ];
    const mine = [{ placeId: 'cafe', createdAt: at('2026-06-13T08:00:00') }];
    expect([...reachedByMe(items, [], mine, trip, 'me')]).toEqual(['sáng 2']);
    const first = [visit('sáng 1', 'me')];
    expect([...reachedByMe(items, first, mine, trip, 'me')]).toEqual(['sáng 1']);
  });
});

describe('stopsWithoutExpense', () => {
  it('lists what anyone reached, until it is paid for or waved off', () => {
    const items = [
      item('a'),
      item('paid'),
      item('free', { noExpense: true }),
      item('unreached'),
      item('back', { status: 'inbox' }),
    ];
    const visits = ['a', 'paid', 'free', 'back'].map((id) => visit(id, 'an'));
    const expenses = [{ tripPlaceId: 'paid' }, {}] as TripExpense[];
    const list = stopsWithoutExpense(items, visits, new Set(), [], expenses, days);
    expect(list.map((p) => [p.item.id, p.date])).toEqual([['a', '2026-06-12']]);
  });

  it('dates a stop ticked off back home by the day it was planned for', () => {
    const late = { createdAt: at('2026-06-20T09:00:00') };
    const items = [item('a', { dayNumber: 2 }), item('b', { dayNumber: null })];
    const visits = [visit('a', 'me', late), visit('b', 'me', late)];
    const list = stopsWithoutExpense(items, visits, new Set(), [], [], days);
    expect(list.map((p) => p.date)).toEqual(['2026-06-13', '2026-06-14']);
  });

  it('does not count a stop someone only said they would skip', () => {
    const skipped = [visit('a', 'an', { skipped: true })];
    expect(stopsWithoutExpense([item('a')], skipped, new Set(), [], [], days)).toEqual([]);
  });
});

describe('missedStops', () => {
  it('reminds about stops a trip-mate reached, latest first', () => {
    const visits = [
      visit('a', 'an'),
      visit('b', 'an', { createdAt: at('2026-06-12T12:00:00') }),
      visit('b', 'binh', { createdAt: at('2026-06-12T12:05:00') }),
    ];
    const missed = missedStops([item('a'), item('b'), item('c')], visits, members, new Set(), 'me');
    expect(missed.map((m) => [m.item.id, m.names])).toEqual([
      ['b', ['An', 'Bình']],
      ['a', ['An']],
    ]);
  });

  it('stops once answered either way, and ignores someone who left the trip', () => {
    const visits = [
      visit('a', 'an'),
      visit('b', 'an'),
      visit('b', 'me', { skipped: true }),
      visit('c', 'gone'),
    ];
    const items = [item('a'), item('b'), item('c')];
    expect(missedStops(items, visits, members, new Set(['a']), 'me')).toEqual([]);
  });
});

it('joins names without growing', () => {
  expect(joinNames(['An'])).toBe('An');
  expect(joinNames(['An', 'Bình'])).toBe('An và Bình');
  expect(joinNames(['An', 'Bình', 'Chi'])).toBe('An và 2 người khác');
});
