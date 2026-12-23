import { describe, expect, it } from 'vitest';
import { becomesSavedPlace, draftPlaceFromTrip, groupForSavedPlace, needsDishStep } from './placeFromTrip';

describe('becomesSavedPlace', () => {
  it('saves the groups that describe a venue', () => {
    for (const id of ['food', 'stay', 'activity', 'shopping']) {
      expect(becomesSavedPlace(id)).toBe(true);
    }
  });

  it('leaves a journey leg out of the notebook', () => {
    // A bus ride is not somewhere you can go back to.
    expect(becomesSavedPlace('transport')).toBe(false);
    expect(becomesSavedPlace('transport', 'type-transport')).toBe(false);
    expect(becomesSavedPlace('other')).toBe(false);
  });

  it('saves an airport, which is a place', () => {
    expect(becomesSavedPlace('transport', 'type-transport-airport')).toBe(true);
  });

  it('says no to a group it does not know', () => {
    expect(becomesSavedPlace('nonsense')).toBe(false);
  });
});

describe('needsDishStep', () => {
  it('asks about món only for a place to eat', () => {
    expect(needsDishStep('food')).toBe(true);
    for (const id of ['transport', 'stay', 'activity', 'shopping', 'other']) {
      expect(needsDishStep(id)).toBe(false);
    }
  });
});

describe('groupForSavedPlace', () => {
  it('follows what the place is', () => {
    expect(groupForSavedPlace({ categoryId: 'cat-cafe' }, 'activity')).toBe('food');
    expect(groupForSavedPlace({ categoryId: 'type-stay-hotel' })).toBe('stay');
  });

  it('uses the picked group only for a place never sorted', () => {
    expect(groupForSavedPlace({ categoryId: '' }, 'activity')).toBe('activity');
    expect(groupForSavedPlace({ categoryId: '' })).toBe('other');
  });
});

describe('draftPlaceFromTrip', () => {
  const base = { placeName: '  Bánh căn Nhà Chung  ', now: 1000, id: 'p1' };

  it('trims the name and stamps both times', () => {
    const place = draftPlaceFromTrip(base);
    expect(place.placeName).toBe('Bánh căn Nhà Chung');
    expect(place.createdAt).toBe(1000);
    expect(place.updatedAt).toBe(1000);
  });

  it('starts private, so a half-finished entry never lands in the shared directory', () => {
    expect(draftPlaceFromTrip(base).isPublic).toBe(false);
  });

  it('keeps the phân loại and visibility chosen in the form', () => {
    const place = draftPlaceFromTrip({ ...base, categoryId: 'cat-cafe', isPublic: true });
    expect(place.categoryId).toBe('cat-cafe');
    expect(place.isPublic).toBe(true);
  });

  it('does not file a hotel under a food category', () => {
    expect(draftPlaceFromTrip({ ...base, categoryId: '' }).categoryId).toBe('');
  });

  it('inherits the trip destination so the place lands in the right city', () => {
    const place = draftPlaceFromTrip({ ...base, destinationId: 'da-lat' });
    expect(place.locationAlbumId).toBe('da-lat');
  });

  it('leaves the destination empty when the trip has none', () => {
    expect(draftPlaceFromTrip(base).locationAlbumId).toBe('');
  });

  it('keeps coordinates and the maps link when there are any', () => {
    const place = draftPlaceFromTrip({
      ...base,
      lat: 11.94,
      lng: 108.43,
      mapsUrl: '  https://maps.google.com/x  ',
    });
    expect(place.lat).toBe(11.94);
    expect(place.lng).toBe(108.43);
    expect(place.mapsUrl).toBe('https://maps.google.com/x');
  });

  it('stores no link rather than an empty string', () => {
    expect(draftPlaceFromTrip({ ...base, mapsUrl: '   ' }).mapsUrl).toBeNull();
  });

  it('starts unvisited with no score and no photos', () => {
    const place = draftPlaceFromTrip(base);
    expect(place.status).toBe('not_visited');
    expect(place.revisitScore).toBeNull();
    expect(place.images).toEqual([]);
  });

  it('keeps the dish tags and meal times it was given', () => {
    const place = draftPlaceFromTrip({ ...base, tags: ['bun-pho-my'], mealTimes: ['an-sang'] });
    expect(place.tags).toEqual(['bun-pho-my']);
    expect(place.mealTimes).toEqual(['an-sang']);
  });

  it('copies the lists rather than holding the caller\'s arrays', () => {
    const tags = ['bun-pho-my'];
    const place = draftPlaceFromTrip({ ...base, tags });
    tags.push('com-xoi');
    expect(place.tags).toEqual(['bun-pho-my']);
  });

  it('carries the trip note across as the personal note', () => {
    expect(draftPlaceFromTrip({ ...base, note: ' mở tới 22h ' }).personalNote).toBe('mở tới 22h');
  });
});
