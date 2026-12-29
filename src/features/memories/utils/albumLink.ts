import { extractFirstUrl } from '@/services/mapsParser';

/**
 * The link out of whatever was pasted: sharing from an album app often puts a
 * title in front of it. Only https comes back, because it becomes a button.
 */
export function albumLink(input: string): string | null {
  try {
    const url = new URL(extractFirstUrl(input) ?? input.trim());
    return url.protocol === 'https:' && url.href.length <= 2000 ? url.href : null;
  } catch {
    return null;
  }
}
