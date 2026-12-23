import type { SelectOption } from '@/components/ui/select-field';
import type { FoodNote, LocationAlbum } from '@/types';

/** How many places each destination holds, by destination id. */
export function countByDestination(
  places: readonly Pick<FoodNote, 'locationAlbumId'>[]
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const { locationAlbumId: id } of places) {
    if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** Destinations that hold something come first, the fullest at the top. */
export function byPlaceCount(
  destinations: readonly LocationAlbum[],
  counts: ReadonlyMap<string, number>
): LocationAlbum[] {
  return [...destinations].sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
}

/** For a `SelectField`; `onlyUsed` where an empty destination leads nowhere. */
export function destinationOptions(
  destinations: readonly LocationAlbum[],
  counts: ReadonlyMap<string, number>,
  { onlyUsed = false }: { onlyUsed?: boolean } = {}
): SelectOption[] {
  return byPlaceCount(destinations, counts)
    .filter((d) => !onlyUsed || counts.has(d.id))
    .map((d) => {
      const count = counts.get(d.id);
      return { id: d.id, label: d.name, ...(count ? { hint: String(count) } : {}) };
    });
}
