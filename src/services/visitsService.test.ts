import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FoodNote } from '@/types';
import * as checkins from './checkinsService';
import * as places from './placesService';
import { setVisited } from './visitsService';

vi.mock('./checkinsService', () => ({ checkIn: vi.fn(), unCheckIn: vi.fn() }));
vi.mock('./placesService', () => ({ pushNote: vi.fn() }));

const place = {
  id: 'p1',
  ownerId: 'first',
  status: 'visited',
  personalNote: 'Đi sớm',
  revisitScore: 70,
  images: [{ id: 'img' }],
} as unknown as FoodNote;

beforeEach(() => vi.clearAllMocks());

describe('setVisited', () => {
  it('lets the first visitor undo it too, keeping what they wrote', async () => {
    const after = await setVisited(place, 'first', false);
    expect(checkins.unCheckIn).toHaveBeenCalledWith('p1');
    expect(places.pushNote).toHaveBeenCalledWith(after);
    expect(after).toMatchObject({
      status: 'not_visited',
      personalNote: 'Đi sớm',
      revisitScore: 70,
      images: [{ id: 'img' }],
    });
  });

  it("never writes to the place for anyone else's visit", async () => {
    await setVisited(place, 'second', true);
    await setVisited(place, 'second', false);
    expect(checkins.checkIn).toHaveBeenCalledWith('p1');
    expect(places.pushNote).not.toHaveBeenCalled();
  });
});
