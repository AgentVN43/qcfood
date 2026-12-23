import { describe, expect, it } from 'vitest';
import type { LocationAlbum } from '@/types';
import { countByDestination, destinationOptions } from './destinations';

const dest = (id: string) => ({ id, name: id.toUpperCase() }) as LocationAlbum;
const all = [dest('a'), dest('b'), dest('c')];
const counts = countByDestination([
  { locationAlbumId: 'c' },
  { locationAlbumId: 'c' },
  { locationAlbumId: 'b' },
  { locationAlbumId: '' },
]);

describe('destinationOptions', () => {
  it('puts the fullest destination first and says how full it is', () => {
    expect(destinationOptions(all, counts)).toEqual([
      { id: 'c', label: 'C', hint: '2' },
      { id: 'b', label: 'B', hint: '1' },
      { id: 'a', label: 'A' },
    ]);
  });

  it('leaves out the ones with nothing in them when asked', () => {
    expect(destinationOptions(all, counts, { onlyUsed: true }).map((o) => o.id)).toEqual(['c', 'b']);
  });
});
