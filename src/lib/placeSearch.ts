import type { FoodNote, RatingSummary } from '@/types';

/**
 * Everything a place can be found by. The point of Phase 3 is the person who
 * forgot the name but remembers "that bún bò place with the blue chairs" —
 * so the note they typed, the tags and the destination all count, not just the
 * name on the sign.
 */
export interface SearchableExtras {
  /** Destination name, so "Đà Lạt" finds its places. */
  destinationName?: string;
  /** Category name, e.g. "Quán cóc". */
  categoryName?: string;
  /** Tag labels, resolved from the tag ids on the place. */
  tagNames?: string[];
}

/** Lowercases and strips Vietnamese accents, so "banh can" finds "bánh căn". */
export function normalize(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .trim();
}

/**
 * True when every word of the query appears somewhere in the place's searchable
 * text. Word-by-word rather than as one string, so "bun bo dalat" matches a
 * place whose name and destination each carry one of the words.
 */
export function matchesQuery(
  place: FoodNote,
  query: string,
  extras: SearchableExtras = {}
): boolean {
  const words = normalize(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;

  const haystack = normalize(
    [
      place.placeName,
      place.personalNote,
      extras.destinationName ?? '',
      extras.categoryName ?? '',
      ...(extras.tagNames ?? []),
    ].join(' ')
  );

  return words.every((word) => haystack.includes(word));
}

/** The score a "đáng quay lại" filter should judge by: 0–100, or null. */
export function effectiveScore(
  place: FoodNote,
  summary: RatingSummary | undefined
): number | null {
  // Other people's reviews outrank the owner's own first impression once there
  // is at least one of them.
  if (summary && summary.count > 0) return summary.avg;
  return place.revisitScore;
}

/** The roadmap's filter: places scoring 70–100. */
export function isWorthRevisiting(
  place: FoodNote,
  summary: RatingSummary | undefined
): boolean {
  const score = effectiveScore(place, summary);
  return score != null && score >= 70;
}
